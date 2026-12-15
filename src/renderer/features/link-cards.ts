import type { CloverStyleHandle } from "clover:renderer";
import type { GitHubLinkSettings, SiToolsConfig } from "../../shared";
import type { LinkPreviewCardDescriptor, LinkPreviewCarousel } from "../ui/github-link-cards";
import type { RendererFeature } from "./types";

import { chat, dom, page } from "clover:renderer";
import { siToolsApi } from "../bridge-client";
import {
    appendCardsToMessage,
    collectLinkPreviewCards,
    createLinkPreviewCarousel,
    defaultLinkPreviewProviders,
    LINK_CARD_HEIGHT,
    LINK_PREVIEW_CARD_STYLES,
} from "../ui/github-link-cards";

const STYLE_ID = "clovernt-sitools-link-cards-styles";
const MAX_FORWARD_SCAN_DEPTH = 6;
const NESTED_SEGMENT_KEYS = ["segments", "elements", "children"] as const;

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

function getMessageText(message: Record<string, unknown>, fallback: string): string {
    return typeof message.rawText === "string" ? message.rawText : fallback;
}

export class LinkCardsRendererFeature implements RendererFeature {
    readonly id = "link-cards";

    private enabled = false;
    private disposed = false;
    private styleHandle: CloverStyleHandle | null = null;
    private stopMessages: (() => void) | null = null;
    private stopSettingsSub: (() => void) | null = null;
    private settingsCache: GitHubLinkSettings | null = null;
    private settingsCacheTime = 0;
    private readonly activeMessages = new Map<HTMLElement, ActiveMessageEntry>();

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.syncEnabled(config.linkCards.enabled);
    }

    onConfigChange(next: SiToolsConfig): void {
        this.syncEnabled(next.linkCards.enabled);
    }

    dispose(): void {
        this.disposed = true;
        this.stop();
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

    private async getSettings(): Promise<GitHubLinkSettings> {
        if (this.settingsCache && Date.now() - this.settingsCacheTime < 2_000) {
            return this.settingsCache;
        }
        this.settingsCache = await siToolsApi.getGithubLinkSettings();
        this.settingsCacheTime = Date.now();
        return this.settingsCache;
    }

    private start(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(LINK_PREVIEW_CARD_STYLES, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record", "other"],
            });
        }

        if (!this.stopSettingsSub) {
            void siToolsApi.subscribeGithubLinkSettings(latest => {
                if (this.disposed || !this.enabled) {
                    return;
                }
                this.settingsCache = latest;
                this.settingsCacheTime = Date.now();
                for (const active of this.activeMessages.values()) {
                    active.refresh();
                }
            }).then(stop => {
                if (this.disposed || !this.enabled) {
                    stop();
                }
                else {
                    this.stopSettingsSub = stop;
                }
            }).catch(() => undefined);
        }

        if (!this.stopMessages) {
            this.stopMessages = chat.onMessage(context => {
                if (!this.enabled || this.disposed || !context.contentEl || !context.message) {
                    return;
                }
                const { contentEl, message, el } = context;
                const windowKind = page.info().kind;
                if (
                    (windowKind === "main" || windowKind === "chat")
                    && isForwardMessageContainer(el, message)
                ) {
                    return;
                }

                let renderGeneration = 0;
                let removeCards: (() => void) | null = null;
                let carousel: LinkPreviewCarousel | null = null;
                let active: ActiveMessageEntry;

                const refresh = (): void => {
                    if (this.disposed || !this.enabled || !contentEl.isConnected) {
                        return;
                    }
                    removeCards?.();
                    removeCards = null;
                    carousel?.dispose();
                    carousel = null;

                    const generation = ++renderGeneration;
                    const body = getMessageText(message, contentEl.textContent ?? "");
                    const anchors = [...contentEl.querySelectorAll<HTMLAnchorElement>("a[href]")]
                        .map(anchor => anchor.href);
                    const container = document.createElement("div");
                    container.dataset.sitoolsLinkCards = "true";

                    const isCurrent = (): boolean =>
                        !this.disposed
                        && this.enabled
                        && generation === renderGeneration
                        && contentEl.isConnected;
                    const isLive = (): boolean => isCurrent() && container.isConnected;

                    const standardCards = collectLinkPreviewCards(defaultLinkPreviewProviders, {
                        text: body,
                        hrefs: anchors,
                        enhanced: false,
                    });
                    const enhancedCards = collectLinkPreviewCards(defaultLinkPreviewProviders, {
                        text: body,
                        hrefs: anchors,
                        enhanced: true,
                    });

                    const mountContainer = (): void => {
                        if (removeCards) {
                            return;
                        }
                        const alignRight = el.classList.contains("message-container--self");
                        container.dataset.owner = alignRight ? "self" : "other";
                        removeCards = appendCardsToMessage(contentEl, container, {
                            alignRight,
                            pageHeight: LINK_CARD_HEIGHT,
                        });
                    };

                    const appendCards = (cards: LinkPreviewCardDescriptor[]): void => {
                        if (cards.length === 0) {
                            return;
                        }
                        mountContainer();
                        carousel ??= createLinkPreviewCarousel(container);
                        for (const card of cards) {
                            carousel.add(card.render(isLive));
                        }
                    };

                    appendCards(standardCards);

                    void this.getSettings()
                        .then(settings => {
                            if (!isCurrent() || !settings.enhanced) {
                                return;
                            }
                            const known = new Set(standardCards.map(c => c.key));
                            const additionalCards = enhancedCards.filter(c => {
                                if (known.has(c.key)) {
                                    return false;
                                }
                                known.add(c.key);
                                return true;
                            });
                            if (additionalCards.length === 0) {
                                return;
                            }
                            appendCards(additionalCards);
                        })
                        .catch(() => undefined);
                };

                const disposeEntry = (): void => {
                    if (this.activeMessages.get(el) === active) {
                        this.activeMessages.delete(el);
                    }
                    renderGeneration += 1;
                    removeCards?.();
                    removeCards = null;
                    carousel?.dispose();
                    carousel = null;
                };

                active = { refresh, dispose: disposeEntry };
                this.activeMessages.get(el)?.dispose();
                this.activeMessages.set(el, active);
                refresh();
                return disposeEntry;
            });
        }
    }

    private stop(): void {
        this.stopSettingsSub?.();
        this.stopSettingsSub = null;
        this.stopMessages?.();
        this.stopMessages = null;
        for (const active of this.activeMessages.values()) {
            active.dispose();
        }
        this.activeMessages.clear();
        this.styleHandle?.();
        this.styleHandle = null;
        this.settingsCache = null;
        this.settingsCacheTime = 0;
    }
}
