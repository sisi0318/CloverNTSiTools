import type { Cleanup } from "clover:renderer";

import { chat, vue, webpack } from "clover:renderer";
import { resolveCurrentChatPeer } from "./current-peer";

const MESSAGE_BUBBLE_SELECTOR = [
    ".msg-content-container",
    ".message-content",
    ".mix-message__container",
    ".mix-message__inner",
    ".text-element",
    ".pic-element",
    ".image-content",
    ".market-face-element",
    ".market-face",
    "[class*=\"market-face\"]",
    ".ptt-element",
    "[class*=\"ptt-element\"]",
    ".audio-msg",
    "[class*=\"audio-msg\"]",
    ".video-element",
    ".file-element",
    ".file-message",
    "[class*=\"file-element\"]",
    ".ark-msg-content-container",
    ".ark-view-message",
    ".forward-msg",
    ".multi-forward-msg",
    ".reply-element",
    ".wallet-message",
    ".markdown-element",
    ".gray-tip-message",
    ".gray-tip-content",
    ".lottie-element",
    ".struct-msg-container",
    ".sitools-poll-card",
].join(", ");

const NON_BUBBLE_SELECTOR = [
    ".avatar-span",
    ".message-container__avatar",
    ".q-avatar",
    ".user-name",
    ".message-tips",
    ".msg-reaction",
    ".reaction-panel",
].join(", ");

const MESSAGE_ROW_SELECTOR = ".ml-item, .message-container, .message";

const CTX_TARGET_TTL_MS = 2_500;

let trackerRefs = 0;
let lastContextMenuTargetRef: WeakRef<Element> | null = null;
let lastContextMenuAt = 0;
let lastCtxMenuMsgRecord: Record<string, unknown> | null = null;
let lastCtxMenuElement: Record<string, unknown> | null = null;
let lastCtxMenuRecordAt = 0;
let ctxClearTimer = 0;
let removeTrackerListener: (() => void) | null = null;
let stopCtxMenuObserver: Cleanup | null = null;

function clearCapturedContextRefs(): void {
    if (ctxClearTimer) {
        window.clearTimeout(ctxClearTimer);
        ctxClearTimer = 0;
    }
    lastContextMenuTargetRef = null;
    lastContextMenuAt = 0;
    lastCtxMenuMsgRecord = null;
    lastCtxMenuElement = null;
    lastCtxMenuRecordAt = 0;
}

function scheduleCapturedContextClear(): void {
    if (ctxClearTimer) {
        window.clearTimeout(ctxClearTimer);
    }
    ctxClearTimer = window.setTimeout(() => {
        ctxClearTimer = 0;
        const now = Date.now();
        if (now - lastContextMenuAt >= CTX_TARGET_TTL_MS) {
            lastContextMenuTargetRef = null;
            lastContextMenuAt = 0;
        }
        if (now - lastCtxMenuRecordAt >= CTX_TARGET_TTL_MS) {
            lastCtxMenuMsgRecord = null;
            lastCtxMenuElement = null;
            lastCtxMenuRecordAt = 0;
        }
    }, CTX_TARGET_TTL_MS);
}

function derefContextMenuTarget(): Element | null {
    return lastContextMenuTargetRef?.deref() ?? null;
}

interface PassiveCtxMenuContext {
    msgRecord?: unknown;
    element?: unknown;
}

interface PassiveCtxMenuItem {
    type?: number;
    text?: string;
    when?: (ctx: PassiveCtxMenuContext) => boolean;
    __siToolsCtxObserver?: boolean;
}

