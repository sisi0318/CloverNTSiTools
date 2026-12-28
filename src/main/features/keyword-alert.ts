import type {
    KeywordAlertEventPayload,
    KeywordAlertInboxItem,
    KeywordAlertInboxSnapshot,
    MarkKeywordAlertReadRequest,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { randomUUID } from "node:crypto";
import { BRIDGE_RPC, BRIDGE_STREAM, normalizeNumericId } from "../../shared";

const INBOX_STORAGE_KEY = "keywordAlertInbox:v1";
const MAX_INBOX_ITEMS = 100;

interface CompiledKeywordRule {
    raw: string;
    regex?: RegExp;
    lower?: string;
}

const MAX_REGEX_PATTERN_LEN = 128;
const MAX_REGEX_INPUT_LEN = 2_000;
const SAFE_REGEX_FLAGS_RE = /[^imsu]/g;
const RISKY_NESTED_QUANTIFIER_RE = /\([^)]*[+*?][^)]*\)[+*{]|\(\?[^)]*[+*?][^)]*\)[+*{]|\[[^\]]*\][+*]{2,}|[+*?]{2,}|\\[1-9]|(?:\.\*){2,}/;

function compileRules(keywords: readonly string[]): CompiledKeywordRule[] {
    const out: CompiledKeywordRule[] = [];
    for (const raw of keywords) {
        const trimmed = raw.trim();
        if (!trimmed) {
            continue;
        }
        if (trimmed.startsWith("/") && trimmed.length >= 3) {
            const lastSlash = trimmed.lastIndexOf("/");
            if (lastSlash > 1) {
                const pattern = trimmed.slice(1, lastSlash);
                const rawFlags = trimmed.slice(lastSlash + 1);
                const flags = rawFlags.replace(SAFE_REGEX_FLAGS_RE, "") || "i";
                if (pattern.length <= MAX_REGEX_PATTERN_LEN && !RISKY_NESTED_QUANTIFIER_RE.test(pattern)) {
                    try {
                        out.push({ raw: trimmed, regex: new RegExp(pattern, flags) });
                        continue;
                    }
                    catch {}
                }
            }
        }
        out.push({ raw: trimmed, lower: trimmed.toLowerCase() });
    }
    return out;
}

export class KeywordAlertFeature implements MainFeature {
    readonly id = "keyword-alert";

    private env!: MainFeatureEnv;
    private monitorId: number | null = null;
    private readonly lastAlertByGroup = new Map<string, number>();
    private cachedRulesKey = "";
    private cachedRules: CompiledKeywordRule[] = [];
    private inboxItems: KeywordAlertInboxItem[] = [];

    private loadInbox(): void {
        try {
            const raw = this.env.ctx.storage.get(INBOX_STORAGE_KEY);
            if (!Array.isArray(raw)) {
                return;
            }
            const loaded: KeywordAlertInboxItem[] = [];
            for (const entry of raw) {
                if (!entry || typeof entry !== "object") {
                    continue;
                }
                const rec = entry as Record<string, unknown>;
                const id = typeof rec.id === "string" && rec.id ? rec.id : "";
                const groupId = typeof rec.groupId === "string" ? rec.groupId : "";
                if (!id || !groupId) {
                    continue;
                }
                loaded.push({
                    id,
                    groupId,
                    groupName: typeof rec.groupName === "string" ? rec.groupName : groupId,
                    senderUin: typeof rec.senderUin === "string" ? rec.senderUin : "",
                    senderName: typeof rec.senderName === "string" ? rec.senderName : "",
                    matchedRule: typeof rec.matchedRule === "string" ? rec.matchedRule : "",
                    preview: typeof rec.preview === "string" ? rec.preview : "",
                    timestamp: typeof rec.timestamp === "number" ? rec.timestamp : Date.now(),
                    read: rec.read === true,
                });
                if (loaded.length >= MAX_INBOX_ITEMS) {
                    break;
                }
            }
            this.inboxItems = loaded;
        }
        catch {}
    }

    private persistInbox(): void {
        try {
            this.env.ctx.storage.set(INBOX_STORAGE_KEY, this.inboxItems);
            this.env.ctx.storage.flush?.();
        }
        catch {}
    }

    private getInboxSnapshot(): KeywordAlertInboxSnapshot {
        let unreadCount = 0;
        for (const item of this.inboxItems) {
            if (!item.read) {
                unreadCount += 1;
            }
        }
        return {
            items: this.inboxItems.map(item => ({ ...item })),
            unreadCount,
        };
    }

