import { stores, vue } from "clover:renderer";
import { normalizeNumericId, normalizeUid } from "../../shared";

export interface AvatarTargetInfo {
    chatType?: number;
    groupId?: string;
    targetUin?: string;
    targetUid?: string;
    displayName?: string;
}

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

export function resolveCurrentGroupIdFromStore(): string {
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

export function extractAvatarTargetFromMessage(
    message: Record<string, unknown> | null | undefined,
    options?: { groupOnly?: boolean },
): AvatarTargetInfo | null {
    if (!message) {
        return null;
    }
    const chatType = Math.trunc(Number(message.chatType));
    if (options?.groupOnly && chatType !== 2) {
        return null;
    }

    const groupId
        = chatType === 2
            ? (normalizeNumericId(message.peerUid) || normalizeNumericId(message.peerUin))
            : "";
    const targetUin = normalizeNumericId(message.senderUin);
    const targetUid = normalizeUid(message.senderUid);

    if (options?.groupOnly && !groupId) {
        return null;
    }
    if (!targetUin && !targetUid) {
        return null;
    }

    const displayName = pickNonEmptyString(
        message.sendMemberName,
        message.sendNickName,
        targetUin,
    );

    return {
        chatType: Number.isFinite(chatType) && chatType > 0 ? chatType : undefined,
        groupId: groupId || undefined,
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
        let nested: unknown;
        try {
            nested = obj[key];
        }
        catch {
            continue;
        }
        if (isRecord(nested)) {
            candidates.push(nested);
        }
    }

    for (const rec of candidates) {
        try {
            const uin = normalizeNumericId(rec.uin)
                || normalizeNumericId(rec.memberUin)
                || normalizeNumericId(rec.userUin);
            const uid = normalizeUid(rec.uid)
                || normalizeUid(rec.memberUid)
                || normalizeUid(rec.userUid);
            if (!uin && !uid) {
                continue;
            }
            if (!uid && groupId && uin === groupId) {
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
        catch {
            continue;
        }
    }
    return null;
}

export function extractAvatarTargetFromMemberElement(
    el: HTMLElement,
): AvatarTargetInfo | null {
    const groupId = resolveCurrentGroupIdFromStore();
    if (!groupId) {
        return null;
    }

    if (el.closest(".aio-header, .chat-header, .recent-contact-item")) {
        return null;
    }

    let cur: Element | null = el;
    for (let depth = 0; cur && depth < 6; depth += 1) {
        try {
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
                            chatType: 2,
                            groupId,
                            ...hit,
                        };
                    }
                    walk = walk.parent;
                }
            }
        }
        catch {}
        cur = cur.parentElement;
    }

    const host = el.closest<HTMLElement>("[data-uin], [data-uid]");
    if (host) {
        const uin = normalizeNumericId(host.dataset.uin);
        const uid = normalizeUid(host.dataset.uid);
        if ((uin && uin !== groupId) || uid) {
            return {
                chatType: 2,
                groupId,
                targetUin: uin || undefined,
                targetUid: uid || undefined,
            };
        }
    }

    return null;
}
