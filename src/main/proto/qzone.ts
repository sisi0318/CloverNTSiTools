import type {
    QzoneFollowUserItem,
    QzoneRecomCommentItem,
    QzoneRecomFeedItem,
    QzoneRecomMediaItem,
    QzoneRecomReplyItem,
    QzoneTagRef,
} from "../../shared";
import type { ProtoField } from "./oidb";

import { Buffer } from "node:buffer";
import {
    parseProtoFields,
    writeBytesField,
    writeStringField,
    writeVarintField,
} from "./oidb";

export const QZONE_V4_GET_PUBLIC_RECOM_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetPublicRecomFeeds";
export const QZONE_V4_GET_FRIEND_FEEDS_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetFriendFeeds";
export const QZONE_V4_GET_PUBLIC_FEED_LIST_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetPublicFeedList";
export const QZONE_V4_GET_MAIN_PAGE_FEEDS_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetMainPageFeeds";
export const QZONE_V4_GET_FEED_DETAIL_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetFeedDetail";
export const QZONE_V4_UPVOTE_CMD
    = "QzoneV4Service.trpc.public_qzone.interaction.UFOComment.Upvote";
export const QZONE_V4_DOWNVOTE_CMD
    = "QzoneV4Service.trpc.public_qzone.interaction.UFOComment.Downvote";
export const QZONE_V4_DO_LIKE_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.DoLike";
export const QZONE_V4_UNLIKE_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.UnLike";
export const QZONE_V4_ADD_COMMENT_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.AddComment";
export const QZONE_V4_ADD_REPLY_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.AddReply";
export const QZONE_V4_DELETE_COMMENT_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.DeleteComment";
export const QZONE_V4_DELETE_REPLY_CMD
    = "QzoneV4Service.trpc.qzone.interaction_writer.InteractionWriter.DeleteReply";
export const QZONE_V4_FORWARD_FEED_CMD
    = "QzoneV4Service.trpc.qzone.feeds_writer.FeedsWriter.ForwardFeed";
export const QZONE_V4_ADD_FAV_CMD
    = "QzoneV4Service.trpc.qzone.feeds_writer.FeedsWriter.AddFav";
export const QZONE_V4_FOLLOW_CMD
    = "QzoneV4Service.trpc.public_qzone.relation.RelationService.Follow";
export const QZONE_V4_UNFOLLOW_CMD
    = "QzoneV4Service.trpc.public_qzone.relation.RelationService.Unfollow";
export const QZONE_V4_BLOCK_CMD
    = "QzoneV4Service.trpc.public_qzone.relation.RelationService.Block";
export const QZONE_V4_GET_FOLLOWING_LIST_CMD
    = "QzoneV4Service.trpc.public_qzone.relation.RelationService.GetFollowingList";
export const QZONE_V4_GET_FOLLOWER_LIST_CMD
    = "QzoneV4Service.trpc.public_qzone.relation.RelationService.GetFollowerList";
export const QZONE_V4_GET_FOLLOW_SUMMARY_CMD
    = "QzoneV4Service.trpc.public_qzone.relation.RelationService.GetUserFollowSummary";
export const QZONE_V4_REPORT_ACTION_CMD
    = "QzoneV4Service.trpc.public_qzone.recommend.Report.Action";
export const QZONE_V4_SET_RCMD_SWITCH_CMD
    = "QzoneV4Service.trpc.public_qzone.recommend.Recommend.SetRcmdSwitch";
export const QZONE_V4_GET_CONTRIBUTE_FEEDS_CMD
    = "QzoneV4Service.trpc.qqappai.qzone_metric_filter.PublicMetricFilter.GetContributeFeedsNew";
export const QZONE_V4_SET_FEED_STATUS_CMD
    = "QzoneV4Service.trpc.qqappai.qzone_archive.FeedStatusService.SetFeedStatus";

const QZONE_QUA = "V1_AND_SQ_9.3.95_17260_YYB_D";
const QZONE_DEVICE_INFO
    = "m=M2012K11AC&o=14&a=34&sd=0&c64=1&sc=1&p=1080*2400&f=Xiaomi&sharpP=1&n=wifi&support_xsj_live=true&client_mod=default&coordtype=0&timezone=+8,id:Asia/Shanghai&is_teenager_mod=0&is_care_mod=0&feeds_new_style=1&feed_in_tab=0";
const PUBLIC_RECOM_REFER = "mqzone://arouse/publicrecommend/feeds?source=12";
const FRIEND_FEEDS_REFER = "mqzone://arouse/activefeed";

let envelopeSeq = 1;

function nextSeq(): number {
    envelopeSeq = (envelopeSeq % 0x7fff_ff00) + 1;
    return envelopeSeq;
}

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
    if (v === undefined) {
        return 0;
    }
    return Number(BigInt.asIntN(64, v));
}

function getFirstUint64String(fields: ProtoField[], num: number): string {
    const v = fields.find(f => f.field === num && f.varint !== undefined)?.varint;
    if (v === undefined || v <= 0n) {
        return "";
    }
    return BigInt.asUintN(64, v).toString();
}

export function buildCommonExt(refer: string): Uint8Array {
    const extBuf: number[] = [];
    writeBytesField(extBuf, 1, encodeMapEntry("refer", refer));
    return Uint8Array.from(extBuf);
}

export function encodeRichMsgText(text: string): Uint8Array {
    const buf: number[] = [];
    writeVarintField(buf, 1, 0);
    writeStringField(buf, 2, text);
    return Uint8Array.from(buf);
}

export function encodeUserStub(uin: string, uid?: string): Uint8Array {
    const buf: number[] = [];
    if (uid && uid.trim()) {
        writeStringField(buf, 1, uid.trim());
    }
    else if (uin) {
        writeStringField(buf, 1, uin);
    }
    if (uin) {
        writeStringField(buf, 13, uin);
    }
    return Uint8Array.from(buf);
}

export function buildAvatarUrl(uin: string): string {
    const clean = uin.trim();
    if (!/^\d+$/.test(clean) || clean === "0") {
        return "";
    }
    return `https://q1.qlogo.cn/g?b=qq&nk=${clean}&s=100`;
}

export function encodeMapEntry(key: string, value: string): Uint8Array {
    const buf: number[] = [];
    writeStringField(buf, 1, key);
    writeStringField(buf, 2, value);
    return Uint8Array.from(buf);
}

/**
 * 封装 QzoneV4Service / QzoneV3Service / IntimateSpace 通用 tRPC (StQWebReq) 外层信封。
 */
