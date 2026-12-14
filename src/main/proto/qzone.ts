import type {
    QzoneRecomCommentItem,
    QzoneRecomFeedItem,
    QzoneRecomMediaItem,
    QzoneRecomReplyItem,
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
export const QZONE_V4_GET_FEED_DETAIL_CMD
    = "QzoneV4Service.trpc.qzone.feeds_reader.FeedsReader.GetFeedDetail";

const QZONE_QUA = "V1_AND_SQ_9.2.85_13860_YYB_D";
const QZONE_DEVICE_INFO
    = "m=M2012K11AC&o=14&a=34&sd=0&c64=1&sc=1&p=1080*2400&f=Xiaomi&sharpP=1&n=wifi&support_xsj_live=true&client_mod=default&coordtype=0&timezone=+8,id:Asia/Shanghai&is_teenager_mod=0&is_care_mod=0&feeds_new_style=1&feed_in_tab=0";
const PUBLIC_RECOM_REFER = "mqzone://arouse/publicrecommend/feeds?source=12";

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

function buildAvatarUrl(uin: string): string {
    const clean = uin.trim();
    if (!/^\d+$/.test(clean) || clean === "0") {
        return "";
    }
    return `https://q1.qlogo.cn/g?b=qq&nk=${clean}&s=100`;
}

function encodeMapEntry(key: string, value: string): Uint8Array {
    const buf: number[] = [];
    writeStringField(buf, 1, key);
    writeStringField(buf, 2, value);
    return Uint8Array.from(buf);
}

/**
 * 封装 QzoneV4Service 通用 tRPC 外层信封。
 * 对应抓包字段：
 *   1 = seq (varint)
 *   2 = QUA (string)
 *   3 = deviceInfo query string
 *   4 = inner protobuf body (bytes)
 *   5 = traceId ("<uin>_<ts>_<rand>")
 *  10 = { 1: "fc-appid", 2: "101" }
 */
export function encodeQzoneV4Envelope(
    innerBody: Uint8Array,
    selfUin: string,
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
    writeBytesField(out, 10, encodeMapEntry("fc-appid", "101"));
    return Uint8Array.from(out);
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

function decodeUser(bytes: Uint8Array | undefined): { uin: string; nickname: string } {
    if (!bytes || bytes.length === 0) {
        return { uin: "", nickname: "" };
    }
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return { uin: "", nickname: "" };
    }
    const nickname = getFirstString(fields, 2);
    const uin = getFirstString(fields, 13) || getFirstString(fields, 1);
    return { uin, nickname };
}

function decodeRichTextSegments(fields: ProtoField[], fieldNum: number): string {
    const parts: string[] = [];
    for (const f of fields) {
        if (f.field !== fieldNum || !f.bytes) {
            continue;
        }
        const sf = parseProtoFields(f.bytes);
        if (!sf) {
            continue;
        }
        const text = bytesToUtf8(getFirstBytes(sf, 2));
        if (text) {
            parts.push(text);
        }
    }
    return parts.join("").trim();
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

function decodeStImage(bytes: Uint8Array | undefined): {
    thumbUrl: string;
    originUrl: string;
    width: number;
    height: number;
} | null {
    if (!bytes || bytes.length === 0) {
        return null;
    }
    const pf = parseProtoFields(bytes);
    if (!pf) {
        return null;
    }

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
        };
    }

    const direct = decodePhotoSpecUrl(bytes);
    if (direct) {
        return {
            thumbUrl: direct.url,
            originUrl: direct.url,
            width: direct.width,
            height: direct.height,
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

function decodeMediaItem(bytes: Uint8Array): QzoneRecomMediaItem | null {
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

    const photo = decodeStImage(photoBytes);
    if (photo) {
        thumbUrl = photo.thumbUrl;
        originUrl = photo.originUrl;
        width = photo.width;
        height = photo.height;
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
    const likeBytes = getFirstBytes(fields, 7);
    if (likeBytes) {
        const lf = parseProtoFields(likeBytes);
        if (lf) {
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
    const likeBytes = getFirstBytes(fields, 9);
    if (likeBytes) {
        const lf = parseProtoFields(likeBytes);
        if (lf) {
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
    const cellUserBytes = getFirstBytes(fields, 2);
    if (cellUserBytes) {
        const cu = parseProtoFields(cellUserBytes);
        if (cu) {
            const u = decodeUser(getFirstBytes(cu, 1));
            uin = u.uin;
            nickname = u.nickname;
        }
    }
    if (!uin && filterAds) {
        return null;
    }

    // 3. cell_summary / content (field 4)
    let content = "";
    const cellSummaryBytes = getFirstBytes(fields, 4);
    if (cellSummaryBytes) {
        const cs = parseProtoFields(cellSummaryBytes);
        if (cs) {
            content = decodeRichTextSegments(cs, 1);
        }
    }

    // 4. cell_media (field 5)
    const media: QzoneRecomMediaItem[] = [];
    const cellMediaBytes = getFirstBytes(fields, 5);
    if (cellMediaBytes) {
        const cm = parseProtoFields(cellMediaBytes);
        if (cm) {
            for (const f of cm) {
                if (f.field === 1 && f.bytes) {
                    const item = decodeMediaItem(f.bytes);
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
    const cellLikeBytes = getFirstBytes(fields, 8);
    if (cellLikeBytes) {
        const cl = parseProtoFields(cellLikeBytes);
        if (cl) {
            likeCount = getFirstVarint(cl, 1);
            isLiked = getFirstVarint(cl, 2) === 1;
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

    // 8. device tail (field 13 / field 17)
    let deviceName = "";
    const cellTailBytes = getFirstBytes(fields, 13) ?? getFirstBytes(fields, 17);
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
    let category = "";
    const cellPublicBytes = getFirstBytes(fields, 33);
    if (cellPublicBytes) {
        const cp = parseProtoFields(cellPublicBytes);
        if (cp) {
            const archiveWrap = getFirstBytes(cp, 4);
            if (archiveWrap) {
                const aw = parseProtoFields(archiveWrap);
                const archiveInfo = aw ? getFirstBytes(aw, 2) : undefined;
                if (archiveInfo) {
                    const ai = parseProtoFields(archiveInfo);
                    if (ai) {
                        const status = getFirstVarint(ai, 1);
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
        commentCount: Math.max(commentCount, comments.length),
        shareCount,
        badgeText,
        badgeKind,
        category,
        comments,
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
        hasMore: hasMoreFlag === 1 || Boolean(attachInfo),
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
