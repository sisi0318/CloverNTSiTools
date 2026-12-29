import type { Cleanup, CloverPageInfo } from "clover:renderer";
import type { ForwardBuilderConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, page } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId } from "../../shared";

const AVATAR_URL_ATTR = "sitoolsFwdAvatar";
const AVATAR_MSG_ID_ATTR = "sitoolsFwdMsgId";
const AVATAR_ORIG_BG_ATTR = "sitoolsFwdOrigBg";
const AVATAR_ORIG_SRC_ATTR = "sitoolsFwdOrigSrc";
const MAX_URL_CACHE_SIZE = 500;
const PROBE_TIMEOUT_MS = 6_000;
const NEGATIVE_CACHE_TTL_MS = 20_000;

/** QQNT 合并转发中常见的匿名/占位虚拟 UIN（其 qlogo 头像为默认企鹅头） */
const PLACEHOLDER_UINS = new Set(["1094950020", "80000000", "10000"]);

const MESSAGE_ROW_SELECTOR = ".message, .ml-item, .message-container";
const AVATAR_TARGET_SELECTOR = [
    ".avatar-native",
    ".message-container__avatar",
    ".avatar-span img",
    ".q-avatar img",
    ".avatar-span > div",
].join(", ");

interface VueNodeLike extends Element {
    __vueParentComponent?: {
        props?: Record<string, unknown>;
        setupState?: Record<string, unknown>;
        parent?: VueNodeLike["__vueParentComponent"];
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unwrapVueRaw<T>(val: T): T {
    let cur: unknown = val;
    for (let i = 0; i < 8 && cur && typeof cur === "object"; i += 1) {
        if (!("__v_raw" in cur)) {
            break;
        }
        const next = (cur as { __v_raw?: unknown }).__v_raw;
        if (!next || next === cur) {
            break;
        }
        cur = next;
    }
    return cur as T;
}

function asHttpUrl(raw: unknown): string {
    if (typeof raw !== "string") {
        return "";
    }
    const s = raw.trim();
    return s.startsWith("http://") || s.startsWith("https://") ? s : "";
}

export function isForwardOrRecordRoute(info: CloverPageInfo): boolean {
    if (info.kind === "record") {
        return true;
    }
    if (info.name === "ForwardMsgWindow") {
        return true;
    }
    const route = (info.route || "").toLowerCase();
    const url = (info.url || "").toLowerCase();
    return (
        route.startsWith("/forward")
        || route.startsWith("/record")
        || url.includes("#/forward")
        || url.includes("#/record")
    );
}

export type PooledWindowRouteMode = "forward" | "group-native" | "idle";

export function isGroupNativeRoute(info: CloverPageInfo): boolean {
    const route = (info.route || "").toLowerCase();
    const url = (info.url || "").toLowerCase();
    return (
        route.startsWith("/group-essence")
        || route.startsWith("/group-photo")
        || url.includes("#/group-essence")
        || url.includes("#/group-photo")
    );
}

/**
 * 区分 QQNT 复用池窗口（`processGroupNS=createBlankWindow1`）当前承载的实际路由：
 * - `forward`: 合并转发 / 聊天记录弹窗（需要消息增强与头像修复）
 * - `group-native`: 原生群精华 / 群相册窗口（仅需原生窗口工具条与看图 Shift 放行）
 * - `idle`: `#/blank`、`#/image-viewer`、`#/files/` 等非聊天路由，零实例零观察器待命
 */
export function classifyPooledWindowRoute(info: CloverPageInfo): PooledWindowRouteMode {
    if (isForwardOrRecordRoute(info)) {
        return "forward";
    }
    if (isGroupNativeRoute(info)) {
        return "group-native";
    }
    return "idle";
}

export function isPooledOrForwardWindow(info: CloverPageInfo): boolean {
    if (isForwardOrRecordRoute(info) || isGroupNativeRoute(info)) {
        return true;
    }
    const route = (info.route || "").toLowerCase();
    const url = (info.url || "").toLowerCase();
    return (
        route === "/blank"
        || url.includes("createblankwindow")
        || url.includes("#/blank")
    );
}

function buildAvatarCandidates(rawUrl: string): string[] {
    const out: string[] = [];
    const push = (u: string): void => {
        const s = u.trim();
        if (s && !out.includes(s)) {
            out.push(s);
        }
    };

    const isQlogo = /^https?:\/\/[^/]*qlogo\.cn\//i.test(rawUrl);
    const httpsUrl = isQlogo || /^https?:\/\/[^/]*gtimg\.cn\//i.test(rawUrl)
        ? rawUrl.replace(/^http:\/\//i, "https://")
        : rawUrl;

    if (isQlogo && /[?&]s=0(?:&|$)/i.test(httpsUrl)) {
        push(httpsUrl.replace(/([?&])s=0(&|$)/i, "$1s=100$2"));
    }
    push(httpsUrl);
    push(rawUrl);
    return out;
}

function extractMsgRecordFromRow(rowEl: HTMLElement): Record<string, unknown> | null {
    try {
        const direct = chat.getMessage(rowEl);
        if (isRecord(direct)) {
            return unwrapVueRaw(direct);
        }
    }
    catch {}

    let cur: Element | null = rowEl;
    for (let depth = 0; cur && depth < 4; depth += 1) {
        const inst = (cur as VueNodeLike).__vueParentComponent;
        let walk = inst;
        for (let i = 0; walk && i < 4; i += 1) {
            const candidate = walk.props?.msgRecord ?? walk.props?.message ?? walk.setupState?.msgRecord;
            if (isRecord(candidate)) {
                return unwrapVueRaw(candidate);
            }
            walk = walk.parent;
        }
        cur = cur.parentElement;
    }

    return null;
}

function extractBackgroundUrl(el: HTMLElement): string {
    const raw = el.style.getPropertyValue("background-image") || getComputedStyle(el).backgroundImage;
    const match = /url\(["']?([^"')]+)["']?\)/i.exec(raw);
    return match?.[1]?.trim() ?? "";
}

function probeImageUrl(url: string): Promise<boolean> {
    return new Promise(resolve => {
        const img = new Image();
        let settled = false;
        const finish = (ok: boolean): void => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            if (!ok) {
                try {
                    img.removeAttribute("src");
                }
                catch {}
            }
            resolve(ok);
        };
        const timer = setTimeout(() => finish(false), PROBE_TIMEOUT_MS);
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";
        img.onload = () => {
            finish(img.naturalWidth > 0 && img.naturalHeight > 0);
        };
        img.onerror = () => {
            finish(false);
        };
        img.src = url;
    });
}

function escapeCssUrl(url: string): string {
    return url.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function restoreAvatarElement(el: HTMLElement): void {
    if (el instanceof HTMLImageElement) {
        const origSrc = el.dataset[AVATAR_ORIG_SRC_ATTR];
        if (origSrc !== undefined) {
            if (origSrc) {
                el.setAttribute("src", origSrc);
            }
            else {
                el.removeAttribute("src");
            }
        }
        delete el.dataset[AVATAR_ORIG_SRC_ATTR];
    }
    else {
        const origBg = el.dataset[AVATAR_ORIG_BG_ATTR];
        if (origBg !== undefined) {
            if (origBg) {
                el.style.setProperty("background-image", origBg);
            }
            else {
                el.style.removeProperty("background-image");
            }
        }
        delete el.dataset[AVATAR_ORIG_BG_ATTR];
    }
    delete el.dataset[AVATAR_URL_ATTR];
    delete el.dataset[AVATAR_MSG_ID_ATTR];
}

export class ForwardAvatarRendererFeature implements RendererFeature {
    readonly id = "forward-avatar-fix";

    private config: ForwardBuilderConfig = structuredClone(
        DEFAULT_CONFIG.forwardBuilder,
    );

    private stopRouteWatch: Cleanup | null = null;
    private observer: MutationObserver | null = null;
    private rafId: number | null = null;
    private activeRoute = false;
    private disposed = false;

    private readonly resolvedUrlCache = new Map<string, { promise: Promise<string | null>; expiresAt: number }>();
    private readonly brokenLocalCache = new Map<string, { promise: Promise<boolean>; expiresAt: number }>();

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config.forwardBuilder;

        this.stopRouteWatch = page.onRouteChange(
            info => {
                this.activeRoute = isForwardOrRecordRoute(info);
                this.syncActiveState();
            },
            { immediate: true },
        );
    }

    onConfigChange(next: SiToolsConfig, prev: SiToolsConfig): void {
        this.config = next.forwardBuilder;
        if (next.forwardBuilder.fixForwardAvatar === prev.forwardBuilder.fixForwardAvatar) {
            return;
        }
        this.syncActiveState();
    }

    dispose(): void {
        this.disposed = true;
        this.stopRouteWatch?.();
        this.stopRouteWatch = null;
        this.stopObserver(true);
        this.resolvedUrlCache.clear();
        this.brokenLocalCache.clear();
    }

    private syncActiveState(): void {
        if (this.disposed) {
            return;
        }
        if (this.activeRoute && this.config.fixForwardAvatar) {
            this.startObserver();
            this.scheduleScan();
        }
        else {
            this.stopObserver(!this.config.fixForwardAvatar);
        }
    }

    private startObserver(): void {
        if (this.observer) {
            return;
        }

        this.observer = new MutationObserver(records => {
            for (const rec of records) {
                if (rec.type === "attributes") {
                    if (!(rec.target instanceof HTMLElement) || !rec.target.matches(AVATAR_TARGET_SELECTOR)) {
                        continue;
                    }
                    const applied = rec.target.dataset[AVATAR_URL_ATTR];
                    if (applied) {
                        if (rec.target instanceof HTMLImageElement) {
                            if (rec.target.getAttribute("src") === applied || rec.target.src === applied) {
                                continue;
                            }
                        }
                        else {
                            const currentBg = rec.target.style.getPropertyValue("background-image");
                            if (currentBg.includes(applied)) {
                                continue;
                            }
                        }
                    }
                }
                this.scheduleScan();
                return;
            }
        });

        this.observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["style", "src"],
        });
    }