export function encodeQzoneEnvelope(
    innerBody: Uint8Array,
    selfUin: string,
    extEntries?: Array<[string, string]>,
): Uint8Array {
    const out: number[] = [];
    const seq = nextSeq();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const traceId = `${selfUin || "0"}_${Date.now()}_${rand}`;

    writeVarintField(out, 1, seq);
    writeStringField(out, 2, QZONE_QUA);
    writeStringField(out, 3, QZONE_DEVICE_INFO);
    writeBytesField(out, 4, innerBody);
    writeStringField(out, 5, traceId);
    if (extEntries) {
        for (const [k, v] of extEntries) {
            writeBytesField(out, 10, encodeMapEntry(k, v));
        }
    }
    return Uint8Array.from(out);
}

export function encodeQzoneV4Envelope(
    innerBody: Uint8Array,
    selfUin: string,
): Uint8Array {
    return encodeQzoneEnvelope(innerBody, selfUin, [["fc-appid", "101"]]);
}

export interface DecodedQzoneV4Envelope {
    seq: number;
    retCode: number;
    errMsg: string;
    body: Uint8Array;
}

export function decodeQzoneV4Envelope(
    data: Uint8Array,
): DecodedQzoneV4Envelope | null {
    if (!data || data.length === 0) {
        return null;
    }
    const fields = parseProtoFields(data);
    if (!fields) {
        return null;
    }
    return {
        seq: getFirstVarint(fields, 1),
        retCode: getFirstVarint(fields, 2),
        errMsg: getFirstString(fields, 3),
        body: getFirstBytes(fields, 4) ?? new Uint8Array(0),
    };
}

/**
 * 编码 GetPublicRecomFeeds 请求（空友爱看列表 + 翻页）。
 */
export function encodeGetPublicRecomFeedsReq(
    selfUin: string,
    options?: { attachInfo?: string; refreshId?: string },
): { packet: Uint8Array; refreshId: string } {
    const refreshId = (options?.refreshId || "").trim() || `${selfUin || "0"}_${Date.now()}`;
    const extBuf: number[] = [];
    writeBytesField(extBuf, 1, encodeMapEntry("refer", PUBLIC_RECOM_REFER));

    const body: number[] = [];
    writeBytesField(body, 1, Uint8Array.from(extBuf));
    if (options?.attachInfo && options.attachInfo.trim()) {
        writeStringField(body, 2, options.attachInfo.trim());
    }
    writeStringField(body, 7, refreshId);
    writeVarintField(body, 11, 0);
    writeVarintField(body, 12, 0);

    return {
        packet: encodeQzoneV4Envelope(Uint8Array.from(body), selfUin),
        refreshId,
    };
}

/**
 * 编码 GetFeedDetail 请求（说说详情 + 全量评论列表）。
 */
export function encodeGetFeedDetailReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
    recomInfoBytes?: Uint8Array,
    attachInfo?: string,
): Uint8Array {
    const extBuf: number[] = [];
    writeBytesField(extBuf, 1, encodeMapEntry("refer", PUBLIC_RECOM_REFER));

    const body: number[] = [];
    writeBytesField(body, 1, Uint8Array.from(extBuf));
    writeBytesField(body, 2, unionIdBytes);
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 3, attachInfo.trim());
    }
    writeVarintField(body, 7, 3);
    if (recomInfoBytes && recomInfoBytes.length > 0) {
        writeBytesField(body, 9, recomInfoBytes);
    }
    writeVarintField(body, 10, 0);

    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

function decodeUser(bytes: Uint8Array | undefined): {
    uin: string;
    nickname: string;
    isFollowed: boolean;
} {
    if (!bytes || bytes.length === 0) {
        return { uin: "", nickname: "", isFollowed: false };
    }
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return { uin: "", nickname: "", isFollowed: false };
    }
    const nickname = getFirstString(fields, 2);
    const uin = getFirstString(fields, 13) || getFirstString(fields, 1);
    let isFollowed = false;
    const followBytes = getFirstBytes(fields, 22);
    if (followBytes) {
        const ff = parseProtoFields(followBytes);
        if (ff) {
            isFollowed = getFirstVarint(ff, 1) === 1;
        }
    }
    return { uin, nickname, isFollowed };
}

