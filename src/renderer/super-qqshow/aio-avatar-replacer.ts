import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { SuperQQShow2DItem, SuperQQShowAioAvatarTarget } from "../../shared";

import { chat, dom, vue } from "clover:renderer";
import { normalizeNumericId, normalizeUid } from "../../shared";
import { siToolsApi } from "../bridge-client";
import { observeChatMessages } from "../utils/message-observer";
import { AioSpineAnimator } from "./aio-spine-animator";

const STYLE_ID = "clovernt-sitools-super-qqshow-aio-avatar";
const BATCH_DEBOUNCE_MS = 80;
const POSITIVE_CACHE_TTL_MS = 10 * 60_000;
const NEGATIVE_CACHE_TTL_MS = 15 * 60_000;
const PACKET_LOCKED_COOLDOWN_MS = 60_000;
const MAX_BLOB_CACHE_SIZE = 96;
const MAX_ENTRY_CACHE_SIZE = 1000;
const PRUNE_COOLDOWN_MS = 3_000;
const AIO_CANVAS_W = 132;
const AIO_CANVAS_H = 198;
const SINGLE_CLICK_DELAY_MS = 210;

export interface AioAvatarClickPayload {
    targetUin: string;
    targetUid?: string;
    displayName?: string;
    groupId?: string;
    openNativeProfile?: () => void;
}

const AIO_AVATAR_CSS = `
/* 保持内容起始列与普通 32px 头像完全一致：普通 = 20 + 32 + 8 = 60px，2D = 12 + 40 + 8 = 60px */
.message-container.sitools-sqs-aio-msg {
    --avatar_size_2: 40px;
    grid-template-rows: max-content max-content minmax(0, 1fr) !important;
    padding-left: 12px !important;
}

.message-container.message-container--align-right.sitools-sqs-aio-msg {
    padding-left: 20px !important;
    padding-right: 12px !important;
}

/* 防止 2D 竖长头像撑高第二行导致消息气泡被垂直拉伸 */
.message-container.sitools-sqs-aio-msg .message-content__wrapper {
    align-self: start !important;
    align-items: flex-start !important;
}

.message-container.sitools-sqs-aio-msg .msg-content-container {
    height: auto !important;
    align-self: flex-start !important;
}

.message-container.sitools-sqs-aio-msg .content-status {
    align-self: end !important;
}

.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar {
    position: relative !important;
    width: 40px !important;
    min-width: 40px !important;
    height: 58px !important;
    overflow: visible !important;
    cursor: pointer;
    z-index: 2;
}

/* 保留原生头像节点接收右键菜单、双击拍一拍及「查看资料」透传，但隐藏圆形底图和圆形挂件 */
.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar > .avatar-native,
.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar > .avatar,
.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar > .message-container__avatar {
    opacity: 0 !important;
    width: 100% !important;
    height: 100% !important;
    border-radius: 8px !important;
    background-image: none !important;
}

.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar > .cu-avatar-pendant,
.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar .avatar-pendant {
    display: none !important;
}

.sitools-sqs-aio-figure {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: visible;
    display: block;
    user-select: none;
    -webkit-user-select: none;
}

.sitools-sqs-aio-img,
.sitools-sqs-aio-canvas {
    position: absolute;
    left: 50%;
    width: 42px;
    height: 63px;
    max-width: none !important;
    max-height: none !important;
    transform: translateX(-50%);
    transform-origin: center top;
    pointer-events: none;
    user-select: none;
    -webkit-user-drag: none;
    transition: transform 0.16s ease, opacity 0.14s ease;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.08));
}

/* 官方静态首帧图顶部留白较多，略微上移；Spine 实时画布已按可见像素顶部对齐，头顶与普通圆形头像齐平 */
.sitools-sqs-aio-img {
    top: -11px;
    object-fit: contain;
    opacity: 1;
}

.sitools-sqs-aio-canvas {
    top: -2px;
    display: block;
    opacity: 0;
}

.sitools-sqs-aio-figure[data-animated="1"] > .sitools-sqs-aio-img {
    opacity: 0;
}

.sitools-sqs-aio-figure[data-animated="1"] > .sitools-sqs-aio-canvas {
    opacity: 1;
}

.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar:hover .sitools-sqs-aio-img,
.message-container.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar:hover .sitools-sqs-aio-canvas {
    transform: translateX(-50%) scale(1.04);
}

/* 右侧自己发送的消息：按手机 QQ AIAvatarView 规则水平镜像，面向气泡方向 */
.message-container.message-container--align-right.sitools-sqs-aio-msg .sitools-sqs-aio-img,
.message-container.message-container--align-right.sitools-sqs-aio-msg .sitools-sqs-aio-canvas {
    transform: translateX(-50%) scaleX(-1);
}

.message-container.message-container--align-right.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar:hover .sitools-sqs-aio-img,
.message-container.message-container--align-right.sitools-sqs-aio-msg .avatar-span.sitools-sqs-aio-avatar:hover .sitools-sqs-aio-canvas {
    transform: translateX(-50%) scaleX(-1) scale(1.04);
}
`;

