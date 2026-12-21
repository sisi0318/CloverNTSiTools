import type { CloverStyleHandle } from "clover:renderer";
import type { SiToolsConfig } from "../shared";
import type { RendererFeature } from "./features/types";

import { dom, page } from "clover:renderer";
import { DEFAULT_CONFIG, PLUGIN_NAME } from "../shared";
import { rendererLog, siToolsApi } from "./bridge-client";
import { AiVoiceRendererFeature } from "./features/ai-voice";
import {
    ForwardAvatarRendererFeature,
    isPooledOrForwardWindow,
} from "./features/forward-avatar";
import { ForwardBuilderRendererFeature } from "./features/forward-builder";
import { GroupPollRendererFeature } from "./features/group-poll";
import { GroupToolsRendererFeature } from "./features/group-tools";
import { KeywordAlertRendererFeature } from "./features/keyword-alert";
import { LinkCardsRendererFeature } from "./features/link-cards";
import { MarketEmojiRendererFeature } from "./features/market-emoji";
import { MediaToolsRendererFeature } from "./features/media-tools";
import { MessageInspectorRendererFeature } from "./features/message-inspector";
import { ProfileLikeRendererFeature } from "./features/profile-like";
import { QzoneRecomRendererFeature } from "./features/qzone-recom";
import { ShortVideoRendererFeature } from "./features/short-video";
import { SpecialTitleRendererFeature } from "./features/special-title";
import { SuperQQShowRendererFeature } from "./features/super-qqshow";
import { SynthIdRendererFeature } from "./features/synthid";
import { TemplateCardsRendererFeature } from "./features/template-cards";
import { applyDockConfig, disposeDockManager } from "./ui/dockable-dialog";
import { GroupPollDetailDialog } from "./ui/group-poll-detail-dialog";
import { installMessageContextObserver } from "./ui/message-target";
import { registerSiToolsSettingsPage } from "./ui/settings-page";

const SHARED_MENU_STYLE_ID = "clovernt-sitools-context-menu-styles";

const SHARED_MENU_CSS = `
.q-context-menu-item[data-clovernt-menu-item^="clovernt-sitools:"] {
    justify-content: flex-start !important;
    align-items: center !important;
    gap: 10px !important;
}

.q-context-menu-item[data-clovernt-menu-item^="clovernt-sitools:"] .q-context-menu-item__icon {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    width: 16px !important;
    height: 16px !important;
    margin: 0 !important;
    flex-shrink: 0 !important;
}

.q-context-menu-item[data-clovernt-menu-item^="clovernt-sitools:"] .q-context-menu-item__text {
    flex: 0 1 auto !important;
    margin: 0 !important;
    text-align: left !important;
}
`;

function shouldSkipChatFeatures(kind: string, url: string): boolean {
    if (kind === "setting" || kind === "login" || kind === "profile") {
        return true;
    }
    const lowerUrl = url.toLowerCase();
    return (
        lowerUrl.includes("login.html")
        || lowerUrl.includes("screenshot.html")
        || lowerUrl.includes("qqbrowser")
        || lowerUrl.includes("av-plugin")
        || lowerUrl.includes("hiddenpoolbasewin=1")
        || lowerUrl.startsWith("http://")
        || lowerUrl.startsWith("https://")
    );
}

