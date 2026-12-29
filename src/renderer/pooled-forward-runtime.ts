import type { GroupPollDetail, SiToolsConfig } from "../shared";
import type { RendererFeature } from "./features/types";
import type { GroupPollDetailDialog } from "./ui/group-poll-detail-dialog";

import { DEFAULT_CONFIG } from "../shared";
import { disposeRendererBridge, rendererLog, siToolsApi } from "./bridge-client";
import { ForwardAvatarRendererFeature } from "./features/forward-avatar";
import { GroupPollRendererFeature } from "./features/group-poll";
import { ImageViewerRendererFeature } from "./features/image-viewer";
import { LinkCardsRendererFeature } from "./features/link-cards";
import { clearCardImageBlobCache } from "./link-preview/card-shell";
import { applyDockConfig, disposeDockManager } from "./ui/dockable-dialog";
import { clearGroupPollStore } from "./ui/group-poll-store";
import { disposeMessageDomHub } from "./utils/message-observer";

export function mountPooledForwardRuntime(): () => void {
    let groupPollDetailDialog: GroupPollDetailDialog | null = null;
    let groupPollDetailDialogPromise: Promise<GroupPollDetailDialog | null> | null = null;
    let activeFeatures: RendererFeature[] = [];
    let currentConfig: SiToolsConfig = structuredClone(DEFAULT_CONFIG);
    let disposed = false;
    let unsubConfig: (() => void) | null = null;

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
        for (const feature of activeFeatures.toReversed()) {
            try {
                feature.dispose();
            }
            catch {}
        }
        activeFeatures = [];
        groupPollDetailDialogPromise = null;
        groupPollDetailDialog?.dispose();
        groupPollDetailDialog = null;
        clearGroupPollStore();
        clearCardImageBlobCache();
        disposeDockManager();
        disposeMessageDomHub();
        disposeRendererBridge();
    };

    const start = async (): Promise<void> => {
        try {
            currentConfig = await siToolsApi.getConfig();
        }
        catch (err) {
            rendererLog.warn(`Using default config in forward window: ${String(err)}`);
        }

        if (disposed) {
            return;
        }

        applyDockConfig(currentConfig.floatingUi);
        activeFeatures = [
            new ForwardAvatarRendererFeature(),
            new LinkCardsRendererFeature(),
            new GroupPollRendererFeature(openPollDetail),
            new ImageViewerRendererFeature(),
        ];

        const emptyOwned = new Set<string>();
        for (const feature of activeFeatures) {
            try {
                feature.init(currentConfig, emptyOwned);
            }
            catch (err) {
                rendererLog.error(`Forward feature "${feature.id}" init failed: ${String(err)}`);
            }
        }

        try {
            const unsub = await siToolsApi.subscribeConfig(next => {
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
                    catch {}
                }
            });
            if (disposed) {
                unsub();
                return;
            }
            unsubConfig = unsub;
        }
        catch {}
    };

    void start();
    return dispose;
}
