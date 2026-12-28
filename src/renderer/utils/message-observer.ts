import { chat } from "clover:renderer";

export interface ObservedMessageContext {
    el: HTMLElement;
    contentEl: HTMLElement | null;
    message: Record<string, unknown> | null;
}

export interface ChatMessageObserverCallbacks {
    onEnter: (ctx: ObservedMessageContext) => (() => void) | void;
    /**
     * 当已进入过的 `.message-container` 内后续异步挂载了 Ark / 不支持消息节点时触发，
     * 用于替代多个重叠的 `dom.observe(".ark-msg-content-container, ...")`。
     */
    onArkNodeAdded?: (msgEl: HTMLElement) => void;
}

interface SubscriberRecord {
    callbacks: ChatMessageObserverCallbacks;
    seen: WeakMap<HTMLElement, string>;
    cleanups: Map<HTMLElement, () => void>;
}

const MESSAGE_CONTAINER_SELECTOR = ".message-container";
const CONTENT_HOST_SELECTOR = ".message-content__wrapper, .msg-content-container, .message-content";
const ARK_NODE_SELECTOR = ".ark-msg-content-container, .ark-view-message, .unsupported-message";
const RECHECK_CHILD_SELECTOR = ".user-name, .message-content__wrapper, .msg-content-container";
const PLUGIN_OWNED_SELECTOR = ".sitools-member-badges, [data-sitools-link-cards], .sitools-rui-host, .sitools-poll-host, [data-sitools-dockable], [data-sitools-overlay]";
const PRUNE_INTERVAL_MS = 15_000;
const PRUNE_COOLDOWN_MS = 500;
const PRUNE_FORCE_THRESHOLD = 400;

const subscribers = new Set<SubscriberRecord>();
let rootObserver: MutationObserver | null = null;
let pruneTimer = 0;
let pruneTrailingTimer = 0;
let flushRafId = 0;
let lastPruneAt = 0;
let pendingPrune = false;
const pendingAddedMessages = new Set<HTMLElement>();
const pendingArkMessages = new Set<HTMLElement>();
const pendingRecheckMessages = new Set<HTMLElement>();

/**
 * 统一规范化消息行节点为 `.message-container`，避免 `.ml-item` 与 `.message-container` 键不一致导致重复挂载。
 */
export function normalizeMessageContainer(rawEl: HTMLElement): HTMLElement {
    if (rawEl.classList.contains("message-container")) {
        return rawEl;
    }
    return rawEl.querySelector<HTMLElement>(MESSAGE_CONTAINER_SELECTOR)
        ?? rawEl.closest<HTMLElement>(MESSAGE_CONTAINER_SELECTOR)
        ?? rawEl;
}

function resolveContentEl(msgEl: HTMLElement): HTMLElement | null {
    return msgEl.querySelector<HTMLElement>(CONTENT_HOST_SELECTOR);
}

function safeGetMessage(msgEl: HTMLElement): Record<string, unknown> | null {
    try {
        const msg = chat.getMessage(msgEl);
        return msg && typeof msg === "object" ? (msg as Record<string, unknown>) : null;
    }
    catch {
        return null;
    }
}

function getMessageIdentity(msg: Record<string, unknown> | null): string {
    if (!msg) {
        return "";
    }
    const msgId = msg.msgId != null ? String(msg.msgId) : "";
    const peer = msg.peerUid != null ? String(msg.peerUid) : (msg.peerUin != null ? String(msg.peerUin) : "");
    const sender = msg.senderUin != null ? String(msg.senderUin) : "";
    const seq = msg.msgSeq != null ? String(msg.msgSeq) : "";
    if (!msgId && !peer && !sender && !seq) {
        return "";
    }
    return `${msgId}|${peer}|${sender}|${seq}`;
}

function isPluginOwnedNode(node: Node): boolean {
    if (!(node instanceof Element)) {
        return false;
    }
    return node.matches(PLUGIN_OWNED_SELECTOR) || node.closest(PLUGIN_OWNED_SELECTOR) !== null;
}

/**
 * 清理所有已脱离文档的消息清理回调：
 * 先跨全部订阅者收集断连节点，再统一执行清理，避免前一个清理修改 DOM 干扰后一个清理，
 * 并彻底规避底层 `dom.observe` 未检查 `!el.isConnected` 导致的游离 DOM 滞留。
 */