interface CachedRendererEntry {
    show: boolean;
    fetchedAt: number;
    blobUrl?: string;
    imageUrl?: string;
    actionId?: string;
    items?: SuperQQShow2DItem[];
}

interface TrackedMessageNode {
    uin: string;
    uid: string;
    displayName: string;
    groupId: string;
    appliedUrl: string;
    appliedAnimSig: string;
    figureEl: HTMLElement | null;
    canvasEl: HTMLCanvasElement | null;
    detachAnimator: (() => void) | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unwrapVueRaw<T>(val: T): T {
    let cur: unknown = val;
    for (let i = 0; i < 6 && cur && typeof cur === "object" && "__v_raw" in cur; i += 1) {
        const next = (cur as { __v_raw?: unknown }).__v_raw;
        if (!next || next === cur) {
            break;
        }
        cur = next;
    }
    return cur as T;
}

function pickString(...values: unknown[]): string {
    for (const v of values) {
        if (typeof v === "string" && v.trim()) {
            return v.trim();
        }
    }
    return "";
}

interface ExtractedSenderInfo {
    uin: string;
    uid: string;
    displayName: string;
    groupId: string;
}

function extractSenderFromCandidate(
    source: unknown,
    depth = 0,
): ExtractedSenderInfo | null {
    if (!source || typeof source !== "object" || depth > 2) {
        return null;
    }
    const raw = unwrapVueRaw(source);
    if (!isRecord(raw)) {
        return null;
    }
    const uin = normalizeNumericId(raw.senderUin);
    const uid = normalizeUid(raw.senderUid);
    if (uin) {
        const chatType = Math.trunc(Number(raw.chatType));
        const groupId = chatType === 2
            ? (normalizeNumericId(raw.peerUid) || normalizeNumericId(raw.peerUin))
            : "";
        const displayName = pickString(raw.sendMemberName, raw.sendNickName, uin);
        return { uin, uid, displayName, groupId };
    }
    for (const key of ["msgRecord", "message", "msg", "curMsgRecord", "record", "rawMsg", "data"]) {
        let nested: unknown;
        try {
            nested = raw[key];
        }
        catch {
            continue;
        }
        if (nested && typeof nested === "object") {
            const hit = extractSenderFromCandidate(nested, depth + 1);
            if (hit) {
                return hit;
            }
        }
    }
    return null;
}

function resolveSenderForMessageEl(
    el: HTMLElement,
    initialMessage: Record<string, unknown> | null,
): ExtractedSenderInfo | null {
    if (initialMessage) {
        const hit = extractSenderFromCandidate(initialMessage);
        if (hit) {
            return hit;
        }
    }

    try {
        const fromChat = chat.getMessage(el);
        const hit = extractSenderFromCandidate(fromChat);
        if (hit) {
            return hit;
        }
    }
    catch {}

    let cur: Element | null = el;
    for (let depth = 0; cur && depth < 5; depth += 1) {
        try {
            const inst = vue.getInstance(cur, { closest: false });
            let walk: typeof inst | null = inst;
            for (let i = 0; walk && i < 6; i += 1) {
                const hit = extractSenderFromCandidate(walk.props)
                    ?? extractSenderFromCandidate(walk.setupState)
                    ?? extractSenderFromCandidate(walk.proxy);
                if (hit) {
                    return hit;
                }
                walk = walk.parent;
            }
        }
        catch {}
        if (cur.classList.contains("ml-item")) {
            break;
        }
        cur = cur.parentElement;
    }

    return null;
}

function dataUrlToBlobUrl(dataUrl: string): string | null {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx <= 0) {
        return null;
    }
    const header = dataUrl.slice(0, commaIdx);
    const b64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = /^data:([^;]+);base64$/i.exec(header);
    const mime = mimeMatch?.[1] || "image/png";
    try {
        const bin = atob(b64);
        const len = bin.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i += 1) {
            bytes[i] = bin.charCodeAt(i);
        }
        return URL.createObjectURL(new Blob([bytes], { type: mime }));
    }
    catch {
        return null;
    }
}