function decodeRichTextWithTags(
    fields: ProtoField[],
    fieldNum: number,
): { text: string; tags: QzoneTagRef[] } {
    const parts: string[] = [];
    const tags: QzoneTagRef[] = [];
    const seenTag = new Set<string>();
    const pushTag = (tagId: string, rawName: string): void => {
        const cleanName = rawName.replace(/^#+|#+$/g, "").trim();
        const cleanId = tagId.trim();
        if (!cleanName && !cleanId)
            return;
        const key = `${cleanId || cleanName}`.toLowerCase();
        if (seenTag.has(key))
            return;
        seenTag.add(key);
        tags.push({ tagId: cleanId || cleanName, name: cleanName || cleanId });
    };

    for (const f of fields) {
        if (f.field !== fieldNum || !f.bytes) {
            continue;
        }
        const sf = parseProtoFields(f.bytes);
        if (!sf) {
            continue;
        }
        const segType = getFirstVarint(sf, 1);
        const text = bytesToUtf8(getFirstBytes(sf, 2));
        const nameField = getFirstString(sf, 4);
        const urlField = getFirstString(sf, 6);
        if (text) {
            parts.push(text);
        }
        if (urlField) {
            const m = urlField.match(/[?&](?:eventtag|tag_id|tagid|id)=([^&]+)/i);
            if (m?.[1] && (urlField.includes("tag") || urlField.includes("topic") || text.includes("#") || segType === 5)) {
                try {
                    pushTag(decodeURIComponent(m[1]), text || nameField);
                }
                catch {
                    pushTag(m[1], text || nameField);
                }
            }
        }
        else if (text && /^#[^#\r\n]{1,36}#?$/.test(text.trim())) {
            const clean = text.trim().replace(/^#+|#+$/g, "").trim();
            if (clean) {
                pushTag(nameField || clean, clean);
            }
        }
    }

    const joined = parts.join("").trim();
    // 兜底提取正文中的 #话题#
    if (joined.includes("#")) {
        const rx = /#([^#\r\n]{1,32})#/g;
        let m = rx.exec(joined);
        while (m) {
            const tagName = (m[1] || "").trim();
            if (tagName && !/^\d+$/.test(tagName)) {
                pushTag(tagName, tagName);
            }
            m = rx.exec(joined);
        }
    }
    return { text: joined, tags };
}

function decodeRichTextSegments(fields: ProtoField[], fieldNum: number): string {
    return decodeRichTextWithTags(fields, fieldNum).text;
}

function decodePhotoSpecUrl(bytes: Uint8Array | undefined): {
    url: string;
    width: number;
    height: number;
} | null {
    if (!bytes || bytes.length === 0) {
        return null;
    }
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return null;
    }
    const url = getFirstString(fields, 1);
    if (!url || !/^https?:\/\//i.test(url)) {
        return null;
    }
    return {
        url,
        width: getFirstVarint(fields, 2),
        height: getFirstVarint(fields, 3),
    };
}

export function decodeStImage(bytes: Uint8Array | undefined): {
    thumbUrl: string;
    originUrl: string;
    width: number;
    height: number;
    lloc?: string;
} | null {
    if (!bytes || bytes.length === 0) {
        return null;
    }
    const pf = parseProtoFields(bytes);
    if (!pf) {
        return null;
    }
    const lloc = getFirstString(pf, 3) || getFirstString(pf, 2) || undefined;

    const specs = new Map<number, { url: string; width: number; height: number }>();
    for (const f of pf) {
        if (f.field === 4 && f.bytes) {
            const sp = parseProtoFields(f.bytes);
            if (sp) {
                const specType = getFirstVarint(sp, 1);
                const pic = decodePhotoSpecUrl(getFirstBytes(sp, 2));
                if (pic) {
                    specs.set(specType, pic);
                }
            }
        }
    }
    const cur = decodePhotoSpecUrl(getFirstBytes(pf, 5));
    const origin = specs.get(1) ?? specs.get(5) ?? cur ?? specs.get(6);
    const thumb = specs.get(5) ?? cur ?? specs.get(6) ?? specs.get(1);
    if (origin || thumb) {
        return {
            thumbUrl: thumb?.url || origin?.url || "",
            originUrl: origin?.url || thumb?.url || "",
            width: origin?.width || thumb?.width || 0,
            height: origin?.height || thumb?.height || 0,
            lloc,
        };
    }

    const direct = decodePhotoSpecUrl(bytes);
    if (direct) {
        return {
            thumbUrl: direct.url,
            originUrl: direct.url,
            width: direct.width,
            height: direct.height,
            lloc,
        };
    }
    return null;
}

function findHttpUrlInFields(fields: ProtoField[], excludeUrls: Set<string>): string {
    for (const f of fields) {
        if (!f.bytes || f.bytes.length < 8) {
            continue;
        }
        const s = bytesToUtf8(f.bytes).trim();
        if (/^https?:\/\//i.test(s) && !excludeUrls.has(s)) {
            return s;
        }
        const sub = parseProtoFields(f.bytes);
        if (sub) {
            for (const sf of sub) {
                if (sf.bytes && sf.bytes.length >= 8) {
                    const ss = bytesToUtf8(sf.bytes).trim();
                    if (/^https?:\/\//i.test(ss) && !excludeUrls.has(ss)) {
                        return ss;
                    }
                }
            }
        }
    }
    return "";
}

export function decodeMediaItem(bytes: Uint8Array, albumId?: string): QzoneRecomMediaItem | null {
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return null;
    }
    const mediaType = getFirstVarint(fields, 1);
    const photoBytes = getFirstBytes(fields, 2);
    const videoBytes = getFirstBytes(fields, 3);

    let thumbUrl = "";
    let originUrl = "";
    let width = 0;
    let height = 0;
    let lloc: string | undefined;

    const photo = decodeStImage(photoBytes);
    if (photo) {
        thumbUrl = photo.thumbUrl;
        originUrl = photo.originUrl;
        width = photo.width;
        height = photo.height;
        lloc = photo.lloc;
    }

    let videoUrl = "";
    let duration = 0;
    if (videoBytes) {
        const vf = parseProtoFields(videoBytes);
        if (vf) {
            if (!thumbUrl) {
                const coverPic = decodeStImage(getFirstBytes(vf, 3))
                    ?? decodeStImage(getFirstBytes(vf, 4))
                    ?? (() => {
                        for (const f of vf) {
                            if (f.bytes) {
                                const parsed = decodeStImage(f.bytes);
                                if (parsed) {
                                    return parsed;
                                }
                            }
                        }
                        return null;
                    })();
                if (coverPic) {
                    thumbUrl = coverPic.thumbUrl;
                    originUrl = originUrl || coverPic.originUrl;
                    width = width || coverPic.width;
                    height = height || coverPic.height;
                }
            }
            const exclude = new Set<string>([thumbUrl, originUrl].filter(Boolean));
            const directCandidate = getFirstString(vf, 2) || getFirstString(vf, 1);
            if (/^https?:\/\//i.test(directCandidate) && !exclude.has(directCandidate)) {
                videoUrl = directCandidate;
            }
            else {
                videoUrl = findHttpUrlInFields(vf, exclude);
            }
            duration = getFirstVarint(vf, 6) || getFirstVarint(vf, 5);
            if (!width) {
                width = getFirstVarint(vf, 4);
            }
            if (!height) {
                height = getFirstVarint(vf, 5);
            }
        }
    }

    if (!thumbUrl && !originUrl && !videoUrl) {
        return null;
    }

    return {
        type: mediaType === 1 || Boolean(videoUrl) ? "video" : "image",
        thumbUrl: thumbUrl || originUrl,
        originUrl: originUrl || thumbUrl,
        width,
        height,
        videoUrl: videoUrl || undefined,
        duration: duration || undefined,
        albumId: albumId || undefined,
        lloc,
    };
}

function decodeReplyItem(bytes: Uint8Array): QzoneRecomReplyItem | null {
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return null;
    }
    const id = getFirstString(fields, 1);
    const author = decodeUser(getFirstBytes(fields, 2));
    const content = decodeRichTextSegments(fields, 3);
    const createdAt = getFirstVarint(fields, 4);
    const target = decodeUser(getFirstBytes(fields, 6));

    let likeCount = 0;
    let isLiked = false;
    let likeKey = "";
    const likeBytes = getFirstBytes(fields, 7);
    if (likeBytes) {
        const lf = parseProtoFields(likeBytes);
        if (lf) {
            likeKey = getFirstString(lf, 1);
            likeCount = getFirstVarint(lf, 2);
            isLiked = getFirstVarint(lf, 3) === 1;
        }
    }

    if (!content && !author.nickname) {
        return null;
    }
    return {
        id: id || `${author.uin}_${createdAt}`,
        uin: author.uin,
        nickname: author.nickname || author.uin || "空友",
        avatarUrl: buildAvatarUrl(author.uin),
        targetUin: target.uin || undefined,
        targetNickname: target.nickname || undefined,
        content,
        createdAt,
        likeCount,
        isLiked,
        likeKey: likeKey || undefined,
    };
}

