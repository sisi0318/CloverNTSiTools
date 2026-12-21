import type {
    GetQzoneGuestbookResult,
    GetQzoneIntimateAlbumMediasResult,
    GetQzoneIntimateAlbumsResult,
    GetQzoneIntimateFeedsResult,
    GetQzoneIntimateHeadResult,
    GetQzoneIntimateSpacesResult,
    GetQzoneMemoryMomentsResult,
    GetQzoneTaptapListResult,
    QzoneIntimateAlbumItem,
    QzoneIntimateMember,
    QzoneIntimateSpaceSummary,
    QzoneMemoryMomentItem,
    QzoneRecomFeedItem,
    QzoneRecomMediaItem,
    QzoneTagHeadInfo,
    QzoneTapRankItem,
} from "../../shared";
import type { ProtoField } from "./oidb";

import { Buffer } from "node:buffer";
import {
    parseProtoFields,
    writeBytesField,
    writeStringField,
    writeVarintField,
} from "./oidb";
import {
    buildAvatarUrl,
    buildCommonExt,
    decodeMediaItem,
    decodeQzoneV4Envelope,
    decodeRawStFeed,
    decodeStImage,
    encodeMapEntry,
    encodeQzoneEnvelope,
    encodeQzoneV4Envelope,
    encodeRichMsgText,
    encodeUserStub,
} from "./qzone";

/* ==================== tRPC Commands ==================== */

export const QZONE_V4_GET_MEMORY_MOMENTS_CMD
    = "QzoneV4Service.trpc.qzone.memory_moment.MemoryMoment.GetClientMemoryMomentList";
export const QZONE_V4_GET_MEMORY_FEEDS_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetMemoryFeedList";

export const QZONE_V4_GET_MESSAGE_LIST_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetMessageList";
export const QZONE_V4_ADD_MESSAGE_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.AddMessage";
export const QZONE_V4_GET_TAPTAP_LIST_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetTaptapList";
export const QZONE_V4_DO_TAP_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.DoTap";

export const QZONE_INTIMATE_GET_SPACES_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_profileaccess.SpaceprofileAccess.GetISpaceManegePage";
export const QZONE_INTIMATE_GET_HEAD_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_commreader.CommReader.GetSpaceMainPageHead";
export const QZONE_INTIMATE_GET_FEEDS_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_commreader.FeedReader.GetSpaceMainPageFeeds";
export const QZONE_INTIMATE_GET_ALBUMS_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_album.Album.GetAlbumList";
export const QZONE_INTIMATE_GET_MEDIAS_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_album.Album.GetMediasList";
export const QZONE_INTIMATE_DO_LIKE_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_commwriter.ComWriter.DoLike";
export const QZONE_INTIMATE_DO_COMMENT_CMD
    = "IntimateSpace.trpc.qzone.intimate_space_commwriter.ComWriter.DoComment";

export const QZONE_V4_GET_TAG_FEEDS_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetTagFeedList";
export const QZONE_V3_GET_TAG_HEAD_CMD
    = "QzoneV3Service.trpc.qzone.tagfeedlist.EventTag.GetTagFeedListHead";
export const QZONE_V3_GET_TAG_FEEDS_CMD
    = "QzoneV3Service.trpc.qzone.tagfeedlist.EventTag.GetTagFeedList";

export const QZONE_V3_SR_QUERY_PERMS_CMD
    = "QzoneV3Service.trpc.qzone.super_resolution.SuperResolution.QueryPermissions";
export const QZONE_V3_SR_DO_SR_CMD
    = "QzoneV3Service.trpc.qzone.super_resolution.SuperResolution.DoSR";
export const QZONE_V3_SR_QUERY_STATUS_CMD
    = "QzoneV3Service.trpc.qzone.super_resolution.SuperResolution.QueryStatus";

function bytesToUtf8(bytes: Uint8Array | undefined): string {
    return bytes ? Buffer.from(bytes).toString("utf8") : "";
}

function getFirstBytes(fields: ProtoField[], num: number): Uint8Array | undefined {
    return fields.find(f => f.field === num && f.bytes)?.bytes;
}

function getFirstString(fields: ProtoField[], num: number): string {
    return bytesToUtf8(getFirstBytes(fields, num)).trim();
}

function getFirstVarint(fields: ProtoField[], num: number): number {
    const v = fields.find(f => f.field === num && f.varint !== undefined)?.varint;
    if (v === undefined)
        return 0;
    return Number(BigInt.asIntN(64, v));
}

function encodeIntimateEnvelope(innerBody: Uint8Array, selfUin: string): Uint8Array {
    return encodeQzoneEnvelope(innerBody, selfUin, [
        ["fc-appid", "98"],
        ["environment_id", ""],
    ]);
}

function encodeQzoneV3Envelope(innerBody: Uint8Array, selfUin: string): Uint8Array {
    return encodeQzoneEnvelope(innerBody, selfUin);
}

