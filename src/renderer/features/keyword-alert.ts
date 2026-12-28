import type { KeywordAlertConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { page, ui } from "clover:renderer";
import { DEFAULT_CONFIG } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { KeywordAlertInboxDialog } from "../ui/keyword-alert-inbox-dialog";

export class KeywordAlertRendererFeature implements RendererFeature {
    readonly id = "keyword-alert-toast";

    private config: KeywordAlertConfig = structuredClone(DEFAULT_CONFIG.keywordAlert);
    private inboxDialog: KeywordAlertInboxDialog | null = null;
    private unsubAlerts: (() => void) | null = null;
    private unsubInbox: (() => void) | null = null;
    private disposed = false;

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config.keywordAlert;

        // 仅在主窗口承接全局 Toast 与提醒收件箱胶囊，避免隐藏聊天复用窗口重复弹窗
        if (page.info().kind !== "main") {
            return;
        }

        this.inboxDialog = new KeywordAlertInboxDialog();

        void siToolsApi
            .getKeywordAlertInbox()
            .then(snap => {
                if (this.disposed || !this.inboxDialog) {
                    return;
                }
                this.inboxDialog.setSnapshot(snap, {
                    notifyIncoming: this.config.enabled && this.config.inboxEnabled && snap.unreadCount > 0,
                });
            })
            .catch(() => {});

        void siToolsApi
            .subscribeKeywordAlertInbox(snap => {
                if (this.disposed || !this.inboxDialog) {
                    return;
                }
                this.inboxDialog.setSnapshot(snap, {
                    notifyIncoming: this.config.enabled && this.config.inboxEnabled && snap.unreadCount > 0,
                });
            })
            .then(unsub => {
                if (this.disposed) {
                    unsub();
                }
                else {
                    this.unsubInbox = unsub;
                }
            })
            .catch(err => {
                rendererLog.debug(`subscribeKeywordAlertInbox failed: ${String(err)}`);
            });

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

    openInbox(): void {
        this.inboxDialog?.open();
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.keywordAlert;
        if (!next.keywordAlert.enabled || !next.keywordAlert.inboxEnabled) {
            this.inboxDialog?.close();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.unsubAlerts?.();
        this.unsubAlerts = null;
        this.unsubInbox?.();
        this.unsubInbox = null;
        this.inboxDialog?.dispose();
        this.inboxDialog = null;
    }
}
