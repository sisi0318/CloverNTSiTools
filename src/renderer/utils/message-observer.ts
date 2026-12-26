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
    seen: WeakSet<HTMLElement>;
    cleanups: Map<HTMLElement, () => void>;
}

const MESSAGE_CONTAINER_SELECTOR = ".message-container";
const CONTENT_HOST_SELECTOR = ".message-content__wrapper, .msg-content-container, .message-content";
const ARK_NODE_SELECTOR = ".ark-msg-content-container, .ark-view-message, .unsupported-message";
const PRUNE_INTERVAL_MS = 15_000;

const subscribers = new Set<SubscriberRecord>();
let rootObserver: MutationObserver | null = null;
let pruneTimer = 0;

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

/**
 * 清理所有已脱离文档的消息清理回调：
 * 先跨全部订阅者收集断连节点，再统一执行清理，避免前一个清理修改 DOM 干扰后一个清理，
 * 并彻底规避底层 `dom.observe` 未检查 `!el.isConnected` 导致的游离 DOM 滞留。
 */
export function pruneDisconnectedMessages(): void {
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

function enterForSubscriber(
    sub: SubscriberRecord,
    msgEl: HTMLElement,
    sharedCtx?: { contentEl: HTMLElement | null; message: Record<string, unknown> | null; messageResolved: boolean },
): void {
    if (!msgEl.isConnected || sub.seen.has(msgEl)) {
        return;
    }
    sub.seen.add(msgEl);

    const contentEl = sharedCtx ? sharedCtx.contentEl : resolveContentEl(msgEl);
    let message: Record<string, unknown> | null;
    if (sharedCtx) {
        if (!sharedCtx.messageResolved) {
            sharedCtx.message = safeGetMessage(msgEl);
            sharedCtx.messageResolved = true;
        }
        message = sharedCtx.message;
    }
    else {
        message = safeGetMessage(msgEl);
    }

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

function handleAddedElement(node: Element, addedMessages: Set<HTMLElement>, arkMessages: Set<HTMLElement>): void {
    if (node instanceof HTMLElement && node.matches(MESSAGE_CONTAINER_SELECTOR)) {
        addedMessages.add(node);
    }
    if (typeof node.querySelectorAll === "function") {
        const nestedMsgs = node.querySelectorAll<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
        for (const m of nestedMsgs) {
            addedMessages.add(m);
        }
    }

    let hasArkWatcher = false;
    for (const sub of subscribers) {
        if (sub.callbacks.onArkNodeAdded) {
            hasArkWatcher = true;
            break;
        }
    }
    if (!hasArkWatcher) {
        return;
    }

    if (node.matches(ARK_NODE_SELECTOR)) {
        const msgEl = node.closest<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
        if (msgEl) {
            arkMessages.add(msgEl);
        }
    }
    else if (typeof node.querySelector === "function" && node.querySelector(ARK_NODE_SELECTOR)) {
        for (const ark of node.querySelectorAll(ARK_NODE_SELECTOR)) {
            const msgEl = ark.closest<HTMLElement>(MESSAGE_CONTAINER_SELECTOR);
            if (msgEl) {
                arkMessages.add(msgEl);
            }
        }
    }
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
        let hadRemovals = false;
        const addedMessages = new Set<HTMLElement>();
        const arkMessages = new Set<HTMLElement>();

        for (const rec of records) {
            if (rec.removedNodes.length > 0) {
                hadRemovals = true;
            }
            for (const added of rec.addedNodes) {
                if (added instanceof Element) {
                    handleAddedElement(added, addedMessages, arkMessages);
                }
            }
        }

        if (hadRemovals) {
            pruneDisconnectedMessages();
        }

        if (addedMessages.size > 0) {
            const snapshot = [...subscribers];
            for (const msgEl of addedMessages) {
                if (!msgEl.isConnected) {
                    continue;
                }
                const sharedCtx = {
                    contentEl: resolveContentEl(msgEl),
                    message: null as Record<string, unknown> | null,
                    messageResolved: false,
                };
                for (const sub of snapshot) {
                    if (subscribers.has(sub)) {
                        enterForSubscriber(sub, msgEl, sharedCtx);
                    }
                }
            }
        }

        if (arkMessages.size > 0) {
            const snapshot = [...subscribers];
            for (const msgEl of arkMessages) {
                if (!msgEl.isConnected) {
                    continue;
                }
                for (const sub of snapshot) {
                    if (!subscribers.has(sub) || !sub.callbacks.onArkNodeAdded) {
                        continue;
                    }
                    if (!sub.seen.has(msgEl)) {
                        enterForSubscriber(sub, msgEl);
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
    if (pruneTimer) {
        window.clearInterval(pruneTimer);
        pruneTimer = 0;
    }
}

/**
 * 订阅聊天区域 `.message-container` 生命周期（共享单 MutationObserver + WeakSet + 自动断连回收）。
 */
export function observeChatMessages(callbacks: ChatMessageObserverCallbacks): () => void {
    const sub: SubscriberRecord = {
        callbacks,
        seen: new WeakSet<HTMLElement>(),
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
    if (pruneTimer) {
        window.clearInterval(pruneTimer);
        pruneTimer = 0;
    }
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