function decodeBaseMetaUser(bytes: Uint8Array | undefined): QzoneIntimateMember | null {
    if (!bytes || bytes.length === 0)
        return null;
    const f = parseProtoFields(bytes);
    if (!f)
        return null;
    const uid = getFirstString(f, 1);
    const nick = getFirstString(f, 2);
    const portrait = getFirstString(f, 10);
    const uin = getFirstString(f, 13) || (/^\d+$/.test(uid) ? uid : "");
    if (!uin && !uid && !nick)
        return null;
    return {
        uin,
        uid,
        nickname: nick || uin || uid || "好友",
        avatarUrl: portrait || buildAvatarUrl(uin),
    };
}

export function getIntimateSpaceTypeLabel(spaceType: number): string {
    switch (spaceType) {
        case 0:
        case 5:
            return "情侣空间";
        case 1:
        case 6:
            return "基友空间";
        case 2:
        case 7:
            return "闺蜜空间";
        case 3:
        case 8:
            return "死党空间";
        case 4:
            return "搭子空间";
        case 1000:
            return "亲密空间";
        default:
            return "亲密空间";
    }
}

function getIntimateRelationShortName(spaceType: number): string {
    switch (spaceType) {
        case 0:
        case 5:
            return "情侣";
        case 1:
        case 6:
            return "基友";
        case 2:
        case 7:
            return "闺蜜";
        case 3:
        case 8:
            return "死党";
        case 4:
            return "搭子";
        default:
            return "";
    }
}

/**
 * 腾讯亲密空间后端在 space_type = 1000（未下发具体关系类型）时，
 * 空间 ID 前缀仍精确标识真实类型：S_=闺蜜(Sister), F_=基友(Friend), L_=情侣(Lover), B_/H_=死党, D_=搭子。
 */
export function resolveEffectiveIntimateSpaceType(rawSpaceType: number, spaceId: string): number {
    if (rawSpaceType >= 0 && rawSpaceType <= 8) {
        return rawSpaceType;
    }
    const prefix = (spaceId || "").slice(0, 2).toUpperCase();
    if (prefix === "S_")
        return 2; // 闺蜜空间
    if (prefix === "F_")
        return 1; // 基友空间
    if (prefix === "L_")
        return 0; // 情侣空间
    if (prefix === "B_" || prefix === "H_")
        return 3; // 死党空间
    if (prefix === "D_")
        return 4; // 搭子空间
    return rawSpaceType;
}

/**
 * 服务端在 space_type = 1000 时会把相伴天数文案错落回默认分支「成为情侣N天」；
 * 仅在 rawSpaceType 非标准值（例如 1000）时按真实类型修正，避免把闺蜜/基友空间误显示成「成为情侣」。
 */
function sanitizeIntimateServerTitle(
    rawTitle: string,
    rawSpaceType: number,
    effectiveSpaceType: number,
): { title: string; extractedDays: number } {
    const clean = (rawTitle || "").trim();
    const coupleMatch = clean.match(/^成为情侣\s*(\d+)\s*天$/);
    if (coupleMatch) {
        const days = Number(coupleMatch[1]) || 0;
        if (rawSpaceType < 0 || rawSpaceType > 8) {
            const rel = getIntimateRelationShortName(effectiveSpaceType);
            return {
                title: rel ? `成为${rel}${days}天` : `已相伴 ${days} 天`,
                extractedDays: days,
            };
        }
        return { title: clean, extractedDays: days };
    }
    return { title: clean, extractedDays: 0 };
}

/* ==================== 1. 空间回忆 / 那年今日 ==================== */

export function encodeGetMemoryMomentsReq(
    selfUin: string,
    options?: { attachInfo?: string; startTime?: number; endTime?: number },
): Uint8Array {
    const nowSec = Math.floor(Date.now() / 1000);
    const endTime = options?.endTime && options.endTime > 0 ? options.endTime : nowSec;
    const startTime = options?.startTime && options.startTime > 0
        ? options.startTime
        : endTime - 30 * 86400;

    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt("mqzone://arouse/memorymoment"));
    if (options?.attachInfo && options.attachInfo.trim()) {
        writeStringField(body, 2, options.attachInfo.trim());
    }
    writeStringField(body, 3, "");
    writeBytesField(body, 4, encodeMapEntry("start_time", String(startTime)));
    writeBytesField(body, 4, encodeMapEntry("end_time", String(endTime)));
    writeBytesField(body, 4, encodeMapEntry("support_album", "1"));
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetMemoryFeedsRsp(rspBytes: Uint8Array): GetQzoneMemoryMomentsResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, moments: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            moments: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取那年今日失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const moments: QzoneMemoryMomentItem[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const wrapper = parseProtoFields(f.bytes);
            const rawFeed = wrapper ? getFirstBytes(wrapper, 1) : undefined;
            if (rawFeed) {
                const feed = decodeRawStFeed(rawFeed, false);
                if (feed) {
                    const yr = feed.createdAt > 0
                        ? `${new Date(feed.createdAt * 1000).getFullYear()} 年的回忆`
                        : "那年今日";
                    feed.memorySummary = yr;
                    moments.push({
                        id: feed.feedId,
                        summary: yr,
                        type: 1,
                        feed,
                    });
                }
            }
        }
    }
    const attachInfo = getFirstString(fields, 3);
    const isFinish = getFirstVarint(fields, 4) === 1;
    return {
        ok: true,
        moments,
        attachInfo,
        hasMore: !isFinish && Boolean(attachInfo),
    };
}

