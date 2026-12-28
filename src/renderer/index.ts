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

    const isLikelyNonChatPool = initialPage.kind === "other" && isPooledOrForwardWindow(initialPage);
    let marketEmojiFeature: MarketEmojiRendererFeature | null = isLikelyNonChatPool
        ? null
        : new MarketEmojiRendererFeature();
    marketEmojiFeature?.installHooks();
    const stopEarlyCtxObserver = isLikelyNonChatPool
        ? () => {}
        : installMessageContextObserver();

    let groupPollDetailDialog: GroupPollDetailDialog | null = null;
    let contextMenuOrganizer: ContextMenuOrganizer | null = null;
    let activeFeatures: RendererFeature[] = [];
    let currentConfig: SiToolsConfig = structuredClone(DEFAULT_CONFIG);
    let ownedGroups = new Set<string>();
    let initialized = false;
    let disposed = false;
    let unsubConfig: (() => void) | null = null;
    let unsubOwnedGroups: (() => void) | null = null;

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
        contextMenuOrganizer?.dispose();
        contextMenuOrganizer = null;

        if (!initialized) {
            groupPollDetailDialog?.dispose();
            groupPollDetailDialog = null;
            marketEmojiFeature?.dispose();
            marketEmojiFeature = null;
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
        activeFeatures = [];
        groupPollDetailDialog?.dispose();
        groupPollDetailDialog = null;
        marketEmojiFeature = null;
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
            window.removeEventListener("beforeunload", cleanupAll);
            marketEmojiFeature?.dispose();
            marketEmojiFeature = null;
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
            window.removeEventListener("beforeunload", cleanupAll);
            marketEmojiFeature?.dispose();
            marketEmojiFeature = null;
            stopEarlyCtxObserver();
            return;
        }

        groupPollDetailDialog = new GroupPollDetailDialog();
        const openPollDetail = (detail: Parameters<GroupPollDetailDialog["open"]>[0]): void => {
            groupPollDetailDialog?.open(detail);
        };

        if (isForwardPoolWindow) {
            marketEmojiFeature?.dispose();
            marketEmojiFeature = null;
            stopEarlyCtxObserver();
            activeFeatures = [
                new ForwardAvatarRendererFeature(),
                new LinkCardsRendererFeature(),
                new GroupPollRendererFeature(openPollDetail),
                new GroupNativeWindowsRendererFeature(),
                new ImageViewerRendererFeature(),
            ];
        }
        else {
            if (!marketEmojiFeature) {
                marketEmojiFeature = new MarketEmojiRendererFeature();
                marketEmojiFeature.installHooks();
            }
            activeFeatures = [
                new SpecialTitleRendererFeature(),
                marketEmojiFeature,
                new AiVoiceRendererFeature(),
                new ProfileLikeRendererFeature(),
                new PokeToolsRendererFeature(),
                new GroupBadgesRendererFeature(),
                new GroupToolsRendererFeature(),
                new GroupPollRendererFeature(openPollDetail),
                new TemplateCardsRendererFeature(openPollDetail),
                new MessageInspectorRendererFeature(),
                new ImageViewerRendererFeature(),
                new MediaToolsRendererFeature(),
                new ShortVideoRendererFeature(),
                new ForwardBuilderRendererFeature(),
                new ForwardAvatarRendererFeature(),
                new KeywordAlertRendererFeature(),
                new QzoneRecomRendererFeature(),
                new SuperQQShowRendererFeature(),
                new LinkCardsRendererFeature(),
                new SynthIdRendererFeature(),
            ];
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
            contextMenuOrganizer = new ContextMenuOrganizer();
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
                if (isFullChatWindow && contextMenuOrganizer) {
                    contextMenuOrganizer.updateOptions({
                        foldSubmenu: next.floatingUi.foldContextMenu,
                        pinned: next.floatingUi.contextMenuPinned,
                    });
                }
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
