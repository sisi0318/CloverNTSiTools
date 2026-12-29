import type { SiToolsConfig } from "../shared";
import type { RendererFeature } from "./features/types";

import { DEFAULT_CONFIG } from "../shared";
import { disposeRendererBridge, rendererLog, siToolsApi } from "./bridge-client";
import { GroupNativeWindowsRendererFeature } from "./features/group-native-windows";
import { ImageViewerRendererFeature } from "./features/image-viewer";

export function mountPooledGroupNativeRuntime(): () => void {
    let activeFeatures: RendererFeature[] = [];
    let currentConfig: SiToolsConfig = structuredClone(DEFAULT_CONFIG);
    let disposed = false;
    let unsubConfig: (() => void) | null = null;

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
        disposeRendererBridge();
    };

    const start = async (): Promise<void> => {
        try {
            currentConfig = await siToolsApi.getConfig();
        }
        catch (err) {
            rendererLog.warn(`Using default config in group-native window: ${String(err)}`);
        }

        if (disposed) {
            return;
        }

        activeFeatures = [
            new GroupNativeWindowsRendererFeature(),
            new ImageViewerRendererFeature(),
        ];

        const emptyOwned = new Set<string>();
        for (const feature of activeFeatures) {
            try {
                feature.init(currentConfig, emptyOwned);
            }
            catch (err) {
                rendererLog.error(`Group-native feature "${feature.id}" init failed: ${String(err)}`);
            }
        }

        try {
            const unsub = await siToolsApi.subscribeConfig(next => {
                if (disposed) {
                    return;
                }
                const prev = currentConfig;
                currentConfig = next;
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
