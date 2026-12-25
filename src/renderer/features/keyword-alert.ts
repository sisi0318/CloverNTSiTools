import type { KeywordAlertConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { ui } from "clover:renderer";
import { DEFAULT_CONFIG } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";

export class KeywordAlertRendererFeature implements RendererFeature {
    readonly id = "keyword-alert-toast";

    private config: KeywordAlertConfig = structuredClone(DEFAULT_CONFIG.keywordAlert);
    private unsubAlerts: (() => void) | null = null;
    private disposed = false;

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config.keywordAlert;
        void siToolsApi
            .subscribeKeywordAlerts(payload => {
                if (this.disposed) {
                    return;
                }
                if (!payload.force && (!this.config.enabled || !this.config.inAppToast)) {
                    return;
                }
                ui.toast(
                    `[${payload.groupName} · ${payload.matchedRule}] ${payload.senderName}: ${payload.preview}`,
                    "info",
                    5_000,
                );
            })
            .then(unsub => {
                if (this.disposed) {
                    unsub();
                }
                else {
                    this.unsubAlerts = unsub;
                }
            })
            .catch(err => {
                rendererLog.debug(`subscribeKeywordAlerts failed: ${String(err)}`);
            });
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.keywordAlert;
    }

    dispose(): void {
        this.disposed = true;
        this.unsubAlerts?.();
        this.unsubAlerts = null;
    }
}
