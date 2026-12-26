import type {
    AddQzoneGuestbookMsgRequest,
    BlockQzoneUserRequest,
    CommentQzoneFeedRequest,
    CommentQzoneFeedResult,
    CommentQzoneIntimateFeedRequest,
    CopyQzoneImageRequest,
    CopyQzoneImageResult,
    DeleteQzoneCommentRequest,
    DoQzoneTapRequest,
    FavQzoneFeedRequest,
    FollowQzoneUserRequest,
    ForwardQzoneFeedRequest,
    GetQzoneAuthorFeedsRequest,
    GetQzoneAuthorFeedsResult,
    GetQzoneContributeFeedsRequest,
    GetQzoneContributeFeedsResult,
    GetQzoneFeedDetailRequest,
    GetQzoneFeedDetailResult,
    GetQzoneFollowListRequest,
    GetQzoneFollowListResult,
    GetQzoneFollowSummaryResult,
    GetQzoneGuestbookRequest,
    GetQzoneGuestbookResult,
    GetQzoneIntimateAlbumMediasRequest,
    GetQzoneIntimateAlbumMediasResult,
    GetQzoneIntimateAlbumsRequest,
    GetQzoneIntimateAlbumsResult,
    GetQzoneIntimateFeedsRequest,
    GetQzoneIntimateFeedsResult,
    GetQzoneIntimateHeadRequest,
    GetQzoneIntimateHeadResult,
    GetQzoneIntimateSpacesResult,
    GetQzoneMemoryMomentsRequest,
    GetQzoneMemoryMomentsResult,
    GetQzoneRecomFeedsRequest,
    GetQzoneRecomFeedsResult,
    GetQzoneTagFeedsRequest,
    GetQzoneTagFeedsResult,
    GetQzoneTaptapListRequest,
    GetQzoneTaptapListResult,
    LikeQzoneFeedRequest,
    LikeQzoneFeedResult,
    LikeQzoneIntimateFeedRequest,
    PublishQzoneMoodRequest,
    PublishQzoneMoodResult,
    QueryQzoneSuperResRequest,
    QueryQzoneSuperResResult,
    QzoneActionResult,
    QzoneEventTagSummary,
    QzoneRecomFeedItem,
    ReportQzoneDislikeRequest,
    SaveQzoneMediaRequest,
    SaveQzoneMediaResult,
    SearchQzoneTagsRequest,
    SearchQzoneTagsResult,
    SetQzoneFeedContributeRequest,
    SetQzoneRcmdSwitchRequest,
    StartQzoneSuperResRequest,
    StartQzoneSuperResResult,
    UpvoteQzoneFeedRequest,
    UpvoteQzoneFeedResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import * as fs from "node:fs";
import * as http from "node:http";
import * as https from "node:https";
import * as os from "node:os";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { clipboard, dialog, nativeImage, shell } from "electron";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeAuthorFeedListRsp,
    decodeFollowListRsp,
    decodeFollowSummaryRsp,
    decodeGetFeedDetailRsp,
    decodeGetPublicRecomFeedsRsp,
    decodeQzoneV4Envelope,
    decodeSimpleV4Rsp,
    decodeUpvoteFeedRsp,
    encodeAddCommentReq,
    encodeAddFavReq,
    encodeAddReplyReq,
    encodeBlockUserReq,
    encodeDeleteCommentReq,
    encodeDoLikeReq,
    encodeFollowUserReq,
    encodeForwardFeedReq,
    encodeGetFeedDetailReq,
    encodeGetFollowListReq,
    encodeGetFollowSummaryReq,
    encodeGetFriendFeedsReq,
    encodeGetMainPageFeedsReq,
    encodeGetPublicFeedListReq,
    encodeGetPublicRecomFeedsReq,
    encodeReportDislikeReq,
    encodeSetFeedContributeReq,
    encodeSetRcmdSwitchReq,
    encodeUpvoteFeedReq,
    QZONE_V4_ADD_COMMENT_CMD,
    QZONE_V4_ADD_FAV_CMD,
    QZONE_V4_ADD_REPLY_CMD,
    QZONE_V4_BLOCK_CMD,
    QZONE_V4_DELETE_COMMENT_CMD,
    QZONE_V4_DELETE_REPLY_CMD,
    QZONE_V4_DO_LIKE_CMD,
    QZONE_V4_DOWNVOTE_CMD,
    QZONE_V4_FOLLOW_CMD,
    QZONE_V4_FORWARD_FEED_CMD,
    QZONE_V4_GET_FEED_DETAIL_CMD,
    QZONE_V4_GET_FOLLOWER_LIST_CMD,
    QZONE_V4_GET_FOLLOWING_LIST_CMD,
    QZONE_V4_GET_FOLLOW_SUMMARY_CMD,
    QZONE_V4_GET_FRIEND_FEEDS_CMD,
    QZONE_V4_GET_MAIN_PAGE_FEEDS_CMD,
    QZONE_V4_GET_PUBLIC_FEED_LIST_CMD,
    QZONE_V4_GET_PUBLIC_RECOM_CMD,
    QZONE_V4_REPORT_ACTION_CMD,
    QZONE_V4_SET_FEED_STATUS_CMD,
    QZONE_V4_SET_RCMD_SWITCH_CMD,
    QZONE_V4_UNFOLLOW_CMD,
    QZONE_V4_UNLIKE_CMD,
    QZONE_V4_UPVOTE_CMD,
} from "../proto/qzone";
import {
    decodeDoSuperResRsp,
    decodeGetIntimateAlbumMediasRsp,
    decodeGetIntimateAlbumsRsp,
    decodeGetIntimateFeedsRsp,
    decodeGetIntimateHeadRsp,
    decodeGetIntimateSpacesRsp,
    decodeGetMemoryFeedsRsp,
    decodeGetMemoryMomentsRsp,
    decodeGetMessageListRsp,
    decodeGetTagFeedsV3Rsp,
    decodeGetTagFeedsV4Rsp,
    decodeGetTagHeadV3Rsp,
    decodeGetTaptapListRsp,
    decodeQuerySuperResRsp,
    encodeAddMessageReq,
    encodeDoSuperResReq,
    encodeDoTapReq,
    encodeGetIntimateAlbumMediasReq,
    encodeGetIntimateAlbumsReq,
    encodeGetIntimateFeedsReq,
    encodeGetIntimateHeadReq,
    encodeGetIntimateSpacesReq,
    encodeGetMemoryMomentsReq,
    encodeGetMessageListReq,
    encodeGetTagFeedsV3Req,
    encodeGetTagFeedsV4Req,
    encodeGetTagHeadV3Req,
    encodeGetTaptapListReq,
    encodeIntimateDoCommentReq,
    encodeIntimateDoLikeReq,
    encodeQuerySuperResReq,
    QZONE_INTIMATE_DO_COMMENT_CMD,
    QZONE_INTIMATE_DO_LIKE_CMD,
    QZONE_INTIMATE_GET_ALBUMS_CMD,
    QZONE_INTIMATE_GET_FEEDS_CMD,
    QZONE_INTIMATE_GET_HEAD_CMD,
    QZONE_INTIMATE_GET_MEDIAS_CMD,
    QZONE_INTIMATE_GET_SPACES_CMD,
    QZONE_V3_GET_TAG_FEEDS_CMD,
    QZONE_V3_GET_TAG_HEAD_CMD,
    QZONE_V3_SR_DO_SR_CMD,
    QZONE_V3_SR_QUERY_STATUS_CMD,
    QZONE_V4_ADD_MESSAGE_CMD,
    QZONE_V4_DO_TAP_CMD,
    QZONE_V4_GET_MEMORY_FEEDS_CMD,
    QZONE_V4_GET_MEMORY_MOMENTS_CMD,
    QZONE_V4_GET_MESSAGE_LIST_CMD,
    QZONE_V4_GET_TAG_FEEDS_CMD,
    QZONE_V4_GET_TAPTAP_LIST_CMD,
} from "../proto/qzone-ext";

import {
    assertPublicDnsHost,
    parseSafeExternalUrl,
    sanitizeSafeFileName,
} from "../utils/net-safety";

const MSF_TIMEOUT_MS = 12_000;
const HTTP_TIMEOUT_MS = 12_000;
const QZONE_USER_AGENT
    = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function computeGtk(pskey: string): number {
    let hash = 5381;
    for (let i = 0; i < pskey.length; i += 1) {
        hash += (hash << 5) + pskey.charCodeAt(i);
    }
    return hash & 0x7fffffff;
}

function formatUinCookie(uin: string): string {
    return `o${uin.padStart(10, "0")}`;
}

function formatMsfError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "Packet 接口未解锁，请先在「CloverNT → 开发者选项」解锁 Packet 接口";
    }
    if (lower.includes("not ready") || lower.includes("unavailable")) {
        return "底层发包通道尚未就绪，请等待登录完成后重试";
    }
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "请求超时，请稍后重试";
    }
    return raw || fallback;
}

function decodeHttpBody(buf: Buffer, encoding?: string | string[]): string {
    const enc = (Array.isArray(encoding) ? encoding[0] : encoding || "").toLowerCase().trim();
    try {
        if (enc === "gzip")
            return zlib.gunzipSync(buf).toString("utf8");
        if (enc === "deflate")
            return zlib.inflateSync(buf).toString("utf8");
        if (enc === "br")
            return zlib.brotliDecompressSync(buf).toString("utf8");
    }
    catch {}
    return buf.toString("utf8");
}

const MAX_QZONE_HTTP_BYTES = 8 * 1024 * 1024;

function getQzoneHttp(
    urlStr: string,
    cookie: string,
    referer: string,
): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        let settled = false;
        const doneOk = (val: { status: number; text: string }): void => {
            if (!settled) {
                settled = true;
                resolve(val);
            }
        };
        const doneErr = (err: unknown): void => {
            if (!settled) {
                settled = true;
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        };
        const req = https.request(
            {
                protocol: parsed.protocol,
                hostname: parsed.hostname,
                port: parsed.port || 443,
                path: `${parsed.pathname}${parsed.search}`,
                method: "GET",
                timeout: HTTP_TIMEOUT_MS,
                headers: {
                    "User-Agent": QZONE_USER_AGENT,
                    "Accept": "application/json, text/javascript, */*; q=0.01",
                    "Referer": referer,
                    "Cookie": cookie,
                },
            },
            res => {
                const chunks: Buffer[] = [];
                let totalBytes = 0;
                res.on("data", (chunk: Buffer) => {
                    if (settled) {
                        return;
                    }
                    totalBytes += chunk.byteLength;
                    if (totalBytes > MAX_QZONE_HTTP_BYTES) {
                        req.destroy();
                        doneErr(new Error("QZone 响应体积超出上限"));
                        return;
                    }
                    chunks.push(chunk);
                });
                res.on("end", () => {
                    doneOk({
                        status: res.statusCode ?? 0,
                        text: decodeHttpBody(Buffer.concat(chunks, totalBytes), res.headers["content-encoding"]),
                    });
                });
                res.on("aborted", () => doneErr(new Error("QZone 响应中断")));
                res.on("error", doneErr);
            },
        );
        req.on("timeout", () => req.destroy(new Error("QZone 请求超时")));
        req.on("error", doneErr);
        req.end();
    });
}