function extractCommentImages(fields: ProtoField[]): string[] {
    const urls: string[] = [];
    for (const f of fields) {
        if ((f.field === 7 || f.field === 8 || f.field === 11) && f.bytes) {
            const sub = parseProtoFields(f.bytes);
            if (!sub) {
                continue;
            }
            const media = decodeMediaItem(f.bytes);
            if (media?.thumbUrl) {
                urls.push(media.thumbUrl);
                continue;
            }
            const direct = decodePhotoSpecUrl(f.bytes) ?? decodePhotoSpecUrl(getFirstBytes(sub, 5));
            if (direct?.url) {
                urls.push(direct.url);
            }
        }
    }
    return urls;
}

function decodeCommentItem(bytes: Uint8Array): QzoneRecomCommentItem | null {
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return null;
    }
    const id = getFirstString(fields, 1);
    const author = decodeUser(getFirstBytes(fields, 2));
    const content = decodeRichTextSegments(fields, 3);
    const createdAt = getFirstVarint(fields, 4);

    const replies: QzoneRecomReplyItem[] = [];
    for (const f of fields) {
        if (f.field === 5 && f.bytes) {
            const rep = decodeReplyItem(f.bytes);
            if (rep) {
                replies.push(rep);
            }
        }
    }

    let likeCount = 0;
    let isLiked = false;
    let likeKey = "";
    const likeBytes = getFirstBytes(fields, 9);
    if (likeBytes) {
        const lf = parseProtoFields(likeBytes);
        if (lf) {
            likeKey = getFirstString(lf, 1);
            likeCount = getFirstVarint(lf, 2);
            isLiked = getFirstVarint(lf, 3) === 1;
        }
    }

    const images = extractCommentImages(fields);
    if (!content && images.length === 0 && replies.length === 0) {
        return null;
    }

    return {
        id: id || `${author.uin}_${createdAt}`,
        uin: author.uin,
        nickname: author.nickname || author.uin || "空友",
        avatarUrl: buildAvatarUrl(author.uin),
        content,
        createdAt,
        likeCount,
        isLiked,
        likeKey: likeKey || undefined,
        images,
        replies,
    };
}

function decodeFeedBody(
    stFeedBytes: Uint8Array,
    filterAds: boolean,
): QzoneRecomFeedItem | null {
    const stFields = parseProtoFields(stFeedBytes);
    if (!stFields) {
        return null;
    }
    const feedBytes = getFirstBytes(stFields, 1);
    if (!feedBytes) {
        return null;
    }
    return decodeRawStFeed(feedBytes, filterAds);
}