    private stopObserver(restoreAvatars: boolean): void {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.observer?.disconnect();
        this.observer = null;

        if (restoreAvatars) {
            for (const el of document.querySelectorAll<HTMLElement>("[data-sitools-fwd-avatar]")) {
                restoreAvatarElement(el);
            }
        }
        if (!this.activeRoute || restoreAvatars) {
            this.resolvedUrlCache.clear();
            this.brokenLocalCache.clear();
        }
    }

    private scheduleScan(): void {
        if (this.rafId !== null || this.disposed) {
            return;
        }
        this.rafId = requestAnimationFrame(() => {
            this.rafId = null;
            if (!this.disposed && this.activeRoute && this.config.fixForwardAvatar) {
                this.scanAllRows();
            }
        });
    }

    private scanAllRows(): void {
        const rows = document.querySelectorAll<HTMLElement>(MESSAGE_ROW_SELECTOR);
        const processedAvatars = new Set<HTMLElement>();

        for (const row of rows) {
            const avatarEl = row.querySelector<HTMLElement>(AVATAR_TARGET_SELECTOR);
            if (!avatarEl || processedAvatars.has(avatarEl)) {
                continue;
            }
            const rec = extractMsgRecordFromRow(row);
            if (!rec) {
                continue;
            }
            processedAvatars.add(avatarEl);
            this.processRowAvatar(row, avatarEl, rec);
        }
    }

