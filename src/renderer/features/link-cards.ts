import type { CloverStyleHandle } from "clover:renderer";
import type { LinkCardsConfig, SiToolsConfig } from "../../shared";
import type { CollectedLinkCard, LinkPreviewCarousel } from "../link-preview";
import type { RendererFeature } from "./types";

import { dom, page } from "clover:renderer";
import { siToolsApi } from "../bridge-client";
import {
    appendCardsToMessage,
    clearCardImageBlobCache,
    collectExtractedLinks,
    createLinkPreviewCard,
    createLinkPreviewCarousel,
    extractExplicitUrls,
    getActiveLinkPreviewProviders,
    LINK_CARD_HEIGHT,
    LINK_PREVIEW_CARD_STYLES,
    LINK_PREVIEW_PROVIDERS,
    suppressNativeLinkPreviews,
} from "../link-preview";
import { resolveFullMessageRecord } from "../ui/message-target";
import {
    normalizeMessageContainer,
    observeChatMessages,
} from "../utils/message-observer";

const STYLE_ID = "clovernt-sitools-link-cards-styles";
const MAX_FORWARD_SCAN_DEPTH = 6;
const MAX_CARDS_PER_MESSAGE = 6;
const NESTED_SEGMENT_KEYS = ["segments", "elements", "children"] as const;
const EXCLUDED_TEXT_ANCESTOR_SELECTOR
    = ".link-info, [data-sitools-link-cards], [data-clover-link-cards], .reply-element, .reply-message";

interface ActiveMessageEntry {
    refresh: () => void;
    dispose: () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNativeForwardElement(value: Record<string, unknown>): boolean {
    if (value.elementType === 16) {
        return true;
    }
    if (isRecord(value.multiForwardMsgElement) && Object.keys(value.multiForwardMsgElement).length > 0) {
        return true;
    }
    const ark = isRecord(value.arkElement) ? value.arkElement : null;
    if (!ark || typeof ark.bytesData !== "string") {
        return false;
    }
    try {
        const parsed = JSON.parse(ark.bytesData);
        return isRecord(parsed) && parsed.app === "com.tencent.multimsg";
    }
    catch {
        return false;
    }
}

function hasForwardSegment(value: unknown, depth: number): boolean {
    if (depth > MAX_FORWARD_SCAN_DEPTH) {
        return false;
    }
    if (Array.isArray(value)) {
        return value.some(item => hasForwardSegment(item, depth + 1));
    }
    if (!isRecord(value)) {
        return false;
    }
    if (value.type === "forward" || isNativeForwardElement(value)) {
        return true;
    }
    return NESTED_SEGMENT_KEYS.some(key => {
        const nested = value[key];
        return (Array.isArray(nested) || isRecord(nested))
            ? hasForwardSegment(nested, depth + 1)
            : false;
    });
}

function isForwardMessage(message: unknown): boolean {
    if (!isRecord(message)) {
        return false;
    }
    if (message.type === "forward" || isNativeForwardElement(message)) {
        return true;
    }
    return (["segments", "elements"] as const).some(key => {
        const val = message[key];
        return (Array.isArray(val) || isRecord(val)) ? hasForwardSegment(val, 0) : false;
    });
}

function isForwardMessageContainer(el: HTMLElement, message: Record<string, unknown>): boolean {
    return isForwardMessage(message) || el.querySelector(".forward-msg") !== null;
}

function extractTextFromRecord(message: Record<string, unknown>): string {
    if (typeof message.rawText === "string" && message.rawText.trim()) {
        return message.rawText;
    }

    const parts: string[] = [];
    const elements = Array.isArray(message.elements) ? message.elements : [];
    for (const rawEl of elements) {
        if (!isRecord(rawEl)) {
            continue;
        }
        const textEl = isRecord(rawEl.textElement) ? rawEl.textElement : null;
        if (textEl && typeof textEl.content === "string") {
            parts.push(textEl.content);
            continue;
        }
        const mdEl = isRecord(rawEl.markdownElement) ? rawEl.markdownElement : null;
        if (mdEl && typeof mdEl.content === "string") {
            parts.push(mdEl.content);
        }
    }
    if (parts.length > 0) {
        return parts.join("");
    }

    const segments = Array.isArray(message.segments) ? message.segments : [];
    for (const seg of segments) {
        if (!isRecord(seg)) {
            continue;
        }
        if (seg.type === "text") {
            if (typeof seg.text === "string") {
                parts.push(seg.text);
            }
            else if (typeof seg.content === "string") {
                parts.push(seg.content);
            }
        }
    }
    return parts.join("");
}

function extractCleanDomText(contentEl: HTMLElement): string {
    const doc = contentEl.ownerDocument;
    const walker = doc.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT);
    const parts: string[] = [];
    let node: Node | null;
    while ((node = walker.nextNode()) !== null) {
        const parent = node.parentElement;
        if (parent?.closest(EXCLUDED_TEXT_ANCESTOR_SELECTOR)) {
            continue;
        }
        if (node.nodeValue) {
            parts.push(node.nodeValue);
        }
    }
    return parts.join("");
}