function buildAnimSig(actionId?: string, items?: SuperQQShow2DItem[]): string {
    if (!actionId || !items || items.length === 0) {
        return "";
    }
    return `${actionId}|${items.map(i => `${i.partType}:${i.itemId}:${i.aigcId || ""}`).join(",")}`;
}

export class SuperQQShowAioAvatarReplacer {
    private active = false;
    private animateEnabled = true;
    private clickToOpenEnabled = true;
    private disposed = false;
    private styleHandle: CloverStyleHandle | null = null;
    private stopMessages: Cleanup | null = null;
    private visibilityObserver: IntersectionObserver | null = null;
    private readonly animator = new AioSpineAnimator();
    private readonly onAvatarClick?: (payload: AioAvatarClickPayload) => void;
    private bypassNativeClick = false;
    private pendingClickTimer = 0;
    private captureListenersBound = false;
    private flushTimer = 0;
    private lastPruneAt = 0;
    private packetLockedUntil = 0;

    private readonly entryCache = new Map<string, CachedRendererEntry>();
    private readonly blobUrlByUin = new Map<string, string>();
    private readonly pendingTargets = new Map<string, string>();
    private readonly inflightUins = new Set<string>();
    private readonly trackedNodes = new Map<HTMLElement, TrackedMessageNode>();
    private readonly figureToCanvas = new Map<Element, HTMLCanvasElement>();

    constructor(onAvatarClick?: (payload: AioAvatarClickPayload) => void) {
        this.onAvatarClick = onAvatarClick;
    }

    setClickToOpenEnabled(enabled: boolean): void {
        this.clickToOpenEnabled = enabled;
    }

    private dispatchNativeProfileClick(avatarSpan: HTMLElement): boolean {
        if (!avatarSpan.isConnected) {
            return false;
        }
        const inner = avatarSpan.querySelector<HTMLElement>(
            ".message-container__avatar, .avatar-native, .avatar",
        ) ?? avatarSpan;
        const rect = avatarSpan.getBoundingClientRect();
        const clientX = Math.round(rect.left + rect.width * 0.5);
        const clientY = Math.round(rect.top + Math.min(24, rect.height * 0.35));
        const screenX = Math.round(window.screenX + clientX);
        const screenY = Math.round(window.screenY + clientY);
        const baseOpts: MouseEventInit = {
            bubbles: true,
            cancelable: true,
            view: window,
            button: 0,
            detail: 1,
            clientX,
            clientY,
            screenX,
            screenY,
        };
        this.bypassNativeClick = true;
        try {
            inner.dispatchEvent(new MouseEvent("mousedown", { ...baseOpts, buttons: 1 }));
            inner.dispatchEvent(new MouseEvent("mouseup", { ...baseOpts, buttons: 0 }));
            inner.dispatchEvent(new MouseEvent("click", { ...baseOpts, buttons: 0 }));
        }
        finally {
            this.bypassNativeClick = false;
        }
        return true;
    }

    openNativeProfileForUin(uin: string): boolean {
        const avatarSpan = document.querySelector<HTMLElement>(
            `.message-container[data-sitools-sqs-aio-uin="${uin}"] .avatar-span`,
        );
        if (!avatarSpan) {
            return false;
        }
        return this.dispatchNativeProfileClick(avatarSpan);
    }

    private readonly handleWindowClickCapture = (ev: MouseEvent): void => {
        if (this.bypassNativeClick || !this.active || this.disposed) {
            return;
        }
        if (!this.clickToOpenEnabled || !this.onAvatarClick) {
            return;
        }
        if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) {
            return;
        }
        const target = ev.target;
        if (!(target instanceof Element)) {
            return;
        }
        const avatarSpan = target.closest<HTMLElement>(".avatar-span.sitools-sqs-aio-avatar");
        if (!avatarSpan) {
            return;
        }
        const msgEl = avatarSpan.closest<HTMLElement>(".message-container");
        const tracked = msgEl ? this.trackedNodes.get(msgEl) : undefined;
        const uin = tracked?.uin || msgEl?.dataset.sitoolsSqsAioUin || "";
        if (!uin) {
            return;
        }

        // 在 window 捕获阶段直接拦截 click，彻底阻止 message-native / avatar-span / message-container 弹出原生资料卡
        ev.stopImmediatePropagation();
        ev.stopPropagation();
        ev.preventDefault();