export function decodeRawStFeed(
    feedBytes: Uint8Array,
    filterAds: boolean,
): QzoneRecomFeedItem | null {
    const fields = parseProtoFields(feedBytes);
    if (!fields) {
        return null;
    }

    // 过滤广告动态 (cell_ad = field 24)
    if (filterAds && getFirstBytes(fields, 24)) {
        return null;
    }

    // 1. cell_common (field 1)
    const commonBytes = getFirstBytes(fields, 1);
    const commonFields = commonBytes ? parseProtoFields(commonBytes) : null;
    if (!commonFields) {
        return null;
    }
    const appid = getFirstVarint(commonFields, 1) || 311;
    const createdAt = getFirstVarint(commonFields, 3);
    const feedId = getFirstString(commonFields, 4) || getFirstString(commonFields, 21);
    const feedUrl = getFirstString(commonFields, 5);
    const unionIdBytes = getFirstBytes(commonFields, 15);
    if (!feedId) {
        return null;
    }

    // 2. cell_user (field 2)
    let uin = "";
    let nickname = "";
    let isFollowed = false;
    const cellUserBytes = getFirstBytes(fields, 2);
    if (cellUserBytes) {
        const cu = parseProtoFields(cellUserBytes);
        if (cu) {
            const u = decodeUser(getFirstBytes(cu, 1));
            uin = u.uin;
            nickname = u.nickname;
            isFollowed = u.isFollowed;
        }
    }
    if (!uin && filterAds) {
        return null;
    }

    // 3. cell_summary / content (field 4)
    let content = "";
    let tags: QzoneTagRef[] = [];
    const cellSummaryBytes = getFirstBytes(fields, 4);
    if (cellSummaryBytes) {
        const cs = parseProtoFields(cellSummaryBytes);
        if (cs) {
            const parsedRich = decodeRichTextWithTags(cs, 1);
            content = parsedRich.text;
            tags = parsedRich.tags;
        }
    }

    // 3.5 cell_bottom_recomm (field 9) / rpt_bottom_recomm (field 13) -> 真实话题标签 (mqzone://arouse/eventtagpage?eventtag=<32hex>)
    const seenFeedTag = new Set<string>(tags.map(t => `${t.tagId || t.name}`.toLowerCase()));
    const extractBottomRecommTag = (raw: Uint8Array): void => {
        const bf = parseProtoFields(raw);
        if (!bf)
            return;
        const title = getFirstString(bf, 1).replace(/^#+|#+$/g, "").trim();
        const actionUrl = getFirstString(bf, 3);
        if (!actionUrl)
            return;
        const m = actionUrl.match(/[?&](?:eventtag|tag_id|tagid)=([^&]+)/i);
        if (!m?.[1])
            return;
        let realId = m[1];
        try {
            realId = decodeURIComponent(realId).trim();
        }
        catch {
            realId = realId.trim();
        }
        if (!realId)
            return;
        const key = realId.toLowerCase();
        if (seenFeedTag.has(key))
            return;
        // 如果正文里之前按纯文本提取过同名 tag（没有真实 32 位 id），则用真实 id 替换
        if (title) {
            const existingIdx = tags.findIndex(t => t.name.toLowerCase() === title.toLowerCase() && t.tagId === t.name);
            if (existingIdx >= 0) {
                tags[existingIdx] = { tagId: realId, name: title };
                seenFeedTag.add(key);
                return;
            }
        }
        seenFeedTag.add(key);
        tags.push({ tagId: realId, name: title || realId });
    };
    for (const f of fields) {
        if ((f.field === 9 || f.field === 13) && f.bytes) {
            extractBottomRecommTag(f.bytes);
        }
    }

    // 4. cell_media (field 5)
    const media: QzoneRecomMediaItem[] = [];
    const cellMediaBytes = getFirstBytes(fields, 5);
    if (cellMediaBytes) {
        const cm = parseProtoFields(cellMediaBytes);
        if (cm) {
            const cellAlbumId = getFirstString(cm, 3);
            for (const f of cm) {
                if (f.field === 1 && f.bytes) {
                    const item = decodeMediaItem(f.bytes, cellAlbumId);
                    if (item) {
                        media.push(item);
                    }
                }
            }
        }
    }

    // 5. cell_comment (field 7)
    let commentCount = 0;
    const comments: QzoneRecomCommentItem[] = [];
    const cellCommentBytes = getFirstBytes(fields, 7);
    if (cellCommentBytes) {
        const cc = parseProtoFields(cellCommentBytes);
        if (cc) {
            commentCount = getFirstVarint(cc, 1);
            for (const f of cc) {
                if (f.field === 2 && f.bytes) {
                    const cmt = decodeCommentItem(f.bytes);
                    if (cmt) {
                        comments.push(cmt);
                    }
                }
            }
        }
    }

    // 6. cell_like (field 8)
    let likeCount = 0;
    let isLiked = false;
    let likeKey = "";
    const cellLikeBytes = getFirstBytes(fields, 8);
    if (cellLikeBytes) {
        const cl = parseProtoFields(cellLikeBytes);
        if (cl) {
            likeCount = getFirstVarint(cl, 1);
            isLiked = getFirstVarint(cl, 2) === 1;
            likeKey = getFirstString(cl, 4) || getFirstString(cl, 7);
        }
    }

    // 7. cell_visitor (field 11)
    let viewCount = 0;
    const cellVisitorBytes = getFirstBytes(fields, 11);
    if (cellVisitorBytes) {
        const cv = parseProtoFields(cellVisitorBytes);
        if (cv) {
            viewCount = getFirstVarint(cv, 1);
        }
    }

    // 8. device tail (field 17 = StCellTail；field 13 为 rpt_bottom_recomm 不可混用)
    let deviceName = "";
    const cellTailBytes = getFirstBytes(fields, 17);
    if (cellTailBytes) {
        const ct = parseProtoFields(cellTailBytes);
        if (ct) {
            deviceName = getFirstString(ct, 1);
        }
    }

    // 9. cell_forward (field 20)
    let shareCount = 0;
    const cellFwdBytes = getFirstBytes(fields, 20);
    if (cellFwdBytes) {
        const cf = parseProtoFields(cellFwdBytes);
        if (cf) {
            shareCount = getFirstVarint(cf, 1);
        }
    }

    // 10. recom_info raw bytes (field 32)
    const recomInfoBytes = getFirstBytes(fields, 32);

    // 11. cell_public_domain badge & category (field 33)
    let badgeText = "";
    let badgeKind: "recom" | "contrib" | "none" = "none";
    let archiveStatus = 0;
    let category = "";
    let publicTrans = "";
    const cellPublicBytes = getFirstBytes(fields, 33);
    if (cellPublicBytes) {
        const cp = parseProtoFields(cellPublicBytes);
        if (cp) {
            publicTrans = getFirstString(cp, 12) || getFirstString(cp, 13);
            const archiveWrap = getFirstBytes(cp, 4);
            if (archiveWrap) {
                const aw = parseProtoFields(archiveWrap);
                const archiveInfo = aw ? getFirstBytes(aw, 2) : undefined;
                if (archiveInfo) {
                    const ai = parseProtoFields(archiveInfo);
                    if (ai) {
                        const status = getFirstVarint(ai, 1);
                        archiveStatus = status;
                        const statusName = getFirstString(ai, 2);
                        const tagInfo = getFirstBytes(ai, 4);
                        if (tagInfo) {
                            const ti = parseProtoFields(tagInfo);
                            if (ti) {
                                badgeText = getFirstString(ti, 2);
                            }
                        }
                        if (status === 102 || statusName.includes("CONTRIBUTION") || badgeText.includes("投稿")) {
                            badgeKind = "contrib";
                            if (!badgeText)
                                badgeText = "空友投稿";
                        }
                        else if (status === 2 || statusName === "ARCHIVED" || badgeText) {
                            badgeKind = "recom";
                            if (!badgeText)
                                badgeText = "空友爱看";
                        }
                    }
                }
            }

            const catJson = getFirstString(cp, 10);
            if (catJson && catJson.startsWith("{")) {
                try {
                    const parsed = JSON.parse(catJson) as Record<string, unknown>;
                    const lv2 = typeof parsed.content_category_lv2 === "string" ? parsed.content_category_lv2.trim() : "";
                    const lv1 = typeof parsed.content_category_lv1 === "string" ? parsed.content_category_lv1.trim() : "";
                    category = lv2 || lv1;
                }
                catch {}
            }
        }
    }

    // 12. cell_upvote / 推一推 (field 37 = wc1.cg)
    let upvoteCount = 0;
    let isUpvoted = false;
    let canUpvote = false;
    const cellUpvoteBytes = getFirstBytes(fields, 37);
    if (cellUpvoteBytes) {
        const cu = parseProtoFields(cellUpvoteBytes);
        if (cu) {
            isUpvoted = getFirstVarint(cu, 1) === 1;
            upvoteCount = getFirstVarint(cu, 2);
            const canFlag = cu.find(f => f.field === 6 && f.varint !== undefined)?.varint;
            canUpvote = canFlag === undefined ? true : Number(canFlag) === 1;
        }
    }

    return {
        feedId,
        appid,
        uin,
        nickname: nickname || uin || "空友",
        avatarUrl: buildAvatarUrl(uin),
        createdAt,
        feedUrl: feedUrl || (uin ? `https://user.qzone.qq.com/${uin}/mood/${feedId}` : ""),
        deviceName,
        content,
        media,
        viewCount,
        likeCount,
        isLiked,
        likeKey: likeKey || undefined,
        upvoteCount,
        isUpvoted,
        canUpvote,
        isFollowed,
        commentCount: Math.max(commentCount, comments.length),
        shareCount,
        badgeText,
        badgeKind,
        archiveStatus,
        category,
        publicTrans,
        comments,
        tags: tags.length > 0 ? tags : undefined,
        unionIdBase64: unionIdBytes ? Buffer.from(unionIdBytes).toString("base64") : "",
        recomInfoBase64: recomInfoBytes ? Buffer.from(recomInfoBytes).toString("base64") : "",
    };
}

export interface DecodedPublicRecomFeedsRsp {
    title: string;
    subtitle: string;
    guideText: string;
    footerText: string;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
}

export function decodeGetPublicRecomFeedsRsp(
    rspBytes: Uint8Array,
    filterAds = true,
): DecodedPublicRecomFeedsRsp | null {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env || env.body.length === 0) {
        return null;
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return null;
    }

    const feeds: QzoneRecomFeedItem[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const item = decodeFeedBody(f.bytes, filterAds);
            if (item) {
                feeds.push(item);
            }
        }
    }

    const attachInfo = getFirstString(fields, 3);
    const hasMoreFlag = getFirstVarint(fields, 4);

    let title = "空友爱看";
    let subtitle = "发现更多空友们主动贡献的优质说说。";
    let guideText = "";
    const headerBytes = getFirstBytes(fields, 8);
    if (headerBytes) {
        const hf = parseProtoFields(headerBytes);
        if (hf) {
            title = getFirstString(hf, 1) || getFirstString(hf, 3) || title;
            subtitle = getFirstString(hf, 5) || getFirstString(hf, 2) || subtitle;
            const guideJson = getFirstString(hf, 9);
            if (guideJson && guideJson.startsWith("{")) {
                try {
                    const parsed = JSON.parse(guideJson) as Record<string, unknown>;
                    if (typeof parsed.contribute_guide_text === "string" && parsed.contribute_guide_text.trim()) {
                        guideText = parsed.contribute_guide_text.trim();
                    }
                }
                catch {}
            }
        }
    }

    let footerText = "";
    const footerBytes = getFirstBytes(fields, 9);
    if (footerBytes) {
        const ff = parseProtoFields(footerBytes);
        if (ff) {
            footerText = getFirstString(ff, 1);
        }
    }

    return {
        title,
        subtitle,
        guideText,
        footerText,
        feeds,
        attachInfo,
        hasMore: hasMoreFlag === 1,
    };
}

