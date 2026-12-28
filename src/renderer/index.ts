import type { SiToolsConfig } from "../shared";
import type { RendererFeature } from "./features/types";

import { page } from "clover:renderer";
import { DEFAULT_CONFIG, PLUGIN_NAME } from "../shared";
import { disposeRendererBridge, rendererLog, siToolsApi } from "./bridge-client";
import { AiVoiceRendererFeature } from "./features/ai-voice";
import {
    ForwardAvatarRendererFeature,
    isPooledOrForwardWindow,
} from "./features/forward-avatar";
import { ForwardBuilderRendererFeature } from "./features/forward-builder";
import { GroupBadgesRendererFeature } from "./features/group-badges";
import { GroupNativeWindowsRendererFeature } from "./features/group-native-windows";
import { GroupPollRendererFeature } from "./features/group-poll";
import { GroupToolsRendererFeature } from "./features/group-tools";
import { ImageViewerRendererFeature } from "./features/image-viewer";
import { KeywordAlertRendererFeature } from "./features/keyword-alert";
import { LinkCardsRendererFeature } from "./features/link-cards";
import { MarketEmojiRendererFeature } from "./features/market-emoji";
import { MediaToolsRendererFeature } from "./features/media-tools";
import { MessageInspectorRendererFeature } from "./features/message-inspector";
import { PokeToolsRendererFeature } from "./features/poke-tools";
import { ProfileLikeRendererFeature } from "./features/profile-like";
import { QzoneRecomRendererFeature } from "./features/qzone-recom";
import { ShortVideoRendererFeature } from "./features/short-video";
import { SpecialTitleRendererFeature } from "./features/special-title";
import { SuperQQShowRendererFeature } from "./features/super-qqshow";
import { SynthIdRendererFeature } from "./features/synthid";
import { TemplateCardsRendererFeature } from "./features/template-cards";
import { ContextMenuOrganizer } from "./ui/context-menu-organizer";
import { applyDockConfig, disposeDockManager } from "./ui/dockable-dialog";
import { GroupPollDetailDialog } from "./ui/group-poll-detail-dialog";
import { installMessageContextObserver } from "./ui/message-target";
import { registerSiToolsSettingsPage } from "./ui/settings-page";
import { disposeSynthIdDialogHost } from "./ui/synthid-dialog";
import { disposeMessageDomHub } from "./utils/message-observer";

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
        return () => {
            unregisterSettings();
            disposeSynthIdDialogHost();
            disposeDockManager();
            disposeMessageDomHub();
            disposeRendererBridge();
        };
    }

    const specialTitleFeature = new SpecialTitleRendererFeature();
    const marketEmojiFeature = new MarketEmojiRendererFeature();
    const aiVoiceFeature = new AiVoiceRendererFeature();
    const profileLikeFeature = new ProfileLikeRendererFeature();
    const pokeToolsFeature = new PokeToolsRendererFeature();
    const groupBadgesFeature = new GroupBadgesRendererFeature();
    const groupToolsFeature = new GroupToolsRendererFeature();
    const groupPollDetailDialog = new GroupPollDetailDialog();
    const groupPollFeature = new GroupPollRendererFeature(detail => {
        groupPollDetailDialog.open(detail);
    });
    const templateCardsFeature = new TemplateCardsRendererFeature(detail => {
        groupPollDetailDialog.open(detail);
    });
    const messageInspectorFeature = new MessageInspectorRendererFeature();
    const imageViewerFeature = new ImageViewerRendererFeature();
    const mediaToolsFeature = new MediaToolsRendererFeature();
    const shortVideoFeature = new ShortVideoRendererFeature();
    const forwardBuilderFeature = new ForwardBuilderRendererFeature();
    const forwardAvatarFeature = new ForwardAvatarRendererFeature();
    const groupNativeWindowsFeature = new GroupNativeWindowsRendererFeature();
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
        pokeToolsFeature,
        groupBadgesFeature,
        groupToolsFeature,
        groupPollFeature,
        templateCardsFeature,
        messageInspectorFeature,
        imageViewerFeature,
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
    const contextMenuOrganizer = new ContextMenuOrganizer();

    const cleanupAll = (): void => {
        if (disposed) {
            return;
        }
        disposed = true;
        window.removeEventListener("beforeunload", cleanupAll);
        unregisterSettings();
        unsubConfig?.();
        unsubConfig = null;
        unsubOwnedGroups?.();
        unsubOwnedGroups = null;
        contextMenuOrganizer.dispose();

        if (!initialized) {
            groupPollDetailDialog.dispose();
            marketEmojiFeature.dispose();
            disposeSynthIdDialogHost();
            disposeDockManager();
            stopEarlyCtxObserver();
            disposeMessageDomHub();
            disposeRendererBridge();
            return;
        }
        for (const feature of activeFeatures.toReversed()) {
            try {
                feature.dispose();
            }
            catch {}
        }
        groupPollDetailDialog.dispose();
        disposeSynthIdDialogHost();
        disposeDockManager();
        stopEarlyCtxObserver();
        disposeMessageDomHub();
        disposeRendererBridge();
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
            activeFeatures = [
                forwardAvatarFeature,
                linkCardsFeature,
                groupPollFeature,
                groupNativeWindowsFeature,
                imageViewerFeature,
            ];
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
            contextMenuOrganizer.start({
                foldSubmenu: currentConfig.floatingUi.foldContextMenu,
                pinned: currentConfig.floatingUi.contextMenuPinned,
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
            const unsub = await siToolsApi.subscribeConfig(next => {
                if (disposed) {
                    return;
                }
                const prev = currentConfig;
                currentConfig = next;
                applyDockConfig(next.floatingUi);
                contextMenuOrganizer.updateOptions({
                    foldSubmenu: next.floatingUi.foldContextMenu,
                    pinned: next.floatingUi.contextMenuPinned,
                });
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
            if (disposed) {
                unsub();
                return;
            }
            unsubConfig = unsub;
        }
        catch (err) {
            rendererLog.warn(
                `Failed to subscribe config stream: ${String(err)}`,
            );
        }

        if (disposed) {
            return;
        }

        if (isFullChatWindow) {
            try {
                const unsub = await siToolsApi.subscribeOwnedGroups(ids => {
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
                if (disposed) {
                    unsub();
                    return;
                }
                unsubOwnedGroups = unsub;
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
