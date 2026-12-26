import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { GroupPollDetail, SiToolsConfig, TemplateCardsConfig } from "../../shared";
import type {
    ParsedArkCardSeed,
    RichUiClickPayload,
    RichUiTemplate,
} from "../template-cards";
import type { RendererFeature } from "./types";

import { chat, dom, ui, vue } from "clover:renderer";
import { DEFAULT_CONFIG } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import {
    ALWAYS_TAKEOVER_TEMPLATE_APPS,
    buildFallbackTuwenData,
    COMMON_SHARE_TEMPLATE_APPS,
    DEFAULT_RICHUI_CARD_WIDTH,
    isNtqqDarkTheme,
    LIVE_UPDATE_APP_WHITELIST,
    NEVER_TAKEOVER_ARK_APPS,
    parseArkCardFromMessage,
    prepareTemplateRenderData,
    renderRichUiTemplate,
    RICHUI_ENGINE_STYLES,
    templateRegistry,
} from "../template-cards";
import {
    buildInitialDetailFromSeed,
    getCachedPollDetail,
    parseGroupPollArkBytes,
    subscribePollDetail,
} from "../ui/group-poll-store";
import {
    normalizeMessageContainer,
    observeChatMessages,
} from "../utils/message-observer";

const STYLE_ID = "clovernt-sitools-template-cards-styles";
const LIGHTBOX_STYLE_ID = "clovernt-sitools-template-lightbox-styles";

const NATIVE_ARK_DIRECT_SELECTOR
    = ".ark-msg-content-container, .ark-view-message, .unsupported-message";
const NATIVE_BUBBLE_FALLBACK_SELECTOR
    = ".msg-content-container, .message-content, .mix-message__container";

const ICON_REFRESH = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3M13.2 2.8V5.6H10.4"/></svg>`;

const LIGHTBOX_CSS = `
.sitools-rui-lightbox {
    position: fixed;
    inset: 0;
    z-index: 99999;
    background: rgba(0, 0, 0, 0.76);
    backdrop-filter: blur(8px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 24px;
    cursor: zoom-out;
}
.sitools-rui-lightbox img {
    max-width: min(92vw, 1280px);
    max-height: 82vh;
    border-radius: 10px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
    object-fit: contain;
    cursor: default;
}
.sitools-rui-lightbox__bar {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    cursor: default;
}
.sitools-rui-lightbox__btn {
    padding: 6px 14px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.14);
    color: #ffffff;
    font-size: 12px;
    cursor: pointer;
}
.sitools-rui-lightbox__btn:hover {
    background: rgba(255, 255, 255, 0.24);
}
`;

interface MountedTemplateEntry {
    dedupeKey: string;
    seed: ParsedArkCardSeed;
    host: HTMLElement;
    hiddenEls: HTMLElement[];
    dispose: () => void;
    rerender: () => void;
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

function extractArkSeedFromCandidate(
    source: unknown,
    depth = 0,
): ParsedArkCardSeed | null {
    if (!source || typeof source !== "object" || depth > 2) {
        return null;
    }
    const raw = unwrapVueRaw(source);
    if (!isRecord(raw)) {
        return null;
    }
    const direct = parseArkCardFromMessage(raw);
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
            const hit = extractArkSeedFromCandidate(nested, depth + 1);
            if (hit) {
                return hit;
            }
        }
    }
    return null;
}

/**
 * 严格限定在当前消息 DOM 节点及其局部 Vue 实例链上提取 Ark 卡片，
 * 绝不读取全局右键上下文，防止虚拟列表复用时串消息。
 */