export function pruneDisconnectedMessages(): void {
    lastPruneAt = performance.now();
    const toDispose: Array<{ sub: SubscriberRecord; el: HTMLElement; cleanup: () => void }> = [];
    for (const sub of subscribers) {
        if (sub.cleanups.size === 0) {
            continue;
        }
        for (const [el, cleanup] of sub.cleanups) {
            if (!el.isConnected) {
                toDispose.push({ sub, el, cleanup });
            }
        }
    }
    for (const { sub, el, cleanup } of toDispose) {
        if (sub.cleanups.get(el) === cleanup) {
            sub.cleanups.delete(el);
        }
        sub.seen.delete(el);
        try {
            cleanup();
        }
        catch {}
    }
}

interface SharedMsgCtx {
    contentEl: HTMLElement | null;
    message: Record<string, unknown> | null;
    identity: string;
    messageResolved: boolean;
}

function resolveSharedMessage(msgEl: HTMLElement, sharedCtx?: SharedMsgCtx): { message: Record<string, unknown> | null; identity: string } {
    if (sharedCtx) {
        if (!sharedCtx.messageResolved) {
            sharedCtx.message = safeGetMessage(msgEl);
            sharedCtx.identity = getMessageIdentity(sharedCtx.message);
            sharedCtx.messageResolved = true;
        }
        return { message: sharedCtx.message, identity: sharedCtx.identity };
    }
    const message = safeGetMessage(msgEl);
    return { message, identity: getMessageIdentity(message) };
}

function enterForSubscriber(
    sub: SubscriberRecord,
    msgEl: HTMLElement,
    sharedCtx?: SharedMsgCtx,
): void {
    if (!msgEl.isConnected) {
        return;
    }

    const { message, identity } = resolveSharedMessage(msgEl, sharedCtx);
    const hasSeen = sub.seen.has(msgEl);
    if (hasSeen) {
        const prevIdentity = sub.seen.get(msgEl) ?? "";
        const recycled = Boolean(identity && prevIdentity !== identity);
        if (!recycled) {
            return;
        }
        // 虚拟列表就地复用同一 `.message-container` 承载新消息：先执行旧清理再重新进入
        const prevCleanup = sub.cleanups.get(msgEl);
        if (prevCleanup) {
            sub.cleanups.delete(msgEl);
            try {
                prevCleanup();
            }
            catch {}
        }
    }

    sub.seen.set(msgEl, identity);
    const contentEl = sharedCtx ? sharedCtx.contentEl : resolveContentEl(msgEl);

    try {
        const cleanup = sub.callbacks.onEnter({ el: msgEl, contentEl, message });
        if (typeof cleanup === "function") {
            if (!msgEl.isConnected) {
                sub.seen.delete(msgEl);
                try {
                    cleanup();
                }
                catch {}
            }
            else {
                sub.cleanups.set(msgEl, cleanup);
            }
        }
    }
    catch {}
}

function handleAddedElement(
    node: Element,
    hasArkWatcher: boolean,
): void {
    if (node.matches(PLUGIN_OWNED_SELECTOR)) {
        return;
    }

    let isMessageContainer = false;
    if (node instanceof HTMLElement && node.matches(MESSAGE_CONTAINER_SELECTOR)) {
        pendingAddedMessages.add(node);
        isMessageContainer = true;
    }
    if (node.childElementCount > 0 && typeof node.querySelectorAll === "function") {
        const nestedMsgs = node.querySelectorAll<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
        for (const m of nestedMsgs) {
            pendingAddedMessages.add(m);
        }
    }

    // 虚拟列表就地替换 `.user-name` / `.message-content__wrapper` 时触发身份重检
    if (!isMessageContainer && node instanceof HTMLElement && node.matches(RECHECK_CHILD_SELECTOR)) {
        const msgEl = node.closest<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
        if (msgEl && !pendingAddedMessages.has(msgEl)) {
            pendingRecheckMessages.add(msgEl);
        }
    }

    if (!hasArkWatcher) {
        return;
    }

    if (node.matches(ARK_NODE_SELECTOR)) {
        const msgEl = node.closest<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
        if (msgEl && !pendingAddedMessages.has(msgEl)) {
            pendingArkMessages.add(msgEl);
        }
    }
    else if (node.childElementCount > 0 && typeof node.querySelectorAll === "function") {
        for (const ark of node.querySelectorAll(ARK_NODE_SELECTOR)) {
            const msgEl = ark.closest<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
            if (msgEl && !pendingAddedMessages.has(msgEl)) {
                pendingArkMessages.add(msgEl);
            }
        }
    }
}

