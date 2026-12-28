import type {
    CreateGroupAlbumRequest,
    CreateGroupAlbumResult,
    DeleteGroupAlbumRequest,
    DeleteGroupAlbumResult,
    GetGroupAlbumMediasRequest,
    GetGroupAlbumMediasResult,
    GetGroupAlbumsRequest,
    GetGroupAlbumsResult,
    GetGroupEssenceRequest,
    GetGroupEssenceResult,
    GroupAlbumMediaEntry,
    GroupAlbumSummaryItem,
    GroupEssenceItem,
    GroupEssenceSegment,
    MutateGroupEssenceRequest,
    MutateGroupEssenceResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import * as https from "node:https";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";

const HTTP_TIMEOUT_MS = 12_000;
const MAX_HTTP_BYTES = 6 * 1024 * 1024;
const MEMBER_NICK_CACHE_TTL_MS = 5 * 60_000;
const MEMBER_NICK_FETCH_TIMEOUT_MS = 3_500;
const MAX_MEMBER_NICK_GROUPS = 24;

interface CachedMemberNicks {
    nickMap: Map<string, string>;
    expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown): string {
    if (typeof value === "string")
        return value;
    if (typeof value === "number" || typeof value === "bigint")
        return String(value);
    return "";
}

function requestQunJson(
    urlStr: string,
    cookie: string,
    activeRequests?: Set<ReturnType<typeof https.request>>,
): Promise<{ status: number; data: Record<string, unknown> | null }> {
    return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        let settled = false;
        let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
        let req: ReturnType<typeof https.request> | null = null;
        const cleanup = (): void => {
            if (deadlineTimer) {
                clearTimeout(deadlineTimer);
                deadlineTimer = null;
            }
            if (req && activeRequests) {
                activeRequests.delete(req);
            }
        };
        const ok = (val: { status: number; data: Record<string, unknown> | null }): void => {
            if (!settled) {
                settled = true;
                cleanup();
                resolve(val);
            }
        };
        const fail = (err: unknown): void => {
            if (!settled) {
                settled = true;
                cleanup();
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        };
        req = https.request(
            {
                protocol: parsed.protocol,
                hostname: parsed.hostname,
                port: parsed.port || 443,
                path: `${parsed.pathname}${parsed.search}`,
                method: "GET",
                timeout: HTTP_TIMEOUT_MS,
                headers: {
                    "Cookie": cookie,
                    "X-CROSS-ORIGIN": "fetch",
                    "Referer": "https://qun.qq.com/",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) QQNT/9.9.38",
                },
            },
            res => {
                const chunks: Buffer[] = [];
                let total = 0;
                res.on("data", (chunk: Buffer) => {
                    if (settled)
                        return;
                    total += chunk.byteLength;
                    if (total > MAX_HTTP_BYTES) {
                        req?.destroy();
                        fail(new Error("响应体超过上限"));
                        return;
                    }
                    chunks.push(chunk);
                });
                res.on("end", () => {
                    const text = Buffer.concat(chunks, total).toString("utf8");
                    let parsedJson: Record<string, unknown> | null = null;
                    try {
                        const raw = JSON.parse(text) as unknown;
                        if (isRecord(raw)) {
                            parsedJson = raw;
                        }
                    }
                    catch {}
                    ok({ status: res.statusCode ?? 0, data: parsedJson });
                });
                res.on("aborted", () => fail(new Error("响应中断")));
                res.on("error", fail);
            },
        );
        activeRequests?.add(req);
        deadlineTimer = setTimeout(() => req?.destroy(new Error("请求超时")), HTTP_TIMEOUT_MS + 1_500);
        deadlineTimer.unref?.();
        req.on("timeout", () => req?.destroy(new Error("请求超时")));
        req.on("error", fail);
        req.end();
    });
}

