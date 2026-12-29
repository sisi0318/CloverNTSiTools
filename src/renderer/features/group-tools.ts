import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { GroupToolsConfig, SiToolsConfig } from "../../shared";
import type { GroupDataCenterDialog } from "../ui/group-data-center-dialog";
import type { GroupInactiveDialog } from "../ui/group-inactive-dialog";
import type { GroupPollCreateDialog } from "../ui/group-poll-create-dialog";
import type { UniversalBlacklistDialog } from "../ui/universal-blacklist-dialog";
import type { RendererFeature } from "./types";

import { chat, ui } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import {
    extractAvatarTargetFromMemberElement,
    extractAvatarTargetFromMessage,
} from "../ui/avatar-target";
import { GroupHeaderOverlayController } from "../ui/group-header-overlay";
import { ToolbarGroupToolsPopoverController } from "../ui/group-tools-popover";
import {
    acquireMessageContextTargetTracker,
    isActualMessageBubbleTarget,
    resolveFullMessageRecord,
} from "../ui/message-target";

const SET_TODO_MENU_ID = "clovernt-sitools:group-set-todo";
const SET_ESSENCE_MENU_ID = "clovernt-sitools:group-set-essence";
const ADD_BLACKLIST_MENU_ID = "clovernt-sitools:group-add-universal-blacklist";