function startPassiveCtxMenuObserver(): Cleanup {
    try {
        return webpack.onLoad(
            {
                where: exportsObj =>
                    "CtxMenuConfig" in exportsObj
                    && "UserCtxMenuConfig" in exportsObj
                    && Array.isArray(exportsObj.CtxMenuConfig),
            },
            mod => {
                const list = mod.exports.CtxMenuConfig;
                if (!Array.isArray(list)) {
                    return;
                }
                if (
                    list.some(
                        entry =>
                            Boolean(
                                entry
                                && typeof entry === "object"
                                && (entry as PassiveCtxMenuItem).__siToolsCtxObserver,
                            ),
                    )
                ) {
                    return;
                }

                const observerItem: PassiveCtxMenuItem = {
                    type: 1,
                    text: "",
                    __siToolsCtxObserver: true,
                    when(ctx: PassiveCtxMenuContext): boolean {
                        try {
                            const rawMsg = ctx?.msgRecord ? unwrapVueRaw(ctx.msgRecord) : null;
                            const rawEl = ctx?.element ? unwrapVueRaw(ctx.element) : null;
                            if (isRecord(rawMsg)) {
                                lastCtxMenuMsgRecord = rawMsg;
                                lastCtxMenuElement = isRecord(rawEl) ? rawEl : null;
                                lastCtxMenuRecordAt = Date.now();
                                scheduleCapturedContextClear();
                            }
                            else if (isRecord(rawEl)) {
                                lastCtxMenuMsgRecord = null;
                                lastCtxMenuElement = rawEl;
                                lastCtxMenuRecordAt = Date.now();
                                scheduleCapturedContextClear();
                            }
                        }
                        catch {}
                        return false;
                    },
                };

                list.push(observerItem);
                return () => {
                    const idx = list.indexOf(observerItem);
                    if (idx >= 0) {
                        list.splice(idx, 1);
                    }
                };
            },
        );
    }
    catch {
        return () => {};
    }
}

let observerRefs = 0;

function retainCtxMenuObserver(): () => void {
    observerRefs += 1;
    if (!stopCtxMenuObserver) {
        stopCtxMenuObserver = startPassiveCtxMenuObserver();
    }
    let released = false;
    return () => {
        if (released) {
            return;
        }
        released = true;
        observerRefs = Math.max(0, observerRefs - 1);
        if (observerRefs === 0) {
            if (stopCtxMenuObserver) {
                stopCtxMenuObserver();
                stopCtxMenuObserver = null;
            }
            lastCtxMenuMsgRecord = null;
            lastCtxMenuElement = null;
            lastCtxMenuRecordAt = 0;
            if (trackerRefs === 0) {
                clearCapturedContextRefs();
            }
        }
    };
}

/**
 * 尽早注册对 QQNT 原生 CtxMenuConfig 的只读观察钩子（与 webpack 模块加载同步），
 * 每次右键任意消息（含商城表情、语音、文件等）时捕获完整的 msgRecord。
 */
export function installMessageContextObserver(): () => void {
    return retainCtxMenuObserver();
}

/**
 * 订阅捕获阶段 contextmenu 原始命中节点，并被动记录 QQNT 原生 CtxMenuConfig 收到的完整 msgRecord。
 */
export function acquireMessageContextTargetTracker(): () => void {
    trackerRefs += 1;
    if (!removeTrackerListener) {
        const onContextMenu = (ev: MouseEvent): void => {
            lastContextMenuTargetRef = ev.target instanceof Element ? new WeakRef(ev.target) : null;
            lastContextMenuAt = Date.now();
            scheduleCapturedContextClear();
        };
        document.addEventListener("contextmenu", onContextMenu, true);
        removeTrackerListener = () => {
            document.removeEventListener("contextmenu", onContextMenu, true);
        };
    }
    const releaseObserver = retainCtxMenuObserver();

    let released = false;
    return () => {
        if (released) {
            return;
        }
        released = true;
        trackerRefs = Math.max(0, trackerRefs - 1);
        if (trackerRefs === 0) {
            if (removeTrackerListener) {
                removeTrackerListener();
                removeTrackerListener = null;
            }
            lastContextMenuTargetRef = null;
            lastContextMenuAt = 0;
            if (observerRefs <= 1) {
                clearCapturedContextRefs();
            }
        }
        releaseObserver();
    };
}

function belongsToSameMessageRow(target: Element, fallbackEl: HTMLElement): boolean {
    if (fallbackEl === target || fallbackEl.contains(target) || target.contains(fallbackEl)) {
        return true;
    }
    const rowA = target.closest(MESSAGE_ROW_SELECTOR);
    const rowB = fallbackEl.closest(MESSAGE_ROW_SELECTOR);
    return Boolean(rowA && rowB && rowA === rowB);
}

