import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { GroupPollDetail, SiToolsConfig } from "../../shared";
import type { GroupPollCardHandle } from "../ui/group-poll-card";
import type { PollArkSeed } from "../ui/group-poll-store";
import type { RendererFeature } from "./types";

import { chat, dom, vue } from "clover:renderer";
import { createGroupPollCard, GROUP_POLL_CARD_STYLES } from "../ui/group-poll-card";
import {
    clearPollDetailStore,
    parseGroupPollArkFromMessage,
} from "../ui/group-poll-store";

const STYLE_ID = "clovernt-sitools-group-poll-card-styles";

const NATIVE_BUBBLE_CHILD_SELECTOR
    = ".msg-content-container, .ark-msg-content-container, .ark-view-message, .message-content, .mix-message__container, .unsupported-message";

interface MountedPollEntry {
    reqKey: string;
    card: GroupPollCardHandle;
    host: HTMLElement;
    hiddenEls: HTMLElement[];
    stopObserveVisible: (() => void) | null;
    dispose: () => void;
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

function extractSeedFromCandidate(
    source: unknown,
    depth = 0,
): PollArkSeed | null {
    if (!source || typeof source !== "object" || depth > 2) {
        return null;
    }
    const raw = unwrapVueRaw(source);
    if (!isRecord(raw)) {
        return null;
    }
    const direct = parseGroupPollArkFromMessage(raw);
    if (direct) {
        return direct;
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
            const hit = extractSeedFromCandidate(nested, depth + 1);
            if (hit) {
                return hit;
            }
        }
    }
    return null;
}

/**
 * 严格限定在当前消息 DOM 节点 `el` 及其 Vue 组件实例上提取投票 Ark 种子，
 * 避免受右键菜单全局上下文污染，防止虚拟列表复用时串消息。
 */
function resolvePollSeedForElement(
    el: HTMLElement,
    initialMessage: Record<string, unknown> | null,
): PollArkSeed | null {
    if (initialMessage) {
        const fromInitial = extractSeedFromCandidate(initialMessage);
        if (fromInitial) {
            return fromInitial;
        }
    }

    try {
        const fromChat = chat.getMessage(el);
        const hit = extractSeedFromCandidate(fromChat);
        if (hit) {
            return hit;
        }
    }
    catch {}

    const inspectNode = (node: Element | null): PollArkSeed | null => {
        if (!node) {
            return null;
        }
        try {
            const inst = vue.getInstance(node, { closest: false });
            let walk: typeof inst | null = inst;
            for (let i = 0; walk && i < 6; i += 1) {
                const hit = extractSeedFromCandidate(walk.props)
                    ?? extractSeedFromCandidate(walk.setupState)
                    ?? extractSeedFromCandidate(walk.proxy);
                if (hit) {
                    return hit;
                }
                walk = walk.parent;
            }
        }
        catch {}
        return null;
    };

    let cur: Element | null = el;
    for (let depth = 0; cur && depth < 6; depth += 1) {
        const hit = inspectNode(cur);
        if (hit) {
            return hit;
        }
        if (cur.classList.contains("ml-item")) {
            break;
        }
        cur = cur.parentElement;
    }

    const innerTargets = el.querySelectorAll(
        ".ark-msg-content-container, .ark-view-message, .msg-content-container, .message-content",
    );
    for (const child of innerTargets) {
        const hit = inspectNode(child);
        if (hit) {
            return hit;
        }
    }
    return null;
}

function findBubbleMountContainer(
    msgEl: HTMLElement,
    contentEl: HTMLElement | null,
): { mountParent: HTMLElement; nativeNodes: HTMLElement[] } | null {
    const contentWrapper
        = msgEl.querySelector<HTMLElement>(".message-content__wrapper")
            ?? contentEl?.closest<HTMLElement>(".message-content__wrapper")
            ?? null;
    if (contentWrapper) {
        const matched = [...contentWrapper.children].filter(
            (child): child is HTMLElement =>
                child instanceof HTMLElement
                && !child.classList.contains("sitools-poll-host")
                && child.matches(NATIVE_BUBBLE_CHILD_SELECTOR),
        );
        const nativeNodes = matched.length > 0
            ? matched
            : [...contentWrapper.children].filter(
                (child): child is HTMLElement =>
                    child instanceof HTMLElement
                    && !child.classList.contains("sitools-poll-host")
                    && !child.hasAttribute("data-sitools-link-cards")
                    && !child.classList.contains("msg-reaction")
                    && !child.classList.contains("send-status")
                    && !child.classList.contains("message-status"),
            );
        return { mountParent: contentWrapper, nativeNodes };
    }

    const fallbackTarget
        = contentEl
            ?? msgEl.querySelector<HTMLElement>(".msg-content-container")
            ?? msgEl.querySelector<HTMLElement>(".message-content")
            ?? msgEl.querySelector<HTMLElement>(".ark-msg-content-container")?.parentElement
            ?? null;
    if (!fallbackTarget) {
        return null;
    }
    const nativeNodes = [...fallbackTarget.children].filter(
        (child): child is HTMLElement =>
            child instanceof HTMLElement
            && !child.classList.contains("sitools-poll-host"),
    );
    return { mountParent: fallbackTarget, nativeNodes };
}