export function decodeGetMemoryMomentsRsp(rspBytes: Uint8Array): GetQzoneMemoryMomentsResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, moments: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            moments: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取空间回忆失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, moments: [], attachInfo: "", hasMore: false };
    }
    const moments: QzoneMemoryMomentItem[] = [];
    let idx = 0;
    for (const f of fields) {
        if (f.field !== 2 || !f.bytes)
            continue;
        const mf = parseProtoFields(f.bytes);
        if (!mf)
            continue;
        idx += 1;

        let summary = "";
        let itemMusic = "";
        const descBytes = getFirstBytes(mf, 2);
        if (descBytes) {
            const df = parseProtoFields(descBytes);
            if (df) {
                summary = getFirstString(df, 1);
                itemMusic = getFirstString(df, 2);
            }
        }
        const mType = getFirstVarint(mf, 3);

        const feedBytes = getFirstBytes(mf, 1);
        const feed = feedBytes ? decodeRawStFeed(feedBytes, false) : null;
        if (feed && summary) {
            feed.memorySummary = summary;
        }

        let album: QzoneMemoryMomentItem["album"];
        const albumBytes = getFirstBytes(mf, 4);
        if (albumBytes) {
            const af = parseProtoFields(albumBytes);
            if (af) {
                const albumId = getFirstString(af, 1);
                const owner = decodeBaseMetaUser(getFirstBytes(af, 3));
                const coverMedia = getFirstBytes(af, 4) ? decodeMediaItem(getFirstBytes(af, 4)!, albumId) : null;
                const desc = getFirstString(af, 5);
                const createdAt = getFirstVarint(af, 8) || getFirstVarint(af, 9);
                const name = getFirstString(af, 13);
                const photos: QzoneRecomMediaItem[] = [];
                for (const pf of af) {
                    if (pf.field === 11 && pf.bytes) {
                        const pm = parseProtoFields(pf.bytes);
                        const mediaBytes = pm ? getFirstBytes(pm, 1) : undefined;
                        if (mediaBytes) {
                            const item = decodeMediaItem(mediaBytes, albumId);
                            if (item) {
                                photos.push(item);
                            }
                        }
                    }
                }
                if (albumId || name || photos.length > 0 || coverMedia) {
                    album = {
                        albumId: albumId || `mem_album_${idx}`,
                        name: name || "空间相册回忆",
                        desc,
                        ownerUin: owner?.uin || "",
                        ownerNick: owner?.nickname || "",
                        createdAt,
                        coverUrl: coverMedia?.thumbUrl || photos[0]?.thumbUrl || "",
                        photos,
                    };
                }
            }
        }

        if (!feed && !album)
            continue;
        moments.push({
            id: feed?.feedId || album?.albumId || `memory_${idx}`,
            summary: summary || "那年今日",
            musicUrl: itemMusic || undefined,
            type: mType,
            feed: feed ?? undefined,
            album,
        });
    }

    const attachInfo = getFirstString(fields, 3);
    const isFinish = getFirstVarint(fields, 4) === 1;
    const musicUrl = getFirstString(fields, 5);
    return {
        ok: true,
        moments,
        attachInfo,
        hasMore: !isFinish && Boolean(attachInfo),
        musicUrl: musicUrl || undefined,
    };
}

/* ==================== 2. 留言板 & 贴贴 (TapTap) ==================== */

export function encodeGetMessageListReq(
    selfUin: string,
    hostUin: string,
    options?: { count?: number; attachInfo?: string },
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt("mqzone://arouse/msgboard"));
    writeStringField(body, 3, hostUin);
    writeVarintField(body, 4, options?.count ?? 20);
    if (options?.attachInfo && options.attachInfo.trim()) {
        writeStringField(body, 5, options.attachInfo.trim());
    }
    writeVarintField(body, 6, 0);
    writeVarintField(body, 7, 0);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetMessageListRsp(
    rspBytes: Uint8Array,
    hostUin: string,
): GetQzoneGuestbookResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, hostUin, messages: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            hostUin,
            messages: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取留言板失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, hostUin, messages: [], attachInfo: "", hasMore: false };
    }
    const messages: QzoneRecomFeedItem[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const wrapper = parseProtoFields(f.bytes);
            const rawFeed = wrapper ? getFirstBytes(wrapper, 1) : undefined;
            if (rawFeed) {
                const decoded = decodeRawStFeed(rawFeed, false);
                if (decoded) {
                    messages.push(decoded);
                }
            }
        }
    }
    const attachInfo = getFirstString(fields, 3);
    const isFinish = getFirstVarint(fields, 4) === 1;
    let summaryText = "";
    let noRightText = "";
    const metaBytes = getFirstBytes(fields, 5);
    if (metaBytes) {
        const mf = parseProtoFields(metaBytes);
        if (mf) {
            summaryText = getFirstString(mf, 2);
            noRightText = getFirstString(mf, 7);
        }
    }
    return {
        ok: true,
        hostUin,
        messages,
        attachInfo,
        hasMore: !isFinish && Boolean(attachInfo),
        summaryText: summaryText || undefined,
        noRightText: noRightText || undefined,
    };
}