function postQzoneForm(
    urlStr: string,
    formParams: Record<string, string>,
    cookie: string,
    referer: string,
): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        const bodyStr = new URLSearchParams(formParams).toString();
        const bodyBuf = Buffer.from(bodyStr, "utf8");
        const origin = `${parsed.protocol}//${parsed.host}`;
        let settled = false;
        const doneOk = (val: { status: number; text: string }): void => {
            if (!settled) {
                settled = true;
                resolve(val);
            }
        };
        const doneErr = (err: unknown): void => {
            if (!settled) {
                settled = true;
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        };
        const req = https.request(
            {
                protocol: parsed.protocol,
                hostname: parsed.hostname,
                port: parsed.port || 443,
                path: `${parsed.pathname}${parsed.search}`,
                method: "POST",
                timeout: HTTP_TIMEOUT_MS,
                headers: {
                    "User-Agent": QZONE_USER_AGENT,
                    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                    "Content-Length": String(bodyBuf.byteLength),
                    "Accept": "application/json, text/javascript, */*; q=0.01",
                    "Origin": origin,
                    "Referer": referer,
                    "Cookie": cookie,
                },
            },
            res => {
                const chunks: Buffer[] = [];
                let totalBytes = 0;
                res.on("data", (chunk: Buffer) => {
                    if (settled) {
                        return;
                    }
                    totalBytes += chunk.byteLength;
                    if (totalBytes > MAX_QZONE_HTTP_BYTES) {
                        req.destroy();
                        doneErr(new Error("QZone 响应体积超出上限"));
                        return;
                    }
                    chunks.push(chunk);
                });
                res.on("end", () => {
                    doneOk({
                        status: res.statusCode ?? 0,
                        text: decodeHttpBody(Buffer.concat(chunks, totalBytes), res.headers["content-encoding"]),
                    });
                });
                res.on("aborted", () => doneErr(new Error("QZone 响应中断")));
                res.on("error", doneErr);
            },
        );
        req.on("timeout", () => req.destroy(new Error("QZone 请求超时")));
        req.on("error", doneErr);
        req.write(bodyBuf);
        req.end();
    });
}

function parseQzoneJsonp(rawText: string): Record<string, unknown> | null {
    const trimmed = rawText.trim();
    if (!trimmed) {
        return null;
    }
    let jsonText = trimmed;
    const cbMatch = trimmed.match(/^[a-zA-Z0-9_$.]+\s*\(([\s\S]*)\)\s*;?$/);
    if (cbMatch?.[1]) {
        jsonText = cbMatch[1].trim();
    }
    else {
        const firstBrace = trimmed.indexOf("{");
        const lastBrace = trimmed.lastIndexOf("}");
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            jsonText = trimmed.slice(firstBrace, lastBrace + 1);
        }
    }
    try {
        const parsed = JSON.parse(jsonText);
        return typeof parsed === "object" && parsed !== null
            ? (parsed as Record<string, unknown>)
            : null;
    }
    catch {
        return null;
    }
}

export class QzoneRecomFeature implements MainFeature {
    readonly id = "qzone-recom";