function getTotalCleanupCount(): number {
    let total = 0;
    for (const sub of subscribers) {
        total += sub.cleanups.size;
    }
    return total;
}

function flushPendingMutations(): void {
    flushRafId = 0;
    if (subscribers.size === 0) {
        pendingAddedMessages.clear();
        pendingArkMessages.clear();
        pendingRecheckMessages.clear();
        pendingPrune = false;
        return;
    }

    if (pendingPrune) {
        pendingPrune = false;
        const elapsed = performance.now() - lastPruneAt;
        if (elapsed >= PRUNE_COOLDOWN_MS || getTotalCleanupCount() > PRUNE_FORCE_THRESHOLD) {
            if (pruneTrailingTimer) {
                window.clearTimeout(pruneTrailingTimer);
                pruneTrailingTimer = 0;
            }
            pruneDisconnectedMessages();
        }
        else if (!pruneTrailingTimer) {
            const waitMs = Math.max(50, Math.ceil(PRUNE_COOLDOWN_MS - elapsed));
            pruneTrailingTimer = window.setTimeout(() => {
                pruneTrailingTimer = 0;
                if (subscribers.size > 0) {
                    pruneDisconnectedMessages();
                }
            }, waitMs);
        }
    }

    const addedBatch = pendingAddedMessages.size > 0 ? [...pendingAddedMessages] : null;
    const recheckBatch = pendingRecheckMessages.size > 0 ? [...pendingRecheckMessages] : null;
    const arkBatch = pendingArkMessages.size > 0 ? [...pendingArkMessages] : null;
    pendingAddedMessages.clear();
    pendingRecheckMessages.clear();
    pendingArkMessages.clear();

    if (addedBatch) {
        const snapshot = [...subscribers];
        for (const msgEl of addedBatch) {
            if (!msgEl.isConnected) {
                continue;
            }
            const sharedCtx: SharedMsgCtx = {
                contentEl: resolveContentEl(msgEl),
                message: null,
                identity: "",
                messageResolved: false,
            };
            for (const sub of snapshot) {
                if (subscribers.has(sub)) {
                    enterForSubscriber(sub, msgEl, sharedCtx);
                }
            }
        }
    }

    if (recheckBatch) {
        const snapshot = [...subscribers];
        for (const msgEl of recheckBatch) {
            if (!msgEl.isConnected) {
                continue;
            }
            const sharedCtx: SharedMsgCtx = {
                contentEl: resolveContentEl(msgEl),
                message: null,
                identity: "",
                messageResolved: false,
            };
            for (const sub of snapshot) {
                if (subscribers.has(sub)) {
                    enterForSubscriber(sub, msgEl, sharedCtx);
                }
            }
        }
    }

    if (arkBatch) {
        const snapshot = [...subscribers];
        for (const msgEl of arkBatch) {
            if (!msgEl.isConnected) {
                continue;
            }
            const sharedCtx: SharedMsgCtx = {
                contentEl: resolveContentEl(msgEl),
                message: null,
                identity: "",
                messageResolved: false,
            };
            for (const sub of snapshot) {
                if (!subscribers.has(sub) || !sub.callbacks.onArkNodeAdded) {
                    continue;
                }
                if (!sub.seen.has(msgEl)) {
                    enterForSubscriber(sub, msgEl, sharedCtx);
                }
                else {
                    try {
                        sub.callbacks.onArkNodeAdded(msgEl);
                    }
                    catch {}
                }
            }
        }
    }
}

function scheduleFlush(): void {
    if (flushRafId) {
        return;
    }
    flushRafId = window.requestAnimationFrame(flushPendingMutations);
}