function resolveArkSeedForElement(
    el: HTMLElement,
    initialMessage: Record<string, unknown> | null,
): ParsedArkCardSeed | null {
    if (initialMessage) {
        const hit = extractArkSeedFromCandidate(initialMessage);
        if (hit) {
            return hit;
        }
    }

    try {
        const fromChat = chat.getMessage(el);
        const hit = extractArkSeedFromCandidate(fromChat);
        if (hit) {
            return hit;
        }
    }
    catch {}

    const inspectNode = (node: Element | null): ParsedArkCardSeed | null => {
        if (!node) {
            return null;
        }
        try {
            const inst = vue.getInstance(node, { closest: false });
            let walk: typeof inst | null = inst;
            for (let i = 0; walk && i < 6; i += 1) {
                const hit = extractArkSeedFromCandidate(walk.props)
                    ?? extractArkSeedFromCandidate(walk.setupState)
                    ?? extractArkSeedFromCandidate(walk.proxy);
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

function isNativeArkUnsupportedOrFailed(el: HTMLElement): boolean {
    if (el.querySelector(".unsupported-message") !== null) {
        return true;
    }
    const candidates = el.querySelectorAll<HTMLElement>(
        ".ark-msg-content-container, .ark-view-message, .msg-content-container, .message-content",
    );
    for (const node of candidates) {
        const text = (node.textContent ?? "").trim();
        if (!text) {
            continue;
        }
        if (
            text.includes("暂不支持该消息类型")
            || text.includes("当前版本暂不支持")
            || text.includes("请升级")
            || text.includes("卡片加载失败")
        ) {
            return true;
        }
    }
    return false;
}

function findBubbleMountContainer(
    msgEl: HTMLElement,
    contentEl: HTMLElement | null,
): { mountParent: HTMLElement; nativeNodes: HTMLElement[]; insertBefore: Element | null } | null {
    const contentWrapper
        = msgEl.querySelector<HTMLElement>(".message-content__wrapper")
            ?? contentEl?.closest<HTMLElement>(".message-content__wrapper")
            ?? null;

    if (contentWrapper) {
        const children = [...contentWrapper.children].filter(
            (child): child is HTMLElement =>
                child instanceof HTMLElement
                && !child.classList.contains("sitools-rui-host")
                && !child.classList.contains("sitools-poll-host"),
        );

        const directArk = children.filter(c => c.matches(NATIVE_ARK_DIRECT_SELECTOR));
        const fallbackBubble = children.filter(c => c.matches(NATIVE_BUBBLE_FALLBACK_SELECTOR));
        const nativeNodes = directArk.length > 0
            ? directArk
            : fallbackBubble.length > 0
                ? fallbackBubble
                : children.filter(
                    c =>
                        !c.hasAttribute("data-sitools-link-cards")
                        && !c.classList.contains("msg-reaction")
                        && !c.classList.contains("send-status")
                        && !c.classList.contains("message-status")
                        && !c.classList.contains("reply-element"),
                );

        // 插入到 link-cards 之前，保持链接预览卡片依然在主卡片下方
        const linkCardsNode = contentWrapper.querySelector(":scope > [data-sitools-link-cards]");
        return {
            mountParent: contentWrapper,
            nativeNodes,
            insertBefore: linkCardsNode,
        };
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
            && !child.classList.contains("sitools-rui-host")
            && !child.classList.contains("sitools-poll-host")
            && !child.hasAttribute("data-sitools-link-cards"),
    );
    const linkCardsNode = fallbackTarget.querySelector(":scope > [data-sitools-link-cards]");
    return {
        mountParent: fallbackTarget,
        nativeNodes,
        insertBefore: linkCardsNode,
    };
}

function extractHttpUrlFromSchema(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    if (trimmed.startsWith("//")) {
        return `https:${trimmed}`;
    }
    const qIdx = trimmed.indexOf("?");
    if (qIdx >= 0) {
        try {
            const params = new URLSearchParams(trimmed.slice(qIdx + 1));
            for (const key of ["url", "jumpUrl", "pcJumpUrl", "target", "link"]) {
                const candidate = (params.get(key) ?? "").trim();
                if (/^https?:\/\//i.test(candidate)) {
                    return candidate;
                }
            }
        }
        catch {}
    }
    return "";
}

let activeLightboxClose: (() => void) | null = null;

function closeImageLightbox(): void {
    activeLightboxClose?.();
    activeLightboxClose = null;
}

function openImageLightbox(url: string): void {
    closeImageLightbox();
    const existing = document.querySelector(".sitools-rui-lightbox");
    existing?.remove();

    const overlay = document.createElement("div");
    overlay.className = "sitools-rui-lightbox";

    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("click", ev => ev.stopPropagation());

    const bar = document.createElement("div");
    bar.className = "sitools-rui-lightbox__bar";
    bar.addEventListener("click", ev => ev.stopPropagation());

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "sitools-rui-lightbox__btn";
    openBtn.textContent = "在浏览器打开原图";
    openBtn.addEventListener("click", () => {
        void siToolsApi.openExternalUrl(url);
    });

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sitools-rui-lightbox__btn";
    closeBtn.textContent = "关闭";

    const close = (): void => {
        window.removeEventListener("keydown", onKeyDown, true);
        img.removeAttribute("src");
        overlay.remove();
        if (activeLightboxClose === close) {
            activeLightboxClose = null;
        }
    };
    const onKeyDown = (ev: KeyboardEvent): void => {
        if (ev.key === "Escape") {
            ev.stopPropagation();
            close();
        }
    };

    activeLightboxClose = close;
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", close);
    window.addEventListener("keydown", onKeyDown, true);

    bar.append(openBtn, closeBtn);
    overlay.append(img, bar);
    document.body.append(overlay);
}

/**
 * 将 GroupPollDetail 同步合并回 vote/pk 模板数据，保证在详情弹窗内操作后聊天列表里的 RichUI 卡片立即刷新。
 */
function mergePollDetailIntoMeta(
    baseMeta: Record<string, unknown>,
    detail: GroupPollDetail,
): Record<string, unknown> {
    const next: Record<string, unknown> = {
        ...baseMeta,
        title: detail.title || baseMeta.title,
        status: detail.status,
        isVoted: detail.hasVoted,
        showResult: detail.showResult,
        poll: !detail.isEnded,
    };
    if (Array.isArray(detail.liveLabels) && detail.liveLabels.length > 0) {
        next.labels = detail.liveLabels;
    }
    const existingOpts = Array.isArray(baseMeta.options) ? baseMeta.options : [];
    next.options = detail.options.map((opt, idx) => {
        const prev = isRecord(existingOpts[idx]) ? existingOpts[idx] : {};
        return {
            ...prev,
            id: String(opt.id),
            text: opt.text,
            isChecked: opt.isChecked,
            isPositive: opt.isPositive,
            count: opt.count,
            percent: opt.percent <= 100 ? opt.percent * 100 : opt.percent,
            resultText: opt.resultText ?? `${opt.count}票 ${opt.percent}%`,
        };
    });
    return next;
}

export class TemplateCardsRendererFeature implements RendererFeature {
    readonly id = "template-cards";

    private config: TemplateCardsConfig = { ...DEFAULT_CONFIG.templateCards };
    private disposed = false;
    private styleHandle: CloverStyleHandle | null = null;
    private lightboxStyleHandle: CloverStyleHandle | null = null;
    private stopMessages: Cleanup | null = null;
    private visibilityObserver: IntersectionObserver | null = null;
    private readonly visibleCallbacks = new Map<Element, () => void>();
    private kernelTemplatesRequested = false;
    private readonly mountedByMsg = new Map<HTMLElement, MountedTemplateEntry>();
    private readonly onOpenPollDetail: (detail: GroupPollDetail) => void;

    constructor(onOpenPollDetail: (detail: GroupPollDetail) => void) {
        this.onOpenPollDetail = onOpenPollDetail;
    }

    init(config: SiToolsConfig): void {
        this.config = { ...config.templateCards };
        if (this.config.enabled) {
            this.start();
        }
    }

    onConfigChange(next: SiToolsConfig): void {
        const prev = this.config;
        const curr = { ...next.templateCards };
        this.config = curr;

        if (!curr.enabled) {
            if (prev.enabled) {
                this.stop();
            }
            return;
        }

        if (!prev.enabled) {
            this.start();
            return;
        }

        const behaviorChanged
            = prev.takeoverCommonCards !== curr.takeoverCommonCards
                || prev.fallbackUnsupportedArk !== curr.fallbackUnsupportedArk
                || prev.liveUpdate !== curr.liveUpdate;
        if (behaviorChanged) {
            // 开关切换时重建已挂载卡片以即时生效
            this.stop();
            this.start();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.config.enabled = false;
        this.stop();
        closeImageLightbox();
        document.querySelector(".sitools-rui-lightbox")?.remove();
        this.styleHandle?.();
        this.styleHandle = null;
        this.lightboxStyleHandle?.();
        this.lightboxStyleHandle = null;
        templateRegistry.clearDynamicTemplates();
    }

    private ensureVisibilityObserver(): IntersectionObserver | null {
        if (this.visibilityObserver || typeof IntersectionObserver === "undefined") {
            return this.visibilityObserver;
        }
        this.visibilityObserver = new IntersectionObserver(
            entries => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) {
                        continue;
                    }
                    const cb = this.visibleCallbacks.get(entry.target);
                    this.visibleCallbacks.delete(entry.target);
                    this.visibilityObserver?.unobserve(entry.target);
                    cb?.();
                }
            },
            { threshold: 0.05 },
        );
        return this.visibilityObserver;
    }

    private start(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(RICHUI_ENGINE_STYLES, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record", "other"],
            });
        }
        if (!this.lightboxStyleHandle) {
            this.lightboxStyleHandle = dom.injectStyle(LIGHTBOX_CSS, {
                id: LIGHTBOX_STYLE_ID,
                kinds: ["main", "chat", "guild", "record", "other"],
            });
        }

        // 后台异步尝试从 NTKernel 拉取动态下发模板（成功则热更新模板表并重渲）
        if (!this.kernelTemplatesRequested) {
            this.kernelTemplatesRequested = true;
            void siToolsApi
                .getTemplateMsgTemplates(false)
                .then(res => {
                    if (this.disposed) {
                        return;
                    }
                    if (!res?.ok || !res.templates) {
                        this.kernelTemplatesRequested = false;
                        return;
                    }
                    const loaded = templateRegistry.loadDynamicTemplates(res.templates);
                    if (loaded > 0) {
                        rendererLog.info(`TemplateCards loaded ${loaded} dynamic template(s) from kernel`);
                        for (const entry of this.mountedByMsg.values()) {
                            entry.rerender();
                        }
                    }
                })
                .catch(() => {
                    this.kernelTemplatesRequested = false;
                });
        }

        if (!this.stopMessages) {
            this.stopMessages = observeChatMessages({
                onEnter: context => {
                    if (!this.config.enabled || this.disposed) {
                        return;
                    }
                    return this.tryMountForMessage(context.el, context.contentEl, context.message);
                },
                onArkNodeAdded: msgEl => {
                    if (!this.config.enabled || this.disposed || this.mountedByMsg.has(msgEl)) {
                        return;
                    }
                    this.tryMountForMessage(msgEl, null, null);
                },
            });
        }
    }

    private stop(): void {
        closeImageLightbox();
        this.stopMessages?.();
        this.stopMessages = null;
        this.visibilityObserver?.disconnect();
        this.visibilityObserver = null;
        this.visibleCallbacks.clear();
        for (const entry of [...this.mountedByMsg.values()]) {
            entry.dispose();
        }
        this.mountedByMsg.clear();
        for (const stray of document.querySelectorAll(".sitools-rui-host")) {
            for (const img of stray.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            stray.remove();
        }
        for (const hidden of document.querySelectorAll<HTMLElement>("[data-sitools-template-hidden=\"1\"]")) {
            delete hidden.dataset.sitoolsTemplateHidden;
        }
    }

    private decideTemplateForSeed(
        seed: ParsedArkCardSeed,
        msgEl: HTMLElement,
    ): { template: RichUiTemplate; isFallback: boolean } | null {
        if (NEVER_TAKEOVER_ARK_APPS.has(seed.app)) {
            return null;
        }

        const resolved = templateRegistry.resolve(seed.app, seed.view);
        const isMdOrDynamic
            = ALWAYS_TAKEOVER_TEMPLATE_APPS.has(seed.app)
                || seed.app.endsWith(".md")
                || seed.app.startsWith("com.tencent.public.")
                || templateRegistry.hasDynamicKey(seed.app, seed.view);

        if (isMdOrDynamic) {
            if (resolved) {
                return { template: resolved.template, isFallback: false };
            }
            if (this.config.fallbackUnsupportedArk) {
                return { template: templateRegistry.getTuwenFallbackTemplate(), isFallback: true };
            }
            return null;
        }

        if (COMMON_SHARE_TEMPLATE_APPS.has(seed.app)) {
            if (this.config.takeoverCommonCards && resolved) {
                return { template: resolved.template, isFallback: false };
            }
            if (this.config.fallbackUnsupportedArk && isNativeArkUnsupportedOrFailed(msgEl)) {
                return resolved
                    ? { template: resolved.template, isFallback: false }
                    : { template: templateRegistry.getTuwenFallbackTemplate(), isFallback: true };
            }
            return null;
        }

        // 其他未知 Ark：仅在 PC NTQQ 原生显示不支持/失败时用图文模板兜底救回
        if (this.config.fallbackUnsupportedArk && isNativeArkUnsupportedOrFailed(msgEl)) {
            return { template: templateRegistry.getTuwenFallbackTemplate(), isFallback: true };
        }
        return null;
    }

    private tryMountForMessage(
        rawEl: HTMLElement,
        contentEl: HTMLElement | null,
        message: Record<string, unknown> | null,
    ): (() => void) | undefined {
        for (const [trackedEl, trackedEntry] of [...this.mountedByMsg.entries()]) {
            if (!trackedEl.isConnected || !trackedEntry.host.isConnected) {
                trackedEntry.dispose();
            }
        }
        const el = normalizeMessageContainer(rawEl);
        const seed = resolveArkSeedForElement(el, message)
            ?? (el !== rawEl ? resolveArkSeedForElement(rawEl, message) : null);
        if (!seed) {
            this.mountedByMsg.get(el)?.dispose();
            return undefined;
        }

        const decision = this.decideTemplateForSeed(seed, el);
        if (!decision) {
            this.mountedByMsg.get(el)?.dispose();
            return undefined;
        }

        const existing = this.mountedByMsg.get(el);
        if (existing && existing.dedupeKey === seed.dedupeKey && existing.host.isConnected) {
            return existing.dispose;
        }
        existing?.dispose();

        const target = findBubbleMountContainer(el, contentEl);
        if (!target) {
            return undefined;
        }
        // 清理同容器内残留的重复宿主节点
        for (const strayHost of target.mountParent.querySelectorAll(":scope > .sitools-rui-host")) {
            for (const img of strayHost.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            strayHost.remove();
        }

        const isDark = isNtqqDarkTheme();
        if (decision.isFallback) {
            const probe = buildFallbackTuwenData(seed, isDark);
            if (!probe) {
                return undefined;
            }
        }

        const hiddenEls: HTMLElement[] = [];
        for (const nativeNode of target.nativeNodes) {
            if (nativeNode.dataset.sitoolsTemplateHidden !== "1") {
                nativeNode.dataset.sitoolsTemplateHidden = "1";
                hiddenEls.push(nativeNode);
            }
        }

        const host = document.createElement("div");
        host.className = "sitools-rui-host";
        host.dataset.sitoolsTemplateApp = seed.app;
        host.dataset.sitoolsTemplateKey = seed.dedupeKey;

        const wrap = document.createElement("div");
        wrap.className = "sitools-rui-card-wrap";
        host.append(wrap);

        let liveMetaData: Record<string, unknown> = { ...seed.metaData };
        let resolvedSponsorNick = "";
        let refreshing = false;
        let disposedEntry = false;

        const supportsLiveUpdate = Boolean(
            this.config.liveUpdate
            && LIVE_UPDATE_APP_WHITELIST.has(seed.app)
            && seed.reqId,
        );
        const isVoteOrPk = seed.app === "com.tencent.votepk.md" || seed.app === "com.tencent.votepk.pk.md";

        let refreshBtn: HTMLButtonElement | null = null;
        let toolbar: HTMLDivElement | null = null;
        if (supportsLiveUpdate) {
            toolbar = document.createElement("div");
            toolbar.className = "sitools-rui-toolbar";
            refreshBtn = document.createElement("button");
            refreshBtn.type = "button";
            refreshBtn.className = "sitools-rui-tool-btn";
            refreshBtn.title = "刷新卡片最新状态";
            refreshBtn.innerHTML = ICON_REFRESH;
            refreshBtn.addEventListener("click", ev => {
                ev.stopPropagation();
                void triggerLiveRefresh(true);
            });
            toolbar.append(refreshBtn);
        }

        const cardSlot = document.createElement("div");
        wrap.append(cardSlot);
        if (toolbar) {
            wrap.append(toolbar);
        }

        const handleSchemaClick = (payload: RichUiClickPayload): void => {
            void this.handleCardClick(seed, liveMetaData, payload);
        };

        const isEntryAlive = (): boolean => {
            if (disposedEntry || this.disposed || !el.isConnected) {
                return false;
            }
            if (host.parentElement && !host.isConnected) {
                return false;
            }
            const latestSeed = resolveArkSeedForElement(el, null);
            if (latestSeed && latestSeed.dedupeKey !== seed.dedupeKey) {
                return false;
            }
            return true;
        };

        const renderCurrent = (): void => {
            if (!isEntryAlive()) {
                return;
            }
            const dark = isNtqqDarkTheme();
            const currentDecision = this.decideTemplateForSeed(seed, el) ?? decision;
            const prepared = currentDecision.isFallback
                ? buildFallbackTuwenData({ ...seed, metaData: liveMetaData }, dark)
                : prepareTemplateRenderData(liveMetaData, currentDecision.template, {
                    seed,
                    isDark: dark,
                    cardWidth: DEFAULT_RICHUI_CARD_WIDTH,
                    resolvedSponsorNick,
                });
            if (!prepared) {
                return;
            }

            const rendered = renderRichUiTemplate(currentDecision.template, prepared, {
                cardWidth: DEFAULT_RICHUI_CARD_WIDTH,
                isDark: dark,
                onSchemaClick: handleSchemaClick,
            });
            if (!rendered) {
                return;
            }
            for (const oldImg of cardSlot.querySelectorAll("img")) {
                oldImg.removeAttribute("src");
            }
            cardSlot.replaceChildren(rendered);
        };

        const triggerLiveRefresh = async (manual: boolean): Promise<void> => {
            if (!isEntryAlive() || refreshing || !supportsLiveUpdate) {
                return;
            }
            refreshing = true;
            if (toolbar)
                toolbar.dataset.busy = "1";
            if (refreshBtn)
                refreshBtn.dataset.spinning = "1";
            try {
                const res = await siToolsApi.refreshTemplateCardData({
                    appId: seed.app,
                    bizSrc: seed.bizsrc,
                    bizData: seed.reqId,
                    forceRefresh: manual,
                });
                if (!isEntryAlive()) {
                    return;
                }
                if (res.ok && res.rspBizData) {
                    try {
                        const parsed = JSON.parse(res.rspBizData) as unknown;
                        if (isRecord(parsed)) {
                            liveMetaData = { ...liveMetaData, ...parsed };
                            renderCurrent();
                            if (manual) {
                                ui.toast("卡片状态已刷新", "success");
                            }
                        }
                    }
                    catch {}
                }
                else if (manual && res.error) {
                    ui.toast(`刷新失败：${res.error}`, "error");
                }
            }
            catch {}
            finally {
                refreshing = false;
                if (toolbar)
                    delete toolbar.dataset.busy;
                if (refreshBtn)
                    delete refreshBtn.dataset.spinning;
            }
        };

        // 首次立即渲染种子数据
        renderCurrent();

        // 若是投票/PK 卡片，异步补全发起人真实群昵称
        if (isVoteOrPk && seed.groupId) {
            const sponsorUin = typeof liveMetaData.sponsorUin === "string"
                ? liveMetaData.sponsorUin.trim()
                : typeof liveMetaData.sponsorUin === "number"
                    ? String(liveMetaData.sponsorUin)
                    : "";
            if (sponsorUin && (!seed.senderNick || sponsorUin !== seed.senderUin)) {
                void siToolsApi
                    .resolveTemplateMemberNick({ groupId: seed.groupId, uin: sponsorUin })
                    .then(res => {
                        if (isEntryAlive() && res.ok && res.nick && res.nick !== resolvedSponsorNick) {
                            resolvedSponsorNick = res.nick;
                            renderCurrent();
                        }
                    })
                    .catch(() => {});
            }
        }

        // 订阅本地投票详情变更，保证在详情弹窗投票/撤销/结束投票后即时同步卡片
        let unsubPoll: (() => void) | null = null;
        if (isVoteOrPk && seed.reqId) {
            unsubPoll = subscribePollDetail(seed.reqId, detail => {
                if (!isEntryAlive()) {
                    disposeEntry();
                    return;
                }
                liveMetaData = mergePollDetailIntoMeta(liveMetaData, detail);
                renderCurrent();
            });
        }

        // 插入 DOM（保持在 link-cards 之前）
        if (target.insertBefore && target.insertBefore.parentElement === target.mountParent) {
            target.mountParent.insertBefore(host, target.insertBefore);
        }
        else {
            target.mountParent.append(host);
        }

        // 可见时懒触发动态刷新（复用单共享 IntersectionObserver，避免每卡单独分配 observer）
        if (supportsLiveUpdate) {
            const io = this.ensureVisibilityObserver();
            if (io) {
                this.visibleCallbacks.set(host, () => {
                    if (isEntryAlive()) {
                        void triggerLiveRefresh(false);
                    }
                });
                io.observe(host);
            }
            else {
                void triggerLiveRefresh(false);
            }
        }

        const disposeEntry = (): void => {
            if (disposedEntry) {
                return;
            }
            disposedEntry = true;
            if (this.mountedByMsg.get(el) === entry) {
                this.mountedByMsg.delete(el);
            }
            this.visibleCallbacks.delete(host);
            this.visibilityObserver?.unobserve(host);
            unsubPoll?.();
            unsubPoll = null;
            for (const img of host.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            host.remove();
            for (const hidden of hiddenEls) {
                delete hidden.dataset.sitoolsTemplateHidden;
            }
        };

        const entry: MountedTemplateEntry = {
            dedupeKey: seed.dedupeKey,
            seed,
            host,
            hiddenEls,
            dispose: disposeEntry,
            rerender: renderCurrent,
        };
        this.mountedByMsg.set(el, entry);
        return disposeEntry;
    }

    private async handleCardClick(
        seed: ParsedArkCardSeed,
        liveMetaData: Record<string, unknown>,
        payload: RichUiClickPayload,
    ): Promise<void> {
        const isVoteOrPk
            = seed.app === "com.tencent.votepk.md"
                || seed.app === "com.tencent.votepk.pk.md"
                || payload.schema.includes("topic_vote_submit");

        // 1. 群投票 / PK 卡片 -> 打开我们内置的投票详情与交互弹窗
        if (isVoteOrPk) {
            const syntheticArk = JSON.stringify({
                ...seed.rawJson,
                meta: {
                    [seed.view || "vote"]: liveMetaData,
                },
            });
            const pollSeed = parseGroupPollArkBytes(syntheticArk, {
                peerUid: seed.peerUid,
                senderUin: seed.senderUin,
                sendMemberName: seed.senderNick,
            });
            if (pollSeed) {
                const cached = getCachedPollDetail(pollSeed.reqKey);
                const initial = cached ?? buildInitialDetailFromSeed(pollSeed);
                this.onOpenPollDetail(initial);
                return;
            }
        }

        // 2. 图片卡片预览协议 picture_preview%<url>
        const primarySchema = (payload.pcSchema || payload.schema || "").trim();
        if (primarySchema.startsWith("picture_preview")) {
            const imgUrl = primarySchema.slice("picture_preview".length).replace(/^%/, "").trim();
            if (/^https?:\/\//i.test(imgUrl)) {
                openImageLightbox(imgUrl);
                return;
            }
        }

        // 3. 标准网页链接（优先 pcSchema -> schema -> data.qqdocurl -> 协议内嵌 url= 参数）
        const candidates = [
            payload.pcSchema,
            payload.schema,
            typeof payload.data.pcJumpUrl === "string" ? payload.data.pcJumpUrl : "",
            typeof payload.data.qqdocurl === "string" ? payload.data.qqdocurl : "",
            typeof payload.data.jumpUrl === "string" ? payload.data.jumpUrl : "",
            typeof payload.data.url === "string" ? payload.data.url : "",
        ];
        for (const cand of candidates) {
            const httpUrl = extractHttpUrlFromSchema(cand);
            if (httpUrl) {
                try {
                    await siToolsApi.openExternalUrl(httpUrl);
                }
                catch (err) {
                    rendererLog.debug(`Failed to open template card URL: ${String(err)}`);
                }
                return;
            }
        }

        ui.toast("该卡片为移动端专属协议，暂不支持在 PC 端直接跳转", "info");
    }
}
