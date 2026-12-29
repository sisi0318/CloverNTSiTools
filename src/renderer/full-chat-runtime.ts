import type { GroupPollDetail, SiToolsConfig } from "../shared";
import type { RendererFeature } from "./features/types";
import type { GroupPollDetailDialog } from "./ui/group-poll-detail-dialog";

import { DEFAULT_CONFIG } from "../shared";
import { disposeRendererBridge, rendererLog, siToolsApi } from "./bridge-client";
import { AiVoiceRendererFeature } from "./features/ai-voice";
import { ForwardAvatarRendererFeature } from "./features/forward-avatar";
import { ForwardBuilderRendererFeature } from "./features/forward-builder";
import { GroupBadgesRendererFeature } from "./features/group-badges";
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
import { clearCardImageBlobCache } from "./link-preview/card-shell";
import { ContextMenuOrganizer } from "./ui/context-menu-organizer";
import { applyDockConfig, disposeDockManager } from "./ui/dockable-dialog";
import { clearGroupPollStore } from "./ui/group-poll-store";
import { installMessageContextObserver } from "./ui/message-target";
import { disposeMessageDomHub } from "./utils/message-observer";

export function mountFullChatRuntime(): () => void {
    const marketEmojiFeature = new MarketEmojiRendererFeature();
    marketEmojiFeature.installHooks();
    const stopEarlyCtxObserver = installMessageContextObserver();

    let groupPollDetailDialog: GroupPollDetailDialog | null = null;
    let groupPollDetailDialogPromise: Promise<GroupPollDetailDialog | null> | null = null;
    let contextMenuOrganizer: ContextMenuOrganizer | null = null;
    let activeFeatures: RendererFeature[] = [];
    let currentConfig: SiToolsConfig = structuredClone(DEFAULT_CONFIG);
    let ownedGroups = new Set<string>();
    let initialized = false;
    let disposed = false;
    let unsubConfig: (() => void) | null = null;
    let unsubOwnedGroups: (() => void) | null = null;

    const ensurePollDetailDialog = (): Promise<GroupPollDetailDialog | null> => {
        if (disposed) {
            return Promise.resolve(null);
        }
        if (groupPollDetailDialog) {
            return Promise.resolve(groupPollDetailDialog);
        }
        if (!groupPollDetailDialogPromise) {
            groupPollDetailDialogPromise = import("./ui/group-poll-detail-dialog")
                .then(({ GroupPollDetailDialog: Ctor }) => {
                    groupPollDetailDialogPromise = null;
                    if (disposed) {
                        return null;
                    }
                    groupPollDetailDialog = new Ctor();
                    return groupPollDetailDialog;
                })
                .catch(() => {
                    groupPollDetailDialogPromise = null;
                    return null;
                });
        }
        return groupPollDetailDialogPromise;
    };

    const openPollDetail = (detail: GroupPollDetail): void => {
        void ensurePollDetailDialog().then(dlg => {
            if (!disposed) {
                dlg?.open(detail);
            }
        });
    };

    const dispose = (): void => {
        if (disposed) {
            return;
        }
        disposed = true;
        unsubConfig?.();
        unsubConfig = null;
        unsubOwnedGroups?.();
        unsubOwnedGroups = null;
        contextMenuOrganizer?.dispose();
        contextMenuOrganizer = null;
        groupPollDetailDialogPromise = null;
        groupPollDetailDialog?.dispose();
        groupPollDetailDialog = null;

        if (!initialized) {
            marketEmojiFeature.dispose();
        }
        else {
            for (const feature of activeFeatures.toReversed()) {
                try {
                    feature.dispose();
                }
                catch {}
            }
            activeFeatures = [];
        }

        clearGroupPollStore();
        clearCardImageBlobCache();
        disposeDockManager();
        stopEarlyCtxObserver();
        disposeMessageDomHub();
        disposeRendererBridge();
    };

    const start = async (): Promise<void> => {
        try {
            currentConfig = await siToolsApi.getConfig();
        }
        catch (err) {
            rendererLog.warn(`Using default config in renderer: ${String(err)}`);
        }

        if (disposed) {
            return;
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

        applyDockConfig(currentConfig.floatingUi);

        contextMenuOrganizer = new ContextMenuOrganizer();
        contextMenuOrganizer.start({
            foldSubmenu: currentConfig.floatingUi.foldContextMenu,
            pinned: currentConfig.floatingUi.contextMenuPinned,
        });

        for (const feature of activeFeatures) {
            try {
                feature.init(currentConfig, ownedGroups);
                rendererLog.debug(`Renderer feature started: ${feature.id}`);
            }
            catch (err) {
                rendererLog.error(`Renderer feature "${feature.id}" init failed: ${String(err)}`);
            }
        }
        initialized = true;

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
                rendererLog.debug(`Initial owned groups query skipped: ${String(err)}`);
            });

        try {
            const unsub = await siToolsApi.subscribeConfig(next => {
                if (disposed) {
                    return;
                }
                const prev = currentConfig;
                currentConfig = next;
                applyDockConfig(next.floatingUi);
                contextMenuOrganizer?.updateOptions({
                    foldSubmenu: next.floatingUi.foldContextMenu,
                    pinned: next.floatingUi.contextMenuPinned,
                });
                for (const feature of activeFeatures) {
                    try {
                        feature.onConfigChange(next, prev);
                    }
                    catch (err) {
                        rendererLog.error(`Renderer feature "${feature.id}" onConfigChange failed: ${String(err)}`);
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
            rendererLog.warn(`Failed to subscribe config stream: ${String(err)}`);
        }

        if (disposed) {
            return;
        }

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
                        rendererLog.error(`Renderer feature "${feature.id}" onOwnedGroupsChange failed: ${String(err)}`);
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
            rendererLog.debug(`Failed to subscribe owned-groups stream: ${String(err)}`);
        }
    };

    void start();
    return dispose;
}