const ARK_PRIMARY_URL_KEYS = new Set([
    "qqdocurl",
    "jumpurl",
    "jump_url",
    "pcjumpurl",
    "pc_jump_url",
    "targeturl",
    "target_url",
    "shareurl",
    "share_url",
    "docurl",
    "weburl",
    "web_url",
    "h5url",
    "h5_url",
    "actionurl",
    "action_url",
    "detailurl",
    "detail_url",
]);

const ARK_SECONDARY_URL_KEYS = new Set([
    "link",
    "url",
    "href",
]);

const ARK_IGNORED_MEDIA_KEYS = new Set([
    "preview",
    "icon",
    "tagicon",
    "tag_icon",
    "appicon",
    "app_icon",
    "sourceicon",
    "source_icon",
    "musicurl",
    "music_url",
    "audiourl",
    "audio_url",
    "songurl",
    "song_url",
    "playurl",
    "play_url",
    "voiceurl",
    "voice_url",
    "pic",
    "cover",
    "coverurl",
    "cover_url",
    "avatar",
    "img",
    "imgurl",
    "img_url",
    "image",
    "imageurl",
    "image_url",
    "thumb",
    "thumbnail",
    "logo",
    "banner",
    "bg",
    "photo",
    "poster",
]);

function normalizeArkLinkUrl(raw: unknown): string {
    if (typeof raw !== "string") {
        return "";
    }
    const s = raw.trim();
    if (!s || /\s/.test(s)) {
        return "";
    }
    if (/^https?:\/\//i.test(s)) {
        return s;
    }
    if (s.startsWith("//") && s.length > 4) {
        return `https:${s}`;
    }
    if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d+)?\//i.test(s)) {
        return `https://${s}`;
    }
    return "";
}

function collectArkUrlsFromJson(
    node: unknown,
    primary: string[],
    secondary: string[],
    depth = 0,
): void {
    if (depth > 4 || !isRecord(node)) {
        return;
    }
    for (const [key, value] of Object.entries(node)) {
        const lowerKey = key.toLowerCase();
        if (ARK_IGNORED_MEDIA_KEYS.has(lowerKey)) {
            continue;
        }
        if (typeof value === "string") {
            if (ARK_PRIMARY_URL_KEYS.has(lowerKey)) {
                const url = normalizeArkLinkUrl(value);
                if (url) {
                    primary.push(url);
                }
            }
            else if (ARK_SECONDARY_URL_KEYS.has(lowerKey)) {
                const url = normalizeArkLinkUrl(value);
                if (url) {
                    secondary.push(url);
                }
            }
        }
        else if (isRecord(value)) {
            collectArkUrlsFromJson(value, primary, secondary, depth + 1);
        }
    }
}

function extractArkUrlsFromBytesData(bytesData: string): string[] {
    let parsed: unknown;
    try {
        parsed = JSON.parse(bytesData);
    }
    catch {
        return [];
    }
    if (
        !isRecord(parsed)
        || parsed.app === "com.tencent.multimsg"
        || parsed.app === "com.tencent.votepk.md"
        || parsed.bizsrc === "group.group_poll"
    ) {
        return [];
    }
    const primary: string[] = [];
    const secondary: string[] = [];
    if (isRecord(parsed.meta)) {
        collectArkUrlsFromJson(parsed.meta, primary, secondary, 0);
    }
    collectArkUrlsFromJson(parsed, primary, secondary, 3);

    const out: string[] = [];
    const seen = new Set<string>();
    for (const url of [...primary, ...secondary]) {
        if (!seen.has(url)) {
            seen.add(url);
            out.push(url);
        }
    }
    return out;
}