export interface DecodedFeedDetailRsp {
    feed: QzoneRecomFeedItem | null;
    attachInfo: string;
    hasMore: boolean;
}

export function decodeGetFeedDetailRsp(
    rspBytes: Uint8Array,
): DecodedFeedDetailRsp | null {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env || env.body.length === 0) {
        return null;
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return null;
    }

    const feedBytes = getFirstBytes(fields, 2);
    const feed = feedBytes ? decodeFeedBody(feedBytes, false) : null;
    const attachInfo = getFirstString(fields, 3);
    const hasMoreFlag = getFirstVarint(fields, 4);

    return {
        feed,
        attachInfo,
        hasMore: hasMoreFlag === 1 || Boolean(attachInfo),
    };
}

/**
 * 编码 GetFriendFeeds 请求（好友空间动态流，与 GetPublicRecomFeeds 共用 ec1.x / ec1.y 协议）。
 */
export function encodeGetFriendFeedsReq(
    selfUin: string,
    options?: { attachInfo?: string; refreshId?: string },
): { packet: Uint8Array; refreshId: string } {
    const refreshId = (options?.refreshId || "").trim() || `${selfUin || "0"}_${Date.now()}`;
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(FRIEND_FEEDS_REFER));
    if (options?.attachInfo && options.attachInfo.trim()) {
        writeStringField(body, 2, options.attachInfo.trim());
    }
    writeStringField(body, 7, refreshId);
    writeVarintField(body, 11, 0);
    writeVarintField(body, 12, 0);

    return {
        packet: encodeQzoneV4Envelope(Uint8Array.from(body), selfUin),
        refreshId,
    };
}

/**
 * 编码 GetPublicFeedList 请求（查看某位创作者在空友爱看里的精选投稿列表）。
 */
export function encodeGetPublicFeedListReq(
    selfUin: string,
    hostUin: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeStringField(body, 2, hostUin);
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 3, attachInfo.trim());
    }
    writeVarintField(body, 5, 0);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 GetMainPageFeeds 请求（查看好友或公开空间的个人主页说说列表）。
 */
export function encodeGetMainPageFeedsReq(
    selfUin: string,
    hostUin: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(FRIEND_FEEDS_REFER));
    writeStringField(body, 3, hostUin);
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 4, attachInfo.trim());
    }
    writeVarintField(body, 6, 0);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export interface DecodedAuthorFeedListRsp {
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    totalCount: number;
    retCode: number;
    errMsg: string;
}

export function decodeAuthorFeedListRsp(
    rspBytes: Uint8Array,
): DecodedAuthorFeedListRsp | null {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return null;
    }
    if (env.retCode !== 0 || env.body.length === 0) {
        return {
            feeds: [],
            attachInfo: "",
            hasMore: false,
            totalCount: 0,
            retCode: env.retCode,
            errMsg: env.errMsg,
        };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return null;
    }
    const feeds: QzoneRecomFeedItem[] = [];
    for (const f of fields) {
        if (f.field === 2 && f.bytes) {
            const item = decodeFeedBody(f.bytes, false);
            if (item) {
                feeds.push(item);
            }
        }
    }
    const attachInfo = getFirstString(fields, 3);
    const hasMoreFlag = getFirstVarint(fields, 4);
    const totalCount = getFirstVarint(fields, 5);
    return {
        feeds,
        attachInfo,
        hasMore: hasMoreFlag === 1,
        totalCount,
        retCode: env.retCode,
        errMsg: env.errMsg,
    };
}

/**
 * 编码 UFOComment.Upvote / Downvote 请求（空友爱看「推一推」）。
 */
export function encodeUpvoteFeedReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
    cellFeedTransfer?: Uint8Array,
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeBytesField(body, 2, unionIdBytes);
    if (cellFeedTransfer && cellFeedTransfer.length > 0) {
        writeBytesField(body, 3, cellFeedTransfer);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeUpvoteFeedRsp(rspBytes: Uint8Array): {
    ok: boolean;
    retCode: number;
    errMsg: string;
    upvoteCount?: number;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, retCode: -1, errMsg: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, retCode: env.retCode, errMsg: env.errMsg || `操作失败 (${env.retCode})` };
    }
    if (env.body.length === 0) {
        return { ok: true, retCode: 0, errMsg: "" };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, retCode: 0, errMsg: "" };
    }
    const innerCode = getFirstVarint(fields, 1);
    const innerMsg = getFirstString(fields, 2);
    let upvoteCount: number | undefined;
    const ecBytes = getFirstBytes(fields, 3);
    if (ecBytes) {
        const ef = parseProtoFields(ecBytes);
        if (ef && ef.some(f => f.field === 2 && f.varint !== undefined)) {
            upvoteCount = getFirstVarint(ef, 2);
        }
    }
    return {
        ok: innerCode === 0,
        retCode: innerCode,
        errMsg: innerMsg,
        upvoteCount,
    };
}