export function encodeAddMessageReq(
    selfUin: string,
    hostUin: string,
    content: string,
    secret = false,
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt("mqzone://arouse/msgboard"));
    writeStringField(body, 2, hostUin);
    writeStringField(body, 3, selfUin);
    writeStringField(body, 4, content);
    writeVarintField(body, 5, 0);
    writeVarintField(body, 6, secret ? 1 : 0);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function encodeGetTaptapListReq(
    selfUin: string,
    hostUin: string,
    options?: { tabType?: "week" | "total"; attachInfo?: string; count?: number },
): Uint8Array {
    const body: number[] = [];
    writeStringField(body, 1, hostUin);
    writeVarintField(body, 2, options?.count ?? 20);
    if (options?.attachInfo && options.attachInfo.trim()) {
        writeStringField(body, 3, options.attachInfo.trim());
    }
    writeVarintField(body, 4, options?.tabType === "total" ? 1 : 0);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetTaptapListRsp(
    rspBytes: Uint8Array,
    hostUin: string,
    tabType: "week" | "total",
): GetQzoneTaptapListResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, hostUin, tabType, items: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            hostUin,
            tabType,
            items: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取贴贴列表失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, hostUin, tabType, items: [], attachInfo: "", hasMore: false };
    }
    const items: QzoneTapRankItem[] = [];
    for (const f of fields) {
        if (f.field !== 1 || !f.bytes)
            continue;
        const rf = parseProtoFields(f.bytes);
        if (!rf)
            continue;
        const tapUserBytes = getFirstBytes(rf, 1);
        const tuf = tapUserBytes ? parseProtoFields(tapUserBytes) : null;
        const userBytes = tuf ? getFirstBytes(tuf, 1) : undefined;
        const user = decodeBaseMetaUser(userBytes);
        const tags: string[] = [];
        if (tuf) {
            for (const tf of tuf) {
                if (tf.field === 2 && tf.bytes) {
                    const tagFields = parseProtoFields(tf.bytes);
                    const tagText = tagFields ? getFirstString(tagFields, 2) : "";
                    if (tagText) {
                        tags.push(tagText);
                    }
                }
            }
        }
        const rank = getFirstVarint(rf, 2);
        const count = getFirstVarint(rf, 3);
        const isTapped = getFirstVarint(rf, 4) === 1;
        let tip = "";
        let emojiId = "";
        const extBytes = getFirstBytes(rf, 5);
        if (extBytes) {
            const ef = parseProtoFields(extBytes);
            if (ef) {
                tip = getFirstString(ef, 2);
                emojiId = getFirstString(ef, 4);
            }
        }
        if (!user?.uin)
            continue;
        items.push({
            uin: user.uin,
            nickname: user.nickname,
            avatarUrl: user.avatarUrl || buildAvatarUrl(user.uin),
            rank: rank || items.length + 1,
            count,
            isTapped,
            tags,
            tip: tip || undefined,
            emojiId: emojiId || undefined,
        });
    }

    const hasMore = getFirstVarint(fields, 2) === 1;
    const attachInfo = getFirstString(fields, 3);
    const footerText = getFirstString(fields, 4);
    return {
        ok: true,
        hostUin,
        tabType,
        items,
        attachInfo,
        hasMore: hasMore && Boolean(attachInfo),
        footerText: footerText || undefined,
    };
}

