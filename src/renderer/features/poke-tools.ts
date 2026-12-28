import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { PokeToolsConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, ui } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import {
    extractAvatarTargetFromMemberElement,
    extractAvatarTargetFromMessage,
} from "../ui/avatar-target";
import { resolveCurrentChatPeer } from "../ui/current-peer";
import { PokeSettingsDialog } from "../ui/poke-settings-dialog";

const SEND_POKE_MENU_ID = "clovernt-sitools:send-poke";

const POKE_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 7.2V3.3a1.1 1.1 0 1 1 2.2 0v3.2"/><path d="M8.4 6.1a1.1 1.1 0 1 1 2.2 0v1.4"/><path d="M10.6 7a1.1 1.1 0 1 1 2.2 0v2.6a4 4 0 0 1-4 4H7.4a3.6 3.6 0 0 1-3-1.6L2.8 9.4a1.1 1.1 0 0 1 1.7-1.4l1.7 1.3V7.2Z"/></svg>`;

export class PokeToolsRendererFeature implements RendererFeature {
    readonly id = "poke-tools";

    private config: PokeToolsConfig = structuredClone(DEFAULT_CONFIG.pokeTools);
    private readonly settingsDialog = new PokeSettingsDialog();
    private stopAvatarMenu: Cleanup | null = null;

    init(config: SiToolsConfig): void {
        this.config = config.pokeTools;

        this.stopAvatarMenu = chat.registerMenu(
            "avatar",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config.enabled || !this.config.avatarContextMenu) {
                    return null;
                }
                let target = extractAvatarTargetFromMessage(message, {
                    groupOnly: false,
                });
                if (!target && this.config.enableMemberListAvatar) {
                    target = extractAvatarTargetFromMemberElement(el);
                }
                if (!target || !target.targetUin) {
                    return null;
                }

                const peer = resolveCurrentChatPeer();
                const groupId = normalizeNumericId(target.groupId)
                    || (peer?.chatType === 2 ? normalizeNumericId(peer.peerUid) : "");
                const chatType = groupId ? 2 : 1;
                const peerUid = groupId || target.targetUin;
                const targetUin = target.targetUin;

                return {
                    id: SEND_POKE_MENU_ID,
                    label: "拍一拍 TA",
                    icon: POKE_MENU_ICON_SVG,
                    onClick: () => {
                        void siToolsApi
                            .sendPoke({
                                chatType,
                                peerUid,
                                targetUin,
                            })
                            .then(res => {
                                if (!res.ok) {
                                    ui.toast(res.error || "拍一拍失败", "error");
                                }
                            })
                            .catch(err => {
                                rendererLog.error(`sendPoke threw: ${String(err)}`);
                                ui.toast("拍一拍失败", "error");
                            });
                    },
                };
            },
        );
    }

    openSettingsDialog(): void {
        this.settingsDialog.open();
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.pokeTools;
        if (!this.config.enabled) {
            this.settingsDialog.close();
        }
    }

    dispose(): void {
        this.stopAvatarMenu?.();
        this.stopAvatarMenu = null;
        this.settingsDialog.dispose();
    }
}
