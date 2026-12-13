import { stores, vue } from "clover:renderer";
import { normalizeNumericId } from "../../shared";

export interface CurrentChatPeer {
    chatType: number;
    peerUid: string;
    guildId?: string;
}

interface AioDataLike {
    chatType?: number;
    guildId?: string;
    peerUid?: string;
    header?: {
        uid?: string;
        uin?: string;
        guildId?: string;
    };
}

interface AioStoreLike {
    curAioData?: AioDataLike;
}

function extractPeerFromAioData(cur: AioDataLike | null | undefined): CurrentChatPeer | null {
    if (!cur || typeof cur !== "object") {
        return null;
    }
    const chatType = Math.trunc(Number(cur.chatType));
    if (!Number.isFinite(chatType) || chatType <= 0) {
        return null;
    }

    const rawUid = typeof cur.header?.uid === "string"
        ? cur.header.uid.trim()
        : typeof cur.peerUid === "string"
            ? cur.peerUid.trim()
            : "";
    const numericUin = normalizeNumericId(cur.header?.uin);

    const peerUid = chatType === 2
        ? (normalizeNumericId(rawUid) || numericUin || rawUid)
        : (rawUid || numericUin);

    if (!peerUid) {
        return null;
    }

    const guildId = typeof cur.guildId === "string"
        ? cur.guildId.trim()
        : typeof cur.header?.guildId === "string"
            ? cur.header.guildId.trim()
            : "";

    return {
        chatType,
        peerUid,
        guildId: guildId || undefined,
    };
}

export function resolveCurrentChatPeer(): CurrentChatPeer | null {
    try {
        const aioStore = stores.get<AioStoreLike>({
            props: ["curAioData"],
        });
        const peer = extractPeerFromAioData(aioStore?.curAioData);
        if (peer) {
            return peer;
        }
    }
    catch {}

    try {
        const aioEl = document.querySelector(".aio.vue-component, .aio");
        if (aioEl) {
            const inst = vue.getInstance(aioEl);
            const proxy = inst?.proxy as { commonAioStore?: AioStoreLike; curAioData?: AioDataLike } | null;
            const peer
                = extractPeerFromAioData(proxy?.commonAioStore?.curAioData)
                    ?? extractPeerFromAioData(proxy?.curAioData);
            if (peer) {
                return peer;
            }
        }
    }
    catch {}

    return null;
}