    private processRowAvatar(
        rowEl: HTMLElement,
        avatarEl: HTMLElement,
        rec: Record<string, unknown>,
    ): void {
        const msgId = typeof rec.msgId === "string" ? rec.msgId.trim() : "";
        const prevMsgId = avatarEl.dataset[AVATAR_MSG_ID_ATTR];
        if (prevMsgId && msgId && prevMsgId !== msgId) {
            restoreAvatarElement(avatarEl);
        }
        else if (msgId && prevMsgId === msgId) {
            const applied = avatarEl.dataset[AVATAR_URL_ATTR];
            if (applied) {
                if (avatarEl instanceof HTMLImageElement) {
                    if (avatarEl.getAttribute("src") === applied || avatarEl.src === applied) {
                        return;
                    }
                }
                else if (avatarEl.style.getPropertyValue("background-image").includes(applied)) {
                    return;
                }
            }
        }
        const multiTrans = isRecord(rec.multiTransInfo) ? rec.multiTransInfo : null;
        const fromFaceUrl = asHttpUrl(multiTrans?.fromFaceUrl);
        const avatarMetaUrl = asHttpUrl(rec.avatarMeta);
        const primaryUrl = fromFaceUrl || avatarMetaUrl;

        if (primaryUrl) {
            void this.resolveFirstWorkingUrl(primaryUrl).then(resolved => {
                if (!resolved || this.disposed || !this.activeRoute || !this.config.fixForwardAvatar) {
                    return;
                }
                if (!rowEl.isConnected || !avatarEl.isConnected) {
                    return;
                }
                // 防止虚拟列表节点复用后写错到别的消息行
                if (msgId) {
                    const latestRec = extractMsgRecordFromRow(rowEl);
                    const latestId = typeof latestRec?.msgId === "string" ? latestRec.msgId.trim() : "";
                    if (latestId && latestId !== msgId) {
                        return;
                    }
                }
                this.applyAvatarUrl(avatarEl, resolved, msgId);
            });
            return;
        }

        // 无 fromFaceUrl 时：仅在本地头像缺失或加载失败，且 senderUin 为真实 QQ 号时用 qlogo 补救
        const senderUin = normalizeNumericId(rec.senderUin);
        if (!senderUin || senderUin.length < 5 || PLACEHOLDER_UINS.has(senderUin)) {
            return;
        }
        if (avatarEl instanceof HTMLImageElement && avatarEl.complete && avatarEl.naturalWidth > 0) {
            return;
        }
        const currentUrl = avatarEl instanceof HTMLImageElement
            ? (avatarEl.currentSrc || avatarEl.src || "").trim()
            : extractBackgroundUrl(avatarEl);
        if (currentUrl && currentUrl.startsWith("https://q1.qlogo.cn/")) {
            return;
        }

        const checkBroken = currentUrl
            ? this.isLocalAvatarBroken(currentUrl)
            : Promise.resolve(true);

        void checkBroken.then(broken => {
            if (!broken || this.disposed || !this.activeRoute || !this.config.fixForwardAvatar) {
                return;
            }
            const fallbackUrl = `https://q1.qlogo.cn/g?b=qq&nk=${senderUin}&s=100`;
            return this.resolveFirstWorkingUrl(fallbackUrl).then(resolved => {
                if (
                    !resolved
                    || this.disposed
                    || !this.activeRoute
                    || !this.config.fixForwardAvatar
                    || !rowEl.isConnected
                    || !avatarEl.isConnected
                ) {
                    return;
                }
                if (msgId) {
                    const latestRec = extractMsgRecordFromRow(rowEl);
                    const latestId = typeof latestRec?.msgId === "string" ? latestRec.msgId.trim() : "";
                    if (latestId && latestId !== msgId) {
                        return;
                    }
                }
                this.applyAvatarUrl(avatarEl, resolved, msgId);
            });
        });
    }

