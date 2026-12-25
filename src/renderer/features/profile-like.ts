import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { ProfileLikeConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, ui } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId, normalizeUid } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import {
    extractAvatarTargetFromMemberElement,
    extractAvatarTargetFromMessage,
} from "../ui/avatar-target";

const MENU_ITEM_ID = "clovernt-sitools:profile-like";

const LIKE_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M5.2 7.2V13.4H2.8C2.36 13.4 2 13.04 2 12.6V8C2 7.56 2.36 7.2 2.8 7.2H5.2Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M5.2 7.2L7.7 2.8C8.08 2.15 9.05 2.35 9.15 3.1L8.95 6.4H12.7C13.48 6.4 14.04 7.13 13.86 7.89L12.78 12.49C12.65 13.02 12.18 13.4 11.63 13.4H5.2" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

export class ProfileLikeRendererFeature implements RendererFeature {
    readonly id = "profile-like-menu";

    private config: ProfileLikeConfig = structuredClone(DEFAULT_CONFIG.profileLike);
    private stopAvatarMenu: Cleanup | null = null;
    private selfUin = "";
    private selfUid = "";

    init(config: SiToolsConfig): void {
        this.config = config.profileLike;

        void siToolsApi
            .getStatus()
            .then(st => {
                this.selfUin = normalizeNumericId(st.selfUin);
                this.selfUid = normalizeUid(st.selfUid);
            })
            .catch(() => {});

        this.stopAvatarMenu = chat.registerMenu(
            "avatar",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config.enabled) {
                    return null;
                }

                let target = extractAvatarTargetFromMessage(message, {
                    groupOnly: false,
                });
                if (!target && this.config.enableMemberListAvatar) {
                    target = extractAvatarTargetFromMemberElement(el);
                }
                if (!target) {
                    return null;
                }
                if (
                    (this.selfUin && target.targetUin === this.selfUin)
                    || (this.selfUid && target.targetUid === this.selfUid)
                ) {
                    return null;
                }

                const resolvedTarget = target;
                const count = this.config.defaultCount;

                return {
                    id: MENU_ITEM_ID,
                    label: `给 TA 点赞 (×${count})`,
                    icon: LIKE_MENU_ICON_SVG,
                    onClick: () => {
                        void siToolsApi
                            .sendProfileLike({
                                targetUin: resolvedTarget.targetUin,
                                targetUid: resolvedTarget.targetUid,
                                groupId: resolvedTarget.groupId,
                                displayName: resolvedTarget.displayName,
                                count,
                            })
                            .then(res => {
                                if (res.ok) {
                                    ui.toast(
                                        res.message || `已点赞 ${res.count} 次`,
                                        "success",
                                    );
                                }
                                else {
                                    ui.toast(res.error || "点赞失败", "error");
                                }
                            })
                            .catch(err => {
                                rendererLog.error(`sendProfileLike threw: ${String(err)}`);
                                ui.toast("点赞失败", "error");
                            });
                    },
                };
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.profileLike;
    }

    dispose(): void {
        this.stopAvatarMenu?.();
        this.stopAvatarMenu = null;
    }
}