export function encodeDoTapReq(
    selfUin: string,
    targetUin: string,
    options?: { tapType?: number; tapName?: string; count?: number },
): Uint8Array {
    const tapItem: number[] = [];
    writeVarintField(tapItem, 2, options?.tapType ?? 1);
    if (options?.tapName) {
        writeStringField(tapItem, 3, options.tapName);
    }

    const stTap: number[] = [];
    writeBytesField(stTap, 2, Uint8Array.from(tapItem));
    writeBytesField(stTap, 4, encodeUserStub(selfUin));
    writeBytesField(stTap, 5, encodeUserStub(targetUin));
    writeVarintField(stTap, 7, options?.count ?? 1);

    const body: number[] = [];
    writeBytesField(body, 1, Uint8Array.from(stTap));
    writeVarintField(body, 2, options?.count ?? 1);
    writeVarintField(body, 3, 1);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/* ==================== 3. 亲密空间 (IntimateSpace) ==================== */

export function encodeGetIntimateSpacesReq(selfUin: string, selfUid: string): Uint8Array {
    const body: number[] = [];
    if (selfUid || selfUin) {
        const userBuf: number[] = [];
        writeStringField(userBuf, 1, selfUid || selfUin);
        writeBytesField(body, 1, Uint8Array.from(userBuf));
    }
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

export function decodeGetIntimateSpacesRsp(rspBytes: Uint8Array): GetQzoneIntimateSpacesResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, spaces: [], error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, spaces: [], error: env.errMsg || `拉取亲密空间失败 (${env.retCode})` };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, spaces: [] };
    }
    const spaces: QzoneIntimateSpaceSummary[] = [];
    for (const f of fields) {
        if (f.field !== 1 || !f.bytes)
            continue;
        const sf = parseProtoFields(f.bytes);
        if (!sf)
            continue;
        const rawSpaceType = getFirstVarint(sf, 1);
        const spaceStatus = getFirstVarint(sf, 2);
        const spaceId = getFirstString(sf, 3);
        const recomReason = getFirstString(sf, 5);
        const rawTitle = getFirstString(sf, 6);
        const subtitle = getFirstString(sf, 7);
        const hasCheckinToday = getFirstVarint(sf, 9) === 1;
        const hasRecentPub = getFirstVarint(sf, 11) === 1;
        const rawRelationDays = getFirstVarint(sf, 13);

        const spaceType = resolveEffectiveIntimateSpaceType(rawSpaceType, spaceId);
        const { title, extractedDays } = sanitizeIntimateServerTitle(rawTitle, rawSpaceType, spaceType);
        const relationDays = rawRelationDays || extractedDays;

        // field 15 = RelationIcon { 1: relation_icon, 2: icon_description, 3: memberUid }
        let relationIcon = "";
        let relationLabel = "";
        const relIconBytes = getFirstBytes(sf, 15);
        if (relIconBytes) {
            const rif = parseProtoFields(relIconBytes);
            if (rif) {
                relationIcon = getFirstString(rif, 1);
                relationLabel = getFirstString(rif, 2);
            }
        }

        // field 16 = repeated PartnerInfo { 1: partner_type, 2: partner_icon }
        const partnerTypes: number[] = [];
        for (const pf of sf) {
            if (pf.field === 16 && pf.bytes) {
                const pFields = parseProtoFields(pf.bytes);
                if (pFields) {
                    const pType = getFirstVarint(pFields, 1);
                    if (pType)
                        partnerTypes.push(pType);
                    if (!relationLabel) {
                        const pIconBytes = getFirstBytes(pFields, 2);
                        const pif = pIconBytes ? parseProtoFields(pIconBytes) : null;
                        const pDesc = pif ? getFirstString(pif, 2) : "";
                        if (pDesc)
                            relationLabel = pDesc;
                    }
                }
            }
        }

        // field 17 = SpaceThemeInfo { 1: update_lable_color, 2: card_daytime_color, 3: card_night_color }
        let themeColor = "";
        const themeBytes = getFirstBytes(sf, 17);
        if (themeBytes) {
            const tf = parseProtoFields(themeBytes);
            if (tf) {
                themeColor = getFirstString(tf, 1) || getFirstString(tf, 2);
            }
        }

        const members: QzoneIntimateMember[] = [];
        for (const mf of sf) {
            if (mf.field === 4 && mf.bytes) {
                const m = decodeBaseMetaUser(mf.bytes);
                if (m)
                    members.push(m);
            }
        }
        if (!spaceId)
            continue;
        spaces.push({
            spaceId,
            spaceType,
            spaceTypeLabel: relationLabel || getIntimateSpaceTypeLabel(spaceType),
            spaceStatus,
            title: title || "",
            subtitle: subtitle || recomReason || "",
            relationDays,
            hasCheckinToday,
            hasRecentPub: hasRecentPub || undefined,
            relationLabel: relationLabel || undefined,
            relationIcon: relationIcon || undefined,
            themeColor: themeColor || undefined,
            partnerTypes: partnerTypes.length > 0 ? partnerTypes : undefined,
            members,
        });
    }
    return { ok: true, spaces };
}