function parseDigestSegments(rawContent: unknown): { segments: GroupEssenceSegment[]; summary: string } {
    const segments: GroupEssenceSegment[] = [];
    const parts: string[] = [];
    if (!Array.isArray(rawContent)) {
        return { segments, summary: "" };
    }
    for (const seg of rawContent) {
        if (!isRecord(seg))
            continue;
        const msgType = Number(seg.msg_type) || 0;
        const text = typeof seg.text === "string" ? seg.text : "";
        const faceText = typeof seg.face_text === "string" ? seg.face_text : "";
        const imageUrl = typeof seg.image_url === "string" ? seg.image_url.trim() : "";
        const fileName = typeof seg.file_name === "string" ? seg.file_name.trim() : "";
        const title = typeof seg.title === "string" ? seg.title.trim() : "";

        if (imageUrl) {
            segments.push({ kind: "image", imageUrl });
            parts.push("[图片]");
        }
        else if (fileName) {
            segments.push({ kind: "file", fileName, text: `[文件] ${fileName}` });
            parts.push(`[文件] ${fileName}`);
        }
        else if (faceText) {
            segments.push({ kind: "face", text: faceText });
            parts.push(faceText);
        }
        else if (text) {
            segments.push({ kind: "text", text });
            parts.push(text);
        }
        else if (title) {
            segments.push({ kind: "other", text: title });
            parts.push(title);
        }
        else if (msgType === 3) {
            segments.push({ kind: "other", text: "[图片]" });
            parts.push("[图片]");
        }
    }
    return { segments, summary: parts.join("").trim() };
}

/**
 * #7 群精华消息增强面板 & 群相册浏览器主进程服务：
 * - 群精华优先拉取 `qun.qq.com/cgi-bin/group_digest/digest_list`（含图片 URL 与完整富文本段），失败自动回退 `ctx.nt.group.getEssenceMessages`
 * - 群精华加精/移出支持 `msgSeq+msgRandom` 直调 `qun.qq.com/cgi-bin/group_digest/(set|cancel)_digest` 并兼容 `ctx.nt.group.add/removeEssenceMessage`
 * - 群相册复用原生 `ctx.nt.album.*` 接口并解析上传者昵称
 */
export class GroupContentFeature implements MainFeature {
    readonly id = "group-content";

    private env!: MainFeatureEnv;
    private disposed = false;
    private readonly bridgeHandlerIds: number[] = [];
    private readonly activeRequests = new Set<ReturnType<typeof https.request>>();
    private readonly essenceInFlight = new Map<string, Promise<GetGroupEssenceResult>>();
    private readonly memberNickCache = new Map<string, CachedMemberNicks>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;