export function initRenderer(): () => void {
    const unregisterSettings = registerSiToolsSettingsPage();
    const initialPage = page.info();

    if (shouldSkipChatFeatures(initialPage.kind, initialPage.url)) {
        rendererLog.debug(
            `${PLUGIN_NAME} skipped chat features in ${initialPage.kind} window`,
        );
        return unregisterSettings;
    }

    const specialTitleFeature = new SpecialTitleRendererFeature();
    const marketEmojiFeature = new MarketEmojiRendererFeature();
    const aiVoiceFeature = new AiVoiceRendererFeature();
    const profileLikeFeature = new ProfileLikeRendererFeature();
    const groupToolsFeature = new GroupToolsRendererFeature();
    const groupPollDetailDialog = new GroupPollDetailDialog();
    const groupPollFeature = new GroupPollRendererFeature(detail => {
        groupPollDetailDialog.open(detail);
    });
    const templateCardsFeature = new TemplateCardsRendererFeature(detail => {
        groupPollDetailDialog.open(detail);
    });
    const messageInspectorFeature = new MessageInspectorRendererFeature();
    const mediaToolsFeature = new MediaToolsRendererFeature();
    const shortVideoFeature = new ShortVideoRendererFeature();
    const forwardBuilderFeature = new ForwardBuilderRendererFeature();
    const forwardAvatarFeature = new ForwardAvatarRendererFeature();
    const keywordAlertFeature = new KeywordAlertRendererFeature();
    const qzoneRecomFeature = new QzoneRecomRendererFeature();
    const linkCardsFeature = new LinkCardsRendererFeature();
    const synthIdFeature = new SynthIdRendererFeature();
    const superQQShowFeature = new SuperQQShowRendererFeature();
    const isLikelyNonChatPool = initialPage.kind === "other" && isPooledOrForwardWindow(initialPage);
    if (!isLikelyNonChatPool) {
        marketEmojiFeature.installHooks();
    }
    const stopEarlyCtxObserver = isLikelyNonChatPool
        ? () => {}
        : installMessageContextObserver();

    const chatFeatures: RendererFeature[] = [
        specialTitleFeature,
        marketEmojiFeature,
        aiVoiceFeature,
        profileLikeFeature,
        groupToolsFeature,
        groupPollFeature,
        templateCardsFeature,
        messageInspectorFeature,
        mediaToolsFeature,
        shortVideoFeature,
        forwardBuilderFeature,
        forwardAvatarFeature,
        keywordAlertFeature,
        qzoneRecomFeature,
        superQQShowFeature,
        linkCardsFeature,
        synthIdFeature,
    ];
    let activeFeatures: RendererFeature[] = [];
    let currentConfig: SiToolsConfig = structuredClone(DEFAULT_CONFIG);
    let ownedGroups = new Set<string>();
    let initialized = false;
    let disposed = false;
    let unsubConfig: (() => void) | null = null;
    let unsubOwnedGroups: (() => void) | null = null;
    let sharedMenuStyle: CloverStyleHandle | null = null;

    const cleanupAll = (): void => {
        if (disposed) {
            return;
        }
        disposed = true;
        unregisterSettings();
        unsubConfig?.();
        unsubConfig = null;
        unsubOwnedGroups?.();
        unsubOwnedGroups = null;
        sharedMenuStyle?.();
        sharedMenuStyle = null;

        if (!initialized) {
            groupPollDetailDialog.dispose();
            marketEmojiFeature.dispose();
            stopEarlyCtxObserver();
            return;
        }
        for (const feature of activeFeatures.toReversed()) {
            try {
                feature.dispose();
            }
            catch {}
        }
        groupPollDetailDialog.dispose();
        disposeDockManager();
        stopEarlyCtxObserver();
    };

    const bootstrap = async (): Promise<void> => {
        const readyInfo = await page.whenReady();
        if (disposed) {
            return;
        }
        if (shouldSkipChatFeatures(readyInfo.kind, readyInfo.url)) {
            marketEmojiFeature.dispose();
            stopEarlyCtxObserver();
            return;
        }

        const isFullChatWindow
            = readyInfo.kind === "main"
                || readyInfo.kind === "chat"
                || readyInfo.kind === "guild"
                || readyInfo.kind === "record";
        const isForwardPoolWindow = !isFullChatWindow && isPooledOrForwardWindow(readyInfo);

        if (!isFullChatWindow && !isForwardPoolWindow) {
            marketEmojiFeature.dispose();
            stopEarlyCtxObserver();
            return;
        }

        if (isForwardPoolWindow) {
            marketEmojiFeature.dispose();
            stopEarlyCtxObserver();
            activeFeatures = [forwardAvatarFeature, linkCardsFeature, groupPollFeature];
        }
        else {
            activeFeatures = chatFeatures;
        }

        try {
            currentConfig = await siToolsApi.getConfig();
        }
        catch (err) {
            rendererLog.warn(
                `Using default config in renderer: ${String(err)}`,
            );
        }

        if (disposed) {
            return;
        }

        applyDockConfig(currentConfig.floatingUi);

        if (isFullChatWindow) {
            sharedMenuStyle = dom.injectStyle(SHARED_MENU_CSS, {
                id: SHARED_MENU_STYLE_ID,
                kinds: ["main", "chat", "guild", "record"],
            });
        }

        for (const feature of activeFeatures) {
            try {
                feature.init(currentConfig, ownedGroups);
                rendererLog.debug(`Renderer feature started: ${feature.id}`);
            }
            catch (err) {
                rendererLog.error(
                    `Renderer feature "${feature.id}" init failed: ${String(err)}`,
                );
            }
        }
        initialized = true;

        if (isFullChatWindow) {
            void siToolsApi
                .getOwnedGroups()
                .then(ids => {
                    if (disposed || !Array.isArray(ids)) {
                        return;
                    }
                    ownedGroups = new Set(ids);
                    for (const feature of activeFeatures) {
                        try {
                            feature.onOwnedGroupsChange?.(ownedGroups);
                        }
                        catch {}
                    }
                })
                .catch(err => {
                    rendererLog.debug(
                        `Initial owned groups query skipped: ${String(err)}`,
                    );
                });
        }

        try {
            unsubConfig = await siToolsApi.subscribeConfig(next => {
                if (disposed) {
                    return;
                }
                const prev = currentConfig;
                currentConfig = next;
                applyDockConfig(next.floatingUi);
                for (const feature of activeFeatures) {
                    try {
                        feature.onConfigChange(next, prev);
                    }
                    catch (err) {
                        rendererLog.error(
                            `Renderer feature "${feature.id}" onConfigChange failed: ${String(err)}`,
                        );
                    }
                }
            });
        }
        catch (err) {
            rendererLog.warn(
                `Failed to subscribe config stream: ${String(err)}`,
            );
        }

        if (isFullChatWindow) {
            try {
                unsubOwnedGroups = await siToolsApi.subscribeOwnedGroups(ids => {
                    if (disposed) {
                        return;
                    }
                    ownedGroups = new Set(ids);
                    for (const feature of activeFeatures) {
                        try {
                            feature.onOwnedGroupsChange?.(ownedGroups);
                        }
                        catch (err) {
                            rendererLog.error(
                                `Renderer feature "${feature.id}" onOwnedGroupsChange failed: ${String(err)}`,
                            );
                        }
                    }
                });
            }
            catch (err) {
                rendererLog.debug(
                    `Failed to subscribe owned-groups stream: ${String(err)}`,
                );
            }
        }
    };

    window.addEventListener("beforeunload", cleanupAll, { once: true });
    void bootstrap();

    return cleanupAll;
}