const TODO_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="2.2" y="2.6" width="11.6" height="10.8" rx="2.2" stroke="currentColor" stroke-width="1.2"/><path d="M5.4 8.2L7.2 10L10.8 6.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ESSENCE_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4-2.9-2.8 4-.6L8 2.2Z"/></svg>`;
const BLACKLIST_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 2L13 3.9V7.7C13 10.7 10.9 13.1 8 14C5.1 13.1 3 10.7 3 7.7V3.9L8 2Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 8H10" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;

function toPositiveSeq(raw: unknown): number {
    const n = Number(raw);
    return Number.isSafeInteger(n) && n > 0 ? Math.trunc(n) : 0;
}

export class GroupToolsRendererFeature implements RendererFeature {
    readonly id = "group-tools";

    private config: GroupToolsConfig = structuredClone(DEFAULT_CONFIG.groupTools);
    private ownedGroups = new Set<string>();
    private selfUin = "";
    private disposed = false;
    private readonly headerOverlay = new GroupHeaderOverlayController();
    private dataCenterDialog: GroupDataCenterDialog | null = null;
    private dataCenterDialogPromise: Promise<GroupDataCenterDialog | null> | null = null;
    private blacklistDialog: UniversalBlacklistDialog | null = null;
    private blacklistDialogPromise: Promise<UniversalBlacklistDialog | null> | null = null;
    private createPollDialog: GroupPollCreateDialog | null = null;
    private createPollDialogPromise: Promise<GroupPollCreateDialog | null> | null = null;
    private inactiveDialog: GroupInactiveDialog | null = null;
    private inactiveDialogPromise: Promise<GroupInactiveDialog | null> | null = null;
    private readonly popover = new ToolbarGroupToolsPopoverController(
        this.headerOverlay,
        {
            isDataCenterEnabled: () => this.config.enabled && this.config.dataCenter,
            isUniversalBlacklistEnabled: () =>
                this.config.enabled && this.config.universalBlacklist,
            isGroupPollEnabled: () => this.config.enabled && this.config.groupPoll,
            isInactiveAuditEnabled: () => this.config.enabled && this.config.inactiveAudit,
            openDataCenter: initialGroupId => {
                void this.ensureDataCenterDialog().then(dlg => {
                    if (!this.disposed) {
                        dlg?.open({ initialGroupId });
                    }
                });
            },
            openUniversalBlacklist: currentGroupId => {
                void this.ensureBlacklistDialog().then(dlg => {
                    if (!this.disposed) {
                        dlg?.open({ currentGroupId });
                    }
                });
            },
            openCreatePoll: currentGroupId => {
                void this.ensureCreatePollDialog().then(dlg => {
                    if (!this.disposed) {
                        dlg?.open(currentGroupId);
                    }
                });
            },
            openInactiveAudit: currentGroupId => {
                void this.ensureInactiveDialog().then(dlg => {
                    if (!this.disposed) {
                        dlg?.open(currentGroupId || "");
                    }
                });
            },
        },
    );

    private ensureDataCenterDialog(): Promise<GroupDataCenterDialog | null> {
        if (this.disposed) {
            return Promise.resolve(null);
        }
        if (this.dataCenterDialog) {
            return Promise.resolve(this.dataCenterDialog);
        }
        if (!this.dataCenterDialogPromise) {
            this.dataCenterDialogPromise = import("../ui/group-data-center-dialog")
                .then(({ GroupDataCenterDialog: Ctor }) => {
                    this.dataCenterDialogPromise = null;
                    if (this.disposed) {
                        return null;
                    }
                    this.dataCenterDialog = new Ctor();
                    return this.dataCenterDialog;
                })
                .catch(() => {
                    this.dataCenterDialogPromise = null;
                    return null;
                });
        }
        return this.dataCenterDialogPromise;
    }

    private ensureBlacklistDialog(): Promise<UniversalBlacklistDialog | null> {
        if (this.disposed) {
            return Promise.resolve(null);
        }
        if (this.blacklistDialog) {
            return Promise.resolve(this.blacklistDialog);
        }
        if (!this.blacklistDialogPromise) {
            this.blacklistDialogPromise = import("../ui/universal-blacklist-dialog")
                .then(({ UniversalBlacklistDialog: Ctor }) => {
                    this.blacklistDialogPromise = null;
                    if (this.disposed) {
                        return null;
                    }
                    this.blacklistDialog = new Ctor();
                    return this.blacklistDialog;
                })
                .catch(() => {
                    this.blacklistDialogPromise = null;
                    return null;
                });
        }
        return this.blacklistDialogPromise;
    }

    private ensureCreatePollDialog(): Promise<GroupPollCreateDialog | null> {
        if (this.disposed) {
            return Promise.resolve(null);
        }
        if (this.createPollDialog) {
            return Promise.resolve(this.createPollDialog);
        }
        if (!this.createPollDialogPromise) {
            this.createPollDialogPromise = import("../ui/group-poll-create-dialog")
                .then(({ GroupPollCreateDialog: Ctor }) => {
                    this.createPollDialogPromise = null;
                    if (this.disposed) {
                        return null;
                    }
                    this.createPollDialog = new Ctor();
                    return this.createPollDialog;
                })
                .catch(() => {
                    this.createPollDialogPromise = null;
                    return null;
                });
        }
        return this.createPollDialogPromise;
    }

    private ensureInactiveDialog(): Promise<GroupInactiveDialog | null> {
        if (this.disposed) {
            return Promise.resolve(null);
        }
        if (this.inactiveDialog) {
            return Promise.resolve(this.inactiveDialog);
        }
        if (!this.inactiveDialogPromise) {
            this.inactiveDialogPromise = import("../ui/group-inactive-dialog")
                .then(({ GroupInactiveDialog: Ctor }) => {
                    this.inactiveDialogPromise = null;
                    if (this.disposed) {
                        return null;
                    }
                    this.inactiveDialog = new Ctor();
                    return this.inactiveDialog;
                })
                .catch(() => {
                    this.inactiveDialogPromise = null;
                    return null;
                });
        }
        return this.inactiveDialogPromise;
    }

    private stopMsgMenu: Cleanup | null = null;
    private stopAvatarMenu: Cleanup | null = null;
    private releaseContextTracker: (() => void) | null = null;

    init(config: SiToolsConfig, ownedGroups?: ReadonlySet<string>): void {
        this.config = config.groupTools;
        if (ownedGroups) {
            this.ownedGroups = new Set(ownedGroups);
        }
        this.syncControllers();
        this.releaseContextTracker = acquireMessageContextTargetTracker();

        void siToolsApi
            .getStatus()
            .then(st => {
                this.selfUin = normalizeNumericId(st.selfUin);
            })
            .catch(() => {});

        this.stopMsgMenu = chat.registerMenu(
            "message",
            ({ el, message }): CloverMenuItem[] | null => {
                if (!this.config.enabled) {
                    return null;
                }
                if (!this.config.contextMenuSetTodo && !this.config.contextMenuEssence) {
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

                const items: CloverMenuItem[] = [];

                if (this.config.contextMenuSetTodo) {
                    items.push({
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
                    });
                }

                if (this.config.contextMenuEssence) {
                    const msgRandom = String(targetMsg.msgRandom ?? "").trim();
                    const msgId = String(targetMsg.msgId ?? "").trim();
                    items.push({
                        id: SET_ESSENCE_MENU_ID,
                        label: "设为群精华",
                        icon: ESSENCE_MENU_ICON_SVG,
                        onClick: () => {
                            void siToolsApi
                                .mutateGroupEssenceMessage({
                                    groupId,
                                    msgSeq: String(sequence),
                                    msgRandom: msgRandom || undefined,
                                    msgId: msgId || undefined,
                                    action: "add",
                                })
                                .then(res => {
                                    if (res.ok) {
                                        ui.toast("已设为群精华", "success");
                                    }
                                    else {
                                        ui.toast(res.error || "设为群精华失败", "error");
                                    }
                                })
                                .catch(err => {
                                    rendererLog.error(`mutateGroupEssenceMessage threw: ${String(err)}`);
                                    ui.toast("设为群精华失败", "error");
                                });
                        },
                    });
                }

                return items.length > 0 ? items : null;
            },
        );

        this.stopAvatarMenu = chat.registerMenu(
            "avatar",
            ({ el, message }): CloverMenuItem | null => {
                if (
                    !this.config.enabled
                    || !this.config.universalBlacklist
                    || !this.config.contextMenuBlacklist
                ) {
                    return null;
                }
                if (this.ownedGroups.size === 0) {
                    return null;
                }

                let target = extractAvatarTargetFromMessage(message, {
                    groupOnly: true,
                });
                if (!target) {
                    target = extractAvatarTargetFromMemberElement(el);
                }
                if (!target || !target.targetUin) {
                    return null;
                }
                if (this.selfUin && target.targetUin === this.selfUin) {
                    return null;
                }

                const targetUin = target.targetUin;
                const displayName = target.displayName;
                const currentGroupId = target.groupId;

                return {
                    id: ADD_BLACKLIST_MENU_ID,
                    label: "加入黑名单",
                    icon: BLACKLIST_MENU_ICON_SVG,
                    danger: true,
                    onClick: () => {
                        void this.ensureBlacklistDialog().then(dlg => {
                            if (!this.disposed) {
                                dlg?.open({
                                    currentGroupId,
                                    pendingAddTarget: {
                                        uin: targetUin,
                                        displayName,
                                    },
                                });
                            }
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

    onOwnedGroupsChange(ownedGroups: ReadonlySet<string>): void {
        this.ownedGroups = new Set(ownedGroups);
    }

    dispose(): void {
        this.disposed = true;
        this.dataCenterDialogPromise = null;
        this.blacklistDialogPromise = null;
        this.createPollDialogPromise = null;
        this.inactiveDialogPromise = null;
        this.stopMsgMenu?.();
        this.stopMsgMenu = null;
        this.stopAvatarMenu?.();
        this.stopAvatarMenu = null;
        this.releaseContextTracker?.();
        this.releaseContextTracker = null;
        this.dataCenterDialog?.dispose();
        this.dataCenterDialog = null;
        this.blacklistDialog?.dispose();
        this.blacklistDialog = null;
        this.createPollDialog?.dispose();
        this.createPollDialog = null;
        this.inactiveDialog?.dispose();
        this.inactiveDialog = null;
        this.popover.dispose();
        this.headerOverlay.dispose();
    }

    private syncControllers(): void {
        const enabled = this.config.enabled;
        this.popover.setEnabled(enabled && this.config.toolbarButton);
        this.headerOverlay.setOptions({
            headerClockInButton: enabled && this.config.headerClockInButton,
            floatingTodoBanner: enabled && this.config.floatingTodoBanner,
        });
        if (!enabled || !this.config.dataCenter) {
            this.dataCenterDialog?.close();
        }
        if (!enabled || !this.config.universalBlacklist) {
            this.blacklistDialog?.close();
        }
        if (!enabled || !this.config.groupPoll) {
            this.createPollDialog?.close();
        }
        if (!enabled || !this.config.inactiveAudit) {
            this.inactiveDialog?.close();
        }
    }
}