        if (ev.detail >= 2) {
            if (this.pendingClickTimer) {
                window.clearTimeout(this.pendingClickTimer);
                this.pendingClickTimer = 0;
            }
            return;
        }

        if (this.pendingClickTimer) {
            window.clearTimeout(this.pendingClickTimer);
            this.pendingClickTimer = 0;
        }

        const uid = tracked?.uid || undefined;
        const displayName = tracked?.displayName || undefined;
        const groupId = tracked?.groupId || undefined;
        const avatarRef = new WeakRef(avatarSpan);
        this.pendingClickTimer = window.setTimeout(() => {
            this.pendingClickTimer = 0;
            const liveAvatar = avatarRef.deref();
            if (!this.active || this.disposed || !liveAvatar?.isConnected) {
                return;
            }
            this.onAvatarClick?.({
                targetUin: uin,
                targetUid: uid,
                displayName,
                groupId,
                openNativeProfile: () => {
                    const span = avatarRef.deref();
                    if (!span || !this.dispatchNativeProfileClick(span)) {
                        this.openNativeProfileForUin(uin);
                    }
                },
            });
        }, SINGLE_CLICK_DELAY_MS);
    };

    private readonly handleWindowDblClickCapture = (ev: MouseEvent): void => {
        if (!this.active || this.disposed) {
            return;
        }
        const target = ev.target;
        if (!(target instanceof Element)) {
            return;
        }
        const avatarSpan = target.closest<HTMLElement>(".avatar-span.sitools-sqs-aio-avatar");
        if (!avatarSpan) {
            return;
        }
        if (this.pendingClickTimer) {
            window.clearTimeout(this.pendingClickTimer);
            this.pendingClickTimer = 0;
        }
        const msgEl = avatarSpan.closest<HTMLElement>(".message-container");
        const uin = (msgEl ? this.trackedNodes.get(msgEl)?.uin : "") || msgEl?.dataset.sitoolsSqsAioUin || "";
        if (uin) {
            this.animator.replay(uin);
        }
    };

    setAnimateEnabled(enabled: boolean): void {
        if (this.animateEnabled === enabled) {
            return;
        }
        this.animateEnabled = enabled;
        this.animator.setPaused(!enabled);
        if (!this.active || this.disposed) {
            return;
        }
        for (const [msgEl, tracked] of [...this.trackedNodes.entries()]) {
            if (!msgEl.isConnected) {
                this.cleanupTrackedAnimations(tracked);
                this.trackedNodes.delete(msgEl);
                continue;
            }
            if (!enabled) {
                this.cleanupTrackedAnimations(tracked);
                continue;
            }
            const cached = this.getFreshCache(tracked.uin);
            const avatarSpan = msgEl.querySelector<HTMLElement>(":scope > .avatar-span")
                ?? msgEl.querySelector<HTMLElement>(".avatar-span");
            if (cached?.show && cached.blobUrl && avatarSpan) {
                this.applyAvatarDom(msgEl, avatarSpan, tracked.uin, cached, tracked);
            }
        }
    }

    start(): void {
        if (this.active || this.disposed) {
            return;
        }
        this.active = true;
        this.animator.setPaused(!this.animateEnabled);

        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(AIO_AVATAR_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record", "other"],
            });
        }

        if (!this.captureListenersBound) {
            window.addEventListener("click", this.handleWindowClickCapture, true);
            window.addEventListener("dblclick", this.handleWindowDblClickCapture, true);
            this.captureListenersBound = true;
        }

        if (!this.visibilityObserver && typeof IntersectionObserver !== "undefined") {
            this.visibilityObserver = new IntersectionObserver(
                entries => {
                    if (!this.active || this.disposed) {
                        return;
                    }
                    for (const entry of entries) {
                        const canvas = this.figureToCanvas.get(entry.target);
                        if (canvas) {
                            this.animator.setCanvasVisible(canvas, entry.isIntersecting);
                        }
                    }
                },
                { rootMargin: "40px 0px", threshold: 0.01 },
            );
        }

        if (!this.stopMessages) {
            this.stopMessages = observeChatMessages({
                onEnter: ({ el, message }) => {
                    if (!this.active || this.disposed) {
                        return;
                    }
                    this.processMessageEl(el, message ?? null);
                    if (!this.trackedNodes.has(el)) {
                        return;
                    }
                    return () => {
                        this.restoreMessageEl(el);
                    };
                },
            });
        }
    }

    stop(): void {
        if (!this.active) {
            return;
        }
        this.active = false;
        if (this.flushTimer) {
            window.clearTimeout(this.flushTimer);
            this.flushTimer = 0;
        }
        if (this.pendingClickTimer) {
            window.clearTimeout(this.pendingClickTimer);
            this.pendingClickTimer = 0;
        }
        if (this.captureListenersBound) {
            window.removeEventListener("click", this.handleWindowClickCapture, true);
            window.removeEventListener("dblclick", this.handleWindowDblClickCapture, true);
            this.captureListenersBound = false;
        }
        this.pendingTargets.clear();
        this.stopMessages?.();
        this.stopMessages = null;
        this.visibilityObserver?.disconnect();
        this.visibilityObserver = null;
        this.figureToCanvas.clear();
        this.animator.clear();

        for (const msgEl of [...this.trackedNodes.keys()]) {
            this.restoreMessageEl(msgEl);
        }
        this.trackedNodes.clear();

        for (const msgEl of document.querySelectorAll<HTMLElement>(".message-container.sitools-sqs-aio-msg")) {
            this.restoreMessageEl(msgEl);
        }

        this.clearCache();
    }

    clearCache(): void {
        this.entryCache.clear();
        this.packetLockedUntil = 0;
        for (const url of this.blobUrlByUin.values()) {
            URL.revokeObjectURL(url);
        }
        this.blobUrlByUin.clear();
    }

    dispose(): void {
        this.disposed = true;
        this.stop();
        this.animator.dispose();
        this.clearCache();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private revokeBlobUrlIfUnused(uin: string): void {
        const blobUrl = this.blobUrlByUin.get(uin);
        if (!blobUrl) {
            return;
        }
        for (const [msgEl, tracked] of this.trackedNodes.entries()) {
            if (msgEl.isConnected && tracked.appliedUrl === blobUrl) {
                return;
            }
        }
        this.blobUrlByUin.delete(uin);
        URL.revokeObjectURL(blobUrl);
    }

    private getFreshCache(uin: string): CachedRendererEntry | null {
        const cached = this.entryCache.get(uin);
        if (!cached) {
            return null;
        }
        const ttl = cached.show ? POSITIVE_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS;
        if (Date.now() - cached.fetchedAt > ttl) {
            this.entryCache.delete(uin);
            this.revokeBlobUrlIfUnused(uin);
            return null;
        }
        // Touch LRU order
        this.entryCache.delete(uin);
        this.entryCache.set(uin, cached);
        if (cached.blobUrl) {
            const currentBlob = this.blobUrlByUin.get(uin);
            if (currentBlob) {
                this.blobUrlByUin.delete(uin);
                this.blobUrlByUin.set(uin, currentBlob);
            }
        }
        return cached;
    }

    private setCacheEntry(uin: string, entry: CachedRendererEntry): void {
        this.entryCache.delete(uin);
        this.entryCache.set(uin, entry);
        if (!entry.show) {
            this.revokeBlobUrlIfUnused(uin);
        }
        while (this.entryCache.size > MAX_ENTRY_CACHE_SIZE) {
            const oldest = this.entryCache.keys().next().value;
            if (!oldest) {
                break;
            }
            this.entryCache.delete(oldest);
            this.revokeBlobUrlIfUnused(oldest);
        }
    }

    private setBlobUrl(uin: string, dataUrl: string): string | null {
        const blobUrl = dataUrlToBlobUrl(dataUrl);
        if (!blobUrl) {
            return null;
        }
        const prev = this.blobUrlByUin.get(uin);
        if (prev) {
            this.blobUrlByUin.delete(uin);
            URL.revokeObjectURL(prev);
        }
        this.blobUrlByUin.set(uin, blobUrl);
        if (this.blobUrlByUin.size > MAX_BLOB_CACHE_SIZE) {
            const activeBlobUrls = new Set<string>();
            for (const [msgEl, tracked] of this.trackedNodes.entries()) {
                if (msgEl.isConnected && tracked.appliedUrl) {
                    activeBlobUrls.add(tracked.appliedUrl);
                }
            }
            for (const [candKey, candUrl] of [...this.blobUrlByUin.entries()]) {
                if (this.blobUrlByUin.size <= MAX_BLOB_CACHE_SIZE) {
                    break;
                }
                if (candKey === uin || activeBlobUrls.has(candUrl)) {
                    continue;
                }
                this.blobUrlByUin.delete(candKey);
                URL.revokeObjectURL(candUrl);
                const cached = this.entryCache.get(candKey);
                if (cached) {
                    cached.blobUrl = undefined;
                }
            }
        }
        return blobUrl;
    }

    private cleanupTrackedAnimations(tracked: TrackedMessageNode): void {
        if (tracked.figureEl) {
            this.visibilityObserver?.unobserve(tracked.figureEl);
            this.figureToCanvas.delete(tracked.figureEl);
            delete tracked.figureEl.dataset.animated;
        }
        tracked.detachAnimator?.();
        tracked.detachAnimator = null;
        if (tracked.canvasEl) {
            tracked.canvasEl.width = 0;
            tracked.canvasEl.height = 0;
            tracked.canvasEl.remove();
            tracked.canvasEl = null;
        }
        tracked.appliedAnimSig = "";
    }

    private processMessageEl(
        msgEl: HTMLElement,
        initialMessage: Record<string, unknown> | null,
    ): void {
        if (!this.active || this.disposed || !msgEl.isConnected) {
            return;
        }
        const now = Date.now();
        if (this.trackedNodes.size > 40 && now - this.lastPruneAt >= PRUNE_COOLDOWN_MS) {
            this.lastPruneAt = now;
            this.pruneDisconnectedNodes();
        }

        const avatarSpan = msgEl.querySelector<HTMLElement>(":scope > .avatar-span")
            ?? msgEl.querySelector<HTMLElement>(".avatar-span");
        if (!avatarSpan) {
            this.restoreMessageEl(msgEl);
            return;
        }

        const sender = resolveSenderForMessageEl(msgEl, initialMessage);
        if (!sender || !sender.uin) {
            this.restoreMessageEl(msgEl);
            return;
        }

        const cached = this.getFreshCache(sender.uin);
        // 明确未开启 2D QQ 秀的用户不再滞留在 trackedNodes，避免滚动时强引用全部消息行
        if (cached && !cached.show) {
            this.restoreMessageEl(msgEl);
            return;
        }

        const prev = this.trackedNodes.get(msgEl);
        if (prev && prev.uin !== sender.uin) {
            this.cleanupTrackedAnimations(prev);
            this.restoreAvatarDomOnly(msgEl);
            prev.appliedUrl = "";
            prev.figureEl = null;
        }

        const tracked: TrackedMessageNode = prev && prev.uin === sender.uin
            ? prev
            : {
                uin: sender.uin,
                uid: sender.uid,
                displayName: sender.displayName,
                groupId: sender.groupId,
                appliedUrl: "",
                appliedAnimSig: "",
                figureEl: null,
                canvasEl: null,
                detachAnimator: null,
            };
        tracked.uid = sender.uid || tracked.uid;
        tracked.displayName = sender.displayName || tracked.displayName;
        tracked.groupId = sender.groupId || tracked.groupId;
        this.trackedNodes.set(msgEl, tracked);

        if (cached && cached.show && cached.blobUrl) {
            this.applyAvatarDom(msgEl, avatarSpan, sender.uin, cached, tracked);
            return;
        }

        this.enqueueQuery(sender.uin, sender.uid);
    }

    private enqueueQuery(uin: string, uid: string): void {
        if (!this.active || this.disposed) {
            return;
        }
        if (Date.now() < this.packetLockedUntil) {
            return;
        }
        if (this.inflightUins.has(uin)) {
            return;
        }
        const prevUid = this.pendingTargets.get(uin) ?? "";
        if (!this.pendingTargets.has(uin) || (!prevUid && uid)) {
            this.pendingTargets.set(uin, uid);
        }
        if (!this.flushTimer) {
            this.flushTimer = window.setTimeout(() => {
                this.flushTimer = 0;
                void this.flushPendingBatch();
            }, BATCH_DEBOUNCE_MS);
        }
    }

    private pruneDisconnectedNodes(): void {
        for (const [el, tracked] of [...this.trackedNodes.entries()]) {
            if (!el.isConnected) {
                this.cleanupTrackedAnimations(tracked);
                this.trackedNodes.delete(el);
            }
        }
    }

    private async flushPendingBatch(): Promise<void> {
        if (!this.active || this.disposed || this.pendingTargets.size === 0) {
            return;
        }
        if (Date.now() < this.packetLockedUntil) {
            this.pendingTargets.clear();
            return;
        }

        this.pruneDisconnectedNodes();

        const batch: SuperQQShowAioAvatarTarget[] = [];
        for (const [uin, uid] of this.pendingTargets.entries()) {
            this.pendingTargets.delete(uin);
            if (this.inflightUins.has(uin)) {
                continue;
            }
            this.inflightUins.add(uin);
            batch.push(uid ? { uin, uid } : { uin });
            if (batch.length >= 60) {
                break;
            }
        }

        if (this.pendingTargets.size > 0 && !this.flushTimer) {
            this.flushTimer = window.setTimeout(() => {
                this.flushTimer = 0;
                void this.flushPendingBatch();
            }, BATCH_DEBOUNCE_MS);
        }

        if (batch.length === 0) {
            return;
        }

        try {
            const res = await siToolsApi.batchGetSuperQQShowAioAvatars({
                targets: batch,
            });
            if (this.disposed || !this.active) {
                return;
            }
            if (res.packetLocked) {
                this.packetLockedUntil = Date.now() + PACKET_LOCKED_COOLDOWN_MS;
                return;
            }
            if (!res.ok || !res.items) {
                return;
            }

            const now = Date.now();
            const updatedUins = new Set<string>();
            for (const target of batch) {
                const item = res.items[target.uin];
                if (!item) {
                    continue;
                }
                if (item.show && item.imageDataUrl) {
                    const existing = this.entryCache.get(target.uin);
                    let blobUrl = existing?.imageUrl === item.imageUrl ? existing?.blobUrl : undefined;
                    if (!blobUrl) {
                        blobUrl = this.setBlobUrl(target.uin, item.imageDataUrl) ?? undefined;
                    }
                    if (blobUrl) {
                        this.setCacheEntry(target.uin, {
                            show: true,
                            fetchedAt: now,
                            blobUrl,
                            imageUrl: item.imageUrl,
                            actionId: item.actionId,
                            items: item.items,
                        });
                        updatedUins.add(target.uin);
                        continue;
                    }
                }
                this.setCacheEntry(target.uin, {
                    show: false,
                    fetchedAt: now,
                });
                updatedUins.add(target.uin);
            }

            if (updatedUins.size > 0) {
                this.refreshTrackedNodesForUins(updatedUins);
            }
        }
        catch {}
        finally {
            for (const target of batch) {
                this.inflightUins.delete(target.uin);
            }
        }
    }

    private refreshTrackedNodesForUins(uins: Set<string>): void {
        if (!this.active || this.disposed) {
            return;
        }
        for (const [msgEl, tracked] of [...this.trackedNodes.entries()]) {
            if (!msgEl.isConnected) {
                this.cleanupTrackedAnimations(tracked);
                this.trackedNodes.delete(msgEl);
                continue;
            }
            if (!uins.has(tracked.uin)) {
                continue;
            }
            const latest = resolveSenderForMessageEl(msgEl, null);
            if (!latest || latest.uin !== tracked.uin) {
                if (latest?.uin) {
                    this.processMessageEl(msgEl, null);
                }
                else {
                    this.restoreMessageEl(msgEl);
                }
                continue;
            }
            const cached = this.getFreshCache(tracked.uin);
            const avatarSpan = msgEl.querySelector<HTMLElement>(":scope > .avatar-span")
                ?? msgEl.querySelector<HTMLElement>(".avatar-span");
            if (cached?.show && cached.blobUrl && avatarSpan) {
                this.applyAvatarDom(msgEl, avatarSpan, tracked.uin, cached, tracked);
            }
            else {
                this.restoreMessageEl(msgEl);
            }
        }
    }

    private applyAvatarDom(
        msgEl: HTMLElement,
        avatarSpan: HTMLElement,
        uin: string,
        cached: CachedRendererEntry,
        tracked: TrackedMessageNode,
    ): void {
        const blobUrl = cached.blobUrl;
        if (!blobUrl) {
            return;
        }

        const wantedAnimSig = this.animateEnabled ? buildAnimSig(cached.actionId, cached.items) : "";
        const existingFigure = avatarSpan.querySelector<HTMLElement>(":scope > .sitools-sqs-aio-figure");
        if (
            tracked.appliedUrl === blobUrl
            && tracked.appliedAnimSig === wantedAnimSig
            && existingFigure
            && msgEl.classList.contains("sitools-sqs-aio-msg")
            && avatarSpan.classList.contains("sitools-sqs-aio-avatar")
        ) {
            return;
        }

        msgEl.classList.add("sitools-sqs-aio-msg");
        msgEl.dataset.sitoolsSqsAioUin = uin;
        avatarSpan.classList.add("sitools-sqs-aio-avatar");

        let figure = existingFigure;
        let img = figure?.querySelector<HTMLImageElement>(":scope > img.sitools-sqs-aio-img") ?? null;
        if (figure && tracked.figureEl && tracked.figureEl !== figure) {
            this.cleanupTrackedAnimations(tracked);
        }
        if (!figure || !img) {
            this.cleanupTrackedAnimations(tracked);
            if (existingFigure) {
                for (const oldImg of existingFigure.querySelectorAll("img")) {
                    oldImg.removeAttribute("src");
                }
                for (const oldCanvas of existingFigure.querySelectorAll("canvas")) {
                    oldCanvas.width = 0;
                    oldCanvas.height = 0;
                }
                existingFigure.remove();
            }
            figure = document.createElement("div");
            figure.className = "sitools-sqs-aio-figure";
            figure.setAttribute("aria-hidden", "true");

            img = document.createElement("img");
            img.className = "sitools-sqs-aio-img";
            img.alt = "";
            img.decoding = "async";
            img.draggable = false;
            img.addEventListener("error", () => {
                if (
                    this.trackedNodes.get(msgEl) === tracked
                    && msgEl.dataset.sitoolsSqsAioUin === uin
                    && figure?.dataset.animated !== "1"
                ) {
                    this.cleanupTrackedAnimations(tracked);
                    this.restoreAvatarDomOnly(msgEl);
                    tracked.appliedUrl = "";
                    tracked.figureEl = null;
                }
            });

            figure.append(img);
            avatarSpan.append(figure);
        }

        if (img.src !== blobUrl) {
            img.src = blobUrl;
        }
        tracked.appliedUrl = blobUrl;
        tracked.figureEl = figure;

        // 挂载或卸载 2D Spine 实时动效层
        if (tracked.appliedAnimSig !== wantedAnimSig) {
            this.cleanupTrackedAnimations(tracked);
            tracked.figureEl = figure;

            if (wantedAnimSig && cached.actionId && cached.items && cached.items.length > 0) {
                const canvas = document.createElement("canvas");
                canvas.className = "sitools-sqs-aio-canvas";
                canvas.width = AIO_CANVAS_W;
                canvas.height = AIO_CANVAS_H;
                figure.append(canvas);

                const figureRef = figure;
                const detach = this.animator.attachCanvas(
                    canvas,
                    {
                        uin,
                        actionId: cached.actionId,
                        items: cached.items,
                    },
                    {
                        onFirstFrame: () => {
                            if (figureRef.isConnected) {
                                figureRef.dataset.animated = "1";
                            }
                        },
                        onFallback: () => {
                            delete figureRef.dataset.animated;
                        },
                    },
                );

                tracked.canvasEl = canvas;
                tracked.detachAnimator = detach;
                tracked.appliedAnimSig = wantedAnimSig;

                if (this.visibilityObserver) {
                    this.figureToCanvas.set(figureRef, canvas);
                    this.visibilityObserver.observe(figureRef);
                }
                else {
                    this.animator.setCanvasVisible(canvas, true);
                }
            }
        }

        // 单击与双击由 window 捕获期代理统一处理（避免与 message-native 同节点监听器竞争导致双弹窗）
    }

    private restoreAvatarDomOnly(msgEl: HTMLElement): void {
        msgEl.classList.remove("sitools-sqs-aio-msg");
        delete msgEl.dataset.sitoolsSqsAioUin;
        const removeFigures = (root: ParentNode): void => {
            root.querySelectorAll(".sitools-sqs-aio-figure").forEach(n => {
                for (const img of n.querySelectorAll("img")) {
                    img.removeAttribute("src");
                }
                for (const canvas of n.querySelectorAll("canvas")) {
                    canvas.width = 0;
                    canvas.height = 0;
                }
                n.remove();
            });
        };
        const avatarSpan = msgEl.querySelector<HTMLElement>(".avatar-span.sitools-sqs-aio-avatar");
        if (avatarSpan) {
            avatarSpan.classList.remove("sitools-sqs-aio-avatar");
            removeFigures(avatarSpan);
        }
        else {
            removeFigures(msgEl);
        }
    }

    private restoreMessageEl(msgEl: HTMLElement): void {
        const tracked = this.trackedNodes.get(msgEl);
        if (tracked) {
            this.cleanupTrackedAnimations(tracked);
        }
        this.restoreAvatarDomOnly(msgEl);
        this.trackedNodes.delete(msgEl);
    }
}