    private env!: MainFeatureEnv;

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_RECOM_FEEDS,
            async (req?: GetQzoneRecomFeedsRequest): Promise<GetQzoneRecomFeedsResult> =>
                this.getFeedStream("public", req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_FRIEND_FEEDS,
            async (req?: GetQzoneRecomFeedsRequest): Promise<GetQzoneRecomFeedsResult> =>
                this.getFeedStream("friend", req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_AUTHOR_FEEDS,
            async (req: GetQzoneAuthorFeedsRequest): Promise<GetQzoneAuthorFeedsResult> =>
                this.getAuthorFeeds(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_FEED_DETAIL,
            async (req: GetQzoneFeedDetailRequest): Promise<GetQzoneFeedDetailResult> =>
                this.getFeedDetail(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.LIKE_QZONE_FEED,
            async (req: LikeQzoneFeedRequest): Promise<LikeQzoneFeedResult> =>
                this.likeFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.UPVOTE_QZONE_FEED,
            async (req: UpvoteQzoneFeedRequest): Promise<UpvoteQzoneFeedResult> =>
                this.upvoteFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.COMMENT_QZONE_FEED,
            async (req: CommentQzoneFeedRequest): Promise<CommentQzoneFeedResult> =>
                this.commentFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.DELETE_QZONE_COMMENT,
            async (req: DeleteQzoneCommentRequest): Promise<QzoneActionResult> =>
                this.deleteComment(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.FORWARD_QZONE_FEED,
            async (req: ForwardQzoneFeedRequest): Promise<QzoneActionResult> =>
                this.forwardFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.FAV_QZONE_FEED,
            async (req: FavQzoneFeedRequest): Promise<QzoneActionResult> =>
                this.favFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.PUBLISH_QZONE_MOOD,
            async (req: PublishQzoneMoodRequest): Promise<PublishQzoneMoodResult> =>
                this.publishMood(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.FOLLOW_QZONE_USER,
            async (req: FollowQzoneUserRequest): Promise<QzoneActionResult> =>
                this.followUser(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.BLOCK_QZONE_USER,
            async (req: BlockQzoneUserRequest): Promise<QzoneActionResult> =>
                this.blockUser(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_FOLLOW_LIST,
            async (req: GetQzoneFollowListRequest): Promise<GetQzoneFollowListResult> =>
                this.getFollowList(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_FOLLOW_SUMMARY,
            async (): Promise<GetQzoneFollowSummaryResult> =>
                this.getFollowSummary(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.REPORT_QZONE_DISLIKE,
            async (req: ReportQzoneDislikeRequest): Promise<QzoneActionResult> =>
                this.reportDislike(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_QZONE_RCMD_SWITCH,
            async (req: SetQzoneRcmdSwitchRequest): Promise<QzoneActionResult> =>
                this.setRcmdSwitch(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_CONTRIBUTE_FEEDS,
            async (req?: GetQzoneContributeFeedsRequest): Promise<GetQzoneContributeFeedsResult> =>
                this.getContributeFeeds(req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_QZONE_FEED_CONTRIBUTE,
            async (req: SetQzoneFeedContributeRequest): Promise<QzoneActionResult> =>
                this.setFeedContribute(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_MEMORY_MOMENTS,
            async (req?: GetQzoneMemoryMomentsRequest): Promise<GetQzoneMemoryMomentsResult> =>
                this.getMemoryMoments(req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_GUESTBOOK,
            async (req?: GetQzoneGuestbookRequest): Promise<GetQzoneGuestbookResult> =>
                this.getGuestbook(req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.ADD_QZONE_GUESTBOOK_MSG,
            async (req: AddQzoneGuestbookMsgRequest): Promise<QzoneActionResult> =>
                this.addGuestbookMsg(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_TAPTAP_LIST,
            async (req?: GetQzoneTaptapListRequest): Promise<GetQzoneTaptapListResult> =>
                this.getTaptapList(req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.DO_QZONE_TAP,
            async (req: DoQzoneTapRequest): Promise<QzoneActionResult> =>
                this.doTap(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_INTIMATE_SPACES,
            async (): Promise<GetQzoneIntimateSpacesResult> =>
                this.getIntimateSpaces(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_INTIMATE_HEAD,
            async (req: GetQzoneIntimateHeadRequest): Promise<GetQzoneIntimateHeadResult> =>
                this.getIntimateHead(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_INTIMATE_FEEDS,
            async (req: GetQzoneIntimateFeedsRequest): Promise<GetQzoneIntimateFeedsResult> =>
                this.getIntimateFeeds(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_INTIMATE_ALBUMS,
            async (req: GetQzoneIntimateAlbumsRequest): Promise<GetQzoneIntimateAlbumsResult> =>
                this.getIntimateAlbums(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_INTIMATE_ALBUM_MEDIAS,
            async (req: GetQzoneIntimateAlbumMediasRequest): Promise<GetQzoneIntimateAlbumMediasResult> =>
                this.getIntimateAlbumMedias(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.LIKE_QZONE_INTIMATE_FEED,
            async (req: LikeQzoneIntimateFeedRequest): Promise<QzoneActionResult> =>
                this.likeIntimateFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.COMMENT_QZONE_INTIMATE_FEED,
            async (req: CommentQzoneIntimateFeedRequest): Promise<QzoneActionResult> =>
                this.commentIntimateFeed(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_QZONE_TAG_FEEDS,
            async (req: GetQzoneTagFeedsRequest): Promise<GetQzoneTagFeedsResult> =>
                this.getTagFeeds(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SEARCH_QZONE_TAGS,
            async (req?: SearchQzoneTagsRequest): Promise<SearchQzoneTagsResult> =>
                this.searchEventTags(req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.START_QZONE_SUPER_RES,
            async (req: StartQzoneSuperResRequest): Promise<StartQzoneSuperResResult> =>
                this.startSuperRes(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.QUERY_QZONE_SUPER_RES,
            async (req: QueryQzoneSuperResRequest): Promise<QueryQzoneSuperResResult> =>
                this.querySuperRes(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.COPY_QZONE_IMAGE,
            async (req: CopyQzoneImageRequest): Promise<CopyQzoneImageResult> =>
                this.copyQzoneImage(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SAVE_QZONE_MEDIA,
            async (req: SaveQzoneMediaRequest): Promise<SaveQzoneMediaResult> =>
                this.saveQzoneMedia(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.OPEN_EXTERNAL_URL,
            async (url: string): Promise<{ ok: boolean; error?: string }> => {
                const clean = typeof url === "string" ? url.trim() : "";
                if (!/^https?:\/\//i.test(clean)) {
                    return { ok: false, error: "仅支持打开 http/https 链接" };
                }
                try {
                    await shell.openExternal(clean);
                    return { ok: true };
                }
                catch (err) {
                    return { ok: false, error: err instanceof Error ? err.message : String(err) };
                }
            },
            { exposure: "renderer" },
        );
    }

    private async fetchQzoneAuth(): Promise<{
        uin: string;
        pskey: string;
        cookie: string;
        gtk: number;
    }> {
        const { ctx, refreshSelf } = this.env;
        const self = await refreshSelf();
        const uin = self.uin;
        if (!uin) {
            throw new Error("当前未登录账号");
        }

        let pskey = "";
        let cookie = "";

        try {
            const pskeys = await ctx.nt.ticket.getPskeys([
                "qzone.qq.com",
                "user.qzone.qq.com",
                "h5.qzone.qq.com",
            ]);
            pskey = (
                pskeys["qzone.qq.com"]
                || pskeys["user.qzone.qq.com"]
                || pskeys["h5.qzone.qq.com"]
                || ""
            ).trim();
        }
        catch (err) {
            ctx.logger.debug(`getPskeys(qzone.qq.com) failed: ${String(err)}`);
        }

        if (!pskey) {
            try {
                const creds = await ctx.nt.ticket.getWebCredentials("qzone.qq.com");
                pskey = (creds.pskey || "").trim();
                cookie = (creds.cookies || "").trim();
            }
            catch (err) {
                ctx.logger.debug(`getWebCredentials(qzone.qq.com) failed: ${String(err)}`);
            }
        }

        if (!pskey) {
            throw new Error("无法获取 qzone.qq.com 登录凭据 (p_skey)");
        }

        const formattedUin = formatUinCookie(uin);
        if (!cookie) {
            cookie = `uin=${formattedUin}; p_uin=${formattedUin}; p_skey=${pskey}`;
        }

        return {
            uin,
            pskey,
            cookie,
            gtk: computeGtk(pskey),
        };
    }

    private async ensureMsfSelf(): Promise<{ ok: true; uin: string; uid: string } | { ok: false; packetLocked?: boolean; error: string }> {
        const { ctx, refreshSelf } = this.env;
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                error: "Packet 接口未解锁，请先在「CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }
        const self = await refreshSelf();
        if (!self.uin) {
            return { ok: false, error: "当前未登录账号" };
        }
        return { ok: true, uin: self.uin, uid: self.uid || "" };
    }

    private async getFeedStream(
        kind: "public" | "friend",
        req: GetQzoneRecomFeedsRequest,
    ): Promise<GetQzoneRecomFeedsResult> {
        const { ctx, config } = this.env;
        const defaultTitle = kind === "friend" ? "好友动态" : "空友爱看";
        const defaultSub = kind === "friend"
            ? "实时浏览好友的 QQ 空间说说与互动。"
            : "发现更多空友们主动贡献的优质说说。";

        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return {
                ok: false,
                title: defaultTitle,
                subtitle: defaultSub,
                guideText: "",
                footerText: "",
                feeds: [],
                attachInfo: "",
                refreshId: "",
                hasMore: false,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const filterAds = req.filterAds ?? config.get().qzoneRecom.filterAds;
            const { packet, refreshId } = kind === "friend"
                ? encodeGetFriendFeedsReq(guard.uin, {
                        attachInfo: req.attachInfo,
                        refreshId: req.refreshId,
                    })
                : encodeGetPublicRecomFeedsReq(guard.uin, {
                        attachInfo: req.attachInfo,
                        refreshId: req.refreshId,
                    });
            const cmd = kind === "friend"
                ? QZONE_V4_GET_FRIEND_FEEDS_CMD
                : QZONE_V4_GET_PUBLIC_RECOM_CMD;
            const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
            const decoded = decodeGetPublicRecomFeedsRsp(rspBytes, filterAds);
            if (!decoded) {
                return {
                    ok: false,
                    title: defaultTitle,
                    subtitle: defaultSub,
                    guideText: "",
                    footerText: "",
                    feeds: [],
                    attachInfo: "",
                    refreshId,
                    hasMore: false,
                    error: `${defaultTitle}响应解析失败`,
                };
            }

            ctx.logger.debug(
                `${cmd} ok: count=${decoded.feeds.length} hasMore=${decoded.hasMore} attachLen=${decoded.attachInfo.length}`,
            );

            return {
                ok: true,
                title: kind === "friend" ? defaultTitle : decoded.title,
                subtitle: kind === "friend" ? defaultSub : decoded.subtitle,
                guideText: decoded.guideText,
                footerText: decoded.footerText,
                feeds: decoded.feeds,
                attachInfo: decoded.attachInfo,
                refreshId,
                hasMore: decoded.hasMore,
            };
        }
        catch (err) {
            const message = formatMsfError(err, `拉取${defaultTitle}失败`);
            ctx.logger.warn(`getFeedStream(${kind}) failed: ${message}`);
            return {
                ok: false,
                title: defaultTitle,
                subtitle: defaultSub,
                guideText: "",
                footerText: "",
                feeds: [],
                attachInfo: "",
                refreshId: req.refreshId || "",
                hasMore: false,
                error: message,
            };
        }
    }

    private async getAuthorFeeds(
        req: GetQzoneAuthorFeedsRequest,
    ): Promise<GetQzoneAuthorFeedsResult> {
        const { ctx } = this.env;
        const hostUin = normalizeNumericId(req?.hostUin);
        const mode: "public" | "mainpage" = req?.mode === "mainpage" ? "mainpage" : "public";
        if (!hostUin) {
            return { ok: false, hostUin: "", mode, feeds: [], attachInfo: "", hasMore: false, error: "无效的作者 QQ 号" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return {
                ok: false,
                hostUin,
                mode,
                feeds: [],
                attachInfo: "",
                hasMore: false,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        const fetchByMode = async (m: "public" | "mainpage"): Promise<GetQzoneAuthorFeedsResult> => {
            const packet = m === "public"
                ? encodeGetPublicFeedListReq(guard.uin, hostUin, req.attachInfo)
                : encodeGetMainPageFeedsReq(guard.uin, hostUin, req.attachInfo);
            const cmd = m === "public"
                ? QZONE_V4_GET_PUBLIC_FEED_LIST_CMD
                : QZONE_V4_GET_MAIN_PAGE_FEEDS_CMD;
            const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
            const decoded = decodeAuthorFeedListRsp(rspBytes);
            if (!decoded) {
                return { ok: false, hostUin, mode: m, feeds: [], attachInfo: "", hasMore: false, error: "主页动态解析失败" };
            }
            if (decoded.retCode !== 0) {
                return {
                    ok: false,
                    hostUin,
                    mode: m,
                    feeds: [],
                    attachInfo: "",
                    hasMore: false,
                    error: decoded.errMsg || `无权访问或请求失败 (${decoded.retCode})`,
                };
            }
            return {
                ok: true,
                hostUin,
                mode: m,
                feeds: decoded.feeds,
                attachInfo: decoded.attachInfo,
                hasMore: decoded.hasMore,
                totalCount: decoded.totalCount || undefined,
            };
        };

        try {
            const primary = await fetchByMode(mode);
            // 首次加载公域精选列表为空时自动回退拉取个人空间主页说说（用户显式切换公域标签时跳过回退）
            if (mode === "public" && req.allowFallback !== false && !req.attachInfo && (!primary.ok || primary.feeds.length === 0)) {
                const fallback = await fetchByMode("mainpage");
                if (fallback.ok && fallback.feeds.length > 0) {
                    return fallback;
                }
            }
            return primary;
        }
        catch (err) {
            return {
                ok: false,
                hostUin,
                mode,
                feeds: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取作者主页失败"),
            };
        }
    }

    private async getFeedDetail(
        req: GetQzoneFeedDetailRequest,
    ): Promise<GetQzoneFeedDetailResult> {
        const { ctx, refreshSelf } = this.env;

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                attachInfo: "",
                hasMore: false,
                packetLocked: true,
                error: "Packet 接口未解锁，请先在「CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }

        const self = await refreshSelf();
        if (!self.uin) {
            return {
                ok: false,
                attachInfo: "",
                hasMore: false,
                error: "当前未登录账号",
            };
        }

        const unionIdB64 = (req?.unionIdBase64 || "").trim();
        if (!unionIdB64) {
            return {
                ok: false,
                attachInfo: "",
                hasMore: false,
                error: "缺少动态标识 (unionId)",
            };
        }

        try {
            const unionIdBytes = Buffer.from(unionIdB64, "base64");
            const recomInfoBytes = req.recomInfoBase64
                ? Buffer.from(req.recomInfoBase64, "base64")
                : undefined;
            const packet = encodeGetFeedDetailReq(
                self.uin,
                unionIdBytes,
                recomInfoBytes,
                req.attachInfo,
            );
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_GET_FEED_DETAIL_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeGetFeedDetailRsp(rspBytes);
            if (!decoded || !decoded.feed) {
                return {
                    ok: false,
                    attachInfo: "",
                    hasMore: false,
                    error: "说说详情响应解析失败",
                };
            }

            return {
                ok: true,
                feed: decoded.feed,
                attachInfo: decoded.attachInfo,
                hasMore: decoded.hasMore,
            };
        }
        catch (err) {
            const message = formatMsfError(err, "拉取说说详情失败");
            ctx.logger.warn(`GetFeedDetail failed: ${message}`);
            return {
                ok: false,
                attachInfo: "",
                hasMore: false,
                error: message,
            };
        }
    }

    private async likeFeed(
        req: LikeQzoneFeedRequest,
    ): Promise<LikeQzoneFeedResult> {
        const { ctx } = this.env;
        const targetUin = normalizeNumericId(req?.uin);
        const feedId = (req?.feedId || "").trim();
        const likeType = Number(req?.likeType ?? 0);

        // 优先走原生 V4 tRPC InteractionWriter.DoLike / UnLike（同时支持说说与评论点赞）
        const effectiveLikeKey = (req?.likeKey || "").trim()
            || (likeType === 0 ? (req?.feedUrl || "").trim() : "");
        if (req?.unionIdBase64 && effectiveLikeKey && !ctx.packet.packetLocked()) {
            const guard = await this.ensureMsfSelf();
            if (guard.ok) {
                try {
                    const unionIdBytes = Buffer.from(req.unionIdBase64, "base64");
                    const transferBytes = req.recomInfoBase64
                        ? Buffer.from(req.recomInfoBase64, "base64")
                        : undefined;
                    const packet = encodeDoLikeReq(guard.uin, {
                        likeKey: effectiveLikeKey,
                        unionIdBytes,
                        likeType,
                        cellFeedTransfer: transferBytes,
                    });
                    const cmd = req.like ? QZONE_V4_DO_LIKE_CMD : QZONE_V4_UNLIKE_CMD;
                    const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
                    const env = decodeQzoneV4Envelope(rspBytes);
                    if (env && env.retCode === 0) {
                        return {
                            ok: true,
                            isLiked: Boolean(req.like),
                            message: req.like ? "已点赞" : "已取消点赞",
                        };
                    }
                    ctx.logger.debug(`V4 ${cmd} returned ret=${env?.retCode} msg=${env?.errMsg ?? ""}`);
                    // 评论点赞无 HTTP 回退，直接返回错误
                    if (likeType > 0) {
                        return {
                            ok: false,
                            isLiked: !req.like,
                            error: env?.errMsg || `评论点赞失败 (${env?.retCode ?? -1})`,
                        };
                    }
                }
                catch (err) {
                    ctx.logger.debug(`V4 DoLike/UnLike fallback to HTTP: ${String(err)}`);
                    if (likeType > 0) {
                        return {
                            ok: false,
                            isLiked: !req.like,
                            error: formatMsfError(err, "评论点赞失败"),
                        };
                    }
                }
            }
        }
        else if (likeType > 0) {
            return { ok: false, isLiked: !req?.like, error: "该评论暂不支持点赞（缺少标识或 Packet 未解锁）" };
        }

        if (!targetUin || !feedId) {
            return { ok: false, isLiked: !req?.like, error: "无效的动态参数" };
        }

        try {
            const auth = await this.fetchQzoneAuth();
            const appid = Number(req.appid) || 311;
            const unikey = (req.feedUrl || "").trim()
                || `http://user.qzone.qq.com/${targetUin}/mood/${feedId}`;
            const action = req.like ? "internal_dolike_app" : "internal_unlike_app";
            const url = `https://user.qzone.qq.com/proxy/domain/w.qzone.qq.com/cgi-bin/likes/${action}?g_tk=${auth.gtk}`;
            const res = await postQzoneForm(
                url,
                {
                    qzreferrer: `https://user.qzone.qq.com/${auth.uin}`,
                    opuin: auth.uin,
                    unikey,
                    curkey: unikey,
                    from: "1",
                    appid: String(appid),
                    typeid: "0",
                    abstime: String(Math.floor(Date.now() / 1000)),
                    fid: feedId,
                    active: "0",
                    fupdate: "1",
                },
                auth.cookie,
                `https://user.qzone.qq.com/${auth.uin}`,
            );

            const parsed = parseQzoneJsonp(res.text);
            const code = parsed ? Number(parsed.ret ?? parsed.code ?? -1) : -1;
            if (res.status >= 200 && res.status < 300 && (code === 0 || res.text.includes('"ret":0') || res.text.includes('"code":0'))) {
                return {
                    ok: true,
                    isLiked: Boolean(req.like),
                    message: req.like ? "已点赞" : "已取消点赞",
                };
            }

            const errMsg = (typeof parsed?.msg === "string" && parsed.msg)
                || (typeof parsed?.message === "string" && parsed.message)
                || `操作失败 (HTTP ${res.status}, code=${code})`;
            ctx.logger.warn(`likeQzoneFeed failed: ${errMsg}`);
            return {
                ok: false,
                isLiked: !req.like,
                error: errMsg,
            };
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            ctx.logger.warn(`likeQzoneFeed error: ${msg}`);
            return {
                ok: false,
                isLiked: !req.like,
                error: msg,
            };
        }
    }

    private async upvoteFeed(
        req: UpvoteQzoneFeedRequest,
    ): Promise<UpvoteQzoneFeedResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, isUpvoted: !req?.upvote, error: guard.error };
        }
        const unionIdB64 = (req?.unionIdBase64 || "").trim();
        if (!unionIdB64) {
            return { ok: false, isUpvoted: !req?.upvote, error: "缺少动态标识 (unionId)" };
        }

        try {
            const unionIdBytes = Buffer.from(unionIdB64, "base64");
            const transferBytes = req.recomInfoBase64
                ? Buffer.from(req.recomInfoBase64, "base64")
                : undefined;
            const packet = encodeUpvoteFeedReq(guard.uin, unionIdBytes, transferBytes);
            const cmd = req.upvote ? QZONE_V4_UPVOTE_CMD : QZONE_V4_DOWNVOTE_CMD;
            const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
            const decoded = decodeUpvoteFeedRsp(rspBytes);
            if (!decoded.ok) {
                return {
                    ok: false,
                    isUpvoted: !req.upvote,
                    error: decoded.errMsg || `推一推操作失败 (${decoded.retCode})`,
                };
            }
            return {
                ok: true,
                isUpvoted: Boolean(req.upvote),
                upvoteCount: decoded.upvoteCount,
                message: req.upvote ? "已推给更多空友" : "已取消推一推",
            };
        }
        catch (err) {
            return {
                ok: false,
                isUpvoted: !req.upvote,
                error: formatMsfError(err, "推一推操作失败"),
            };
        }
    }

    private async commentFeed(
        req: CommentQzoneFeedRequest,
    ): Promise<CommentQzoneFeedResult> {
        const { ctx } = this.env;
        const hostUin = normalizeNumericId(req?.hostUin);
        const feedId = (req?.feedId || "").trim();
        const content = (req?.content || "").trim();
        if (!content) {
            return { ok: false, error: "评论内容不能为空" };
        }

        const isReply = Boolean(req?.replyCommentId && req.replyCommentId.trim());

        // 优先走原生 V4 tRPC InteractionWriter.AddComment / AddReply
        if (req?.unionIdBase64 && !ctx.packet.packetLocked()) {
            const guard = await this.ensureMsfSelf();
            if (guard.ok) {
                try {
                    const unionIdBytes = Buffer.from(req.unionIdBase64, "base64");
                    const transferBytes = req.recomInfoBase64
                        ? Buffer.from(req.recomInfoBase64, "base64")
                        : undefined;
                    const packet = isReply
                        ? encodeAddReplyReq(
                                guard.uin,
                                unionIdBytes,
                                req.replyCommentId!.trim(),
                                content,
                                req.replyTargetUin ? normalizeNumericId(req.replyTargetUin) : undefined,
                                transferBytes,
                            )
                        : encodeAddCommentReq(guard.uin, unionIdBytes, content, transferBytes);
                    const cmd = isReply ? QZONE_V4_ADD_REPLY_CMD : QZONE_V4_ADD_COMMENT_CMD;
                    const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
                    const env = decodeQzoneV4Envelope(rspBytes);
                    if (env && env.retCode === 0) {
                        return {
                            ok: true,
                            message: isReply ? "回复已发送" : "评论已发送",
                        };
                    }
                    ctx.logger.debug(`V4 ${cmd} returned ret=${env?.retCode} msg=${env?.errMsg ?? ""}`);
                }
                catch (err) {
                    ctx.logger.debug(`V4 AddComment/AddReply fallback to HTTP: ${String(err)}`);
                }
            }
        }

        if (!hostUin || !feedId) {
            return { ok: false, error: "无效的动态参数" };
        }

        try {
            const auth = await this.fetchQzoneAuth();
            const topicId = `${hostUin}_${feedId}__1`;
            const endpoint = isReply
                ? "emotion_cgi_addreply_ugc"
                : "emotion_cgi_addcomment_ugc";
            const url = `https://user.qzone.qq.com/proxy/domain/taotao.qzone.qq.com/cgi-bin/${endpoint}?g_tk=${auth.gtk}`;
            const params: Record<string, string> = {
                qzreferrer: `https://user.qzone.qq.com/${auth.uin}`,
                uin: auth.uin,
                hostUin,
                topicId,
                feedsType: "100",
                inCharset: "utf-8",
                outCharset: "utf-8",
                plat: "qzone",
                source: "ic",
                platformid: "52",
                format: "json",
                ref: "feeds",
                content,
                richtype: "",
                richval: "",
                private: "0",
                paramstr: "1",
            };
            if (isReply) {
                params.commentId = req.replyCommentId!.trim();
                if (req.replyTargetUin) {
                    params.commentUin = normalizeNumericId(req.replyTargetUin);
                }
            }

            const res = await postQzoneForm(
                url,
                params,
                auth.cookie,
                `https://user.qzone.qq.com/${auth.uin}`,
            );

            const parsed = parseQzoneJsonp(res.text);
            const code = parsed ? Number(parsed.code ?? parsed.ret ?? -1) : -1;
            if (res.status >= 200 && res.status < 300 && code === 0) {
                const data = parsed?.data as Record<string, unknown> | undefined;
                const commentId = typeof data?.id === "string" || typeof data?.id === "number"
                    ? String(data.id)
                    : undefined;
                return {
                    ok: true,
                    commentId,
                    message: isReply ? "回复已发送" : "评论已发送",
                };
            }

            const errMsg = (typeof parsed?.message === "string" && parsed.message)
                || (typeof parsed?.msg === "string" && parsed.msg)
                || `评论失败 (HTTP ${res.status}, code=${code})`;
            ctx.logger.warn(`commentQzoneFeed failed: ${errMsg}`);
            return {
                ok: false,
                error: errMsg,
            };
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            ctx.logger.warn(`commentQzoneFeed error: ${msg}`);
            return {
                ok: false,
                error: msg,
            };
        }
    }

    private async deleteComment(req: DeleteQzoneCommentRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        const unionIdB64 = (req?.unionIdBase64 || "").trim();
        const commentId = (req?.commentId || "").trim();
        if (!unionIdB64 || !commentId) {
            return { ok: false, error: "缺少评论标识" };
        }
        try {
            const unionIdBytes = Buffer.from(unionIdB64, "base64");
            const transferBytes = req.recomInfoBase64
                ? Buffer.from(req.recomInfoBase64, "base64")
                : undefined;
            const isReply = Boolean(req.replyId && req.replyId.trim());
            const packet = encodeDeleteCommentReq(
                guard.uin,
                unionIdBytes,
                commentId,
                isReply ? req.replyId!.trim() : undefined,
                transferBytes,
            );
            const cmd = isReply ? QZONE_V4_DELETE_REPLY_CMD : QZONE_V4_DELETE_COMMENT_CMD;
            const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
            const env = decodeQzoneV4Envelope(rspBytes);
            if (!env || env.retCode !== 0) {
                return { ok: false, error: env?.errMsg || `删除失败 (${env?.retCode ?? -1})` };
            }
            return { ok: true, message: isReply ? "回复已删除" : "评论已删除" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "删除评论失败") };
        }
    }

    private async forwardFeed(req: ForwardQzoneFeedRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        const unionIdB64 = (req?.unionIdBase64 || "").trim();
        if (!unionIdB64) {
            return { ok: false, error: "缺少动态标识 (unionId)" };
        }
        try {
            const unionIdBytes = Buffer.from(unionIdB64, "base64");
            const transferBytes = req.recomInfoBase64
                ? Buffer.from(req.recomInfoBase64, "base64")
                : undefined;
            const packet = encodeForwardFeedReq(guard.uin, unionIdBytes, {
                reason: req.reason,
                alsoComment: req.alsoComment,
                cellFeedTransfer: transferBytes,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_FORWARD_FEED_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const env = decodeQzoneV4Envelope(rspBytes);
            if (!env || env.retCode !== 0) {
                return { ok: false, error: env?.errMsg || `转发失败 (${env?.retCode ?? -1})` };
            }
            return { ok: true, message: "已转发到我的 QQ 空间" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "转发说说失败") };
        }
    }

    private async favFeed(req: FavQzoneFeedRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        const unionIdB64 = (req?.unionIdBase64 || "").trim();
        if (!unionIdB64) {
            return { ok: false, error: "缺少动态标识 (unionId)" };
        }
        try {
            const packet = encodeAddFavReq(guard.uin, Buffer.from(unionIdB64, "base64"));
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_ADD_FAV_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "收藏失败" };
            }
            return { ok: true, message: "已收藏到 QQ 空间" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "收藏说说失败") };
        }
    }

    private async publishMood(req: PublishQzoneMoodRequest): Promise<PublishQzoneMoodResult> {
        const { ctx } = this.env;
        const content = (req?.content || "").trim();
        if (!content) {
            return { ok: false, error: "说说内容不能为空" };
        }
        try {
            const auth = await this.fetchQzoneAuth();
            const ugcRight = req.visibility === 64 ? "64" : req.visibility === 4 ? "4" : "1";
            const url = `https://user.qzone.qq.com/proxy/domain/taotao.qzone.qq.com/cgi-bin/emotion_cgi_publish_v6?g_tk=${auth.gtk}`;
            const res = await postQzoneForm(
                url,
                {
                    syn_tweet_verson: "1",
                    paramstr: "1",
                    pic_template: "",
                    richtype: "",
                    richval: "",
                    special_url: "",
                    subrichtype: "",
                    who: "1",
                    con: content,
                    feedversion: "1",
                    ver: "1",
                    ugc_right: ugcRight,
                    to_sign: "0",
                    hostuin: auth.uin,
                    code_version: "1",
                    format: "json",
                    qzreferrer: `https://user.qzone.qq.com/${auth.uin}`,
                },
                auth.cookie,
                `https://user.qzone.qq.com/${auth.uin}`,
            );

            const parsed = parseQzoneJsonp(res.text);
            const code = parsed ? Number(parsed.code ?? parsed.ret ?? -1) : -1;
            if (res.status < 200 || res.status >= 300 || code !== 0) {
                const errMsg = (typeof parsed?.message === "string" && parsed.message)
                    || (typeof parsed?.msg === "string" && parsed.msg)
                    || `发表说说失败 (HTTP ${res.status}, code=${code})`;
                return { ok: false, error: errMsg };
            }

            const tid = typeof parsed?.tid === "string" ? parsed.tid.trim() : "";
            let contributed = false;
            if (req.contributeToPublic && tid && ugcRight === "1" && !ctx.packet.packetLocked()) {
                const cRes = await this.setFeedContribute({ feedId: tid, contribute: true });
                contributed = cRes.ok;
            }
            return {
                ok: true,
                feedId: tid || undefined,
                contributed,
                message: req.contributeToPublic
                    ? (contributed ? "说说已发表并投稿至「空友爱看」" : "说说已发表（自动投稿未成功，可在投稿管理中手动投稿）")
                    : "说说发表成功",
            };
        }
        catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
    }

    private async followUser(req: FollowQzoneUserRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const targetUin = normalizeNumericId(req?.targetUin);
        if (!targetUin) {
            return { ok: false, error: "无效的用户 QQ 号" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const transferBytes = req.recomInfoBase64
                ? Buffer.from(req.recomInfoBase64, "base64")
                : undefined;
            const packet = encodeFollowUserReq(guard.uin, {
                targetUin,
                feedId: req.feedId,
                cellFeedTransfer: transferBytes,
                publicTrans: req.publicTrans,
            });
            const cmd = req.follow ? QZONE_V4_FOLLOW_CMD : QZONE_V4_UNFOLLOW_CMD;
            const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || (req.follow ? "蹲住失败" : "取消蹲住失败") };
            }
            return { ok: true, message: req.follow ? "已蹲住 Ta，后续更新将优先推荐" : "已取消蹲住" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, req.follow ? "蹲住失败" : "取消蹲住失败") };
        }
    }

    private async blockUser(req: BlockQzoneUserRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const targetUin = normalizeNumericId(req?.targetUin);
        if (!targetUin) {
            return { ok: false, error: "无效的用户 QQ 号" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const packet = encodeBlockUserReq(guard.uin, targetUin);
            const rspBytes = await ctx.nt.system.sendMsfRequest(QZONE_V4_BLOCK_CMD, packet, MSF_TIMEOUT_MS);
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "屏蔽作者失败" };
            }
            return { ok: true, message: "已屏蔽该作者，将不再推荐其动态" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "屏蔽作者失败") };
        }
    }

    private async getFollowList(req: GetQzoneFollowListRequest): Promise<GetQzoneFollowListResult> {
        const { ctx } = this.env;
        const kind: "following" | "follower" = req?.kind === "follower" ? "follower" : "following";
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, kind, items: [], totalCount: 0, attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            const packet = encodeGetFollowListReq(guard.uin, req?.attachInfo);
            const cmd = kind === "follower" ? QZONE_V4_GET_FOLLOWER_LIST_CMD : QZONE_V4_GET_FOLLOWING_LIST_CMD;
            const rspBytes = await ctx.nt.system.sendMsfRequest(cmd, packet, MSF_TIMEOUT_MS);
            const decoded = decodeFollowListRsp(rspBytes);
            return { ...decoded, kind };
        }
        catch (err) {
            return {
                ok: false,
                kind,
                items: [],
                totalCount: 0,
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取关注列表失败"),
            };
        }
    }

    private async getFollowSummary(): Promise<GetQzoneFollowSummaryResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, followingCount: 0, followerCount: 0, error: guard.error };
        }
        try {
            const packet = encodeGetFollowSummaryReq(guard.uin);
            const rspBytes = await ctx.nt.system.sendMsfRequest(QZONE_V4_GET_FOLLOW_SUMMARY_CMD, packet, MSF_TIMEOUT_MS);
            return decodeFollowSummaryRsp(rspBytes);
        }
        catch (err) {
            return { ok: false, followingCount: 0, followerCount: 0, error: formatMsfError(err, "获取关注概览失败") };
        }
    }

    private async reportDislike(req: ReportQzoneDislikeRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const transferBytes = req.recomInfoBase64
                ? Buffer.from(req.recomInfoBase64, "base64")
                : undefined;
            const packet = encodeReportDislikeReq(guard.uin, {
                appid: req.appid,
                feedId: req.feedId,
                uin: req.uin,
                createdAt: req.createdAt,
                cellFeedTransfer: transferBytes,
                archiveStatus: req.archiveStatus,
                reason: req.reason,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(QZONE_V4_REPORT_ACTION_CMD, packet, MSF_TIMEOUT_MS);
            const env = decodeQzoneV4Envelope(rspBytes);
            if (!env || env.retCode !== 0) {
                return { ok: false, error: env?.errMsg || `反馈失败 (${env?.retCode ?? -1})` };
            }
            return { ok: true, message: "已减少此类内容推荐" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "负反馈上报失败") };
        }
    }

    private async setRcmdSwitch(req: SetQzoneRcmdSwitchRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const packet = encodeSetRcmdSwitchReq(guard.uin, Boolean(req?.enabled));
            const rspBytes = await ctx.nt.system.sendMsfRequest(QZONE_V4_SET_RCMD_SWITCH_CMD, packet, MSF_TIMEOUT_MS);
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "设置推荐开关失败" };
            }
            return { ok: true, message: req.enabled ? "已开启个性化推荐" : "已关闭个性化推荐" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "设置推荐开关失败") };
        }
    }

    private async getContributeFeeds(
        req: GetQzoneContributeFeedsRequest,
    ): Promise<GetQzoneContributeFeedsResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, feeds: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            // 使用 GetMainPageFeeds(selfUin) 拉取当前登录账号自己的说说，避免 GetContributeFeedsNew 返回公共池他人动态
            const packet = encodeGetMainPageFeedsReq(guard.uin, guard.uin, req?.attachInfo);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_GET_MAIN_PAGE_FEEDS_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeAuthorFeedListRsp(rspBytes);
            if (!decoded) {
                const env = decodeQzoneV4Envelope(rspBytes);
                return {
                    ok: false,
                    feeds: [],
                    attachInfo: "",
                    hasMore: false,
                    error: env?.errMsg || `拉取我的说说失败 (${env?.retCode ?? -1})`,
                };
            }
            if (decoded.retCode !== 0) {
                return {
                    ok: false,
                    feeds: [],
                    attachInfo: "",
                    hasMore: false,
                    error: decoded.errMsg || `拉取我的说说失败 (${decoded.retCode})`,
                };
            }
            const ownFeeds = decoded.feeds.filter(f => !f.uin || f.uin === guard.uin);
            return {
                ok: true,
                feeds: ownFeeds,
                attachInfo: decoded.attachInfo,
                hasMore: decoded.hasMore,
            };
        }
        catch (err) {
            return {
                ok: false,
                feeds: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取我的说说列表失败"),
            };
        }
    }

    private async setFeedContribute(req: SetQzoneFeedContributeRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const feedId = (req?.feedId || "").trim();
        if (!feedId) {
            return { ok: false, error: "缺少说说 ID" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const packet = encodeSetFeedContributeReq(guard.uin, feedId, Boolean(req.contribute));
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_SET_FEED_STATUS_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || (req.contribute ? "投稿失败" : "撤回投稿失败") };
            }
            return { ok: true, message: req.contribute ? "已投稿至「空友爱看」" : "已撤回投稿" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, req.contribute ? "投稿失败" : "撤回投稿失败") };
        }
    }

    /* ==================== 1. 空间回忆 / 那年今日 ==================== */

    private async getMemoryMoments(
        req: GetQzoneMemoryMomentsRequest,
    ): Promise<GetQzoneMemoryMomentsResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, moments: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            const encodeReq = () => encodeGetMemoryMomentsReq(guard.uin, {
                attachInfo: req?.attachInfo,
                startTime: req?.startTime,
                endTime: req?.endTime,
            });
            if (req?.mode === "feed") {
                const rspBytes = await ctx.nt.system.sendMsfRequest(
                    QZONE_V4_GET_MEMORY_FEEDS_CMD,
                    encodeReq(),
                    MSF_TIMEOUT_MS,
                );
                return {
                    ...decodeGetMemoryFeedsRsp(rspBytes),
                    effectiveMode: "feed",
                };
            }
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_GET_MEMORY_MOMENTS_CMD,
                encodeReq(),
                MSF_TIMEOUT_MS,
            );
            const momentRes = decodeGetMemoryMomentsRsp(rspBytes);
            if (momentRes.ok && momentRes.moments.length > 0) {
                return {
                    ...momentRes,
                    effectiveMode: "moment",
                };
            }
            // 仅首页拉取精编回忆为空或失败时，自动回退 FeedsReader.GetMemoryFeedList（并编码独立请求包，避免复用游标）
            if (!req?.attachInfo) {
                const feedRspBytes = await ctx.nt.system.sendMsfRequest(
                    QZONE_V4_GET_MEMORY_FEEDS_CMD,
                    encodeReq(),
                    MSF_TIMEOUT_MS,
                ).catch(() => null);
                if (feedRspBytes) {
                    const feedRes = decodeGetMemoryFeedsRsp(feedRspBytes);
                    if (feedRes.ok && (feedRes.moments.length > 0 || !momentRes.ok)) {
                        return {
                            ...feedRes,
                            effectiveMode: "feed",
                        };
                    }
                }
            }
            return {
                ...momentRes,
                effectiveMode: "moment",
            };
        }
        catch (err) {
            return {
                ok: false,
                moments: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取空间回忆失败"),
            };
        }
    }

    /* ==================== 2. 空间留言板 & 贴贴 ==================== */

    private async getGuestbook(req: GetQzoneGuestbookRequest): Promise<GetQzoneGuestbookResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, hostUin: "", messages: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        const hostUin = normalizeNumericId(req?.hostUin) || guard.uin;
        try {
            const packet = encodeGetMessageListReq(guard.uin, hostUin, {
                count: req?.count ?? 20,
                attachInfo: req?.attachInfo,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_GET_MESSAGE_LIST_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            return decodeGetMessageListRsp(rspBytes, hostUin);
        }
        catch (err) {
            return {
                ok: false,
                hostUin,
                messages: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取留言板失败"),
            };
        }
    }

    private async addGuestbookMsg(req: AddQzoneGuestbookMsgRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        const hostUin = normalizeNumericId(req?.hostUin) || guard.uin;
        const content = (req?.content || "").trim();
        if (!content) {
            return { ok: false, error: "留言内容不能为空" };
        }
        try {
            const packet = encodeAddMessageReq(guard.uin, hostUin, content, Boolean(req?.secret));
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_ADD_MESSAGE_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "发表留言失败" };
            }
            return { ok: true, message: req?.secret ? "悄悄话留言已发送" : "留言发表成功" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "发表留言失败") };
        }
    }

    private async getTaptapList(req: GetQzoneTaptapListRequest): Promise<GetQzoneTaptapListResult> {
        const { ctx } = this.env;
        const tabType: "week" | "total" = req?.tabType === "total" ? "total" : "week";
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, hostUin: "", tabType, items: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        const hostUin = normalizeNumericId(req?.hostUin) || guard.uin;
        try {
            const packet = encodeGetTaptapListReq(guard.uin, hostUin, {
                tabType,
                attachInfo: req?.attachInfo,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_GET_TAPTAP_LIST_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            return decodeGetTaptapListRsp(rspBytes, hostUin, tabType);
        }
        catch (err) {
            return {
                ok: false,
                hostUin,
                tabType,
                items: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取贴贴列表失败"),
            };
        }
    }

    private async doTap(req: DoQzoneTapRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const targetUin = normalizeNumericId(req?.targetUin);
        if (!targetUin) {
            return { ok: false, error: "无效的目标 QQ 号" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const packet = encodeDoTapReq(guard.uin, targetUin, {
                tapType: req.tapType ?? 1,
                tapName: req.tapName,
                count: req.count ?? 1,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_DO_TAP_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "贴贴失败" };
            }
            return { ok: true, message: "已贴贴成功" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "贴贴失败") };
        }
    }

    /* ==================== 3. 亲密空间 (IntimateSpace) ==================== */

    private async enrichIntimateMembers(
        members: Array<{ uin: string; uid: string; nickname: string; avatarUrl: string }>,
    ): Promise<void> {
        const { ctx, refreshSelf } = this.env;
        const self = await refreshSelf().catch(() => ({ uin: "", uid: "", nickname: "" }));
        await Promise.all(
            members.map(async m => {
                const needNick = !m.nickname || m.nickname === m.uid || m.nickname.startsWith("u_");
                if (m.uid && m.uid === self.uid) {
                    if (!m.uin && self.uin)
                        m.uin = self.uin;
                    if (needNick && self.nickname)
                        m.nickname = self.nickname;
                }
                else if (m.uid && (!m.uin || needNick)) {
                    try {
                        const info = await ctx.nt.user.getProfileByUid(m.uid, false);
                        if (!m.uin && info?.uin) {
                            const resolved = normalizeNumericId(info.uin);
                            if (resolved)
                                m.uin = resolved;
                        }
                        if (needNick && info?.nickname?.trim()) {
                            m.nickname = info.nickname.trim();
                        }
                    }
                    catch {}
                    if (!m.uin) {
                        const resolved = normalizeNumericId(
                            await ctx.nt.user.resolveUin(m.uid).catch(() => ""),
                        );
                        if (resolved) {
                            m.uin = resolved;
                        }
                    }
                }
                if (!m.avatarUrl && m.uin) {
                    m.avatarUrl = `https://q1.qlogo.cn/g?b=qq&nk=${m.uin}&s=100`;
                }
            }),
        );
    }

    private async enrichIntimateFeeds(feeds: QzoneRecomFeedItem[]): Promise<void> {
        if (feeds.length === 0)
            return;
        const { ctx, refreshSelf } = this.env;
        const self = await refreshSelf().catch(() => ({ uin: "", uid: "", nickname: "" }));
        const uidCache = new Map<string, Promise<{ uin: string; nickname: string }>>();

        const resolveByUid = (uid: string): Promise<{ uin: string; nickname: string }> => {
            const hit = uidCache.get(uid);
            if (hit)
                return hit;
            const task = (async () => {
                if (uid === self.uid) {
                    return { uin: self.uin, nickname: self.nickname || self.uin || uid };
                }
                let uin = "";
                let nickname = "";
                try {
                    const info = await ctx.nt.user.getProfileByUid(uid, false);
                    if (info?.uin)
                        uin = normalizeNumericId(info.uin);
                    if (info?.nickname?.trim())
                        nickname = info.nickname.trim();
                }
                catch {}
                if (!uin) {
                    uin = normalizeNumericId(await ctx.nt.user.resolveUin(uid).catch(() => ""));
                }
                return { uin, nickname };
            })();
            uidCache.set(uid, task);
            return task;
        };

        const resolveUserFields = async (entity: { uin: string; nickname: string; avatarUrl: string }): Promise<void> => {
            const rawUid = entity.nickname.startsWith("u_")
                ? entity.nickname
                : (entity.uin.startsWith("u_") ? entity.uin : "");
            if (!rawUid)
                return;
            const resolved = await resolveByUid(rawUid);
            if (resolved.uin) {
                entity.uin = resolved.uin;
                if (!entity.avatarUrl) {
                    entity.avatarUrl = `https://q1.qlogo.cn/g?b=qq&nk=${resolved.uin}&s=100`;
                }
            }
            if (resolved.nickname) {
                entity.nickname = resolved.nickname;
            }
        };

        await Promise.all(
            feeds.map(async f => {
                await resolveUserFields(f);
                if (f.comments.length > 0) {
                    await Promise.all(
                        f.comments.map(async c => {
                            await resolveUserFields(c);
                            if (c.replies.length > 0) {
                                await Promise.all(
                                    c.replies.map(async r => {
                                        await resolveUserFields(r);
                                        const rawTargetUid = r.targetNickname?.startsWith("u_")
                                            ? r.targetNickname
                                            : (r.targetUin?.startsWith("u_") ? r.targetUin : "");
                                        if (rawTargetUid) {
                                            const resolvedTarget = await resolveByUid(rawTargetUid);
                                            if (resolvedTarget.uin)
                                                r.targetUin = resolvedTarget.uin;
                                            if (resolvedTarget.nickname)
                                                r.targetNickname = resolvedTarget.nickname;
                                        }
                                    }),
                                );
                            }
                        }),
                    );
                }
            }),
        );
    }

    private async getIntimateSpaces(): Promise<GetQzoneIntimateSpacesResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, spaces: [], error: guard.error };
        }
        try {
            const packet = encodeGetIntimateSpacesReq(guard.uin, guard.uid);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_GET_SPACES_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const res = decodeGetIntimateSpacesRsp(rspBytes);
            if (res.ok && res.spaces.length > 0) {
                await Promise.all(res.spaces.map(s => this.enrichIntimateMembers(s.members)));
            }
            return res;
        }
        catch (err) {
            return { ok: false, spaces: [], error: formatMsfError(err, "拉取亲密空间列表失败") };
        }
    }

    private async getIntimateHead(req: GetQzoneIntimateHeadRequest): Promise<GetQzoneIntimateHeadResult> {
        const { ctx } = this.env;
        const spaceId = (req?.spaceId || "").trim();
        if (!spaceId) {
            return {
                ok: false,
                spaceId: "",
                title: "",
                spaceType: 0,
                spaceTypeLabel: "亲密空间",
                relationMsg: "",
                relationDays: 0,
                anniversaryTimestamp: 0,
                bgImageLight: "",
                bgImageDark: "",
                members: [],
                error: "缺少亲密空间 ID",
            };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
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
                error: guard.error,
            };
        }
        try {
            const packet = encodeGetIntimateHeadReq(guard.uin, spaceId);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_GET_HEAD_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const res = decodeGetIntimateHeadRsp(rspBytes, spaceId);
            if (res.ok && res.members.length > 0) {
                await this.enrichIntimateMembers(res.members);
            }
            return res;
        }
        catch (err) {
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
                error: formatMsfError(err, "拉取亲密空间主页失败"),
            };
        }
    }

    private async getIntimateFeeds(req: GetQzoneIntimateFeedsRequest): Promise<GetQzoneIntimateFeedsResult> {
        const { ctx } = this.env;
        const spaceId = (req?.spaceId || "").trim();
        if (!spaceId) {
            return { ok: false, spaceId: "", feeds: [], attachInfo: "", hasMore: false, error: "缺少亲密空间 ID" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, spaceId, feeds: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            const packet = encodeGetIntimateFeedsReq(guard.uin, spaceId, req?.attachInfo);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_GET_FEEDS_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const res = decodeGetIntimateFeedsRsp(rspBytes, spaceId);
            if (res.ok && res.feeds.length > 0) {
                await this.enrichIntimateFeeds(res.feeds);
            }
            return res;
        }
        catch (err) {
            return {
                ok: false,
                spaceId,
                feeds: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取亲密空间动态失败"),
            };
        }
    }

    private async getIntimateAlbums(req: GetQzoneIntimateAlbumsRequest): Promise<GetQzoneIntimateAlbumsResult> {
        const { ctx } = this.env;
        const spaceId = (req?.spaceId || "").trim();
        if (!spaceId) {
            return { ok: false, spaceId: "", albums: [], albumNum: 0, attachInfo: "", hasMore: false, error: "缺少亲密空间 ID" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, spaceId, albums: [], albumNum: 0, attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            const packet = encodeGetIntimateAlbumsReq(guard.uin, spaceId, req?.attachInfo);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_GET_ALBUMS_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            return decodeGetIntimateAlbumsRsp(rspBytes, spaceId);
        }
        catch (err) {
            return {
                ok: false,
                spaceId,
                albums: [],
                albumNum: 0,
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取亲密相册失败"),
            };
        }
    }

    private async getIntimateAlbumMedias(req: GetQzoneIntimateAlbumMediasRequest): Promise<GetQzoneIntimateAlbumMediasResult> {
        const { ctx } = this.env;
        const spaceId = (req?.spaceId || "").trim();
        const albumId = (req?.albumId || "").trim();
        if (!spaceId || !albumId) {
            return { ok: false, spaceId, albumId, albumName: "", medias: [], attachInfo: "", hasMore: false, error: "缺少相册参数" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, spaceId, albumId, albumName: "", medias: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            const packet = encodeGetIntimateAlbumMediasReq(guard.uin, spaceId, albumId, req?.attachInfo);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_GET_MEDIAS_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            return decodeGetIntimateAlbumMediasRsp(rspBytes, spaceId, albumId);
        }
        catch (err) {
            return {
                ok: false,
                spaceId,
                albumId,
                albumName: "",
                medias: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取亲密相册照片失败"),
            };
        }
    }

    private async likeIntimateFeed(req: LikeQzoneIntimateFeedRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const packet = encodeIntimateDoLikeReq(guard.uin, guard.uid, req);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_DO_LIKE_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "点赞操作失败" };
            }
            return { ok: true, message: req.like ? "已点赞" : "已取消点赞" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "亲密空间点赞失败") };
        }
    }

    private async commentIntimateFeed(req: CommentQzoneIntimateFeedRequest): Promise<QzoneActionResult> {
        const { ctx } = this.env;
        const content = (req?.content || "").trim();
        if (!content) {
            return { ok: false, error: "评论内容不能为空" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, error: guard.error };
        }
        try {
            const packet = encodeIntimateDoCommentReq(guard.uin, guard.uid, { ...req, content });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_INTIMATE_DO_COMMENT_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeSimpleV4Rsp(rspBytes);
            if (!decoded.ok) {
                return { ok: false, error: decoded.errMsg || "发表评论失败" };
            }
            return { ok: true, message: "评论已发送" };
        }
        catch (err) {
            return { ok: false, error: formatMsfError(err, "亲密空间评论失败") };
        }
    }

    /* ==================== 4. 空间话题 / 标签广场 ==================== */

    private async searchEventTags(req: SearchQzoneTagsRequest): Promise<SearchQzoneTagsResult> {
        try {
            const auth = await this.fetchQzoneAuth();
            const keyword = (req?.keyword || "").trim().replace(/^#+|#+$/g, "");
            const count = Math.min(Math.max(req?.count ?? 20, 1), 30);
            const referer = `https://h5.qzone.qq.com/eventTag/list/${auth.uin}/eventTagList?_wv=1027&_proxy=1`;
            const resp = keyword
                ? await postQzoneForm(
                        `https://h5.qzone.qq.com/webapp/json/feedCombine/searchEventTags?g_tk=${auth.gtk}&format=json`,
                        {
                            count: String(count),
                            recom_type: "6",
                            keyword,
                            format: "json",
                        },
                        auth.cookie,
                        referer,
                    )
                : await getQzoneHttp(
                        `https://h5.qzone.qq.com/webapp/json/feedCombine/getEventTags?g_tk=${auth.gtk}&format=json&count=${count}&recom_type=0`,
                        auth.cookie,
                        referer,
                    );
            const parsed = parseQzoneJsonp(resp.text);
            if (!parsed) {
                return { ok: false, tags: [], error: `话题接口响应异常 (HTTP ${resp.status})` };
            }
            const ret = typeof parsed.ret === "number" ? parsed.ret : Number(parsed.ret ?? -1);
            if (ret !== 0) {
                return {
                    ok: false,
                    tags: [],
                    error: typeof parsed.msg === "string" && parsed.msg ? parsed.msg : `搜索话题失败 (${ret})`,
                };
            }
            const data = (parsed.data ?? {}) as Record<string, unknown>;
            const rawList = Array.isArray(data.event_tags) ? data.event_tags : [];
            const tags: QzoneEventTagSummary[] = [];
            const stripHighlight = (raw: unknown): string =>
                typeof raw === "string" ? raw.replace(/\[\/?hlt\]/gi, "").trim() : "";
            for (const item of rawList) {
                if (!item || typeof item !== "object")
                    continue;
                const obj = item as Record<string, unknown>;
                const id = typeof obj.id === "string" ? obj.id.trim() : "";
                const title = stripHighlight(obj.title) || stripHighlight(obj.show_txt);
                if (!id || !title)
                    continue;
                const joinList = (obj.join_list && typeof obj.join_list === "object" ? obj.join_list : {}) as Record<string, unknown>;
                tags.push({
                    tagId: id,
                    title,
                    showDesc: stripHighlight(obj.show_desc),
                    picUrl: typeof obj.pic_url === "string" ? obj.pic_url.replace(/^http:\/\//i, "https://") : "",
                    joinDesc: stripHighlight(joinList.desc),
                    viewCount: Number(obj.view_count) || 0,
                    joinNum: Number(joinList.num) || 0,
                });
            }
            return { ok: true, tags };
        }
        catch (err) {
            return { ok: false, tags: [], error: formatMsfError(err, "获取话题列表失败") };
        }
    }

    private async getTagFeeds(req: GetQzoneTagFeedsRequest): Promise<GetQzoneTagFeedsResult> {
        const { ctx } = this.env;
        let tagId = (req?.tagId || req?.tagName || "").trim().replace(/^#+|#+$/g, "");
        if (!tagId) {
            return { ok: false, tagId: "", feeds: [], attachInfo: "", hasMore: false, error: "缺少话题标识" };
        }
        // 空间话题接口要求 32 位十六进制 eventtag ID；若传入的是中文话题名，先自动通过官方搜索接口换取真实 tagId
        if (!/^[a-f0-9]{16,64}$/i.test(tagId) && !req.attachInfo) {
            const searched = await this.searchEventTags({ keyword: tagId, count: 10 });
            if (searched.ok && searched.tags.length > 0) {
                const exact = searched.tags.find(t => t.title.toLowerCase() === tagId.toLowerCase());
                tagId = (exact ?? searched.tags[0]).tagId;
            }
            else if (searched.ok) {
                return { ok: true, tagId, feeds: [], attachInfo: "", hasMore: false };
            }
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, tagId, feeds: [], attachInfo: "", hasMore: false, error: guard.error };
        }
        try {
            const prevAttach = (req.attachInfo || "").trim();
            const headPromise = req.needHead && !prevAttach
                ? ctx.nt.system
                        .sendMsfRequest(
                            QZONE_V3_GET_TAG_HEAD_CMD,
                            encodeGetTagHeadV3Req(guard.uin, tagId),
                            MSF_TIMEOUT_MS,
                        )
                        .then(bytes => decodeGetTagHeadV3Rsp(bytes, tagId))
                        .catch(() => null)
                : Promise.resolve(null);

            // PC NTQQ MSF 会话调用非预览路径 (is_preview=false) 会被空间后端以 10075 拒绝；
            // 使用发现流预览通道 (is_preview=true, tabType=1) 可稳定拉取完整话题动态并通过 preview_attach 翻页。
            const v4PreviewPacket = encodeGetTagFeedsV4Req(guard.uin, tagId, {
                attachInfo: prevAttach,
                tabType: 1,
                isPreview: true,
            });
            const [head, previewRspBytes] = await Promise.all([
                headPromise,
                ctx.nt.system.sendMsfRequest(QZONE_V4_GET_TAG_FEEDS_CMD, v4PreviewPacket, MSF_TIMEOUT_MS).catch(() => null),
            ]);

            if (previewRspBytes) {
                const decoded = decodeGetTagFeedsV4Rsp(previewRspBytes, {
                    isPreview: true,
                    prevAttachInfo: prevAttach,
                });
                if (decoded.ok) {
                    return {
                        ok: true,
                        tagId,
                        head: head ?? undefined,
                        feeds: decoded.feeds,
                        attachInfo: decoded.attachInfo,
                        hasMore: decoded.hasMore,
                    };
                }
            }

            // 次选回退：V4 常规发现流（非预览）与 V3 EventTag.GetTagFeedList
            const v4FallbackPacket = encodeGetTagFeedsV4Req(guard.uin, tagId, {
                attachInfo: prevAttach,
                tabType: req.tabType ?? 0,
                isPreview: false,
            });
            const v4FallbackBytes = await ctx.nt.system
                .sendMsfRequest(QZONE_V4_GET_TAG_FEEDS_CMD, v4FallbackPacket, MSF_TIMEOUT_MS)
                .catch(() => null);
            if (v4FallbackBytes) {
                const decoded = decodeGetTagFeedsV4Rsp(v4FallbackBytes, {
                    isPreview: false,
                    prevAttachInfo: prevAttach,
                });
                if (decoded.ok) {
                    return {
                        ok: true,
                        tagId,
                        head: head ?? undefined,
                        feeds: decoded.feeds,
                        attachInfo: decoded.attachInfo,
                        hasMore: decoded.hasMore,
                    };
                }
            }

            const v3Packet = encodeGetTagFeedsV3Req(guard.uin, tagId, prevAttach);
            const v3RspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V3_GET_TAG_FEEDS_CMD,
                v3Packet,
                MSF_TIMEOUT_MS,
            );
            const v3Decoded = decodeGetTagFeedsV3Rsp(v3RspBytes);
            return {
                ok: v3Decoded.ok,
                tagId,
                head: head ?? undefined,
                feeds: v3Decoded.feeds,
                attachInfo: v3Decoded.attachInfo,
                hasMore: v3Decoded.hasMore,
                error: v3Decoded.error,
            };
        }
        catch (err) {
            return {
                ok: false,
                tagId,
                feeds: [],
                attachInfo: "",
                hasMore: false,
                error: formatMsfError(err, "拉取话题动态失败"),
            };
        }
    }

    /* ==================== 5. 空间照片 AI 超分修复 ==================== */

    private async startSuperRes(req: StartQzoneSuperResRequest): Promise<StartQzoneSuperResResult> {
        const { ctx } = this.env;
        const url = (req?.url || "").trim();
        if (!url) {
            return { ok: false, taskId: "", expectedTimeMs: 0, error: "缺少图片地址" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, taskId: "", expectedTimeMs: 0, error: guard.error };
        }
        let albumId = (req.albumId || "").trim();
        let lloc = (req.lloc || "").trim();
        // 若未显式传入 albumId，尝试从 QPic psc 链接提取相册 ID 段 (如 /psc?/V52xxx/...)
        if (!albumId) {
            const m = url.match(/\/psc\?\/(V\d[A-Za-z0-9_-]{8,})\//);
            if (m?.[1]) {
                albumId = m[1];
            }
        }
        if (!lloc) {
            lloc = `lloc_${Date.now()}`;
        }
        try {
            const packet = encodeDoSuperResReq(guard.uin, {
                albumId: albumId || "default",
                lloc,
                url,
                taskId: req.taskId || "",
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V3_SR_DO_SR_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            return decodeDoSuperResRsp(rspBytes);
        }
        catch (err) {
            return {
                ok: false,
                taskId: "",
                expectedTimeMs: 0,
                error: formatMsfError(err, "提交 AI 画质增强失败"),
            };
        }
    }

    private async querySuperRes(req: QueryQzoneSuperResRequest): Promise<QueryQzoneSuperResResult> {
        const { ctx } = this.env;
        const taskId = (req?.taskId || "").trim();
        if (!taskId) {
            return { ok: false, taskId: "", status: 3, nextRetryMs: 0, srUrl: "", srWidth: 0, srHeight: 0, srSize: 0, error: "缺少任务 ID" };
        }
        const guard = await this.ensureMsfSelf();
        if (!guard.ok) {
            return { ok: false, taskId, status: 3, nextRetryMs: 0, srUrl: "", srWidth: 0, srHeight: 0, srSize: 0, error: guard.error };
        }
        try {
            const packet = encodeQuerySuperResReq(guard.uin, taskId);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V3_SR_QUERY_STATUS_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            return decodeQuerySuperResRsp(rspBytes, taskId);
        }
        catch (err) {
            return {
                ok: false,
                taskId,
                status: 3,
                nextRetryMs: 0,
                srUrl: "",
                srWidth: 0,
                srHeight: 0,
                srSize: 0,
                error: formatMsfError(err, "查询超分状态失败"),
            };
        }
    }

    private async resolveSafeMediaUrl(raw: string): Promise<URL> {
        const parsed = parseSafeExternalUrl(raw);
        if (!parsed) {
            throw new Error("无效或受限的媒体链接");
        }
        await assertPublicDnsHost(parsed.hostname);
        return parsed;
    }

    private sniffStrictImageMime(buf: Buffer): { mime: string; ext: string } | null {
        if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
            return { mime: "image/png", ext: "png" };
        }
        if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
            return { mime: "image/jpeg", ext: "jpg" };
        }
        if (buf.length >= 6 && (buf.subarray(0, 6).toString("ascii") === "GIF89a" || buf.subarray(0, 6).toString("ascii") === "GIF87a")) {
            return { mime: "image/gif", ext: "gif" };
        }
        if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
            return { mime: "image/webp", ext: "webp" };
        }
        if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4D) {
            return { mime: "image/bmp", ext: "bmp" };
        }
        if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
            const brand = buf.subarray(8, 12).toString("ascii");
            if (brand === "avif" || brand === "avis") {
                return { mime: "image/avif", ext: "avif" };
            }
            if (brand === "heic" || brand === "heix" || brand === "mif1") {
                return { mime: "image/heic", ext: "heic" };
            }
        }
        return null;
    }