export class GroupPollRendererFeature implements RendererFeature {
    readonly id = "group-poll";

    private enabled = false;
    private disposed = false;
    private styleHandle: CloverStyleHandle | null = null;
    private stopMessages: Cleanup | null = null;
    private stopDomObserve: Cleanup | null = null;
    private readonly mountedByMsg = new Map<HTMLElement, MountedPollEntry>();
    private readonly onOpenDetail: (detail: GroupPollDetail) => void;

    constructor(onOpenDetail: (detail: GroupPollDetail) => void) {
        this.onOpenDetail = onOpenDetail;
    }

    init(config: SiToolsConfig): void {
        // 当新版 RichUI 卡片引擎启用时，由 TemplateCardsRendererFeature 统一渲染投票/PK 卡片
        this.enabled = Boolean(
            config.groupTools.enabled
            && config.groupTools.groupPoll
            && !config.templateCards.enabled,
        );
        if (this.enabled) {
            this.start();
        }
    }

    onConfigChange(next: SiToolsConfig): void {
        const nextEnabled = Boolean(
            next.groupTools.enabled
            && next.groupTools.groupPoll
            && !next.templateCards.enabled,
        );
        if (nextEnabled === this.enabled) {
            return;
        }
        this.enabled = nextEnabled;
        if (nextEnabled) {
            this.start();
        }
        else {
            this.stop();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.enabled = false;
        this.stop();
        clearPollDetailStore();
    }

    private start(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(GROUP_POLL_CARD_STYLES, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record", "other"],
            });
        }

        if (!this.stopMessages) {
            this.stopMessages = chat.onMessage(context => {
                if (!this.enabled || this.disposed) {
                    return;
                }
                return this.tryMountForMessage(context.el, context.contentEl, context.message);
            });
        }

        if (!this.stopDomObserve) {
            this.stopDomObserve = dom.observe(
                ".ark-msg-content-container, .ark-view-message, .message-content__wrapper",
                node => {
                    if (!this.enabled || this.disposed) {
                        return;
                    }
                    const msgEl = node.closest<HTMLElement>(".message-container")
                        ?? node.closest<HTMLElement>(".message");
                    if (!msgEl || this.mountedByMsg.has(msgEl)) {
                        return;
                    }
                    return this.tryMountForMessage(msgEl, null, null);
                },
            );
        }
    }

    private stop(): void {
        this.stopMessages?.();
        this.stopMessages = null;
        this.stopDomObserve?.();
        this.stopDomObserve = null;
        for (const entry of [...this.mountedByMsg.values()]) {
            entry.dispose();
        }
        this.mountedByMsg.clear();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private tryMountForMessage(
        el: HTMLElement,
        contentEl: HTMLElement | null,
        message: Record<string, unknown> | null,
    ): (() => void) | undefined {
        const seed = resolvePollSeedForElement(el, message);
        if (!seed) {
            this.mountedByMsg.get(el)?.dispose();
            return undefined;
        }

        const existing = this.mountedByMsg.get(el);
        if (existing && existing.reqKey === seed.reqKey && existing.host.isConnected) {
            return existing.dispose;
        }
        existing?.dispose();

        const target = findBubbleMountContainer(el, contentEl);
        if (!target) {
            return undefined;
        }

        const hiddenEls: HTMLElement[] = [];
        for (const nativeNode of target.nativeNodes) {
            if (nativeNode.dataset.sitoolsPollHidden !== "1") {
                nativeNode.dataset.sitoolsPollHidden = "1";
                hiddenEls.push(nativeNode);
            }
        }

        const host = document.createElement("div");
        host.className = "sitools-poll-host";
        host.dataset.sitoolsPollHost = seed.reqKey;

        const card = createGroupPollCard({
            seed,
            onOpenDetail: this.onOpenDetail,
        });
        host.append(card.element);
        target.mountParent.append(host);

        let stopObserveVisible: (() => void) | null = null;
        if (typeof IntersectionObserver !== "undefined") {
            let triggered = false;
            const io = new IntersectionObserver(
                entries => {
                    if (triggered) {
                        return;
                    }
                    if (entries.some(entry => entry.isIntersecting)) {
                        triggered = true;
                        io.disconnect();
                        stopObserveVisible = null;
                        card.refreshLive(false);
                    }
                },
                { threshold: 0.05 },
            );
            io.observe(host);
            stopObserveVisible = () => {
                io.disconnect();
            };
        }
        else {
            card.refreshLive(false);
        }

        let disposedEntry = false;
        const disposeEntry = (): void => {
            if (disposedEntry) {
                return;
            }
            disposedEntry = true;
            if (this.mountedByMsg.get(el) === entry) {
                this.mountedByMsg.delete(el);
            }
            stopObserveVisible?.();
            stopObserveVisible = null;
            card.dispose();
            host.remove();
            for (const hidden of hiddenEls) {
                delete hidden.dataset.sitoolsPollHidden;
            }
        };

        const entry: MountedPollEntry = {
            reqKey: seed.reqKey,
            card,
            host,
            hiddenEls,
            stopObserveVisible,
            dispose: disposeEntry,
        };
        this.mountedByMsg.set(el, entry);
        return disposeEntry;
    }
}