function ensureObserverStarted(): void {
    if (rootObserver || subscribers.size === 0 || typeof MutationObserver === "undefined") {
        return;
    }
    const target = document.body ?? document.documentElement;
    if (!target) {
        return;
    }

    rootObserver = new MutationObserver(records => {
        if (subscribers.size === 0) {
            return;
        }
        let hasArkWatcher = false;
        for (const sub of subscribers) {
            if (sub.callbacks.onArkNodeAdded) {
                hasArkWatcher = true;
                break;
            }
        }

        let needSchedule = false;
        for (const rec of records) {
            if (isPluginOwnedNode(rec.target)) {
                continue;
            }
            if (rec.removedNodes.length > 0 && !pendingPrune) {
                for (const removed of rec.removedNodes) {
                    if (removed instanceof Element && !removed.matches(PLUGIN_OWNED_SELECTOR)) {
                        pendingPrune = true;
                        needSchedule = true;
                        break;
                    }
                }
            }
            for (const added of rec.addedNodes) {
                if (added instanceof Element) {
                    const prevSize = pendingAddedMessages.size + pendingArkMessages.size + pendingRecheckMessages.size;
                    handleAddedElement(added, hasArkWatcher);
                    if (pendingAddedMessages.size + pendingArkMessages.size + pendingRecheckMessages.size > prevSize) {
                        needSchedule = true;
                    }
                }
            }
        }

        if (needSchedule) {
            scheduleFlush();
        }
    });

    rootObserver.observe(target, { childList: true, subtree: true });

    if (!pruneTimer) {
        pruneTimer = window.setInterval(pruneDisconnectedMessages, PRUNE_INTERVAL_MS);
    }
}

function stopObserverIfIdle(): void {
    if (subscribers.size > 0) {
        return;
    }
    rootObserver?.disconnect();
    rootObserver = null;
    if (flushRafId) {
        window.cancelAnimationFrame(flushRafId);
        flushRafId = 0;
    }
    if (pruneTimer) {
        window.clearInterval(pruneTimer);
        pruneTimer = 0;
    }
    if (pruneTrailingTimer) {
        window.clearTimeout(pruneTrailingTimer);
        pruneTrailingTimer = 0;
    }
    pendingAddedMessages.clear();
    pendingArkMessages.clear();
    pendingRecheckMessages.clear();
    pendingPrune = false;
}

/**
 * 订阅聊天区域 `.message-container` 生命周期（共享单 MutationObserver + WeakMap + 帧合并 + 自动断连回收）。
 */
export function observeChatMessages(callbacks: ChatMessageObserverCallbacks): () => void {
    const sub: SubscriberRecord = {
        callbacks,
        seen: new WeakMap<HTMLElement, string>(),
        cleanups: new Map<HTMLElement, () => void>(),
    };
    subscribers.add(sub);
    ensureObserverStarted();

    // 立即扫描当前 DOM 中已存在的消息节点
    for (const msgEl of document.querySelectorAll<HTMLElement>(MESSAGE_CONTAINER_SELECTOR)) {
        enterForSubscriber(sub, msgEl);
    }

    let active = true;
    return () => {
        if (!active) {
            return;
        }
        active = false;
        subscribers.delete(sub);
        for (const cleanup of [...sub.cleanups.values()].toReversed()) {
            try {
                cleanup();
            }
            catch {}
        }
        sub.cleanups.clear();
        stopObserverIfIdle();
    };
}

/**
 * 在当前渲染器插件卸载时彻底销毁共享消息观察器。
 */
export function disposeMessageDomHub(): void {
    const snapshot = [...subscribers];
    subscribers.clear();
    rootObserver?.disconnect();
    rootObserver = null;
    if (flushRafId) {
        window.cancelAnimationFrame(flushRafId);
        flushRafId = 0;
    }
    if (pruneTimer) {
        window.clearInterval(pruneTimer);
        pruneTimer = 0;
    }
    if (pruneTrailingTimer) {
        window.clearTimeout(pruneTrailingTimer);
        pruneTrailingTimer = 0;
    }
    pendingAddedMessages.clear();
    pendingArkMessages.clear();
    pendingRecheckMessages.clear();
    pendingPrune = false;
    for (const sub of snapshot) {
        for (const cleanup of [...sub.cleanups.values()].toReversed()) {
            try {
                cleanup();
            }
            catch {}
        }
        sub.cleanups.clear();
    }
}