function extractArkDataFromRecord(message: Record<string, unknown>): {
    hasArk: boolean;
    urls: string[];
} {
    let hasArk = false;
    const urls: string[] = [];
    const seen = new Set<string>();
    const addUrl = (candidate: string): void => {
        const normalized = normalizeArkLinkUrl(candidate);
        if (normalized && !seen.has(normalized)) {
            seen.add(normalized);
            urls.push(normalized);
        }
    };

    const elements = Array.isArray(message.elements) ? message.elements : [];
    for (const rawEl of elements) {
        if (!isRecord(rawEl)) {
            continue;
        }
        const arkEl = isRecord(rawEl.arkElement) ? rawEl.arkElement : null;
        if (!arkEl) {
            continue;
        }
        hasArk = true;
        if (typeof arkEl.bytesData === "string" && arkEl.bytesData.trim()) {
            for (const url of extractArkUrlsFromBytesData(arkEl.bytesData)) {
                addUrl(url);
            }
        }
        if (isRecord(arkEl.linkInfo) && typeof arkEl.linkInfo.url === "string") {
            addUrl(arkEl.linkInfo.url);
        }
    }

    const segments = Array.isArray(message.segments) ? message.segments : [];
    for (const seg of segments) {
        if (!isRecord(seg)) {
            continue;
        }
        const t = typeof seg.type === "string" ? seg.type.toLowerCase() : "";
        if (t !== "ark" && t !== "json") {
            continue;
        }
        hasArk = true;
        const extra = isRecord(seg.extra) ? seg.extra : null;
        const rawJson = typeof seg.text === "string"
            ? seg.text
            : typeof extra?.bytesData === "string"
                ? extra.bytesData
                : typeof extra?.data === "string"
                    ? extra.data
                    : "";
        if (rawJson.trim()) {
            for (const url of extractArkUrlsFromBytesData(rawJson)) {
                addUrl(url);
            }
        }
        if (typeof seg.url === "string") {
            addUrl(seg.url);
        }
    }

    return { hasArk, urls };
}

function getMessageText(
    message: Record<string, unknown>,
    contentEl: HTMLElement,
    hasArk: boolean,
): string {
    const fromRecord = extractTextFromRecord(message);
    if (fromRecord) {
        return fromRecord;
    }
    // Ark 小程序/分享卡片本身不含正文，避免把卡片 DOM 文案当作普通文本误触发增强规则
    if (hasArk) {
        return "";
    }
    return extractCleanDomText(contentEl);
}