/**
 * 编码 InteractionWriter.DoLike / UnLike 请求（支持说说点赞与评论/回复点赞）。
 */
export function encodeDoLikeReq(
    selfUin: string,
    options: {
        likeKey: string;
        unionIdBytes: Uint8Array;
        likeType: number;
        cellFeedTransfer?: Uint8Array;
    },
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeStringField(body, 2, options.likeKey);
    writeBytesField(body, 3, options.unionIdBytes);
    writeVarintField(body, 4, options.likeType);
    if (options.cellFeedTransfer && options.cellFeedTransfer.length > 0) {
        writeBytesField(body, 6, options.cellFeedTransfer);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 InteractionWriter.AddComment 请求。
 */
export function encodeAddCommentReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
    content: string,
    cellFeedTransfer?: Uint8Array,
): Uint8Array {
    const commentBuf: number[] = [];
    writeBytesField(commentBuf, 2, encodeUserStub(selfUin));
    writeBytesField(commentBuf, 3, encodeRichMsgText(content));

    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeBytesField(body, 2, unionIdBytes);
    writeBytesField(body, 3, Uint8Array.from(commentBuf));
    writeVarintField(body, 4, 0);
    if (cellFeedTransfer && cellFeedTransfer.length > 0) {
        writeBytesField(body, 6, cellFeedTransfer);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 InteractionWriter.AddReply 请求。
 */
export function encodeAddReplyReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
    commentId: string,
    content: string,
    targetUin?: string,
    cellFeedTransfer?: Uint8Array,
): Uint8Array {
    const commentBuf: number[] = [];
    writeStringField(commentBuf, 1, commentId);

    const replyBuf: number[] = [];
    writeBytesField(replyBuf, 2, encodeUserStub(selfUin));
    writeBytesField(replyBuf, 3, encodeRichMsgText(content));
    if (targetUin && /^\d+$/.test(targetUin)) {
        writeBytesField(replyBuf, 6, encodeUserStub(targetUin));
    }

    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeBytesField(body, 2, unionIdBytes);
    writeBytesField(body, 3, Uint8Array.from(commentBuf));
    writeBytesField(body, 4, Uint8Array.from(replyBuf));
    if (cellFeedTransfer && cellFeedTransfer.length > 0) {
        writeBytesField(body, 6, cellFeedTransfer);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 InteractionWriter.DeleteComment / DeleteReply 请求。
 */
export function encodeDeleteCommentReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
    commentId: string,
    replyId?: string,
    cellFeedTransfer?: Uint8Array,
): Uint8Array {
    const commentBuf: number[] = [];
    writeStringField(commentBuf, 1, commentId);

    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeBytesField(body, 2, unionIdBytes);
    writeBytesField(body, 3, Uint8Array.from(commentBuf));
    if (replyId && replyId.trim()) {
        const replyBuf: number[] = [];
        writeStringField(replyBuf, 1, replyId.trim());
        writeBytesField(body, 4, Uint8Array.from(replyBuf));
        if (cellFeedTransfer && cellFeedTransfer.length > 0) {
            writeBytesField(body, 6, cellFeedTransfer);
        }
    }
    else if (cellFeedTransfer && cellFeedTransfer.length > 0) {
        writeBytesField(body, 5, cellFeedTransfer);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 FeedsWriter.ForwardFeed 请求（直接转发说说至自己的空间）。
 */
export function encodeForwardFeedReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
    options?: {
        reason?: string;
        alsoComment?: boolean;
        cellFeedTransfer?: Uint8Array;
    },
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, buildCommonExt(PUBLIC_RECOM_REFER));
    writeBytesField(body, 2, unionIdBytes);
    if (options?.reason && options.reason.trim()) {
        writeStringField(body, 4, options.reason.trim());
    }
    writeVarintField(body, 5, options?.alsoComment ? 1 : 0);
    writeVarintField(body, 6, 0);
    if (options?.cellFeedTransfer && options.cellFeedTransfer.length > 0) {
        writeBytesField(body, 7, options.cellFeedTransfer);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 FeedsWriter.AddFav 请求（收藏说说）。
 */
export function encodeAddFavReq(
    selfUin: string,
    unionIdBytes: Uint8Array,
): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, unionIdBytes);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 RelationService.Follow / Unfollow 请求（公域空友蹲住/取消蹲住）。
 */
export function encodeFollowUserReq(
    selfUin: string,
    options: {
        targetUin: string;
        feedId?: string;
        cellFeedTransfer?: Uint8Array;
        publicTrans?: string;
    },
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, BigInt(options.targetUin));
    writeVarintField(body, 2, 1);
    if (options.feedId) {
        writeStringField(body, 3, options.feedId);
    }
    if (options.cellFeedTransfer && options.cellFeedTransfer.length > 0) {
        writeBytesField(body, 4, options.cellFeedTransfer);
    }
    if (options.publicTrans) {
        writeStringField(body, 5, options.publicTrans);
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 RelationService.Block 请求（屏蔽/拉黑公域作者）。
 */
export function encodeBlockUserReq(
    selfUin: string,
    targetUin: string,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, BigInt(targetUin));
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 RelationService.GetFollowingList / GetFollowerList 请求。
 */
export function encodeGetFollowListReq(
    selfUin: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 1, attachInfo.trim());
    }
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeFollowListRsp(rspBytes: Uint8Array): {
    ok: boolean;
    items: QzoneFollowUserItem[];
    totalCount: number;
    attachInfo: string;
    hasMore: boolean;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, items: [], totalCount: 0, attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, items: [], totalCount: 0, attachInfo: "", hasMore: false, error: env.errMsg || `请求失败 (${env.retCode})` };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, items: [], totalCount: 0, attachInfo: "", hasMore: false };
    }

    const items: QzoneFollowUserItem[] = [];
    for (const f of fields) {
        if (f.field === 1 && f.bytes) {
            const itemFields = parseProtoFields(f.bytes);
            if (!itemFields)
                continue;
            const userBytes = getFirstBytes(itemFields, 1);
            const userFields = userBytes ? parseProtoFields(userBytes) : null;
            const uin = userFields ? getFirstUint64String(userFields, 1) : "";
            const nickname = userFields ? getFirstString(userFields, 2) : "";
            if (!uin)
                continue;
            items.push({
                uin,
                nickname: nickname || uin,
                avatarUrl: buildAvatarUrl(uin),
                relationStatus: getFirstVarint(itemFields, 2),
                followTime: getFirstVarint(itemFields, 3),
            });
        }
    }
    const totalCount = getFirstVarint(fields, 2);
    const attachInfo = getFirstString(fields, 3);
    const hasMoreFlag = getFirstVarint(fields, 4);
    return {
        ok: true,
        items,
        totalCount,
        attachInfo,
        hasMore: hasMoreFlag === 1,
    };
}

export function encodeGetFollowSummaryReq(selfUin: string): Uint8Array {
    return encodeQzoneV4Envelope(new Uint8Array(0), selfUin);
}

export function decodeFollowSummaryRsp(rspBytes: Uint8Array): {
    ok: boolean;
    followingCount: number;
    followerCount: number;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, followingCount: 0, followerCount: 0, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, followingCount: 0, followerCount: 0, error: env.errMsg || `请求失败 (${env.retCode})` };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, followingCount: 0, followerCount: 0 };
    }
    return {
        ok: true,
        followingCount: getFirstVarint(fields, 1),
        followerCount: getFirstVarint(fields, 2),
    };
}

