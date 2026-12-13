import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { GroupToolsConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, ui } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { GroupHeaderOverlayController } from "../ui/group-header-overlay";
import { ToolbarGroupToolsPopoverController } from "../ui/group-tools-popover";
import {
    acquireMessageContextTargetTracker,
    isActualMessageBubbleTarget,
    resolveFullMessageRecord,
} from "../ui/message-target";

const SET_TODO_MENU_ID = "clovernt-sitools:group-set-todo";

const TODO_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="2.2" y="2.6" width="11.6" height="10.8" rx="2.2" stroke="currentColor" stroke-width="1.2"/><path d="M5.4 8.2L7.2 10L10.8 6.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function toPositiveSeq(raw: unknown): number {
    const n = Number(raw);
    return Number.isSafeInteger(n) && n > 0 ? Math.trunc(n) : 0;
}

export class GroupToolsRendererFeature implements RendererFeature {
    readonly id = "group-tools";

    private config: GroupToolsConfig = structuredClone(DEFAULT_CONFIG.groupTools);
    private readonly headerOverlay = new GroupHeaderOverlayController();
    private readonly popover = new ToolbarGroupToolsPopoverController(this.headerOverlay);
    private stopMsgMenu: Cleanup | null = null;
    private releaseContextTracker: (() => void) | null = null;

    init(config: SiToolsConfig): void {
        this.config = config.groupTools;
        this.syncControllers();
        this.releaseContextTracker = acquireMessageContextTargetTracker();

        this.stopMsgMenu = chat.registerMenu(
            "message",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config.enabled || !this.config.contextMenuSetTodo) {
                    return null;
                }
                if (!isActualMessageBubbleTarget(el)) {
                    return null;
                }
                const targetMsg = resolveFullMessageRecord(el, message);
                if (!targetMsg || Number(targetMsg.chatType) !== 2) {
                    return null;
                }
                const groupId
                    = normalizeNumericId(targetMsg.peerUid)
                        || normalizeNumericId(targetMsg.peerUin);
                const sequence = toPositiveSeq(targetMsg.msgSeq);
                if (!groupId || sequence <= 0) {
                    return null;
                }

                return {
                    id: SET_TODO_MENU_ID,
                    label: "设为群待办",
                    icon: TODO_MENU_ICON_SVG,
                    onClick: () => {
                        void siToolsApi
                            .setGroupTodo({ groupId, sequence })
                            .then(res => {
                                if (res.ok) {
                                    ui.toast(res.message || "已设为群待办", "success");
                                    void this.headerOverlay.refreshTodo(groupId, {
                                        force: true,
                                        unDismiss: true,
                                    });
                                }
                                else {
                                    ui.toast(res.error || "设为群待办失败", "error");
                                }
                            })
                            .catch(err => {
                                rendererLog.error(`setGroupTodo threw: ${String(err)}`);
                                ui.toast("设为群待办失败", "error");
                            });
                    },
                };
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.groupTools;
        this.syncControllers();
    }

    dispose(): void {
        this.stopMsgMenu?.();
        this.stopMsgMenu = null;
        this.releaseContextTracker?.();
        this.releaseContextTracker = null;
        this.popover.dispose();
        this.headerOverlay.dispose();
    }

    private syncControllers(): void {
        this.popover.setEnabled(this.config.enabled && this.config.toolbarButton);
        this.headerOverlay.setOptions({
            headerClockInButton:
                this.config.enabled && this.config.headerClockInButton,
            floatingTodoBanner:
                this.config.enabled && this.config.floatingTodoBanner,
        });
    }
}