function serializeProviderFlags(providers: Record<string, boolean>): string {
    return Object.entries(providers)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v ? 1 : 0}`)
        .join(",");
}

/**
 * 平台无关的链接预览渲染编排器：
 * - 从 `LINK_PREVIEW_PROVIDERS` 注册表按配置筛选启用平台
 * - 统一完成消息文本抽取、卡片挂载、轮播切换与 QQ 原生 `.link-info` 预览屏蔽
 */
export class LinkCardsRendererFeature implements RendererFeature {
    readonly id = "link-cards";

    private enabled = false;
    private linkCardsConfig: LinkCardsConfig = {
        enabled: false,
        hideNativePreview: true,
        proxyAddress: "",
        providers: {},
    };
    private disposed = false;
    private styleHandle: CloverStyleHandle | null = null;
    private stopMessages: (() => void) | null = null;
    private stopProviderSubs: Array<() => void> = [];
    private startGeneration = 0;
    private readonly activeMessages = new Map<HTMLElement, ActiveMessageEntry>();
    private readonly activeContentHosts = new Map<HTMLElement, ActiveMessageEntry>();

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.linkCardsConfig = {
            enabled: config.linkCards.enabled,
            hideNativePreview: config.linkCards.hideNativePreview,
            proxyAddress: config.linkCards.proxyAddress,
            providers: { ...config.linkCards.providers },
        };
        this.syncEnabled(config.linkCards.enabled);
    }

    onConfigChange(next: SiToolsConfig): void {
        const prev = this.linkCardsConfig;
        const hideChanged = prev.hideNativePreview !== next.linkCards.hideNativePreview;
        const proxyChanged = prev.proxyAddress !== next.linkCards.proxyAddress;
        const providersChanged
            = serializeProviderFlags(prev.providers)
                !== serializeProviderFlags(next.linkCards.providers);

        this.linkCardsConfig = {
            enabled: next.linkCards.enabled,
            hideNativePreview: next.linkCards.hideNativePreview,
            proxyAddress: next.linkCards.proxyAddress,
            providers: { ...next.linkCards.providers },
        };

        const wasEnabled = this.enabled;
        this.syncEnabled(next.linkCards.enabled);
        if (wasEnabled && this.enabled && (hideChanged || proxyChanged || providersChanged)) {
            this.refreshAllActiveMessages();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.stop();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private pruneDisconnected(): void {
        for (const [el, active] of [...this.activeMessages.entries()]) {
            if (!el.isConnected) {
                active.dispose();
            }
        }
        for (const [host, active] of [...this.activeContentHosts.entries()]) {
            if (!host.isConnected) {
                active.dispose();
            }
        }
    }

    private syncEnabled(nextEnabled: boolean): void {
        if (this.disposed) {
            return;
        }
        if (this.enabled === nextEnabled) {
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

    private refreshAllActiveMessages(): void {
        this.pruneDisconnected();
        for (const active of [...this.activeMessages.values()]) {
            active.refresh();
        }
        // 对于此前未挂载卡片、因此未进入 activeMessages 的可见消息，配置变更时重新扫描一次
        for (const msgEl of document.querySelectorAll<HTMLElement>(".message-container")) {
            if (!this.activeMessages.has(msgEl)) {
                this.attachMessage(msgEl, null, null);
            }
        }
    }

    private resolveContentHost(el: HTMLElement, initial?: HTMLElement | null): HTMLElement | null {
        if (initial?.classList.contains("message-content__wrapper")) {
            return initial;
        }
        const wrapper = el.querySelector<HTMLElement>(".message-content__wrapper");
        if (wrapper) {
            return wrapper;
        }
        if (initial) {
            return initial;
        }
        const arkEl = el.querySelector<HTMLElement>(".ark-msg-content-container, .ark-view-message");
        if (arkEl?.parentElement && el.contains(arkEl.parentElement)) {
            return arkEl.parentElement;
        }
        return el.querySelector<HTMLElement>(".msg-content-container");
    }

    private attachMessage(
        rawEl: HTMLElement,
        initialContentEl: HTMLElement | null,
        initialMessage: Record<string, unknown> | null,
    ): (() => void) | undefined {
        if (!this.enabled || this.disposed) {
            return undefined;
        }
        if (this.activeMessages.size > 40) {
            this.pruneDisconnected();
        }
        const el = normalizeMessageContainer(rawEl);
        if (!el.isConnected) {
            return undefined;
        }
        const resolvedInitial = resolveFullMessageRecord(el, initialMessage, { allowContextCache: false })
            ?? (el !== rawEl
                ? resolveFullMessageRecord(rawEl, initialMessage, { allowContextCache: false })
                : null)
            ?? initialMessage;
        const contentEl = this.resolveContentHost(el, initialContentEl);
        if (!contentEl || !contentEl.isConnected || !resolvedInitial) {
            return undefined;
        }
        const windowKind = page.info().kind;
        if (
            (windowKind === "main" || windowKind === "chat")
            && isForwardMessageContainer(el, resolvedInitial)
        ) {
            return undefined;
        }

        const activeProvidersInit = getActiveLinkPreviewProviders(this.linkCardsConfig);
        if (activeProvidersInit.length === 0) {
            return undefined;
        }

        // 快速预判：普通无文本无链接无 Ark 的消息直接跳过，不创建闭包、容器或 Map 强引用
        const initialArk = extractArkDataFromRecord(resolvedInitial);
        const initialBody = getMessageText(resolvedInitial, contentEl, initialArk.hasArk);
        const initialAnchors = [...contentEl.querySelectorAll<HTMLAnchorElement>("a[href]")]
            .filter(anchor => !anchor.closest(EXCLUDED_TEXT_ANCESTOR_SELECTOR))
            .map(anchor => anchor.href);
        if (!initialBody && initialAnchors.length === 0 && initialArk.urls.length === 0) {
            this.activeMessages.get(el)?.dispose();
            return undefined;
        }

        let renderGeneration = 0;
        let removeCards: (() => void) | null = null;
        let restoreNativePreview: (() => void) | null = null;
        let carousel: LinkPreviewCarousel | null = null;
        let container: HTMLElement | null = null;
        let registered = false;
        let disposedEntry = false;
        let active: ActiveMessageEntry;

        const registerEntry = (): void => {
            if (registered || disposedEntry || this.disposed) {
                return;
            }
            registered = true;
            const prevEl = this.activeMessages.get(el);
            if (prevEl && prevEl !== active) {
                prevEl.dispose();
            }
            const prevHost = this.activeContentHosts.get(contentEl);
            if (prevHost && prevHost !== active) {
                prevHost.dispose();
            }
            this.activeMessages.set(el, active);
            this.activeContentHosts.set(contentEl, active);
        };

        const disposeEntry = (): void => {
            if (disposedEntry) {
                return;
            }
            disposedEntry = true;
            registered = false;
            if (this.activeMessages.get(el) === active) {
                this.activeMessages.delete(el);
            }
            if (this.activeContentHosts.get(contentEl) === active) {
                this.activeContentHosts.delete(contentEl);
            }
            renderGeneration += 1;
            removeCards?.();
            removeCards = null;
            restoreNativePreview?.();
            restoreNativePreview = null;
            carousel?.dispose();
            carousel = null;
            container = null;
        };

        const runRefresh = (seedRecord?: Record<string, unknown> | null): void => {
            if (disposedEntry || this.disposed || !this.enabled) {
                return;
            }
            if (!el.isConnected || !contentEl.isConnected) {
                disposeEntry();
                return;
            }
            removeCards?.();
            removeCards = null;
            restoreNativePreview?.();
            restoreNativePreview = null;
            carousel?.dispose();
            carousel = null;
            container = null;

            const activeProviders = getActiveLinkPreviewProviders(this.linkCardsConfig);
            if (activeProviders.length === 0) {
                return;
            }

            const message = seedRecord
                ?? resolveFullMessageRecord(el, null, { allowContextCache: false });
            if (!message) {
                return;
            }
            if (
                (windowKind === "main" || windowKind === "chat")
                && isForwardMessageContainer(el, message)
            ) {
                return;
            }

            const generation = ++renderGeneration;
            const arkData = extractArkDataFromRecord(message);
            const body = getMessageText(message, contentEl, arkData.hasArk);
            const anchors = [...contentEl.querySelectorAll<HTMLAnchorElement>("a[href]")]
                .filter(anchor => !anchor.closest(EXCLUDED_TEXT_ANCESTOR_SELECTOR))
                .map(anchor => anchor.href);
            const allHrefs = arkData.urls.length > 0 ? [...anchors, ...arkData.urls] : anchors;
            const explicitUrls = extractExplicitUrls(body, allHrefs);
            if (!body && allHrefs.length === 0) {
                return;
            }
            const baseScanCtx = { text: body, hrefs: allHrefs, explicitUrls };

            const isCurrent = (): boolean =>
                !disposedEntry
                && !this.disposed
                && this.enabled
                && generation === renderGeneration
                && el.isConnected
                && contentEl.isConnected;
            const isLive = (): boolean => isCurrent() && Boolean(container?.isConnected);

            const seenKeys = new Set<string>();
            let mountedCount = 0;
            let pendingAsyncTasks = 0;
            const emptyOptions = new Map<string, Record<string, unknown>>();

            const releaseIfIdleEmpty = (): void => {
                if (
                    !disposedEntry
                    && generation === renderGeneration
                    && mountedCount === 0
                    && pendingAsyncTasks === 0
                    && !removeCards
                ) {
                    disposeEntry();
                }
            };

            const mountContainer = (
                optionsMap: ReadonlyMap<string, Record<string, unknown>>,
            ): HTMLElement => {
                registerEntry();
                if (!container) {
                    container = document.createElement("div");
                    container.dataset.sitoolsLinkCards = "true";
                }
                if (this.linkCardsConfig.hideNativePreview && (body.length > 0 || anchors.length > 0)) {
                    restoreNativePreview?.();
                    restoreNativePreview = suppressNativeLinkPreviews(
                        contentEl,
                        body,
                        anchors,
                        activeProviders,
                        optionsMap,
                    );
                }
                if (!removeCards) {
                    const alignRight = el.classList.contains("message-container--self")
                        || el.querySelector(".message-container--self, .container--self") !== null;
                    container.dataset.owner = alignRight ? "self" : "other";
                    removeCards = appendCardsToMessage(contentEl, container, {
                        alignRight,
                        pageHeight: LINK_CARD_HEIGHT,
                    });
                }
                return container;
            };

            const dismissCard = (cardEl: HTMLElement): void => {
                if (!isCurrent()) {
                    return;
                }
                const remaining = carousel?.remove(cardEl) ?? 0;
                mountedCount = remaining;
                if (remaining === 0) {
                    removeCards?.();
                    removeCards = null;
                    carousel?.dispose();
                    carousel = null;
                    container = null;
                    restoreNativePreview?.();
                    restoreNativePreview = null;
                    releaseIfIdleEmpty();
                }
            };

            const appendCards = (
                cards: CollectedLinkCard[],
                optionsMap: ReadonlyMap<string, Record<string, unknown>>,
            ): void => {
                const fresh = cards.filter(card => {
                    if (seenKeys.has(card.compositeKey)) {
                        return false;
                    }
                    seenKeys.add(card.compositeKey);
                    return true;
                });
                if (fresh.length === 0 || mountedCount >= MAX_CARDS_PER_MESSAGE) {
                    return;
                }

                const immediate: CollectedLinkCard[] = [];
                const speculative: CollectedLinkCard[] = [];
                for (const card of fresh) {
                    if (card.item.silentOnFailure) {
                        speculative.push(card);
                    }
                    else {
                        immediate.push(card);
                    }
                }

                if (immediate.length > 0) {
                    const allowed = immediate.slice(0, Math.max(0, MAX_CARDS_PER_MESSAGE - mountedCount));
                    if (allowed.length > 0) {
                        const targetContainer = mountContainer(optionsMap);
                        carousel ??= createLinkPreviewCarousel(targetContainer);
                        for (const card of allowed) {
                            carousel.add(
                                createLinkPreviewCard(card.item, card.provider, isLive, {
                                    onDismiss: dismissCard,
                                }),
                            );
                            mountedCount += 1;
                        }
                    }
                }

                if (speculative.length === 0 || mountedCount >= MAX_CARDS_PER_MESSAGE) {
                    return;
                }

                // 推测性匹配（如 GitHub 裸 `owner/repo`）：先静默请求，解析成功才挂载卡片，404/失败不渲染且不抖动
                pendingAsyncTasks += 1;
                void Promise.all(
                    speculative.map(async card => {
                        try {
                            const result = await siToolsApi.previewLink({
                                providerId: card.item.providerId,
                                target: card.item.target,
                                url: card.item.url,
                                forceRefresh: false,
                            });
                            return result.status === "ok" ? { card, data: result.data } : null;
                        }
                        catch {
                            return null;
                        }
                    }),
                ).then(resolved => {
                    pendingAsyncTasks = Math.max(0, pendingAsyncTasks - 1);
                    if (!isCurrent()) {
                        return;
                    }
                    const ready = resolved.filter(
                        (entry): entry is { card: CollectedLinkCard; data: NonNullable<typeof entry>["data"] } =>
                            entry !== null,
                    );
                    if (ready.length === 0) {
                        releaseIfIdleEmpty();
                        return;
                    }
                    const allowed = ready.slice(0, Math.max(0, MAX_CARDS_PER_MESSAGE - mountedCount));
                    if (allowed.length === 0) {
                        releaseIfIdleEmpty();
                        return;
                    }
                    const targetContainer = mountContainer(optionsMap);
                    carousel ??= createLinkPreviewCarousel(targetContainer);
                    for (const { card, data } of allowed) {
                        carousel.add(
                            createLinkPreviewCard(card.item, card.provider, isLive, {
                                initialData: data,
                                onDismiss: dismissCard,
                            }),
                        );
                        mountedCount += 1;
                    }
                }).catch(() => {
                    pendingAsyncTasks = Math.max(0, pendingAsyncTasks - 1);
                    releaseIfIdleEmpty();
                });
            };

            // 第一轮：同步提取标准显式链接，零延迟渲染卡片
            const standardCards = collectExtractedLinks(
                activeProviders,
                baseScanCtx,
                emptyOptions,
                MAX_CARDS_PER_MESSAGE,
            );
            appendCards(standardCards, emptyOptions);

            // 第二轮：异步拉取需要运行时选项的平台（例如 GitHub 增强识别）
            // 仅当正文含 `/`（可匹配 github.com/ 或 owner/repo）时才查询运行时选项，避免无链接普通消息空跑异步链路
            const providersWithOptions = body.includes("/")
                ? activeProviders.filter(p => Boolean(p.getRuntimeOptions))
                : [];
            if (providersWithOptions.length === 0) {
                releaseIfIdleEmpty();
                return;
            }

            pendingAsyncTasks += 1;
            void Promise.all(
                providersWithOptions.map(async provider => {
                    try {
                        const opts = await provider.getRuntimeOptions!();
                        return [provider.id, opts] as const;
                    }
                    catch {
                        return [provider.id, {}] as const;
                    }
                }),
            ).then(entries => {
                pendingAsyncTasks = Math.max(0, pendingAsyncTasks - 1);
                if (!isCurrent()) {
                    return;
                }
                const resolvedOptions = new Map<string, Record<string, unknown>>(entries);
                const additionalCards = collectExtractedLinks(
                    providersWithOptions,
                    baseScanCtx,
                    resolvedOptions,
                    MAX_CARDS_PER_MESSAGE,
                );
                if (additionalCards.length > 0) {
                    appendCards(additionalCards, resolvedOptions);
                }
                releaseIfIdleEmpty();
            }).catch(() => {
                pendingAsyncTasks = Math.max(0, pendingAsyncTasks - 1);
                releaseIfIdleEmpty();
            });
        };

        active = {
            refresh: () => runRefresh(null),
            dispose: disposeEntry,
        };
        // 首次渲染直接传入本次已解析的 resolvedInitial，不在闭包中长期持有该 msgRecord
        runRefresh(resolvedInitial);
        return disposedEntry ? undefined : disposeEntry;
    }

    private start(): void {
        const subGen = ++this.startGeneration;
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(LINK_PREVIEW_CARD_STYLES, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record", "other"],
            });
        }

        if (this.stopProviderSubs.length === 0) {
            for (const provider of LINK_PREVIEW_PROVIDERS) {
                if (!provider.subscribeChanges) {
                    continue;
                }
                void provider.subscribeChanges(() => {
                    if (!this.disposed && this.enabled && subGen === this.startGeneration) {
                        this.refreshAllActiveMessages();
                    }
                }).then(stop => {
                    if (this.disposed || !this.enabled || subGen !== this.startGeneration) {
                        stop();
                    }
                    else {
                        this.stopProviderSubs.push(stop);
                    }
                }).catch(() => undefined);
            }
        }

        if (!this.stopMessages) {
            this.stopMessages = observeChatMessages({
                onEnter: context => {
                    if (!this.enabled || this.disposed) {
                        return;
                    }
                    return this.attachMessage(context.el, context.contentEl, context.message);
                },
                onArkNodeAdded: msgEl => {
                    if (!this.enabled || this.disposed) {
                        return;
                    }
                    const existing = this.activeMessages.get(msgEl);
                    if (existing) {
                        if (!msgEl.querySelector("[data-sitools-link-cards]")) {
                            existing.refresh();
                        }
                        return;
                    }
                    this.attachMessage(msgEl, null, null);
                },
            });
        }
    }

    private stop(): void {
        this.startGeneration += 1;
        for (const stop of this.stopProviderSubs) {
            try {
                stop();
            }
            catch {}
        }
        this.stopProviderSubs = [];
        this.stopMessages?.();
        this.stopMessages = null;
        for (const active of [...this.activeMessages.values()]) {
            active.dispose();
        }
        this.activeMessages.clear();
        this.activeContentHosts.clear();
        clearCardImageBlobCache();
    }
}
