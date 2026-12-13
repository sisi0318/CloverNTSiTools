import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { SiToolsConfig, SpecialTitleConfig } from "../../shared";
import type { SpecialTitleDialogTarget } from "../ui/special-title-dialog";
import type { RendererFeature } from "./types";

import { chat, stores, vue } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId, normalizeUid } from "../../shared";
import {
    disposeSpecialTitleDialogHost,
    openSpecialTitleDialog,
} from "../ui/special-title-dialog";

const MENU_ITEM_ID = "clovernt-sitools:edit-special-title";

const CROWN_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M2.6 11.8L1.8 5.4L5.3 7.8L8 3.6L10.7 7.8L14.2 5.4L13.4 11.8H2.6Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M3 13.6H13" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`;

interface AioStoreLike {
    curAioData?: {
        chatType?: number;
        header?: {
            uid?: string;
            uin?: string;
            peerName?: string;
        };
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function pickNonEmptyString(...values: unknown[]): string {
    for (const v of values) {
        if (typeof v === "string" && v.trim()) {
            return v.trim();
        }
    }
    return "";
}

function resolveCurrentGroupIdFromStore(): string {
    try {
        const aioStore = stores.get<AioStoreLike>({
            props: ["curAioData"],
        });
        const cur = aioStore?.curAioData;
        if (!cur || Number(cur.chatType) !== 2) {
            return "";
        }
        return (
            normalizeNumericId(cur.header?.uin)
            || normalizeNumericId(cur.header?.uid)
        );
    }
    catch {
        return "";
    }
}

function extractTargetFromMessage(
    message: Record<string, unknown> | null | undefined,
): SpecialTitleDialogTarget | null {
    if (!message) {
        return null;
    }
    if (Number(message.chatType) !== 2) {
        return null;
    }
    const groupId
        = normalizeNumericId(message.peerUid)
            || normalizeNumericId(message.peerUin);
    const targetUin = normalizeNumericId(message.senderUin);
    const targetUid = normalizeUid(message.senderUid);

    if (!groupId || (!targetUin && !targetUid)) {
        return null;
    }

    const displayName = pickNonEmptyString(
        message.sendMemberName,
        message.sendNickName,
        targetUin,
    );

    return {
        groupId,
        targetUin: targetUin || undefined,
        targetUid: targetUid || undefined,
        displayName: displayName || undefined,
    };
}

function extractMemberFromObject(
    obj: unknown,
    groupId: string,
): { targetUin?: string; targetUid?: string; displayName?: string } | null {
    if (!isRecord(obj)) {
        return null;
    }
    const candidates: Record<string, unknown>[] = [obj];
    for (const key of [
        "member",
        "memberInfo",
        "groupMember",
        "userInfo",
        "item",
        "data",
        "user",
        "info",
    ]) {
        const nested = obj[key];
        if (isRecord(nested)) {
            candidates.push(nested);
        }
    }

    for (const rec of candidates) {
        const uin = normalizeNumericId(rec.uin ?? rec.memberUin ?? rec.userUin);
        const uid = normalizeUid(rec.uid ?? rec.memberUid ?? rec.userUid);
        if (!uin && !uid) {
            continue;
        }
        // 避免误匹配到群头像本身（群头像 uin === groupId 且没有成员 u_ UID）
        if (!uid && uin === groupId) {
            continue;
        }
        const displayName = pickNonEmptyString(
            rec.cardName,
            rec.card,
            rec.nick,
            rec.nickname,
            rec.nickName,
            rec.name,
            uin,
        );
        return {
            targetUin: uin || undefined,
            targetUid: uid || undefined,
            displayName: displayName || undefined,
        };
    }
    return null;
}

function extractTargetFromMemberAvatar(
    el: HTMLElement,
): SpecialTitleDialogTarget | null {
    const groupId = resolveCurrentGroupIdFromStore();
    if (!groupId) {
        return null;
    }

    // 避免在群聊顶部标题栏（群头像）触发
    if (el.closest(".aio-header, .chat-header, .recent-contact-item")) {
        return null;
    }

    // 1. 先检查元素及祖先上的 Vue 组件实例
    let cur: Element | null = el;
    for (let depth = 0; cur && depth < 6; depth += 1) {
        const inst = vue.getInstance(cur, { closest: false });
        if (inst) {
            let walk: typeof inst | null = inst;
            for (let vDepth = 0; walk && vDepth < 5; vDepth += 1) {
                const hit
                    = extractMemberFromObject(walk.props, groupId)
                        ?? extractMemberFromObject(walk.setupState, groupId)
                        ?? extractMemberFromObject(walk.proxy, groupId);
                if (hit) {
                    return {
                        groupId,
                        ...hit,
                    };
                }
                walk = walk.parent;
            }
        }
        cur = cur.parentElement;
    }

    // 2. 兜底检查 DOM data-* 属性
    const host = el.closest<HTMLElement>("[data-uin], [data-uid]");
    if (host) {
        const uin = normalizeNumericId(host.dataset.uin);
        const uid = normalizeUid(host.dataset.uid);
        if ((uin && uin !== groupId) || uid) {
            return {
                groupId,
                targetUin: uin || undefined,
                targetUid: uid || undefined,
            };
        }
    }

    return null;
}

export class SpecialTitleRendererFeature implements RendererFeature {
    readonly id = "special-title-menu";

    private config: SpecialTitleConfig = structuredClone(
        DEFAULT_CONFIG.specialTitle,
    );

    private ownedGroups: ReadonlySet<string> = new Set();
    private ownedGroupsKnown = false;
    private stopAvatarMenu: Cleanup | null = null;

    init(config: SiToolsConfig, ownedGroups: ReadonlySet<string>): void {
        this.config = config.specialTitle;
        this.ownedGroups = ownedGroups;
        this.ownedGroupsKnown = ownedGroups.size > 0;

        this.stopAvatarMenu = chat.registerMenu(
            "avatar",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config.enabled) {
                    return null;
                }

                let target = extractTargetFromMessage(message);
                if (!target && this.config.enableMemberListAvatar) {
                    target = extractTargetFromMemberAvatar(el);
                }
                if (!target) {
                    return null;
                }

                if (
                    this.config.onlyShowWhenOwner
                    && this.ownedGroupsKnown
                    && !this.ownedGroups.has(target.groupId)
                ) {
                    return null;
                }

                const resolvedTarget = target;
                return {
                    id: MENU_ITEM_ID,
                    label: "修改群头衔",
                    icon: CROWN_MENU_ICON_SVG,
                    onClick: () => {
                        openSpecialTitleDialog(resolvedTarget);
                    },
                };
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.specialTitle;
    }

    onOwnedGroupsChange(ownedGroups: ReadonlySet<string>): void {
        this.ownedGroups = ownedGroups;
        this.ownedGroupsKnown = true;
    }

    dispose(): void {
        this.stopAvatarMenu?.();
        this.stopAvatarMenu = null;
        disposeSpecialTitleDialogHost();
    }
}
