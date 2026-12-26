import type { GroupMemberInfo } from "@clovernt/sdk";
import type {
    GetTemplateMsgTemplatesResult,
    RefreshTemplateCardDataRequest,
    RefreshTemplateCardDataResult,
    ResolveTemplateMemberNickRequest,
    ResolveTemplateMemberNickResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";

const ARK_CALLBACK_SSO_CMD
    = "trpc.group_pro.ark_callback_proxy.ArkCallbackProxySSO.SsoCallback";
const SSO_TIMEOUT_MS = 10_000;
const TEMPLATE_CACHE_TTL_MS = 10 * 60 * 1000;
const CALLBACK_CACHE_TTL_MS = 15_000;
const MEMBER_NICK_CACHE_TTL_MS = 60_000;
const MAX_MEMBER_NICK_GROUPS = 20;
const CACHE_SWEEP_INTERVAL_MS = 60_000;

interface CachedMemberMap {
    fetchedAt: number;
    byUin: Map<string, string>;
}

interface CachedCallbackRsp {
    fetchedAt: number;
    result: RefreshTemplateCardDataResult;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractKernelTemplatesFromResult(raw: unknown): Record<string, string> {
    const out: Record<string, string> = {};
    const visit = (node: unknown, depth: number): void => {
        if (depth > 5 || !node) {
            return;
        }
        if (Array.isArray(node)) {
            for (const item of node) {
                visit(item, depth + 1);
            }
            return;
        }
        if (!isRecord(node)) {
            return;
        }
        const rawGroup = typeof node.group === "string"
            ? node.group.trim()
            : typeof node.templateKey === "string"
                ? node.templateKey.trim()
                : "";
        const rawTemplate = typeof node.template === "string"
            ? node.template.trim()
            : typeof node.content === "string"
                ? node.content.trim()
                : typeof node.data === "string"
                    ? node.data.trim()
                    : "";
        if (rawGroup && rawTemplate && rawTemplate.startsWith("{")) {
            const key = rawGroup.startsWith("md_template.")
                ? rawGroup.slice("md_template.".length)
                : rawGroup;
            if (key.includes(";")) {
                out[key] = rawTemplate;
            }
        }
        for (const val of Object.values(node)) {
            if (val && typeof val === "object") {
                visit(val, depth + 1);
            }
        }
    };
    visit(raw, 0);
    return out;
}

export class TemplateCardsFeature implements MainFeature {
    readonly id = "template-cards";

    private env!: MainFeatureEnv;
    private disposed = false;
    private sweepTimer: ReturnType<typeof setInterval> | null = null;
    private kernelTemplatesCache: Record<string, string> = {};
    private kernelTemplatesFetchedAt = 0;
    private kernelTemplatesInflight: Promise<GetTemplateMsgTemplatesResult> | null = null;
    private readonly callbackCache = new Map<string, CachedCallbackRsp>();
    private readonly callbackInflight = new Map<string, Promise<RefreshTemplateCardDataResult>>();
    private readonly memberNickCache = new Map<string, CachedMemberMap>();
    private readonly memberNickInflight = new Map<string, Promise<CachedMemberMap>>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;
        this.sweepTimer = setInterval(() => this.pruneExpiredCaches(Date.now()), CACHE_SWEEP_INTERVAL_MS);
        this.sweepTimer.unref?.();

        ctx.bridge.handle(
            BRIDGE_RPC.GET_TEMPLATE_MSG_TEMPLATES,
            async (req?: { forceRefresh?: boolean }): Promise<GetTemplateMsgTemplatesResult> =>
                this.getKernelTemplates(Boolean(req?.forceRefresh)),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.REFRESH_TEMPLATE_CARD_DATA,
            async (req: RefreshTemplateCardDataRequest): Promise<RefreshTemplateCardDataResult> =>
                this.refreshCardData(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.RESOLVE_TEMPLATE_MEMBER_NICK,
            async (req: ResolveTemplateMemberNickRequest): Promise<ResolveTemplateMemberNickResult> =>
                this.resolveMemberNick(req),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        if (this.sweepTimer) {
            clearInterval(this.sweepTimer);
            this.sweepTimer = null;
        }
        this.callbackCache.clear();
        this.callbackInflight.clear();
        this.memberNickCache.clear();
        this.memberNickInflight.clear();
        this.kernelTemplatesCache = {};
        this.kernelTemplatesFetchedAt = 0;
        this.kernelTemplatesInflight = null;
    }

    private pruneExpiredCaches(now: number): void {
        for (const [k, v] of [...this.callbackCache.entries()]) {
            if (now - v.fetchedAt >= CALLBACK_CACHE_TTL_MS) {
                this.callbackCache.delete(k);
            }
        }
        for (const [k, v] of [...this.memberNickCache.entries()]) {
            if (now - v.fetchedAt > MEMBER_NICK_CACHE_TTL_MS) {
                this.memberNickCache.delete(k);
            }
        }
    }

    private async getKernelTemplates(forceRefresh: boolean): Promise<GetTemplateMsgTemplatesResult> {
        const now = Date.now();
        if (
            !forceRefresh
            && this.kernelTemplatesFetchedAt > 0
            && now - this.kernelTemplatesFetchedAt < TEMPLATE_CACHE_TTL_MS
        ) {
            const count = Object.keys(this.kernelTemplatesCache).length;
            return {
                ok: true,
                templates: { ...this.kernelTemplatesCache },
                source: count > 0 ? "cache" : "empty",
                count,
            };
        }

        if (this.kernelTemplatesInflight) {
            return this.kernelTemplatesInflight;
        }

        const task = (async (): Promise<GetTemplateMsgTemplatesResult> => {
            const { ctx } = this.env;
            try {
                const rawJson = await ctx.nt.invokeKernel(
                    "msgService",
                    "getArkToMarkdownMsgTemplate",
                    JSON.stringify([{ reqType: 1 }]),
                );
                let parsed: unknown = null;
                if (typeof rawJson === "string" && rawJson.trim()) {
                    try {
                        parsed = JSON.parse(rawJson);
                    }
                    catch {
                        parsed = null;
                    }
                }
                const extracted = extractKernelTemplatesFromResult(parsed);
                const count = Object.keys(extracted).length;
                this.kernelTemplatesCache = extracted;
                this.kernelTemplatesFetchedAt = Date.now();
                if (count > 0) {
                    ctx.logger.info(
                        `Loaded ${count} dynamic ArkToMarkdown template(s) from NTKernel`,
                    );
                }
                else {
                    ctx.logger.debug(
                        "NTKernel getArkToMarkdownMsgTemplate returned 0 templates; using built-in RichUI templates",
                    );
                }
                return {
                    ok: true,
                    templates: { ...extracted },
                    source: count > 0 ? "kernel" : "empty",
                    count,
                };
            }
            catch (err) {
                ctx.logger.debug(
                    `getArkToMarkdownMsgTemplate unavailable: ${String(err)}`,
                );
                return {
                    ok: false,
                    templates: {},
                    source: "empty",
                    count: 0,
                    error: String(err),
                };
            }
            finally {
                this.kernelTemplatesInflight = null;
            }
        })();

        this.kernelTemplatesInflight = task;
        return task;
    }

    private async refreshCardData(
        req: RefreshTemplateCardDataRequest,
    ): Promise<RefreshTemplateCardDataResult> {
        const appId = typeof req?.appId === "string" ? req.appId.trim() : "";
        const bizSrc = typeof req?.bizSrc === "string" ? req.bizSrc.trim() : "";
        const bizData = typeof req?.bizData === "string" ? req.bizData.trim() : "";
        if (!appId || !bizData) {
            return {
                ok: false,
                appId,
                bizData,
                error: "缺少卡片标识参数",
            };
        }

        const cacheKey = `${appId}|${bizSrc}|${bizData}`;
        const forceRefresh = req?.forceRefresh === true;
        if (!forceRefresh) {
            const cached = this.callbackCache.get(cacheKey);
            if (cached && Date.now() - cached.fetchedAt < CALLBACK_CACHE_TTL_MS) {
                this.callbackCache.delete(cacheKey);
                this.callbackCache.set(cacheKey, cached);
                return cached.result;
            }
            if (cached) {
                this.callbackCache.delete(cacheKey);
            }
            const inflight = this.callbackInflight.get(cacheKey);
            if (inflight) {
                return inflight;
            }
        }

        let task!: Promise<RefreshTemplateCardDataResult>;
        task = (async (): Promise<RefreshTemplateCardDataResult> => {
            const { ctx } = this.env;
            if (ctx.packet.packetLocked() || !ctx.packet.ready()) {
                return {
                    ok: false,
                    appId,
                    bizData,
                    error: "SSO 通道未就绪",
                };
            }

            try {
                const payload = Buffer.from(
                    JSON.stringify({
                        ark_info: {
                            app_id: appId,
                            biz_src: bizSrc,
                        },
                        biz_data: bizData,
                    }),
                    "utf8",
                );
                const rspBytes = await ctx.nt.system.sendMsfRequest(
                    ARK_CALLBACK_SSO_CMD,
                    payload,
                    SSO_TIMEOUT_MS,
                );
                const text = Buffer.from(rspBytes).toString("utf8").trim();
                if (!text) {
                    return { ok: false, appId, bizData, error: "空响应" };
                }
                const outer = JSON.parse(text) as Record<string, unknown>;
                const rspBizData = typeof outer.rsp_biz_data === "string"
                    ? outer.rsp_biz_data
                    : "";
                const updateInterval = Math.max(0, Math.trunc(Number(outer.update_interval) || 0));
                if (!rspBizData) {
                    return {
                        ok: false,
                        appId,
                        bizData,
                        error: "响应中无 rsp_biz_data",
                    };
                }
                const result: RefreshTemplateCardDataResult = {
                    ok: true,
                    appId,
                    bizData,
                    rspBizData,
                    updateInterval,
                };
                if (!this.disposed) {
                    const now = Date.now();
                    this.pruneExpiredCaches(now);
                    this.callbackCache.delete(cacheKey);
                    this.callbackCache.set(cacheKey, {
                        fetchedAt: now,
                        result,
                    });
                    // 控制缓存体积避免长期占用内存
                    while (this.callbackCache.size > 200) {
                        const firstKey = this.callbackCache.keys().next().value;
                        if (!firstKey) {
                            break;
                        }
                        this.callbackCache.delete(firstKey);
                    }
                }
                return result;
            }
            catch (err) {
                ctx.logger.debug(
                    `refreshCardData(${appId}, ${bizData}) failed: ${String(err)}`,
                );
                return {
                    ok: false,
                    appId,
                    bizData,
                    error: String(err),
                };
            }
            finally {
                if (this.callbackInflight.get(cacheKey) === task) {
                    this.callbackInflight.delete(cacheKey);
                }
            }
        })();

        this.callbackInflight.set(cacheKey, task);
        return task;
    }

    private async resolveMemberNick(
        req: ResolveTemplateMemberNickRequest,
    ): Promise<ResolveTemplateMemberNickResult> {
        const groupId = normalizeNumericId(req?.groupId);
        const uin = normalizeNumericId(req?.uin);
        if (!groupId || !uin) {
            return { ok: false, nick: "" };
        }

        const now = Date.now();
        let entry = this.memberNickCache.get(groupId);
        if (entry && now - entry.fetchedAt <= MEMBER_NICK_CACHE_TTL_MS) {
            this.memberNickCache.delete(groupId);
            this.memberNickCache.set(groupId, entry);
        }
        else {
            if (entry) {
                this.memberNickCache.delete(groupId);
            }
            let inflight = this.memberNickInflight.get(groupId);
            if (!inflight) {
                const task = (async (): Promise<CachedMemberMap> => {
                    const byUin = new Map<string, string>();
                    try {
                        const members: GroupMemberInfo[] = await this.env.ctx.nt.group.getMemberList(
                            groupId,
                            false,
                        );
                        for (const m of members) {
                            const mUin = normalizeNumericId(m.uin);
                            if (!mUin) {
                                continue;
                            }
                            const display = (m.card || m.nickname || "").trim();
                            if (display) {
                                byUin.set(mUin, display);
                            }
                        }
                    }
                    catch {}
                    const fetched: CachedMemberMap = { fetchedAt: Date.now(), byUin };
                    if (!this.disposed) {
                        this.pruneExpiredCaches(fetched.fetchedAt);
                        this.memberNickCache.delete(groupId);
                        this.memberNickCache.set(groupId, fetched);
                        while (this.memberNickCache.size > MAX_MEMBER_NICK_GROUPS) {
                            const oldest = this.memberNickCache.keys().next().value;
                            if (!oldest) {
                                break;
                            }
                            this.memberNickCache.delete(oldest);
                        }
                    }
                    return fetched;
                })();
                this.memberNickInflight.set(groupId, task);
                inflight = task.finally(() => {
                    if (this.memberNickInflight.get(groupId) === task) {
                        this.memberNickInflight.delete(groupId);
                    }
                });
            }
            entry = await inflight;
        }

        const nick = entry.byUin.get(uin) ?? "";
        return { ok: Boolean(nick), nick };
    }
}