export function getRawContextTarget(fallbackEl: HTMLElement | null): Element | null {
    const lastTarget = derefContextMenuTarget();
    if (Date.now() - lastContextMenuAt < 1000 && lastTarget?.isConnected) {
        if (!fallbackEl || belongsToSameMessageRow(lastTarget, fallbackEl)) {
            return lastTarget;
        }
    }
    return fallbackEl;
}

export function isActualMessageBubbleTarget(fallbackEl: HTMLElement | null): boolean {
    const rawTarget = getRawContextTarget(fallbackEl);
    if (!rawTarget) {
        return false;
    }
    if (rawTarget.closest(NON_BUBBLE_SELECTOR)) {
        return false;
    }
    return Boolean(rawTarget.closest(MESSAGE_BUBBLE_SELECTOR));
}

function unwrapVueRaw<T>(val: T): T {
    let cur: unknown = val;
    for (let guard = 0; guard < 8 && cur && typeof cur === "object"; guard += 1) {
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

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function scoreMsgRecord(obj: Record<string, unknown>): number {
    let score = 0;
    if (Array.isArray(obj.elements) && obj.elements.length > 0) {
        score += 100;
    }
    if (obj.msgSeq !== undefined && obj.msgSeq !== "" && Number(obj.msgSeq) > 0) {
        score += 20;
    }
    if (
        (typeof obj.senderUin === "string" && obj.senderUin.trim() && obj.senderUin !== "0")
        || (typeof obj.senderUin === "number" && obj.senderUin > 0)
        || (typeof obj.senderUid === "string" && obj.senderUid.startsWith("u_"))
    ) {
        score += 15;
    }
    if (typeof obj.peerUid === "string" && obj.peerUid.trim()) {
        score += 10;
    }
    if (typeof obj.msgId === "string" && obj.msgId.trim()) {
        score += 5;
    }
    if (typeof obj.msgRandom === "string" || typeof obj.msgRandom === "number") {
        score += 3;
    }
    return score;
}

function pickBestMsgRecordFromObject(
    source: unknown,
    expectedMsgId: string,
    depth = 0,
): { rec: Record<string, unknown>; score: number } | null {
    if (!source || typeof source !== "object" || depth > 2) {
        return null;
    }
    const raw = unwrapVueRaw(source);
    if (!isRecord(raw)) {
        return null;
    }

    let best: { rec: Record<string, unknown>; score: number } | null = null;
    const consider = (cand: Record<string, unknown>): void => {
        const candId = typeof cand.msgId === "string" ? cand.msgId.trim() : "";
        if (expectedMsgId && candId && candId !== expectedMsgId) {
            return;
        }
        const s = scoreMsgRecord(cand);
        if (s > 0 && (!best || s > best.score)) {
            best = { rec: cand, score: s };
        }
    };

    if ("msgId" in raw || "elements" in raw || "msgSeq" in raw) {
        consider(raw);
    }

    for (const key of [
        "msgRecord",
        "message",
        "msg",
        "curMsgRecord",
        "record",
        "msgData",
        "rawMsg",
        "data",
    ]) {
        let nested: unknown;
        try {
            nested = raw[key];
        }
        catch {
            continue;
        }
        if (nested && typeof nested === "object") {
            const hit = pickBestMsgRecordFromObject(nested, expectedMsgId, depth + 1);
            if (hit && (!best || hit.score > best.score)) {
                best = hit;
            }
        }
    }

    return best;
}

/**
 * 商城表情/语音/文件等子组件右键时，chat.registerMenu 可能只拿到仅含 msgId/chatType 的残缺对象；
 * 沿消息行 Vue 实例树补查完整的 msgRecord（含 elements、msgSeq、senderUin/Uid、peerUid）。
 */
export function resolveFullMessageRecord(
    el: HTMLElement | null,
    initialMessage: Record<string, unknown> | null | undefined,
    options?: { allowContextCache?: boolean },
): Record<string, unknown> | null {
    const base = initialMessage && isRecord(initialMessage)
        ? unwrapVueRaw(initialMessage)
        : null;
    const expectedMsgId = base && typeof base.msgId === "string"
        ? base.msgId.trim()
        : "";
    const allowContextCache = options?.allowContextCache !== false;

    let best: { rec: Record<string, unknown>; score: number } | null = base
        ? { rec: base, score: scoreMsgRecord(base) }
        : null;

    if (best && best.score >= 145) {
        return best.rec;
    }

    const considerObject = (obj: unknown): void => {
        const hit = pickBestMsgRecordFromObject(obj, expectedMsgId);
        if (hit && (!best || hit.score > best.score)) {
            best = hit;
        }
    };

    // 1. 仅在右键上下文且同消息行匹配时复用 QQNT 原生 CtxMenuConfig 刚传入的完整 msgRecord
    const lastTarget = derefContextMenuTarget();
    const ctxTargetMatchesEl = !el
        || !lastTarget
        || (lastTarget.isConnected && belongsToSameMessageRow(lastTarget, el));
    if (allowContextCache && ctxTargetMatchesEl && Date.now() - lastCtxMenuRecordAt < 2_000 && lastCtxMenuMsgRecord) {
        const ctxHit = pickBestMsgRecordFromObject(lastCtxMenuMsgRecord, expectedMsgId);
        if (ctxHit) {
            if (!best || ctxHit.score > best.score) {
                best = ctxHit;
            }
            if (
                (!Array.isArray(ctxHit.rec.elements) || ctxHit.rec.elements.length === 0)
                && lastCtxMenuElement
            ) {
                const synth: Record<string, unknown> = {
                    ...ctxHit.rec,
                    elements: [lastCtxMenuElement],
                };
                considerObject(synth);
            }
            if (best && best.score >= 145) {
                return best.rec;
            }
        }
    }

    const inspectElementVue = (node: Element | null): void => {
        if (!node) {
            return;
        }
        try {
            const inst = vue.getInstance(node, { closest: false });
            let walk: typeof inst | null = inst;
            for (let i = 0; walk && i < 8; i += 1) {
                considerObject(walk.props);
                considerObject(walk.setupState);
                considerObject(walk.proxy);
                considerObject((walk as { data?: unknown }).data);
                if (best && best.score >= 145) {
                    return;
                }
                walk = walk.parent;
            }
        }
        catch {}
    };

    const rawTarget = allowContextCache ? getRawContextTarget(el) : el;
    let cur: Element | null = rawTarget ?? el;
    for (let depth = 0; cur && depth < 14; depth += 1) {
        inspectElementVue(cur);
        if (best && best.score >= 145) {
            break;
        }
        if (cur.classList.contains("ml-item")) {
            break;
        }
        cur = cur.parentElement;
    }

    const rowEl = (rawTarget ?? el)?.closest<HTMLElement>(MESSAGE_ROW_SELECTOR) ?? null;
    if (rowEl && (!best || best.score < 145)) {
        try {
            considerObject(chat.getMessage(rowEl));
        }
        catch {}
        inspectElementVue(rowEl);
        if (!best || best.score < 145) {
            const contentRoot
                = rowEl.querySelector<HTMLElement>(
                    ".message-content__wrapper, .msg-content-container, .message-content",
                ) ?? rowEl;
            let scanned = 0;
            for (const child of contentRoot.querySelectorAll("*")) {
                inspectElementVue(child);
                scanned += 1;
                if ((best && best.score >= 145) || scanned >= 80) {
                    break;
                }
            }
        }
    }

    if (!best) {
        return null;
    }

    // 若 peerUid 或 chatType 仍缺失，用当前聊天会话补齐
    const rec = best.rec;
    if (!rec.peerUid || !rec.chatType) {
        const peer = resolveCurrentChatPeer();
        if (peer) {
            return {
                ...rec,
                chatType: rec.chatType || peer.chatType,
                peerUid: rec.peerUid || peer.peerUid,
                guildId: rec.guildId || peer.guildId || "",
            };
        }
    }

    return rec;
}