export function encodeGetIntimateHeadReq(selfUin: string, spaceId: string): Uint8Array {
    const body: number[] = [];
    writeStringField(body, 1, spaceId);
    writeVarintField(body, 2, 0);
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

export function decodeGetIntimateHeadRsp(
    rspBytes: Uint8Array,
    spaceId: string,
): GetQzoneIntimateHeadResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return {
            ok: false,
            spaceId,
            title: "",
            spaceType: 0,
            spaceTypeLabel: "亲密空间",
            relationMsg: "",
            relationDays: 0,
            anniversaryTimestamp: 0,
            bgImageLight: "",
            bgImageDark: "",
            members: [],
            error: "响应解析失败",
        };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            spaceId,
            title: "",
            spaceType: 0,
            spaceTypeLabel: "亲密空间",
            relationMsg: "",
            relationDays: 0,
            anniversaryTimestamp: 0,
            bgImageLight: "",
            bgImageDark: "",
            members: [],
            error: env.errMsg || `拉取亲密空间主页失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const title = getFirstString(fields, 1);
    const members: QzoneIntimateMember[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const m = decodeBaseMetaUser(f.bytes);
            if (m)
                members.push(m);
        }
    }
    const relationMsg = getFirstString(fields, 3);
    const bgImageLight = getFirstString(fields, 7);
    const bgImageDark = getFirstString(fields, 8);
    const relationDays = getFirstVarint(fields, 10);
    const rawSpaceType = getFirstVarint(fields, 12);
    const spaceType = resolveEffectiveIntimateSpaceType(rawSpaceType, spaceId);
    const anniversaryTs = getFirstVarint(fields, 17) || getFirstVarint(fields, 15);
    return {
        ok: true,
        spaceId,
        title: title || getIntimateSpaceTypeLabel(spaceType),
        spaceType,
        spaceTypeLabel: getIntimateSpaceTypeLabel(spaceType),
        relationMsg,
        relationDays,
        anniversaryTimestamp: anniversaryTs,
        bgImageLight,
        bgImageDark,
        members,
    };
}

export function encodeGetIntimateFeedsReq(
    selfUin: string,
    spaceId: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    writeStringField(body, 2, spaceId);
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 3, attachInfo.trim());
    }
    writeVarintField(body, 4, 0);
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

export function decodeGetIntimateFeedsRsp(
    rspBytes: Uint8Array,
    spaceId: string,
): GetQzoneIntimateFeedsResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, spaceId, feeds: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            spaceId,
            feeds: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取亲密空间动态失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const feeds: QzoneRecomFeedItem[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const cf = parseProtoFields(f.bytes);
            const rawFeed = cf ? getFirstBytes(cf, 1) : undefined;
            if (rawFeed) {
                const decoded = decodeRawStFeed(rawFeed, false);
                if (decoded) {
                    decoded.intimateSpaceId = spaceId;
                    feeds.push(decoded);
                }
            }
        }
    }
    const attachInfo = getFirstString(fields, 3);
    const hasMore = getFirstVarint(fields, 4) === 1;
    return {
        ok: true,
        spaceId,
        feeds,
        attachInfo,
        hasMore: hasMore && Boolean(attachInfo),
    };
}

export function encodeGetIntimateAlbumsReq(
    selfUin: string,
    spaceId: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    writeStringField(body, 1, spaceId);
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 2, attachInfo.trim());
    }
    writeVarintField(body, 3, 0);
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

export function decodeGetIntimateAlbumsRsp(
    rspBytes: Uint8Array,
    spaceId: string,
): GetQzoneIntimateAlbumsResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, spaceId, albums: [], albumNum: 0, attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            spaceId,
            albums: [],
            albumNum: 0,
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取亲密相册失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const albums: QzoneIntimateAlbumItem[] = [];
    for (const f of fields) {
        if (f.field !== 1 || !f.bytes)
            continue;
        const af = parseProtoFields(f.bytes);
        if (!af)
            continue;
        const albumId = getFirstString(af, 1);
        const name = getFirstString(af, 3);
        const desc = getFirstString(af, 4);
        const createTime = getFirstVarint(af, 5);
        const modifyTime = getFirstVarint(af, 6);
        const uploadNumber = getFirstVarint(af, 8);
        const coverMedia = getFirstBytes(af, 9) ? decodeMediaItem(getFirstBytes(af, 9)!, albumId) : null;
        const creator = decodeBaseMetaUser(getFirstBytes(af, 10));
        if (!albumId)
            continue;
        albums.push({
            albumId,
            name: name || "未命名相册",
            desc,
            uploadNumber,
            createTime,
            modifyTime,
            coverUrl: coverMedia?.thumbUrl || "",
            creatorNick: creator?.nickname || "",
        });
    }
    const attachInfo = getFirstString(fields, 2);
    const hasMore = getFirstVarint(fields, 3) === 1;
    const albumNum = getFirstVarint(fields, 5) || albums.length;
    return {
        ok: true,
        spaceId,
        albums,
        albumNum,
        attachInfo,
        hasMore: hasMore && Boolean(attachInfo),
    };
}

export function encodeGetIntimateAlbumMediasReq(
    selfUin: string,
    spaceId: string,
    albumId: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, 0);
    writeStringField(body, 2, spaceId);
    writeStringField(body, 3, albumId);
    writeVarintField(body, 4, 0);
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 5, attachInfo.trim());
    }
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

export function decodeGetIntimateAlbumMediasRsp(
    rspBytes: Uint8Array,
    spaceId: string,
    albumId: string,
): GetQzoneIntimateAlbumMediasResult {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, spaceId, albumId, albumName: "", medias: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            spaceId,
            albumId,
            albumName: "",
            medias: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取相册照片失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const medias: QzoneRecomMediaItem[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const item = decodeMediaItem(f.bytes, albumId);
            if (item) {
                medias.push(item);
            }
        }
    }
    let albumName = "";
    const albumInfoBytes = getFirstBytes(fields, 3);
    if (albumInfoBytes) {
        const af = parseProtoFields(albumInfoBytes);
        if (af) {
            albumName = getFirstString(af, 3);
        }
    }
    const attachInfo = getFirstString(fields, 6);
    const hasMore = getFirstVarint(fields, 8) === 1;
    return {
        ok: true,
        spaceId,
        albumId,
        albumName,
        medias,
        attachInfo,
        hasMore: hasMore && Boolean(attachInfo),
    };
}

function buildIntimateFeedStub(
    spaceId: string,
    feedId: string,
    feedUin: string,
    appid = 311,
    createdAt = 0,
): Uint8Array {
    const cellCommon: number[] = [];
    writeVarintField(cellCommon, 1, appid || 311);
    if (createdAt > 0) {
        writeVarintField(cellCommon, 3, createdAt);
    }
    writeStringField(cellCommon, 4, feedId);

    const cellUser: number[] = [];
    writeBytesField(cellUser, 1, encodeUserStub(feedUin));

    const cellSpace: number[] = [];
    writeStringField(cellSpace, 1, spaceId);

    const feed: number[] = [];
    writeBytesField(feed, 1, Uint8Array.from(cellCommon));
    writeBytesField(feed, 2, Uint8Array.from(cellUser));
    writeBytesField(feed, 10, Uint8Array.from(cellSpace));
    return Uint8Array.from(feed);
}

export function encodeIntimateDoLikeReq(
    selfUin: string,
    selfUid: string,
    options: {
        spaceId: string;
        feedId: string;
        feedUin: string;
        appid?: number;
        createdAt?: number;
        like: boolean;
    },
): Uint8Array {
    const status = options.like ? 1 : 0;
    const likeObj: number[] = [];
    writeStringField(likeObj, 1, options.feedId);
    writeVarintField(likeObj, 3, status);
    writeBytesField(likeObj, 4, encodeUserStub(selfUin, selfUid));
    writeVarintField(likeObj, 5, status);

    const body: number[] = [];
    writeVarintField(body, 2, status);
    writeBytesField(body, 3, Uint8Array.from(likeObj));
    writeBytesField(
        body,
        4,
        buildIntimateFeedStub(options.spaceId, options.feedId, options.feedUin, options.appid, options.createdAt),
    );
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

export function encodeIntimateDoCommentReq(
    selfUin: string,
    selfUid: string,
    options: {
        spaceId: string;
        feedId: string;
        feedUin: string;
        appid?: number;
        createdAt?: number;
        content: string;
    },
): Uint8Array {
    const commentObj: number[] = [];
    writeStringField(commentObj, 1, "");
    writeBytesField(commentObj, 2, encodeUserStub(selfUin, selfUid));
    writeBytesField(commentObj, 3, encodeRichMsgText(options.content));
    writeVarintField(commentObj, 4, Math.floor(Date.now() / 1000));
    writeStringField(commentObj, 7, `${selfUin}_${Date.now()}`);

    const body: number[] = [];
    writeVarintField(body, 2, 1); // ACTION_TYPE_ADD
    writeBytesField(body, 3, Uint8Array.from(commentObj));
    writeBytesField(
        body,
        4,
        buildIntimateFeedStub(options.spaceId, options.feedId, options.feedUin, options.appid, options.createdAt),
    );
    return encodeIntimateEnvelope(Uint8Array.from(body), selfUin);
}

/* ==================== 4. 空间话题 / 标签广场 ==================== */

export function encodeGetTagHeadV3Req(selfUin: string, tagId: string): Uint8Array {
    const body: number[] = [];
    writeStringField(body, 1, tagId);
    writeVarintField(body, 2, 0);
    writeVarintField(body, 3, 0);
    writeVarintField(body, 4, 0);
    return encodeQzoneV3Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetTagHeadV3Rsp(rspBytes: Uint8Array, fallbackTagId: string): QzoneTagHeadInfo | null {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env || env.retCode !== 0 || env.body.length === 0)
        return null;
    const fields = parseProtoFields(env.body);
    if (!fields)
        return null;
    const tagId = getFirstString(fields, 1) || fallbackTagId;
    const tagName = getFirstString(fields, 2);
    const cornerTagType = getFirstString(fields, 3);
    let viewCount = 0;
    let feedCount = 0;
    const descParts: string[] = [];
    const popBytes = getFirstBytes(fields, 4);
    if (popBytes) {
        const pf = parseProtoFields(popBytes);
        if (pf) {
            for (const f of pf) {
                if (f.field === 2 && f.bytes) {
                    const s = bytesToUtf8(f.bytes).trim();
                    if (s)
                        descParts.push(s);
                }
            }
            feedCount = getFirstVarint(pf, 4);
            viewCount = getFirstVarint(pf, 5);
        }
    }
    const tagImage = getFirstString(fields, 5);
    const tagCover = getFirstString(fields, 6);
    const tagIntro = getFirstString(fields, 10);
    const tagCoverDark = getFirstString(fields, 12);
    if (!tagName && !tagIntro && !tagCover)
        return null;
    return {
        tagId,
        tagName: tagName || fallbackTagId,
        tagIntro,
        tagCover,
        tagCoverDark,
        tagImage,
        cornerTagType,
        popularityDesc: descParts.length > 0 ? descParts.join(" · ") : undefined,
        viewCount: viewCount || undefined,
        feedCount: feedCount || undefined,
    };
}

export function encodeGetTagFeedsV4Req(
    selfUin: string,
    tagId: string,
    options?: { attachInfo?: string; tabType?: number; isPreview?: boolean },
): Uint8Array {
    const extBuf: number[] = [];
    const schemaUrl = `mqzone://arouse/eventtagpage?eventtag=${encodeURIComponent(tagId)}&pagetype=v2`;
    writeBytesField(extBuf, 1, encodeMapEntry("schema_info", schemaUrl));

    const body: number[] = [];
    writeBytesField(body, 1, Uint8Array.from(extBuf));
    if (options?.attachInfo && options.attachInfo.trim()) {
        writeStringField(body, 2, options.attachInfo.trim());
    }
    writeStringField(body, 3, tagId);
    if (options?.isPreview) {
        writeVarintField(body, 4, 1);
    }
    const tabType = options?.tabType ?? 0;
    if (tabType !== 0) {
        writeVarintField(body, 5, tabType);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetTagFeedsV4Rsp(
    rspBytes: Uint8Array,
    options?: { isPreview?: boolean; prevAttachInfo?: string },
): {
    ok: boolean;
    retCode: number;
    rawFeedCount: number;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, retCode: -1, rawFeedCount: 0, feeds: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            retCode: env.retCode,
            rawFeedCount: 0,
            feeds: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取话题动态失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const attachInfo = getFirstString(fields, 2);
    const feeds: QzoneRecomFeedItem[] = [];
    let rawFeedCount = 0;
    for (const f of fields) {
        if (f.field === 3 && f.bytes) {
            rawFeedCount += 1;
            const decoded = decodeRawStFeed(f.bytes, false);
            if (decoded) {
                feeds.push(decoded);
            }
        }
    }
    // ec1.ax field 4 为 has_finish；is_preview=true 时服务端对常规 reader 置 has_finish=1，但仍通过 preview_attach=<cursor> 支持完整翻页
    const hasFinish = getFirstVarint(fields, 4) === 1;
    const prevAttach = (options?.prevAttachInfo || "").trim();
    const hasPreviewCursor = /(?:^|&)preview_attach=[^&]+/.test(attachInfo);
    const hasMore = options?.isPreview
        ? Boolean(hasPreviewCursor && feeds.length > 0 && attachInfo !== prevAttach)
        : Boolean(!hasFinish && attachInfo && attachInfo !== prevAttach);
    return {
        ok: true,
        retCode: 0,
        rawFeedCount,
        feeds,
        attachInfo,
        hasMore,
    };
}

export function encodeGetTagFeedsV3Req(
    selfUin: string,
    tagId: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 2, attachInfo.trim());
    }
    writeStringField(body, 3, tagId);
    return encodeQzoneV3Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetTagFeedsV3Rsp(rspBytes: Uint8Array): {
    ok: boolean;
    retCode: number;
    rawFeedCount: number;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, retCode: -1, rawFeedCount: 0, feeds: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            retCode: env.retCode,
            rawFeedCount: 0,
            feeds: [],
            attachInfo: "",
            hasMore: false,
            error: env.errMsg || `拉取话题动态失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const attachInfo = getFirstString(fields, 2);
    const feeds: QzoneRecomFeedItem[] = [];
    let rawFeedCount = 0;
    for (const f of fields) {
        if (f.field === 3 && f.bytes) {
            rawFeedCount += 1;
            const decoded = decodeRawStFeed(f.bytes, false);
            if (decoded) {
                feeds.push(decoded);
            }
        }
    }
    const hasFinish = getFirstVarint(fields, 4) === 1;
    return {
        ok: true,
        retCode: 0,
        rawFeedCount,
        feeds,
        attachInfo,
        hasMore: !hasFinish && Boolean(attachInfo),
    };
}

/* ==================== 5. 空间照片 AI 超分修复 ==================== */

export function encodeDoSuperResReq(
    selfUin: string,
    options: { albumId: string; lloc: string; url: string; taskId?: string },
): Uint8Array {
    const body: number[] = [];
    if (options.albumId) {
        writeStringField(body, 1, options.albumId);
    }
    if (options.lloc) {
        writeStringField(body, 2, options.lloc);
    }
    writeStringField(body, 3, options.url);
    if (options.taskId) {
        writeStringField(body, 4, options.taskId);
    }
    return encodeQzoneV3Envelope(Uint8Array.from(body), selfUin);
}

export function decodeDoSuperResRsp(rspBytes: Uint8Array): {
    ok: boolean;
    taskId: string;
    expectedTimeMs: number;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, taskId: "", expectedTimeMs: 0, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, taskId: "", expectedTimeMs: 0, error: env.errMsg || `超分任务提交失败 (${env.retCode})` };
    }
    const fields = parseProtoFields(env.body) ?? [];
    const expectedTimeMs = getFirstVarint(fields, 1);
    const taskId = getFirstString(fields, 2);
    if (!taskId) {
        return { ok: false, taskId: "", expectedTimeMs: 0, error: "未返回超分任务 ID" };
    }
    return { ok: true, taskId, expectedTimeMs };
}

export function encodeQuerySuperResReq(selfUin: string, taskId: string): Uint8Array {
    const body: number[] = [];
    writeStringField(body, 1, taskId);
    return encodeQzoneV3Envelope(Uint8Array.from(body), selfUin);
}

export function decodeQuerySuperResRsp(
    rspBytes: Uint8Array,
    taskId: string,
): {
    ok: boolean;
    taskId: string;
    status: number;
    nextRetryMs: number;
    srUrl: string;
    srWidth: number;
    srHeight: number;
    srSize: number;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, taskId, status: 3, nextRetryMs: 0, srUrl: "", srWidth: 0, srHeight: 0, srSize: 0, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return {
            ok: false,
            taskId,
            status: 3,
            nextRetryMs: 0,
            srUrl: "",
            srWidth: 0,
            srHeight: 0,
            srSize: 0,
            error: env.errMsg || `查询超分状态失败 (${env.retCode})`,
        };
    }
    const fields = parseProtoFields(env.body) ?? [];
    return {
        ok: true,
        taskId,
        status: getFirstVarint(fields, 1),
        nextRetryMs: getFirstVarint(fields, 2),
        srUrl: getFirstString(fields, 3),
        srSize: getFirstVarint(fields, 4),
        srWidth: getFirstVarint(fields, 5),
        srHeight: getFirstVarint(fields, 6),
    };
}

// Keep unused imports clean
void encodeMapEntry;
void decodeStImage;
