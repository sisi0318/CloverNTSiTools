import type {
    CommentQzoneFeedRequest,
    CommentQzoneFeedResult,
    GetQzoneFeedDetailRequest,
    GetQzoneFeedDetailResult,
    GetQzoneRecomFeedsRequest,
    GetQzoneRecomFeedsResult,
    LikeQzoneFeedRequest,
    LikeQzoneFeedResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import * as https from "node:https";
import * as zlib from "node:zlib";
import { shell } from "electron";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeGetFeedDetailRsp,
    decodeGetPublicRecomFeedsRsp,
    encodeGetFeedDetailReq,
    encodeGetPublicRecomFeedsReq,
    QZONE_V4_GET_FEED_DETAIL_CMD,
    QZONE_V4_GET_PUBLIC_RECOM_CMD,
} from "../proto/qzone";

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
                    "Origin": "https://user.qzone.qq.com",
                    "Referer": referer,
                    "Cookie": cookie,
                },
            },
            res => {
                const chunks: Buffer[] = [];
                res.on("data", (chunk: Buffer) => chunks.push(chunk));
                res.on("end", () => {
                    resolve({
                        status: res.statusCode ?? 0,
                        text: decodeHttpBody(Buffer.concat(chunks), res.headers["content-encoding"]),
                    });
                });
                res.on("error", reject);
            },
        );
        req.on("timeout", () => req.destroy(new Error("QZone 请求超时")));
        req.on("error", reject);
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
                this.getRecomFeeds(req ?? {}),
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
            BRIDGE_RPC.COMMENT_QZONE_FEED,
            async (req: CommentQzoneFeedRequest): Promise<CommentQzoneFeedResult> =>
                this.commentFeed(req),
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

    private async getRecomFeeds(
        req: GetQzoneRecomFeedsRequest,
    ): Promise<GetQzoneRecomFeedsResult> {
        const { ctx, config, refreshSelf } = this.env;

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                title: "空友爱看",
                subtitle: "发现更多空友们主动贡献的优质说说。",
                guideText: "",
                footerText: "",
                feeds: [],
                attachInfo: "",
                refreshId: "",
                hasMore: false,
                packetLocked: true,
                error: "Packet 接口未解锁，请先在「CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }

        const self = await refreshSelf();
        const uin = self.uin;
        if (!uin) {
            return {
                ok: false,
                title: "空友爱看",
                subtitle: "发现更多空友们主动贡献的优质说说。",
                guideText: "",
                footerText: "",
                feeds: [],
                attachInfo: "",
                refreshId: "",
                hasMore: false,
                error: "当前未登录账号",
            };
        }

        try {
            const filterAds = req.filterAds ?? config.get().qzoneRecom.filterAds;
            const { packet, refreshId } = encodeGetPublicRecomFeedsReq(uin, {
                attachInfo: req.attachInfo,
                refreshId: req.refreshId,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                QZONE_V4_GET_PUBLIC_RECOM_CMD,
                packet,
                MSF_TIMEOUT_MS,
            );
            const decoded = decodeGetPublicRecomFeedsRsp(rspBytes, filterAds);
            if (!decoded) {
                return {
                    ok: false,
                    title: "空友爱看",
                    subtitle: "发现更多空友们主动贡献的优质说说。",
                    guideText: "",
                    footerText: "",
                    feeds: [],
                    attachInfo: "",
                    refreshId,
                    hasMore: false,
                    error: "空友爱看响应解析失败",
                };
            }

            ctx.logger.debug(
                `GetPublicRecomFeeds ok: count=${decoded.feeds.length} hasMore=${decoded.hasMore} attachLen=${decoded.attachInfo.length}`,
            );

            return {
                ok: true,
                title: decoded.title,
                subtitle: decoded.subtitle,
                guideText: decoded.guideText,
                footerText: decoded.footerText,
                feeds: decoded.feeds,
                attachInfo: decoded.attachInfo,
                refreshId,
                hasMore: decoded.hasMore,
            };
        }
        catch (err) {
            const message = formatMsfError(err, "拉取空友爱看动态失败");
            ctx.logger.warn(`GetPublicRecomFeeds failed: ${message}`);
            return {
                ok: false,
                title: "空友爱看",
                subtitle: "发现更多空友们主动贡献的优质说说。",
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

    private async commentFeed(
        req: CommentQzoneFeedRequest,
    ): Promise<CommentQzoneFeedResult> {
        const { ctx } = this.env;
        const hostUin = normalizeNumericId(req?.hostUin);
        const feedId = (req?.feedId || "").trim();
        const content = (req?.content || "").trim();
        if (!hostUin || !feedId) {
            return { ok: false, error: "无效的动态参数" };
        }
        if (!content) {
            return { ok: false, error: "评论内容不能为空" };
        }

        try {
            const auth = await this.fetchQzoneAuth();
            const topicId = `${hostUin}_${feedId}__1`;
            const isReply = Boolean(req.replyCommentId && req.replyCommentId.trim());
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
}