    private async downloadQzoneMediaBuffer(
        rawUrl: string,
        maxBytes = 30 * 1024 * 1024,
        redirectsLeft = 4,
    ): Promise<{ buf: Buffer; contentType: string }> {
        const parsed = await this.resolveSafeMediaUrl(rawUrl);
        return new Promise((resolve, reject) => {
            let settled = false;
            const finishErr = (err: Error): void => {
                if (settled)
                    return;
                settled = true;
                reject(err);
            };
            const mod = parsed.protocol === "https:" ? https : http;
            const req = mod.get(
                parsed,
                {
                    timeout: 20_000,
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                        "Referer": "https://user.qzone.qq.com/",
                        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                    },
                },
                res => {
                    const status = res.statusCode ?? 0;
                    const location = res.headers.location;
                    if (status >= 300 && status < 400 && location) {
                        res.resume();
                        if (redirectsLeft <= 0) {
                            finishErr(new Error("媒体重定向次数过多"));
                            return;
                        }
                        let nextUrl: string;
                        try {
                            nextUrl = new URL(location, parsed).toString();
                        }
                        catch {
                            finishErr(new Error("无效的重定向媒体链接"));
                            return;
                        }
                        this.downloadQzoneMediaBuffer(nextUrl, maxBytes, redirectsLeft - 1)
                            .then(
                                data => {
                                    if (!settled) {
                                        settled = true;
                                        resolve(data);
                                    }
                                },
                                err => finishErr(err instanceof Error ? err : new Error(String(err))),
                            );
                        return;
                    }
                    if (status < 200 || status >= 300) {
                        res.resume();
                        finishErr(new Error(`下载媒体失败 (HTTP ${status})`));
                        return;
                    }
                    const chunks: Buffer[] = [];
                    let total = 0;
                    res.on("data", (chunk: Buffer) => {
                        if (settled)
                            return;
                        total += chunk.length;
                        if (total > maxBytes) {
                            req.destroy();
                            finishErr(new Error("媒体体积超过限制"));
                            return;
                        }
                        chunks.push(chunk);
                    });
                    res.on("aborted", () => {
                        finishErr(new Error("下载媒体连接中断"));
                    });
                    res.on("end", () => {
                        if (settled)
                            return;
                        if (!res.complete) {
                            finishErr(new Error("下载媒体未完整结束"));
                            return;
                        }
                        settled = true;
                        resolve({
                            buf: Buffer.concat(chunks, total),
                            contentType: String(res.headers["content-type"] || ""),
                        });
                    });
                    res.on("error", err => finishErr(err instanceof Error ? err : new Error(String(err))));
                },
            );
            req.on("timeout", () => {
                req.destroy(new Error("下载媒体超时"));
            });
            req.on("error", err => finishErr(err instanceof Error ? err : new Error(String(err))));
        });
    }

    private async downloadQzoneMediaToFile(
        rawUrl: string,
        savePath: string,
        maxBytes = 300 * 1024 * 1024,
        redirectsLeft = 4,
    ): Promise<void> {
        const parsed = await this.resolveSafeMediaUrl(rawUrl);
        return new Promise((resolve, reject) => {
            const partPath = `${savePath}.part.${process.pid}.${Date.now().toString(36)}`;
            let out: fs.WriteStream | null = null;
            let settled = false;
            const cleanupPart = (): void => {
                fs.promises.unlink(partPath).catch(() => {});
            };
            const fail = (err: Error): void => {
                if (settled)
                    return;
                settled = true;
                if (out) {
                    const streamRef = out;
                    out = null;
                    if (streamRef.closed) {
                        cleanupPart();
                    }
                    else {
                        streamRef.once("close", cleanupPart);
                        streamRef.destroy();
                    }
                }
                else {
                    cleanupPart();
                }
                reject(err);
            };
            const mod = parsed.protocol === "https:" ? https : http;
            const req = mod.get(
                parsed,
                {
                    timeout: 45_000,
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                        "Referer": "https://user.qzone.qq.com/",
                        "Accept": "*/*",
                    },
                },
                res => {
                    const status = res.statusCode ?? 0;
                    const location = res.headers.location;
                    if (status >= 300 && status < 400 && location) {
                        res.resume();
                        if (redirectsLeft <= 0) {
                            fail(new Error("视频重定向次数过多"));
                            return;
                        }
                        let nextUrl: string;
                        try {
                            nextUrl = new URL(location, parsed).toString();
                        }
                        catch {
                            fail(new Error("无效的重定向视频链接"));
                            return;
                        }
                        this.downloadQzoneMediaToFile(nextUrl, savePath, maxBytes, redirectsLeft - 1)
                            .then(
                                () => {
                                    if (!settled) {
                                        settled = true;
                                        resolve();
                                    }
                                },
                                err => fail(err instanceof Error ? err : new Error(String(err))),
                            );
                        return;
                    }
                    if (status < 200 || status >= 300) {
                        res.resume();
                        fail(new Error(`下载视频失败 (HTTP ${status})`));
                        return;
                    }
                    const fileStream = fs.createWriteStream(partPath);
                    out = fileStream;
                    let total = 0;
                    res.on("data", (chunk: Buffer) => {
                        if (settled)
                            return;
                        total += chunk.length;
                        if (total > maxBytes) {
                            req.destroy();
                            fail(new Error("视频体积超过 300 MB 限制"));
                        }
                    });
                    res.on("aborted", () => {
                        fail(new Error("下载视频连接中断"));
                    });
                    res.on("close", () => {
                        if (!settled && !res.complete) {
                            fail(new Error("下载视频未完整结束"));
                        }
                    });
                    res.on("error", err => fail(err instanceof Error ? err : new Error(String(err))));
                    fileStream.on("error", err => fail(err instanceof Error ? err : new Error(String(err))));
                    fileStream.on("finish", () => {
                        if (settled)
                            return;
                        if (!res.complete || total === 0) {
                            fail(new Error("下载视频内容不完整"));
                            return;
                        }
                        const finalize = (): void => {
                            if (settled)
                                return;
                            fs.promises.rename(partPath, savePath).then(
                                () => {
                                    if (!settled) {
                                        settled = true;
                                        out = null;
                                        resolve();
                                    }
                                },
                                err => fail(err instanceof Error ? err : new Error(String(err))),
                            );
                        };
                        if (fileStream.closed) {
                            finalize();
                        }
                        else {
                            fileStream.once("close", finalize);
                        }
                    });
                    res.pipe(fileStream);
                },
            );
            req.on("timeout", () => {
                req.destroy(new Error("下载视频超时"));
            });
            req.on("error", err => fail(err instanceof Error ? err : new Error(String(err))));
        });
    }

    private async copyQzoneImage(req: CopyQzoneImageRequest): Promise<CopyQzoneImageResult> {
        try {
            const rawB64 = typeof req?.pngBase64 === "string" ? req.pngBase64.trim() : "";
            if (rawB64) {
                const cleanB64 = rawB64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, "");
                const buf = Buffer.from(cleanB64, "base64");
                if (buf.length === 0 || buf.length > 35 * 1024 * 1024) {
                    return { ok: false, error: "图片数据无效或过大" };
                }
                const img = nativeImage.createFromBuffer(buf);
                if (img.isEmpty()) {
                    return { ok: false, error: "无法解码图片数据" };
                }
                clipboard.writeImage(img);
                return { ok: true, copied: true };
            }

            const primaryUrl = typeof req?.url === "string" ? req.url.trim() : "";
            const fallbackUrl = typeof req?.fallbackUrl === "string" ? req.fallbackUrl.trim() : "";
            if (!primaryUrl && !fallbackUrl) {
                return { ok: false, error: "缺少图片地址" };
            }

            let downloaded: { buf: Buffer; contentType: string; strictMime: string } | null = null;
            let lastErr = "";
            for (const candidate of [primaryUrl, fallbackUrl]) {
                if (!candidate || !parseSafeExternalUrl(candidate)) {
                    continue;
                }
                try {
                    const result = await this.downloadQzoneMediaBuffer(candidate, 30 * 1024 * 1024);
                    if (result.buf.length > 0) {
                        const strictImg = this.sniffStrictImageMime(result.buf);
                        if (!strictImg) {
                            lastErr = "目标响应不是有效的图片数据";
                            continue;
                        }
                        downloaded = { ...result, strictMime: strictImg.mime };
                        break;
                    }
                }
                catch (err) {
                    lastErr = err instanceof Error ? err.message : String(err);
                }
            }
            if (!downloaded || downloaded.buf.length === 0) {
                return { ok: false, error: lastErr || "拉取图片失败" };
            }

            const mime = downloaded.strictMime;
            const isAnimatedGif = mime === "image/gif";
            const img = nativeImage.createFromBuffer(downloaded.buf);
            if (!img.isEmpty()) {
                clipboard.writeImage(img);
                return { ok: true, copied: true, isAnimatedGif };
            }

            return {
                ok: true,
                copied: false,
                fallbackDataUrl: `data:${mime};base64,${downloaded.buf.toString("base64")}`,
                isAnimatedGif,
            };
        }
        catch (err) {
            return {
                ok: false,
                error: err instanceof Error ? err.message : "复制图片失败",
            };
        }
    }

    private async saveQzoneMedia(req: SaveQzoneMediaRequest): Promise<SaveQzoneMediaResult> {
        const primaryUrl = typeof req?.url === "string" ? req.url.trim() : "";
        const fallbackUrl = typeof req?.fallbackUrl === "string" ? req.fallbackUrl.trim() : "";
        const mediaType = req?.mediaType === "video" ? "video" : "image";
        if (!primaryUrl && !fallbackUrl) {
            return { ok: false, error: "缺少媒体地址" };
        }

        const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
        const uniqSuffix = Math.random().toString(36).slice(2, 6);

        try {
            if (mediaType === "video") {
                const safeBase = sanitizeSafeFileName(req?.suggestedName || "", `qzone-video-${stamp}`, 48);
                const defaultName = this.env.ctx.env.hasUI
                    ? `${safeBase}.mp4`
                    : `${safeBase}-${uniqSuffix}.mp4`;
                const dlDir = path.join(os.homedir(), "Downloads");
                let savePath = "";
                if (this.env.ctx.env.hasUI) {
                    const picked = await dialog.showSaveDialog({
                        title: "保存 QQ 空间视频",
                        defaultPath: path.join(dlDir, defaultName),
                        filters: [
                            { name: "视频文件", extensions: ["mp4", "mov", "webm"] },
                            { name: "所有文件", extensions: ["*"] },
                        ],
                    });
                    if (picked.canceled || !picked.filePath) {
                        return { ok: false, cancelled: true };
                    }
                    savePath = picked.filePath;
                }
                else {
                    await fs.promises.mkdir(dlDir, { recursive: true });
                    savePath = path.join(dlDir, defaultName);
                }

                let lastErr = "";
                for (const candidate of [primaryUrl, fallbackUrl]) {
                    if (!candidate || !parseSafeExternalUrl(candidate)) {
                        continue;
                    }
                    try {
                        await this.downloadQzoneMediaToFile(candidate, savePath);
                        return { ok: true, savedPath: savePath };
                    }
                    catch (err) {
                        lastErr = err instanceof Error ? err.message : String(err);
                    }
                }
                return { ok: false, error: lastErr || "保存视频失败" };
            }

            let downloaded: { buf: Buffer; contentType: string; ext: string } | null = null;
            let lastErr = "";
            for (const candidate of [primaryUrl, fallbackUrl]) {
                if (!candidate || !parseSafeExternalUrl(candidate)) {
                    continue;
                }
                try {
                    const result = await this.downloadQzoneMediaBuffer(candidate, 50 * 1024 * 1024);
                    if (result.buf.length > 0) {
                        const strictImg = this.sniffStrictImageMime(result.buf);
                        if (!strictImg) {
                            lastErr = "下载内容不是有效的图片格式";
                            continue;
                        }
                        downloaded = { ...result, ext: strictImg.ext };
                        break;
                    }
                }
                catch (err) {
                    lastErr = err instanceof Error ? err.message : String(err);
                }
            }
            if (!downloaded || downloaded.buf.length === 0) {
                return { ok: false, error: lastErr || "下载图片失败" };
            }

            const { ext } = downloaded;
            const safeBase = sanitizeSafeFileName(req?.suggestedName || "", `qzone-photo-${stamp}`, 48);
            const defaultName = this.env.ctx.env.hasUI
                ? `${safeBase}.${ext}`
                : `${safeBase}-${uniqSuffix}.${ext}`;
            const dlDir = path.join(os.homedir(), "Downloads");
            let savePath = "";
            if (this.env.ctx.env.hasUI) {
                const picked = await dialog.showSaveDialog({
                    title: "保存 QQ 空间图片",
                    defaultPath: path.join(dlDir, defaultName),
                    filters: [
                        { name: "图片文件", extensions: [ext, "jpg", "jpeg", "png", "gif", "webp"] },
                        { name: "所有文件", extensions: ["*"] },
                    ],
                });
                if (picked.canceled || !picked.filePath) {
                    return { ok: false, cancelled: true };
                }
                savePath = picked.filePath;
            }
            else {
                await fs.promises.mkdir(dlDir, { recursive: true });
                savePath = path.join(dlDir, defaultName);
            }

            await fs.promises.writeFile(savePath, downloaded.buf);
            return { ok: true, savedPath: savePath };
        }
        catch (err) {
            return {
                ok: false,
                error: err instanceof Error ? err.message : "保存媒体失败",
            };
        }
    }
}