/**
 * 编码 Report.Action 请求（不感兴趣 / 减少推荐负反馈）。
 */
export function encodeReportDislikeReq(
    selfUin: string,
    options: {
        appid: number;
        feedId: string;
        uin: string;
        createdAt: number;
        cellFeedTransfer?: Uint8Array;
        archiveStatus?: number;
        reason?: string;
    },
): Uint8Array {
    const baseInfo: number[] = [];
    writeStringField(baseInfo, 1, String(options.appid || 311));
    writeStringField(baseInfo, 2, options.feedId);
    writeStringField(baseInfo, 3, options.uin);
    if (options.createdAt > 0) {
        writeVarintField(baseInfo, 4, options.createdAt);
    }
    if (options.cellFeedTransfer && options.cellFeedTransfer.length > 0) {
        writeBytesField(baseInfo, 5, options.cellFeedTransfer);
    }

    const body: number[] = [];
    writeVarintField(body, 1, 2); // actionType = 2 (负反馈/移除推荐)
    writeBytesField(body, 2, Uint8Array.from(baseInfo));
    writeVarintField(body, 4, options.archiveStatus && options.archiveStatus > 0 ? options.archiveStatus : 9999);
    writeStringField(body, 5, "pg_qz_friends_like_watch");
    writeVarintField(body, 6, 1);
    writeVarintField(body, 7, 0);
    if (options.reason && options.reason.trim()) {
        writeStringField(body, 8, options.reason.trim());
    }
    writeVarintField(body, 9, 3);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 Recommend.SetRcmdSwitch 请求（个性化推荐开关）。
 */
export function encodeSetRcmdSwitchReq(
    selfUin: string,
    enabled: boolean,
): Uint8Array {
    const item: number[] = [];
    writeVarintField(item, 1, 4);
    writeVarintField(item, 2, enabled ? 1 : 0);

    const body: number[] = [];
    writeVarintField(body, 1, 3);
    writeBytesField(body, 2, Uint8Array.from(item));
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

/**
 * 编码 PublicMetricFilter.GetContributeFeedsNew 请求（拉取自己可投稿/已投稿的说说列表）。
 */
export function encodeGetContributeFeedsReq(
    selfUin: string,
    attachInfo?: string,
): Uint8Array {
    const body: number[] = [];
    if (attachInfo && attachInfo.trim()) {
        writeStringField(body, 1, attachInfo.trim());
    }
    writeVarintField(body, 2, 1);
    writeVarintField(body, 3, 1);
    writeVarintField(body, 4, 1);
    writeVarintField(body, 5, 20);
    writeVarintField(body, 6, 0);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeGetContributeFeedsRsp(rspBytes: Uint8Array): {
    ok: boolean;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, feeds: [], attachInfo: "", hasMore: false, error: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, feeds: [], attachInfo: "", hasMore: false, error: env.errMsg || `请求失败 (${env.retCode})` };
    }
    const fields = parseProtoFields(env.body);
    if (!fields) {
        return { ok: true, feeds: [], attachInfo: "", hasMore: false };
    }
    const feeds: QzoneRecomFeedItem[] = [];
    for (const f of fields) {
        if (f.field === 1 && f.bytes) {
            const item = decodeFeedBody(f.bytes, false);
            if (item) {
                feeds.push(item);
            }
        }
    }
    const attachInfo = getFirstString(fields, 2);
    const hasMoreFlag = getFirstVarint(fields, 3);
    return {
        ok: true,
        feeds,
        attachInfo,
        hasMore: hasMoreFlag === 1,
    };
}

/**
 * 编码 FeedStatusService.SetFeedStatus 请求（投稿至空友爱看 / 撤回投稿）。
 * status_type = 19, value = 1 (投稿) / 2 (撤回投稿)。
 */
export function encodeSetFeedContributeReq(
    selfUin: string,
    feedId: string,
    contribute: boolean,
): Uint8Array {
    const statusItem: number[] = [];
    writeVarintField(statusItem, 1, 19);
    writeVarintField(statusItem, 2, contribute ? 1 : 2);

    const body: number[] = [];
    writeStringField(body, 1, feedId);
    writeBytesField(body, 2, Uint8Array.from(statusItem));
    writeStringField(body, 3, selfUin);
    writeStringField(body, 4, selfUin);
    return encodeQzoneV4Envelope(Uint8Array.from(body), selfUin);
}

export function decodeSimpleV4Rsp(rspBytes: Uint8Array): {
    ok: boolean;
    retCode: number;
    errMsg: string;
} {
    const env = decodeQzoneV4Envelope(rspBytes);
    if (!env) {
        return { ok: false, retCode: -1, errMsg: "响应解析失败" };
    }
    if (env.retCode !== 0) {
        return { ok: false, retCode: env.retCode, errMsg: env.errMsg || `操作失败 (${env.retCode})` };
    }
    if (env.body.length > 0) {
        const fields = parseProtoFields(env.body);
        if (fields) {
            const codeField = fields.find(f => f.field === 1 && f.varint !== undefined);
            if (codeField) {
                const code = getFirstVarint(fields, 1);
                if (code !== 0) {
                    return {
                        ok: false,
                        retCode: code,
                        errMsg: getFirstString(fields, 2) || `操作失败 (${code})`,
                    };
                }
            }
        }
    }
    return { ok: true, retCode: 0, errMsg: "" };
}