    private publishInboxSnapshot(): void {
        try {
            this.env.ctx.bridge.pushStream(
                BRIDGE_STREAM.KEYWORD_ALERT_INBOX_CHANGED,
                this.getInboxSnapshot(),
            );
        }
        catch {}
    }

    private appendInboxItem(payload: KeywordAlertEventPayload): void {
        const item: KeywordAlertInboxItem = {
            id: randomUUID(),
            groupId: payload.groupId,
            groupName: payload.groupName,
            senderUin: payload.senderUin,
            senderName: payload.senderName,
            matchedRule: payload.matchedRule,
            preview: payload.preview,
            timestamp: payload.timestamp,
            read: false,
        };
        this.inboxItems.unshift(item);
        if (this.inboxItems.length > MAX_INBOX_ITEMS) {
            this.inboxItems.length = MAX_INBOX_ITEMS;
        }
        this.persistInbox();
        this.publishInboxSnapshot();
    }

    private getCompiledRules(keywords: readonly string[]): CompiledKeywordRule[] {
        const key = keywords.join("\0");
        if (key !== this.cachedRulesKey) {
            this.cachedRulesKey = key;
            this.cachedRules = compileRules(keywords);
        }
        return this.cachedRules;
    }

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        this.loadInbox();

        ctx.bridge.createStream(BRIDGE_STREAM.KEYWORD_ALERT, {
            exposure: "renderer",
            capacity: 32,
            maxBatchSize: 8,
            overflow: "dropOldest",
        });

        ctx.bridge.createStream(BRIDGE_STREAM.KEYWORD_ALERT_INBOX_CHANGED, {
            exposure: "renderer",
            capacity: 16,
            maxBatchSize: 4,
            overflow: "coalesceLatest",
        });

        ctx.bridge.handle(
            BRIDGE_RPC.GET_KEYWORD_ALERT_INBOX,
            (): KeywordAlertInboxSnapshot => this.getInboxSnapshot(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.MARK_KEYWORD_ALERT_READ,
            (req?: MarkKeywordAlertReadRequest): KeywordAlertInboxSnapshot => {
                let changed = false;
                if (req?.all) {
                    for (const item of this.inboxItems) {
                        if (!item.read) {
                            item.read = true;
                            changed = true;
                        }
                    }
                }
                else if (req?.id) {
                    const hit = this.inboxItems.find(item => item.id === req.id);
                    if (hit && !hit.read) {
                        hit.read = true;
                        changed = true;
                    }
                }
                else if (req?.groupId) {
                    for (const item of this.inboxItems) {
                        if (item.groupId === req.groupId && !item.read) {
                            item.read = true;
                            changed = true;
                        }
                    }
                }
                if (changed) {
                    this.persistInbox();
                    this.publishInboxSnapshot();
                }
                return this.getInboxSnapshot();
            },
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.CLEAR_KEYWORD_ALERT_INBOX,
            (): KeywordAlertInboxSnapshot => {
                if (this.inboxItems.length > 0) {
                    this.inboxItems = [];
                    this.persistInbox();
                    this.publishInboxSnapshot();
                }
                return this.getInboxSnapshot();
            },
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.TEST_KEYWORD_ALERT,
            async (): Promise<{ ok: boolean; error?: string }> => {
                const payload: KeywordAlertEventPayload = {
                    groupId: "0",
                    groupName: "CloverNTSiTools 测试通知",
                    senderUin: env.getSelf().uin || "10000",
                    senderName: env.getSelf().nickname || "系统",
                    matchedRule: "测试提醒",
                    preview: "这是一条免打扰群关键词提醒测试消息",
                    timestamp: Date.now(),
                    force: true,
                };
                await this.dispatchAlert(payload, true);
                return { ok: true };
            },
            { exposure: "renderer" },
        );

        this.monitorId = ctx.events.monitor("clovernt:group-message", ev => {
            void this.handleGroupMessage(ev);
        });
    }

    dispose(): void {
        if (this.monitorId !== null) {
            this.env.ctx.events.off(this.monitorId);
            this.monitorId = null;
        }
        this.lastAlertByGroup.clear();
        this.cachedRulesKey = "";
        this.cachedRules = [];
        this.inboxItems = [];
        try {
            this.env.ctx.bridge.closeStream(BRIDGE_STREAM.KEYWORD_ALERT);
        }
        catch {}
        try {
            this.env.ctx.bridge.closeStream(BRIDGE_STREAM.KEYWORD_ALERT_INBOX_CHANGED);
        }
        catch {}
    }