    private applyAvatarUrl(avatarEl: HTMLElement, rawUrl: string, msgId: string): void {
        let url = rawUrl;
        try {
            const parsed = new URL(rawUrl);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                return;
            }
            url = parsed.href;
        }
        catch {
            return;
        }

        if (avatarEl instanceof HTMLImageElement) {
            if (avatarEl.dataset[AVATAR_URL_ATTR] === url && avatarEl.getAttribute("src") === url) {
                if (msgId) {
                    avatarEl.dataset[AVATAR_MSG_ID_ATTR] = msgId;
                }
                return;
            }
            if (avatarEl.dataset[AVATAR_ORIG_SRC_ATTR] === undefined) {
                avatarEl.dataset[AVATAR_ORIG_SRC_ATTR] = avatarEl.getAttribute("src") ?? "";
            }
            avatarEl.referrerPolicy = "no-referrer";
            avatarEl.dataset[AVATAR_URL_ATTR] = url;
            if (msgId) {
                avatarEl.dataset[AVATAR_MSG_ID_ATTR] = msgId;
            }
            avatarEl.setAttribute("src", url);
            return;
        }

        const safeCssUrl = escapeCssUrl(url);
        const cssBg = `url("${safeCssUrl}")`;
        const current = avatarEl.style.getPropertyValue("background-image");
        if (avatarEl.dataset[AVATAR_URL_ATTR] === url && current.includes(safeCssUrl)) {
            if (msgId) {
                avatarEl.dataset[AVATAR_MSG_ID_ATTR] = msgId;
            }
            return;
        }
        if (avatarEl.dataset[AVATAR_ORIG_BG_ATTR] === undefined) {
            avatarEl.dataset[AVATAR_ORIG_BG_ATTR] = current;
        }
        avatarEl.dataset[AVATAR_URL_ATTR] = url;
        if (msgId) {
            avatarEl.dataset[AVATAR_MSG_ID_ATTR] = msgId;
        }
        avatarEl.style.setProperty("background-image", cssBg, "important");
    }

    private resolveFirstWorkingUrl(rawUrl: string): Promise<string | null> {
        const now = Date.now();
        const cached = this.resolvedUrlCache.get(rawUrl);
        if (cached && (cached.expiresAt === 0 || now < cached.expiresAt)) {
            return cached.promise;
        }
        if (this.resolvedUrlCache.size >= MAX_URL_CACHE_SIZE) {
            const firstKey = this.resolvedUrlCache.keys().next().value;
            if (firstKey !== undefined) {
                this.resolvedUrlCache.delete(firstKey);
            }
        }

        const candidates = buildAvatarCandidates(rawUrl);
        const entry: { promise: Promise<string | null>; expiresAt: number } = {
            promise: Promise.resolve(null),
            expiresAt: 0,
        };
        entry.promise = (async (): Promise<string | null> => {
            for (const cand of candidates) {
                if (await probeImageUrl(cand)) {
                    return cand;
                }
            }
            entry.expiresAt = Date.now() + NEGATIVE_CACHE_TTL_MS;
            return null;
        })();

        this.resolvedUrlCache.set(rawUrl, entry);
        return entry.promise;
    }

    private isLocalAvatarBroken(localUrl: string): Promise<boolean> {
        const now = Date.now();
        const cached = this.brokenLocalCache.get(localUrl);
        if (cached && (cached.expiresAt === 0 || now < cached.expiresAt)) {
            return cached.promise;
        }
        if (this.brokenLocalCache.size >= MAX_URL_CACHE_SIZE) {
            const firstKey = this.brokenLocalCache.keys().next().value;
            if (firstKey !== undefined) {
                this.brokenLocalCache.delete(firstKey);
            }
        }
        const entry: { promise: Promise<boolean>; expiresAt: number } = {
            promise: Promise.resolve(false),
            expiresAt: 0,
        };
        entry.promise = probeImageUrl(localUrl).then(ok => {
            if (!ok) {
                entry.expiresAt = Date.now() + NEGATIVE_CACHE_TTL_MS;
            }
            return !ok;
        });
        this.brokenLocalCache.set(localUrl, entry);
        return entry.promise;
    }
}