        this.bridgeHandlerIds.push(
            ctx.bridge.handle(
                BRIDGE_RPC.GET_GROUP_ESSENCE_MESSAGES,
                async (req: GetGroupEssenceRequest): Promise<GetGroupEssenceResult> =>
                    this.getEssenceMessages(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.MUTATE_GROUP_ESSENCE_MESSAGE,
                async (req: MutateGroupEssenceRequest): Promise<MutateGroupEssenceResult> =>
                    this.mutateEssenceMessage(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GET_GROUP_ALBUMS,
                async (req: GetGroupAlbumsRequest): Promise<GetGroupAlbumsResult> =>
                    this.getGroupAlbums(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GET_GROUP_ALBUM_MEDIAS,
                async (req: GetGroupAlbumMediasRequest): Promise<GetGroupAlbumMediasResult> =>
                    this.getGroupAlbumMedias(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.CREATE_GROUP_ALBUM,
                async (req: CreateGroupAlbumRequest): Promise<CreateGroupAlbumResult> =>
                    this.createGroupAlbum(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.DELETE_GROUP_ALBUM,
                async (req: DeleteGroupAlbumRequest): Promise<DeleteGroupAlbumResult> =>
                    this.deleteGroupAlbum(req),
                { exposure: "renderer" },
            ),
        );
    }

    dispose(): void {
        this.disposed = true;
        for (const id of this.bridgeHandlerIds) {
            try {
                this.env.ctx.bridge.unhandle(id);
            }
            catch {}
        }
        this.bridgeHandlerIds.length = 0;
        for (const req of this.activeRequests) {
            try {
                req.destroy(new Error("插件已卸载"));
            }
            catch {}
        }
        this.activeRequests.clear();
        this.essenceInFlight.clear();
        this.memberNickCache.clear();
    }

    private async resolveSelfGroupRole(groupId: string): Promise<"owner" | "admin" | "member"> {
        try {
            const info = await this.env.ctx.nt.group.getInfo(groupId, false);
            if (info?.isOwner)
                return "owner";
            if (info?.isAdmin)
                return "admin";
        }
        catch {}
        return "member";
    }

    private async getEssenceMessages(
        req: GetGroupEssenceRequest,
    ): Promise<GetGroupEssenceResult> {
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return { ok: false, groupId: "", selfRole: "member", items: [], error: "无效的群号" };
        }
        const existing = this.essenceInFlight.get(groupId);
        if (existing) {
            return existing;
        }
        const task = this.fetchEssenceMessagesInner(groupId).finally(() => {
            if (this.essenceInFlight.get(groupId) === task) {
                this.essenceInFlight.delete(groupId);
            }
        });
        this.essenceInFlight.set(groupId, task);
        return task;
    }

    private async fetchEssenceMessagesInner(
        groupId: string,
    ): Promise<GetGroupEssenceResult> {
        const { ctx } = this.env;
        const selfRole = await this.resolveSelfGroupRole(groupId);

        // 优先走 qun.qq.com/cgi-bin/group_digest/digest_list 获取完整分段（含图片链接）
        try {
            const creds = await ctx.nt.ticket.getWebCredentials("qun.qq.com");
            if (creds?.cookies && creds.bkn && !this.disposed) {
                const items: GroupEssenceItem[] = [];
                for (let pageStart = 0; pageStart < 10 && !this.disposed; pageStart += 1) {
                    const url = `https://qun.qq.com/cgi-bin/group_digest/digest_list?bkn=${encodeURIComponent(String(creds.bkn))}&group_code=${encodeURIComponent(groupId)}&page_start=${pageStart}&page_limit=50`;
                    const res = await requestQunJson(url, creds.cookies, this.activeRequests);
                    if (res.status < 200 || res.status >= 300 || !res.data) {
                        if (pageStart === 0)
                            throw new Error(`HTTP ${res.status}`);
                        break;
                    }
                    if (Number(res.data.retcode) !== 0) {
                        if (pageStart === 0) {
                            throw new Error(asText(res.data.retmsg) || `retcode=${asText(res.data.retcode)}`);
                        }
                        break;
                    }
                    const data = isRecord(res.data.data) ? res.data.data : null;
                    const list = data && Array.isArray(data.msg_list) ? data.msg_list : [];
                    for (const raw of list) {
                        if (!isRecord(raw))
                            continue;
                        const { segments, summary } = parseDigestSegments(raw.msg_content);
                        items.push({
                            groupId,
                            messageId: 0,
                            msgId: "",
                            msgSeq: asText(raw.msg_seq),
                            msgRandom: asText(raw.msg_random),
                            senderUin: normalizeNumericId(raw.sender_uin),
                            senderName: asText(raw.sender_nick).trim() || normalizeNumericId(raw.sender_uin),
                            operatorUin: normalizeNumericId(raw.add_digest_uin),
                            operatorName: asText(raw.add_digest_nick).trim() || normalizeNumericId(raw.add_digest_uin),
                            addTime: Number(raw.add_digest_time) || 0,
                            contentSummary: summary,
                            segments,
                        });
                    }
                    if (!data || data.is_end === true || list.length === 0) {
                        break;
                    }
                }
                return { ok: true, groupId, selfRole, items };
            }
        }
        catch (err) {
            ctx.logger.debug(`digest_list direct fetch fallback: ${String(err)}`);
        }

        // 回退至原生 SDK getEssenceMessages
        try {
            const rawList = await ctx.nt.group.getEssenceMessages(groupId);
            const items: GroupEssenceItem[] = (rawList || []).map(item => ({
                groupId,
                messageId: Number(item.messageId) || 0,
                msgId: item.msgId || "",
                msgSeq: asText(item.msgSeq),
                msgRandom: asText(item.msgRandom),
                senderUin: normalizeNumericId(item.senderUin),
                senderName: (item.senderName || "").trim() || normalizeNumericId(item.senderUin),
                operatorUin: normalizeNumericId(item.operatorUin),
                operatorName: (item.operatorName || "").trim() || normalizeNumericId(item.operatorUin),
                addTime: Number(item.addTime) || 0,
                contentSummary: item.contentSummary || "",
                segments: item.contentSummary ? [{ kind: "text", text: item.contentSummary }] : [],
            }));
            return { ok: true, groupId, selfRole, items };
        }
        catch (err) {
            return {
                ok: false,
                groupId,
                selfRole,
                items: [],
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }

    private async mutateEssenceMessage(
        req: MutateGroupEssenceRequest,
    ): Promise<MutateGroupEssenceResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const action = req?.action === "remove" ? "remove" : "add";
        if (!groupId) {
            return { ok: false, error: "无效的群号" };
        }

        const msgSeq = normalizeNumericId(req?.msgSeq);
        const msgRandom = normalizeNumericId(req?.msgRandom);

        // 优先走 qun.qq.com/cgi-bin/group_digest/(set|cancel)_digest（不依赖本地 messageId 映射）
        if (msgSeq && msgRandom) {
            try {
                const creds = await ctx.nt.ticket.getWebCredentials("qun.qq.com");
                if (creds?.cookies && creds.bkn) {
                    const ep = action === "add" ? "set_digest" : "cancel_digest";
                    const url = `https://qun.qq.com/cgi-bin/group_digest/${ep}?bkn=${encodeURIComponent(String(creds.bkn))}&group_code=${encodeURIComponent(groupId)}&msg_seq=${encodeURIComponent(msgSeq)}&msg_random=${encodeURIComponent(msgRandom)}`;
                    const res = await requestQunJson(url, creds.cookies);
                    if (res.data && Number(res.data.retcode) === 0) {
                        return {
                            ok: true,
                            message: action === "add" ? "已设为群精华消息" : "已移出群精华",
                        };
                    }
                    const errMsg = asText(res.data?.retmsg) || asText(res.data?.msg);
                    if (errMsg) {
                        return { ok: false, error: errMsg };
                    }
                }
            }
            catch (err) {
                ctx.logger.debug(`qun digest ${action} fallback: ${String(err)}`);
            }
        }

        // 回退至 SDK addEssenceMessage / removeEssenceMessage
        const messageId = Number(req?.messageId) || 0;
        if (messageId > 0) {
            try {
                if (action === "add") {
                    await ctx.nt.group.addEssenceMessage(groupId, messageId);
                }
                else {
                    await ctx.nt.group.removeEssenceMessage(groupId, messageId);
                }
                return {
                    ok: true,
                    message: action === "add" ? "已设为群精华消息" : "已移出群精华",
                };
            }
            catch (err) {
                return {
                    ok: false,
                    error: err instanceof Error ? err.message : String(err),
                };
            }
        }

        return { ok: false, error: "缺少有效的消息序号或随机值（可能无群管理权限）" };
    }

    private async getGroupAlbums(
        req: GetGroupAlbumsRequest,
    ): Promise<GetGroupAlbumsResult> {
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return { ok: false, groupId: "", albums: [], error: "无效的群号" };
        }
        try {
            const raw = await this.env.ctx.nt.album.getGroupAlbums(groupId);
            const albums: GroupAlbumSummaryItem[] = (raw || []).map(a => ({
                albumId: a.albumId,
                groupId,
                name: a.name || "未命名相册",
                desc: a.desc || "",
                createTime: Number(a.createTime) || 0,
                updateTime: Number(a.updateTime) || 0,
                totalMediaCount: Number(a.totalMediaCount) || 0,
                coverUrl: a.coverUrl || "",
            }));
            return { ok: true, groupId, albums };
        }
        catch (err) {
            return {
                ok: false,
                groupId,
                albums: [],
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }

    private async getCachedMemberNickMap(groupId: string): Promise<Map<string, string>> {
        const now = Date.now();
        const cached = this.memberNickCache.get(groupId);
        if (cached && cached.expiresAt > now) {
            this.memberNickCache.delete(groupId);
            this.memberNickCache.set(groupId, cached);
            return cached.nickMap;
        }
        let timer: ReturnType<typeof setTimeout> | null = null;
        try {
            const members = await Promise.race([
                this.env.ctx.nt.group.getMemberList(groupId, false).catch(() => []),
                new Promise<never[]>(resolve => {
                    timer = setTimeout(() => resolve([]), MEMBER_NICK_FETCH_TIMEOUT_MS);
                    timer.unref?.();
                }),
            ]);
            const nickMap = new Map<string, string>();
            for (const m of members || []) {
                const u = normalizeNumericId(m.uin);
                if (u) {
                    nickMap.set(u, (m.card || m.nickname || u).trim());
                }
            }
            if (nickMap.size > 0 && !this.disposed) {
                this.memberNickCache.delete(groupId);
                this.memberNickCache.set(groupId, { nickMap, expiresAt: Date.now() + MEMBER_NICK_CACHE_TTL_MS });
                while (this.memberNickCache.size > MAX_MEMBER_NICK_GROUPS) {
                    const oldest = this.memberNickCache.keys().next().value;
                    if (oldest === undefined)
                        break;
                    this.memberNickCache.delete(oldest);
                }
            }
            return nickMap;
        }
        finally {
            if (timer)
                clearTimeout(timer);
        }
    }

    private async getGroupAlbumMedias(
        req: GetGroupAlbumMediasRequest,
    ): Promise<GetGroupAlbumMediasResult> {
        const groupId = normalizeNumericId(req?.groupId);
        const albumId = typeof req?.albumId === "string" ? req.albumId.trim() : "";
        if (!groupId || !albumId) {
            return { ok: false, groupId: "", albumId: "", medias: [], error: "无效的群号或相册 ID" };
        }
        try {
            const [raw, nickMap] = await Promise.all([
                this.env.ctx.nt.album.getGroupAlbumMedias(groupId, albumId),
                this.getCachedMemberNickMap(groupId),
            ]);
            const medias: GroupAlbumMediaEntry[] = (raw || []).map(m => {
                const uin = normalizeNumericId(m.uploaderUin);
                return {
                    lloc: m.lloc,
                    albumId: m.albumId || albumId,
                    batchId: m.batchId || "",
                    mediaType: Number(m.mediaType) || 0,
                    url: m.url || "",
                    width: Number(m.width) || 0,
                    height: Number(m.height) || 0,
                    uploadTime: Number(m.uploadTime) || 0,
                    uploaderUin: uin,
                    uploaderName: uin ? (nickMap.get(uin) || uin) : "",
                };
            });
            return { ok: true, groupId, albumId, medias };
        }
        catch (err) {
            return {
                ok: false,
                groupId,
                albumId,
                medias: [],
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }

    private async createGroupAlbum(
        req: CreateGroupAlbumRequest,
    ): Promise<CreateGroupAlbumResult> {
        const groupId = normalizeNumericId(req?.groupId);
        const name = typeof req?.name === "string" ? req.name.trim() : "";
        const desc = typeof req?.desc === "string" ? req.desc.trim() : "";
        if (!groupId || !name) {
            return { ok: false, error: "群号或相册名称不能为空" };
        }
        try {
            const albumId = await this.env.ctx.nt.album.createGroupAlbum(groupId, name, desc);
            return { ok: true, albumId };
        }
        catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
    }

    private async deleteGroupAlbum(
        req: DeleteGroupAlbumRequest,
    ): Promise<DeleteGroupAlbumResult> {
        const groupId = normalizeNumericId(req?.groupId);
        const albumId = typeof req?.albumId === "string" ? req.albumId.trim() : "";
        if (!groupId || !albumId) {
            return { ok: false, error: "参数无效" };
        }
        try {
            await this.env.ctx.nt.album.deleteGroupAlbum(groupId, albumId);
            return { ok: true };
        }
        catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
    }
}