    private async handleGroupMessage(ev: {
        groupId: bigint;
        groupName: string;
        senderUin: bigint;
        senderName: string;
        senderCard: string;
        rawText: string;
    }): Promise<void> {
        const cfg = this.env.config.peek().keywordAlert;
        if (!cfg.enabled) {
            return;
        }
        if (cfg.keywords.length === 0 && cfg.watchUins.length === 0) {
            return;
        }

        const groupId = normalizeNumericId(ev.groupId);
        const senderUin = normalizeNumericId(ev.senderUin);
        if (!groupId || !senderUin) {
            return;
        }

        const selfUin = this.env.getSelf().uin;
        if (selfUin && senderUin === selfUin) {
            return;
        }

        if (cfg.groupIds.length > 0 && !cfg.groupIds.includes(groupId)) {
            return;
        }

        let matchedRule = "";
        if (cfg.watchUins.includes(senderUin)) {
            matchedRule = `特别关注 ${senderUin}`;
        }
        else if (cfg.keywords.length > 0) {
            const text = (ev.rawText || "").trim();
            if (text) {
                const boundedText = text.length > MAX_REGEX_INPUT_LEN ? text.slice(0, MAX_REGEX_INPUT_LEN) : text;
                const lowerText = text.toLowerCase();
                for (const rule of this.getCompiledRules(cfg.keywords)) {
                    if (rule.regex ? rule.regex.test(boundedText) : lowerText.includes(rule.lower!)) {
                        matchedRule = `关键词「${rule.raw}」`;
                        break;
                    }
                }
            }
        }

        if (!matchedRule) {
            return;
        }

        const now = Date.now();
        const cooldownMs = Math.max(0, cfg.cooldownSeconds) * 1000;
        const last = this.lastAlertByGroup.get(groupId) ?? 0;
        if (cooldownMs > 0 && now - last < cooldownMs) {
            return;
        }
        this.lastAlertByGroup.delete(groupId);
        this.lastAlertByGroup.set(groupId, now);
        if (this.lastAlertByGroup.size > 256) {
            for (const [k, ts] of [...this.lastAlertByGroup.entries()]) {
                if ((cooldownMs > 0 && now - ts >= cooldownMs) || this.lastAlertByGroup.size > 256) {
                    this.lastAlertByGroup.delete(k);
                }
            }
        }

        const senderName = (ev.senderCard || ev.senderName || senderUin).trim();
        const groupName = (ev.groupName || groupId).trim();
        const rawPreview = (ev.rawText || "[非文本消息]").replace(/\s+/g, " ").trim();
        const preview = rawPreview.length > 90 ? `${rawPreview.slice(0, 90)}…` : rawPreview;

        await this.dispatchAlert(
            {
                groupId,
                groupName,
                senderUin,
                senderName,
                matchedRule,
                preview,
                timestamp: now,
            },
            false,
        );
    }

    private async dispatchAlert(
        payload: KeywordAlertEventPayload,
        forceBoth: boolean,
    ): Promise<void> {
        const { ctx, config } = this.env;
        const cfg = config.peek().keywordAlert;

        if (forceBoth || cfg.inboxEnabled) {
            this.appendInboxItem(payload);
        }

        if (forceBoth || cfg.inAppToast) {
            try {
                ctx.bridge.pushStream(BRIDGE_STREAM.KEYWORD_ALERT, payload);
            }
            catch (err) {
                ctx.logger.debug(`pushStream(KEYWORD_ALERT) failed: ${String(err)}`);
            }
        }

        if ((forceBoth || cfg.systemNotification) && ctx.env.hasUI) {
            try {
                const electronMod = await import("electron");
                const NotificationCtor = electronMod.Notification;
                if (NotificationCtor && NotificationCtor.isSupported()) {
                    const notif = new NotificationCtor({
                        title: `${payload.groupName} · ${payload.matchedRule}`,
                        body: `${payload.senderName}: ${payload.preview}`,
                        silent: false,
                    });
                    notif.show();
                }
            }
            catch (err) {
                ctx.logger.debug(`System Notification unavailable: ${String(err)}`);
            }
        }
    }
}
