import type {
    AddMarketEmojiPlatformOutcome,
    AddMarketEmojiRequest,
    AddMarketEmojiResult,
    DownloadLocalMarketEmojiRequest,
    DownloadLocalMarketEmojiResult,
    GetMarketEmojiDetailRequest,
    GetMarketEmojiDetailResult,
    LocalMarketEmojiPack,
    LocalMarketEmojiSticker,
    MarketEmojiListSource,
    MarketEmojiPackDetail,
    MarketEmojiPlatformMode,
    MarketEmojiStickerItem,
    OwnedMarketEmojiListResult,
    OwnedMarketEmojiTab,
    RemoveLocalMarketEmojiRequest,
    RemoveLocalMarketEmojiResult,
    RemoveMarketEmojiRequest,
    RemoveMarketEmojiResult,
    SendMarketEmojiRequest,
    SendMarketEmojiResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import * as http2 from "node:http2";
import * as https from "node:https";
import * as os from "node:os";
import * as zlib from "node:zlib";
import { seg } from "@clovernt/sdk";
import { BRIDGE_RPC, BRIDGE_STREAM } from "../../shared";
import {
    decodeDelTabRsp,
    decodeFetchFaceKeysRsp,
    decodeTabOpRsp,
    encodeDelTabReq,
    encodeFetchFaceKeysReq,
    encodePcTabOpReq,
} from "../proto/bqmall";

const VIP_ORIGIN = "https://zb.vip.qq.com";
const BQ_ADD_PATH = "/hybrid/emoticonmall/proxy/domain/g.vip.qq.com/emoji/bq_add";
const TRACE_DETAIL = "base64-eyJhcHBpZCI6Im91dHNpZGUiLCJwYWdlX2lkIjoiNDciLCJpdGVtX2lkIjoiIiwiaXRlbV90eXBlIjoiIn0=";
const FORM_ID = 211;
const REQUEST_TIMEOUT_MS = 12_000;
const TAB_SSO_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;
const LIST_CACHE_TTL_MS = 30_000;
const MAX_TAB_SEGMENTS = 10;
const MAX_DETAIL_CACHE_SIZE = 64;
const KEY_FETCH_BATCH_SIZE = 20;
const LOCAL_PACKS_STORAGE_KEY = "local-market-emojis";
const BQMALL_TAB_OP_CMD = "BQMallSvc.TabOpReq";

const MOBILE_QQ_USER_AGENT
    = "Mozilla/5.0 (Linux; Android 14; M2012K11AC Build/UKQ1.230804.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/121.0.6167.71 MQQBrowser/6.2 TBS/047935 Mobile Safari/537.36 V1_AND_SQ_9.2.25_0_RDM_B QQ/9.2.25.122539 NetType/WIFI WebP/0.3.0 AppId/537317586 Pixel/1080 StatusBarHeight/108 SimpleUISwitch/0 QQTheme/1000 StudyMode/0 CurrentMode/0 CurrentFontScale/1.0 GlobalDensityScale/1.0 AllowLandscape/true InMagicWin/0 EnableQUICheck/0";

interface RawHttpResponse {
    status: number;
    headers: Record<string, string | string[] | undefined>;
    body: Buffer;
}

function buildCoverUrl(itemId: number): string {
    const tail = Math.abs(itemId) % 10;
    return `https://gxh.vip.qq.com/club/item/parcel/img/parcel/${tail}/${itemId}/200x200.png?max_age=31536000`;
}

function buildParcelJsonUrl(itemId: number): string {
    const tail = Math.abs(itemId) % 10;
    return `https://i.gtimg.cn/club/item/parcel/${tail}/${itemId}_android.json?mType=VIP_emosm`;
}

function buildStickerItem(id: string, name: string): MarketEmojiStickerItem {
    const prefix = id.slice(0, 2);
    const base = `https://gxh.vip.qq.com/club/item/parcel/item/${prefix}/${id}`;
    return {
        id,
        name,
        url: `${base}/raw300.gif`,
        fallbackUrls: [`${base}/raw200.gif`, `${base}/300x300.png`],
    };
}

function formatFileSize(raw: unknown): string {
    const bytes = Number(raw);
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return "";
    }
    if (bytes < 10_240) {
        return `${(bytes / 1024).toFixed(1)}KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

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

function decodeBody(buf: Buffer, encodingHeader: string | string[] | undefined): string {
    const enc = (Array.isArray(encodingHeader) ? encodingHeader[0] : encodingHeader || "")
        .toLowerCase()
        .trim();
    try {
        if (enc === "gzip") {
            return zlib.gunzipSync(buf).toString("utf8");
        }
        if (enc === "deflate") {
            return zlib.inflateSync(buf).toString("utf8");
        }
        if (enc === "br") {
            return zlib.brotliDecompressSync(buf).toString("utf8");
        }
    }
    catch {}
    return buf.toString("utf8");
}

function getHeaderString(
    headers: Record<string, string | string[] | undefined>,
    name: string,
): string {
    const val = headers[name] ?? headers[name.toLowerCase()];
    if (Array.isArray(val)) {
        return val[0] ?? "";
    }
    return typeof val === "string" ? val : "";
}

function requestViaHttp2(
    url: URL,
    headers: Record<string, string>,
): Promise<RawHttpResponse> {
    return new Promise((resolve, reject) => {
        const client = http2.connect(url.origin);
        let stream: http2.ClientHttp2Stream | null = null;
        let settled = false;

        const finishErr = (err: unknown): void => {
            if (settled) {
                return;
            }
            settled = true;
            try {
                stream?.destroy();
            }
            catch {}
            try {
                client.destroy();
            }
            catch {}
            reject(err instanceof Error ? err : new Error(String(err)));
        };

        const timer = setTimeout(() => {
            finishErr(new Error("HTTP/2 请求超时"));
        }, REQUEST_TIMEOUT_MS);

        client.on("error", err => {
            clearTimeout(timer);
            finishErr(err);
        });

        const reqHeaders: http2.OutgoingHttpHeaders = {
            ":method": "GET",
            ":path": `${url.pathname}${url.search}`,
            ":authority": url.host,
            ":scheme": "https",
            ...headers,
        };

        stream = client.request(reqHeaders);
        let status = 0;
        let respHeaders: Record<string, string | string[] | undefined> = {};
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        const MAX_HTTP_BYTES = 8 * 1024 * 1024;

        stream.on("response", hdrs => {
            status = Number(hdrs[":status"] ?? 0);
            respHeaders = hdrs as Record<string, string | string[] | undefined>;
        });

        stream.on("data", (chunk: Buffer) => {
            if (settled) {
                return;
            }
            totalBytes += chunk.byteLength;
            if (totalBytes > MAX_HTTP_BYTES) {
                clearTimeout(timer);
                finishErr(new Error("HTTP/2 响应体积超出上限"));
                return;
            }
            chunks.push(chunk);
        });

        stream.on("end", () => {
            clearTimeout(timer);
            if (settled) {
                return;
            }
            settled = true;
            try {
                client.close();
                const closeGuard = setTimeout(() => {
                    if (!client.destroyed) {
                        try {
                            client.destroy();
                        }
                        catch {}
                    }
                }, 2_000);
                closeGuard.unref?.();
                client.once("close", () => clearTimeout(closeGuard));
            }
            catch {}
            resolve({
                status,
                headers: respHeaders,
                body: Buffer.concat(chunks, totalBytes),
            });
        });

        stream.on("aborted", () => {
            clearTimeout(timer);
            finishErr(new Error("HTTP/2 请求中断"));
        });

        stream.on("close", () => {
            clearTimeout(timer);
            if (!settled) {
                finishErr(new Error("HTTP/2 连接提前关闭"));
            }
        });

        stream.on("error", err => {
            clearTimeout(timer);
            finishErr(err);
        });

        stream.end();
    });
}

function requestViaHttps(
    url: URL,
    headers: Record<string, string>,
): Promise<RawHttpResponse> {
    return new Promise((resolve, reject) => {
        const MAX_HTTP_BYTES = 8 * 1024 * 1024;
        let settled = false;
        const doneOk = (val: RawHttpResponse): void => {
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
            url,
            {
                method: "GET",
                headers,
                timeout: REQUEST_TIMEOUT_MS,
            },
            res => {
                const chunks: Buffer[] = [];
                let totalBytes = 0;
                res.on("data", (chunk: Buffer) => {
                    if (settled) {
                        return;
                    }
                    totalBytes += chunk.byteLength;
                    if (totalBytes > MAX_HTTP_BYTES) {
                        req.destroy();
                        doneErr(new Error("HTTPS 响应体积超出上限"));
                        return;
                    }
                    chunks.push(chunk);
                });
                res.on("end", () => {
                    doneOk({
                        status: res.statusCode ?? 0,
                        headers: res.headers as Record<string, string | string[] | undefined>,
                        body: Buffer.concat(chunks, totalBytes),
                    });
                });
                res.on("aborted", () => doneErr(new Error("HTTPS 响应中断")));
                res.on("error", doneErr);
            },
        );
        req.on("timeout", () => {
            req.destroy(new Error("HTTPS 请求超时"));
        });
        req.on("error", doneErr);
        req.end();
    });
}

async function fetchWithRedirects(
    initialUrl: string,
    headers: Record<string, string>,
): Promise<{ status: number; text: string }> {
    let currentUrl = initialUrl;
    let currentHeaders: Record<string, string> = { ...headers };

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        const parsed = new URL(currentUrl);
        if (parsed.protocol !== "https:") {
            throw new Error("仅允许 HTTPS 请求");
        }
        let res: RawHttpResponse;
        try {
            res = await requestViaHttp2(parsed, currentHeaders);
        }
        catch {
            res = await requestViaHttps(parsed, currentHeaders);
        }

        if (
            res.status >= 300
            && res.status < 400
            && hop < MAX_REDIRECTS
        ) {
            const location = getHeaderString(res.headers, "location");
            if (location) {
                const nextUrl = new URL(location, parsed);
                if (nextUrl.protocol !== "https:") {
                    throw new Error("拒绝重定向到非 HTTPS 地址");
                }
                if (nextUrl.origin !== parsed.origin) {
                    const stripped: Record<string, string> = {};
                    for (const [k, v] of Object.entries(currentHeaders)) {
                        const lk = k.toLowerCase();
                        if (lk === "cookie" || lk === "authorization") {
                            continue;
                        }
                        stripped[k] = v;
                    }
                    currentHeaders = stripped;
                }
                currentUrl = nextUrl.toString();
                continue;
            }
        }

        return {
            status: res.status,
            text: decodeBody(res.body, res.headers["content-encoding"]),
        };
    }

    throw new Error("重定向次数过多");
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readNumericField(obj: Record<string, unknown>, keys: string[]): number | undefined {
    for (const k of keys) {
        const v = obj[k];
        if (typeof v === "number" && Number.isFinite(v)) {
            return v;
        }
        if (typeof v === "string" && /^-?\d+$/.test(v.trim())) {
            return Number(v.trim());
        }
    }
    return undefined;
}

function readStringField(obj: Record<string, unknown>, keys: string[]): string {
    for (const k of keys) {
        const v = obj[k];
        if (typeof v === "string" && v.trim()) {
            return v.trim();
        }
    }
    return "";
}

function parseBqAddResponse(
    platformId: 2 | 3,
    httpStatus: number,
    text: string,
): AddMarketEmojiPlatformOutcome {
    if (httpStatus < 200 || httpStatus >= 300) {
        return {
            platformId,
            ok: false,
            code: httpStatus,
            message: `HTTP ${httpStatus}`,
        };
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        return {
            platformId,
            ok: false,
            message: text.slice(0, 120) || "响应格式异常",
        };
    }

    if (!isRecord(parsed)) {
        return {
            platformId,
            ok: false,
            message: "响应内容为空",
        };
    }

    const nestedData = isRecord(parsed.data)
        ? parsed.data
        : isRecord(parsed.result)
            ? parsed.result
            : null;
    const code
        = readNumericField(parsed, ["ret", "retcode", "code", "result", "errcode", "errno", "ec"])
            ?? (nestedData
                ? readNumericField(nestedData, ["ret", "retcode", "code", "result", "errcode", "errno", "ec"])
                : undefined);
    const msg
        = readStringField(parsed, ["msg", "message", "errmsg", "errMsg", "em"])
            || (nestedData
                ? readStringField(nestedData, ["msg", "message", "errmsg", "errMsg", "em"])
                : "");

    if (code === 0 || (code === undefined && (!msg || /^(?:ok|success|成功)$/i.test(msg)))) {
        return {
            platformId,
            ok: true,
            code: code ?? 0,
            message: msg || "ok",
        };
    }

    const lowerMsg = msg.toLowerCase();
    if (
        msg.includes("已添加")
        || msg.includes("已拥有")
        || msg.includes("重复")
        || lowerMsg.includes("already")
    ) {
        return {
            platformId,
            ok: true,
            alreadyAdded: true,
            code,
            message: msg,
        };
    }

    return {
        platformId,
        ok: false,
        code,
        message: msg || (code !== undefined ? `错误码 ${code}` : "添加商城表情失败"),
    };
}

function formatPlatformLabel(platformId: 2 | 3): string {
    return platformId === 2 ? "Win/Android" : "iOS/Mac";
}

function formatOutcomeReason(outcome: AddMarketEmojiPlatformOutcome): string {
    const rawMsg = (outcome.message || "").trim();
    if (rawMsg && outcome.code !== undefined && outcome.code !== 0) {
        return rawMsg.includes(String(outcome.code))
            ? rawMsg
            : `${rawMsg} (${outcome.code})`;
    }
    if (rawMsg) {
        return rawMsg;
    }
    if (outcome.code !== undefined && outcome.code !== 0) {
        return `错误码 ${outcome.code}`;
    }
    return "添加商城表情失败";
}

function summarizeFailedOutcomes(outcomes: AddMarketEmojiPlatformOutcome[]): string {
    const failed = outcomes.filter(o => !o.ok);
    if (failed.length === 0) {
        return "";
    }
    const reasons = failed.map(o => formatOutcomeReason(o));
    const unique = [...new Set(reasons)];
    if (unique.length === 1) {
        return unique[0]!;
    }
    return failed
        .map(o => `${formatPlatformLabel(o.platformId)}：${formatOutcomeReason(o)}`)
        .join("；");
}

function resolvePlatformIds(mode: MarketEmojiPlatformMode): (2 | 3)[] {
    if (mode === "2") {
        return [2];
    }
    if (mode === "3") {
        return [3];
    }
    return [2, 3];
}

function resolveDelTabPlatIds(mode: MarketEmojiPlatformMode): (109 | 110)[] {
    if (mode === "2") {
        return [109];
    }
    if (mode === "3") {
        return [110];
    }
    return [109, 110];
}

function parseParcelJson(
    itemId: number,
    text: string,
    fallbackName?: string,
): MarketEmojiPackDetail {
    const raw: unknown = JSON.parse(text);
    if (!isRecord(raw)) {
        throw new Error("表情包配置格式异常");
    }

    const name = readStringField(raw, ["name"]) || fallbackName || `商城表情 #${itemId}`;
    const mark = readStringField(raw, ["mark"]);
    const author = readStringField(raw, ["author"]);
    const filesize = formatFileSize(raw.filesize);
    const imgs: MarketEmojiStickerItem[] = [];

    if (Array.isArray(raw.imgs)) {
        const seen = new Set<string>();
        for (const entry of raw.imgs) {
            if (!isRecord(entry)) {
                continue;
            }
            const id = readStringField(entry, ["id"]);
            if (!id || id.length < 2 || seen.has(id)) {
                continue;
            }
            seen.add(id);
            const stickerName = readStringField(entry, ["name"]);
            imgs.push(buildStickerItem(id, stickerName));
        }
    }

    return {
        id: itemId,
        name,
        mark,
        author,
        filesize,
        coverUrl: buildCoverUrl(itemId),
        imgs,
    };
}

function normalizeStoredLocalPacks(raw: unknown): LocalMarketEmojiPack[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const out: LocalMarketEmojiPack[] = [];
    const seenIds = new Set<number>();
    for (const entry of raw) {
        if (!isRecord(entry)) {
            continue;
        }
        const id = Math.trunc(Number(entry.id));
        if (!Number.isSafeInteger(id) || id <= 0 || seenIds.has(id)) {
            continue;
        }
        const rawImgs = Array.isArray(entry.imgs) ? entry.imgs : [];
        const imgs: LocalMarketEmojiSticker[] = [];
        const seenEmojiIds = new Set<string>();
        for (const item of rawImgs) {
            if (!isRecord(item)) {
                continue;
            }
            const emojiId = readStringField(item, ["id"]);
            if (!emojiId || emojiId.length < 2 || seenEmojiIds.has(emojiId)) {
                continue;
            }
            seenEmojiIds.add(emojiId);
            const built = buildStickerItem(emojiId, readStringField(item, ["name"]));
            imgs.push({
                ...built,
                key: readStringField(item, ["key"]),
            });
        }
        if (imgs.length === 0) {
            continue;
        }
        seenIds.add(id);
        out.push({
            id,
            name: readStringField(entry, ["name"]) || `商城表情 #${id}`,
            mark: readStringField(entry, ["mark"]),
            author: readStringField(entry, ["author"]),
            filesize: readStringField(entry, ["filesize"]),
            coverUrl: readStringField(entry, ["coverUrl"]) || buildCoverUrl(id),
            downloadedAt: Number(entry.downloadedAt) || Date.now(),
            imgs,
        });
    }
    return out;
}

function extractKeyMapEntries(parsed: unknown): Map<string, string> {
    const out = new Map<string, string>();
    if (!isRecord(parsed)) {
        return out;
    }
    const rawMap = parsed.encryptKeyMap ?? parsed.keyMap ?? parsed;
    if (!isRecord(rawMap)) {
        return out;
    }
    const source = isRecord(rawMap.$map) ? rawMap.$map : rawMap;
    for (const [k, v] of Object.entries(source)) {
        if (typeof v === "string" && v.trim()) {
            out.set(k.trim(), v.trim());
        }
    }
    return out;
}

export class MarketEmojiFeature implements MainFeature {
    readonly id = "market-emoji";

    private env!: MainFeatureEnv;
    private readonly detailCache = new Map<number, MarketEmojiPackDetail>();
    private readonly keyCache = new Map<string, string>();
    private readonly localPacks = new Map<number, LocalMarketEmojiPack>();
    private ownedTabs = new Map<number, string>();
    private hasListSnapshot = false;
    private cachedListUin = "";
    private lastListFetchedAt = 0;
    private lastListSource: MarketEmojiListSource = "unavailable";
    private listFetchGen = 0;
    private inFlightUin = "";
    private inFlightList: Promise<OwnedMarketEmojiListResult> | null = null;
    private readonly eventIds: number[] = [];

    init(env: MainFeatureEnv): void {
        this.env = env;

        this.loadLocalPacksFromStorage();

        env.ctx.bridge.createStream(BRIDGE_STREAM.LOCAL_MARKET_EMOJIS_CHANGED, {
            exposure: "renderer",
            capacity: 16,
            maxBatchSize: 4,
            overflow: "coalesceLatest",
        });

        env.ctx.bridge.handle(
            BRIDGE_RPC.GET_MARKET_EMOJI_DETAIL,
            async (req: GetMarketEmojiDetailRequest): Promise<GetMarketEmojiDetailResult> =>
                this.getMarketEmojiDetail(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.GET_OWNED_MARKET_EMOJIS,
            async (req?: { forceRefresh?: boolean }): Promise<OwnedMarketEmojiListResult> =>
                this.fetchOwnedMarketEmojis(Boolean(req?.forceRefresh)),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.ADD_MARKET_EMOJI,
            async (req: AddMarketEmojiRequest): Promise<AddMarketEmojiResult> =>
                this.addMarketEmoji(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.REMOVE_MARKET_EMOJI,
            async (req: RemoveMarketEmojiRequest): Promise<RemoveMarketEmojiResult> =>
                this.removeMarketEmoji(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.GET_LOCAL_MARKET_EMOJIS,
            (): LocalMarketEmojiPack[] => this.listLocalPacks(),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.DOWNLOAD_LOCAL_MARKET_EMOJI,
            async (req: DownloadLocalMarketEmojiRequest): Promise<DownloadLocalMarketEmojiResult> =>
                this.downloadLocalMarketEmoji(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.REMOVE_LOCAL_MARKET_EMOJI,
            (req: RemoveLocalMarketEmojiRequest): RemoveLocalMarketEmojiResult =>
                this.removeLocalMarketEmoji(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.SEND_MARKET_EMOJI,
            async (req: SendMarketEmojiRequest): Promise<SendMarketEmojiResult> =>
                this.sendMarketEmoji(req),
            { exposure: "renderer" },
        );

        // 被动监听 QQ 自身拉取的 BQMallSvc.TabOpReq 响应，实时同步已添加列表
        try {
            const id = env.ctx.events.monitor("clovernt:packet-recv", packet => {
                if (packet.command !== BQMALL_TAB_OP_CMD || !packet.body?.length) {
                    return;
                }
                const decoded = decodeTabOpRsp(packet.body);
                if (!decoded || decoded.result !== 0) {
                    return;
                }
                if (packet.uin && packet.uin !== this.cachedListUin) {
                    this.ownedTabs.clear();
                    this.cachedListUin = packet.uin;
                }
                for (const tab of decoded.tabs) {
                    const prev = this.ownedTabs.get(tab.id);
                    if (prev === undefined || (!prev && tab.name)) {
                        this.ownedTabs.set(tab.id, tab.name);
                    }
                }
                this.hasListSnapshot = true;
                this.lastListFetchedAt = Date.now();
                this.lastListSource = "passive";
                env.ctx.logger.debug(
                    `Captured BQMallSvc.TabOpReq passive update: ${decoded.tabs.length} tabs (total=${this.ownedTabs.size})`,
                );
            });
            this.eventIds.push(id);
        }
        catch (err) {
            env.ctx.logger.debug(`BQMallSvc passive monitor unavailable: ${String(err)}`);
        }

        const readyId = env.ctx.events.on("clovernt:ready", () => {
            this.resetOwnedCache();
            void this.fetchOwnedMarketEmojis(true);
        });
        this.eventIds.push(readyId);

        if (env.ctx.nt.isReady()) {
            void this.fetchOwnedMarketEmojis(false);
        }
    }

    dispose(): void {
        for (const id of this.eventIds.splice(0)) {
            this.env.ctx.events.off(id);
        }
        this.detailCache.clear();
        this.keyCache.clear();
        this.localPacks.clear();
        this.resetOwnedCache();
        this.inFlightList = null;
        try {
            this.env.ctx.bridge.closeStream(BRIDGE_STREAM.LOCAL_MARKET_EMOJIS_CHANGED);
        }
        catch {}
    }

    private putKeyCache(id: string, key: string): void {
        if (!id || !key) {
            return;
        }
        if (this.keyCache.size >= 2048 && !this.keyCache.has(id)) {
            const oldest = this.keyCache.keys().next().value;
            if (oldest !== undefined) {
                this.keyCache.delete(oldest);
            }
        }
        this.keyCache.set(id, key);
    }

    private loadLocalPacksFromStorage(): void {
        this.localPacks.clear();
        try {
            const stored = this.env.ctx.storage.get(LOCAL_PACKS_STORAGE_KEY, []);
            const packs = normalizeStoredLocalPacks(stored);
            for (const pack of packs) {
                this.localPacks.set(pack.id, pack);
                for (const img of pack.imgs) {
                    if (img.key) {
                        this.putKeyCache(img.id, img.key);
                    }
                }
            }
            if (packs.length > 0) {
                this.env.ctx.logger.debug(
                    `Loaded ${packs.length} local market emoji packs from storage`,
                );
            }
        }
        catch (err) {
            this.env.ctx.logger.warn(
                `Failed to load local market emoji packs: ${String(err)}`,
            );
        }
    }

    private listLocalPacks(): LocalMarketEmojiPack[] {
        return [...this.localPacks.values()].sort(
            (a, b) => b.downloadedAt - a.downloadedAt,
        );
    }

    private persistAndBroadcastLocalPacks(): void {
        const list = this.listLocalPacks();
        try {
            this.env.ctx.storage.set(LOCAL_PACKS_STORAGE_KEY, list);
            this.env.ctx.storage.flush();
        }
        catch (err) {
            this.env.ctx.logger.error(
                `Failed to persist local market emoji packs: ${String(err)}`,
            );
        }
        try {
            this.env.ctx.bridge.pushStream(
                BRIDGE_STREAM.LOCAL_MARKET_EMOJIS_CHANGED,
                list,
            );
        }
        catch (err) {
            this.env.ctx.logger.debug(
                `Failed to push local-market-emojis stream: ${String(err)}`,
            );
        }
    }

    private async fetchMarketFaceKeys(
        itemId: number,
        faceIds: readonly string[],
    ): Promise<Map<string, string>> {
        const { ctx } = this.env;
        const result = new Map<string, string>();
        const toFetch: string[] = [];
        const seen = new Set<string>();

        for (const rawId of faceIds) {
            const id = rawId.trim();
            if (!id || seen.has(id)) {
                continue;
            }
            seen.add(id);
            const cached = this.keyCache.get(id);
            if (cached) {
                result.set(id, cached);
            }
            else {
                toFetch.push(id);
            }
        }

        if (toFetch.length === 0) {
            return result;
        }

        const recordKey = (id: string, key: string): void => {
            const trimmed = key.trim();
            if (id && trimmed) {
                this.putKeyCache(id, trimmed);
                result.set(id, trimmed);
            }
        };

        for (let offset = 0; offset < toFetch.length; offset += KEY_FETCH_BATCH_SIZE) {
            const batch = toFetch.slice(offset, offset + KEY_FETCH_BATCH_SIZE);

            // 1. 优先尝试 QQNT 内核 MsgService.getMarketEmoticonEncryptKeys（免 Packet 锁）
            try {
                const rawJson = await ctx.nt.invokeKernel(
                    "MsgService",
                    "getMarketEmoticonEncryptKeys",
                    JSON.stringify([itemId, batch]),
                );
                if (rawJson) {
                    const parsed: unknown = JSON.parse(rawJson);
                    const map = extractKeyMapEntries(parsed);
                    for (const [k, v] of map.entries()) {
                        recordKey(k, v);
                    }
                }
            }
            catch (err) {
                ctx.logger.debug(
                    `getMarketEmoticonEncryptKeys(${itemId}) unavailable: ${String(err)}`,
                );
            }

            // 2. 对未命中的表情走 Lagrange 同款 BQMallSvc.TabOpReq (subcmd = 3)
            const missing = batch.filter(id => !result.has(id));
            if (missing.length > 0 && !ctx.packet.packetLocked()) {
                const trySsoFetch = async (withTabId: boolean): Promise<boolean> => {
                    const reqBody = encodeFetchFaceKeysReq(
                        missing,
                        withTabId ? itemId : undefined,
                    );
                    const rspBytes = await ctx.nt.system.sendMsfRequest(
                        BQMALL_TAB_OP_CMD,
                        reqBody,
                        TAB_SSO_TIMEOUT_MS,
                    );
                    const decoded = decodeFetchFaceKeysRsp(rspBytes);
                    if (!decoded || decoded.result !== 0 || decoded.keys.length === 0) {
                        return false;
                    }
                    let matched = 0;
                    for (let i = 0; i < missing.length && i < decoded.keys.length; i += 1) {
                        const k = decoded.keys[i]!;
                        if (k) {
                            recordKey(missing[i]!, k);
                            matched += 1;
                        }
                    }
                    return matched > 0;
                };

                try {
                    const ok = await trySsoFetch(false);
                    if (!ok && itemId > 0) {
                        await trySsoFetch(true);
                    }
                }
                catch (err) {
                    ctx.logger.warn(
                        `BQMallSvc.TabOpReq(subcmd=3) itemId=${itemId} failed: ${String(err)}`,
                    );
                }
            }
        }

        return result;
    }

    private async downloadLocalMarketEmoji(
        req: DownloadLocalMarketEmojiRequest,
    ): Promise<DownloadLocalMarketEmojiResult> {
        const { ctx } = this.env;
        const itemId = Math.trunc(Number(req?.itemId));
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
            return {
                ok: false,
                itemId: 0,
                error: "无效的商城表情包 ID",
            };
        }

        let detail: MarketEmojiPackDetail;
        try {
            detail = await this.fetchPackDetail(itemId, req.faceName);
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return {
                ok: false,
                itemId,
                error: message || "拉取表情列表失败",
            };
        }

        if (detail.imgs.length === 0) {
            return {
                ok: false,
                itemId,
                error: "该表情包未包含可下载的表情图片",
            };
        }

        const faceIds = detail.imgs.map(img => img.id);
        const keyMap = await this.fetchMarketFaceKeys(itemId, faceIds);

        let keyCount = 0;
        const imgs: LocalMarketEmojiSticker[] = detail.imgs.map(img => {
            const key = keyMap.get(img.id) || "";
            if (key) {
                keyCount += 1;
            }
            return {
                ...img,
                key,
            };
        });

        if (keyCount === 0) {
            return {
                ok: false,
                itemId,
                keyCount: 0,
                totalCount: imgs.length,
                error: ctx.packet.packetLocked()
                    ? "无法获取发送密钥，请先解锁 Packet 接口后重试"
                    : "无法获取该套表情的发送密钥 (key)",
            };
        }

        const pack: LocalMarketEmojiPack = {
            id: detail.id,
            name: detail.name,
            mark: detail.mark,
            author: detail.author,
            filesize: detail.filesize,
            coverUrl: detail.coverUrl,
            downloadedAt: Date.now(),
            imgs,
        };

        this.localPacks.set(pack.id, pack);
        this.persistAndBroadcastLocalPacks();
        ctx.logger.info(
            `Downloaded local market emoji pack #${pack.id} (${pack.name}): ${keyCount}/${imgs.length} keys`,
        );

        return {
            ok: true,
            itemId: pack.id,
            pack,
            keyCount,
            totalCount: imgs.length,
        };
    }

    private removeLocalMarketEmoji(
        req: RemoveLocalMarketEmojiRequest,
    ): RemoveLocalMarketEmojiResult {
        const itemId = Math.trunc(Number(req?.itemId));
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
            return { ok: false, itemId: 0, removed: false };
        }
        const removed = this.localPacks.delete(itemId);
        if (removed) {
            this.persistAndBroadcastLocalPacks();
        }
        return { ok: true, itemId, removed };
    }

    private async sendMarketEmoji(
        req: SendMarketEmojiRequest,
    ): Promise<SendMarketEmojiResult> {
        const { ctx } = this.env;
        const chatType = Math.trunc(Number(req?.chatType));
        const peerUid = typeof req?.peerUid === "string" ? req.peerUid.trim() : "";
        const guildId = typeof req?.guildId === "string" ? req.guildId.trim() : "";
        const itemId = Math.trunc(Number(req?.itemId));
        const emojiId = typeof req?.emojiId === "string" ? req.emojiId.trim() : "";

        if (!peerUid || !Number.isFinite(chatType) || chatType <= 0) {
            return { ok: false, error: "当前没有可发送的聊天会话" };
        }
        if (!Number.isSafeInteger(itemId) || itemId <= 0 || !emojiId) {
            return { ok: false, error: "无效的商城表情参数" };
        }

        let key
            = (typeof req?.key === "string" ? req.key.trim() : "")
                || this.keyCache.get(emojiId)
                || this.localPacks.get(itemId)?.imgs.find(i => i.id === emojiId)?.key
                || "";

        if (!key) {
            const fetched = await this.fetchMarketFaceKeys(itemId, [emojiId]);
            key = fetched.get(emojiId) || "";
        }

        if (!key) {
            return {
                ok: false,
                error: ctx.packet.packetLocked()
                    ? "无法获取发送密钥，请先解锁 Packet 接口"
                    : "无法获取该表情的发送密钥 (key)",
            };
        }

        const rawName = typeof req?.faceName === "string" ? req.faceName.trim() : "";
        const summary = rawName
            ? (rawName.startsWith("[") && rawName.endsWith("]") ? rawName : `[${rawName}]`)
            : "[商城表情]";

        try {
            await ctx.nt.msg.sendMessage(
                {
                    chatType,
                    peerUid,
                    guildId: guildId || undefined,
                },
                seg.marketFace(emojiId, itemId, key, summary),
            );
            return { ok: true };
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            ctx.logger.warn(
                `sendMarketEmoji(itemId=${itemId}, emojiId=${emojiId}) failed: ${msg}`,
            );
            return { ok: false, error: msg || "发送商城表情失败" };
        }
    }

    private resetOwnedCache(): void {
        this.listFetchGen += 1;
        this.inFlightUin = "";
        this.ownedTabs.clear();
        this.hasListSnapshot = false;
        this.cachedListUin = "";
        this.lastListFetchedAt = 0;
        this.lastListSource = "unavailable";
    }

    private snapshotOwnedTabs(): OwnedMarketEmojiTab[] {
        const out: OwnedMarketEmojiTab[] = [];
        for (const [id, name] of this.ownedTabs.entries()) {
            out.push({ id, name });
        }
        return out;
    }

    private cacheDetail(detail: MarketEmojiPackDetail): void {
        if (this.detailCache.size >= MAX_DETAIL_CACHE_SIZE && !this.detailCache.has(detail.id)) {
            const firstKey = this.detailCache.keys().next().value;
            if (firstKey !== undefined) {
                this.detailCache.delete(firstKey);
            }
        }
        this.detailCache.set(detail.id, detail);
    }

    private async fetchOwnedMarketEmojis(
        forceRefresh = false,
    ): Promise<OwnedMarketEmojiListResult> {
        const { ctx, refreshSelf } = this.env;
        const self = await refreshSelf();
        const uin = self.uin;

        if (!uin) {
            return {
                ok: false,
                tabs: [],
                source: "unavailable",
                error: "当前未登录账号",
            };
        }

        if (this.cachedListUin && this.cachedListUin !== uin) {
            this.resetOwnedCache();
        }

        const now = Date.now();
        if (
            !forceRefresh
            && this.hasListSnapshot
            && now - this.lastListFetchedAt < LIST_CACHE_TTL_MS
        ) {
            return {
                ok: true,
                tabs: this.snapshotOwnedTabs(),
                source: this.lastListSource === "passive" ? "passive" : "cache",
            };
        }

        if (!forceRefresh && this.inFlightList && this.inFlightUin === uin) {
            return this.inFlightList;
        }

        const gen = ++this.listFetchGen;
        this.inFlightUin = uin;

        const run = async (): Promise<OwnedMarketEmojiListResult> => {
            if (ctx.packet.packetLocked()) {
                if (this.hasListSnapshot) {
                    return {
                        ok: true,
                        tabs: this.snapshotOwnedTabs(),
                        source: this.lastListSource === "passive" ? "passive" : "cache",
                    };
                }
                return {
                    ok: false,
                    tabs: [],
                    source: "unavailable",
                    error: "Packet 接口未解锁",
                };
            }

            try {
                const uinBigInt = BigInt(uin);
                const osVer = os.release() || "10.0.26300";
                const nextTabs = new Map<number, string>();
                const seenSegments = new Set<number>();
                let segment = 0;

                for (let page = 0; page < MAX_TAB_SEGMENTS; page += 1) {
                    seenSegments.add(segment);
                    const reqBody = encodePcTabOpReq(uinBigInt, osVer, segment);
                    const rspBytes = await ctx.nt.system.sendMsfRequest(
                        BQMALL_TAB_OP_CMD,
                        reqBody,
                        TAB_SSO_TIMEOUT_MS,
                    );
                    if (gen !== this.listFetchGen) {
                        return {
                            ok: this.hasListSnapshot,
                            tabs: this.snapshotOwnedTabs(),
                            source: this.hasListSnapshot ? "cache" : "unavailable",
                        };
                    }
                    const decoded = decodeTabOpRsp(rspBytes);
                    if (!decoded) {
                        throw new Error("BQMallSvc.TabOpReq 响应解析失败");
                    }
                    if (decoded.result !== 0) {
                        throw new Error(`BQMallSvc.TabOpReq 返回错误码 ${decoded.result}`);
                    }
                    for (const tab of decoded.tabs) {
                        const prev = nextTabs.get(tab.id);
                        if (prev === undefined || (!prev && tab.name)) {
                            nextTabs.set(tab.id, tab.name);
                        }
                    }
                    if (!decoded.hasMore || seenSegments.has(decoded.nextSegment)) {
                        break;
                    }
                    segment = decoded.nextSegment;
                }

                if (gen !== this.listFetchGen) {
                    return {
                        ok: this.hasListSnapshot,
                        tabs: this.snapshotOwnedTabs(),
                        source: this.hasListSnapshot ? "cache" : "unavailable",
                    };
                }

                this.ownedTabs = nextTabs;
                this.cachedListUin = uin;
                this.hasListSnapshot = true;
                this.lastListFetchedAt = Date.now();
                this.lastListSource = "sso";
                ctx.logger.debug(
                    `BQMallSvc.TabOpReq synced ${nextTabs.size} market emoji packs`,
                );

                return {
                    ok: true,
                    tabs: this.snapshotOwnedTabs(),
                    source: "sso",
                };
            }
            catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                ctx.logger.debug(`BQMallSvc.TabOpReq fetch skipped: ${msg}`);
                if (this.hasListSnapshot) {
                    return {
                        ok: true,
                        tabs: this.snapshotOwnedTabs(),
                        source: this.lastListSource === "passive" ? "passive" : "cache",
                    };
                }
                return {
                    ok: false,
                    tabs: [],
                    source: "unavailable",
                    error: msg,
                };
            }
        };

        const promise = run().finally(() => {
            if (this.inFlightList === promise) {
                this.inFlightList = null;
                this.inFlightUin = "";
            }
        });
        this.inFlightList = promise;
        return promise;
    }

    private async fetchPackDetail(
        itemId: number,
        fallbackName?: string,
    ): Promise<MarketEmojiPackDetail> {
        const cached = this.detailCache.get(itemId);
        if (cached) {
            return cached;
        }

        const url = buildParcelJsonUrl(itemId);
        const res = await fetchWithRedirects(url, {
            "user-agent": MOBILE_QQ_USER_AGENT,
            "accept": "application/json, text/plain, */*",
        });
        if (res.status < 200 || res.status >= 300) {
            throw new Error(`拉取表情包详情失败 (HTTP ${res.status})`);
        }

        const detail = parseParcelJson(itemId, res.text, fallbackName);
        this.cacheDetail(detail);
        return detail;
    }

    private async getMarketEmojiDetail(
        req: GetMarketEmojiDetailRequest,
    ): Promise<GetMarketEmojiDetailResult> {
        const itemId = Math.trunc(Number(req?.itemId));
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
            return {
                ok: false,
                itemId: 0,
                owned: false,
                localDownloaded: false,
                listChecked: false,
                error: "无效的商城表情包 ID",
            };
        }

        const localPack = this.localPacks.get(itemId);

        const [detailSettled, listRes] = await Promise.all([
            this.fetchPackDetail(itemId, req.faceName).then(
                detail => ({ ok: true as const, detail }),
                err => ({
                    ok: false as const,
                    error: err instanceof Error ? err.message : String(err),
                }),
            ),
            this.fetchOwnedMarketEmojis(Boolean(req.forceRefreshList)),
        ]);

        const ownedTab = listRes.ok
            ? listRes.tabs.find(tab => tab.id === itemId)
            : undefined;
        const owned = Boolean(ownedTab);

        if (detailSettled.ok) {
            const detail = localPack
                ? {
                        ...detailSettled.detail,
                        imgs: detailSettled.detail.imgs.map(img => ({
                            ...img,
                            key: localPack.imgs.find(li => li.id === img.id)?.key || this.keyCache.get(img.id),
                        })),
                    }
                : {
                        ...detailSettled.detail,
                        imgs: detailSettled.detail.imgs.map(img => ({
                            ...img,
                            key: this.keyCache.get(img.id),
                        })),
                    };

            return {
                ok: true,
                itemId,
                detail,
                owned,
                localDownloaded: Boolean(localPack),
                localPack,
                listChecked: listRes.ok,
                listSource: listRes.source,
            };
        }

        if (localPack) {
            return {
                ok: true,
                itemId,
                detail: localPack,
                owned,
                localDownloaded: true,
                localPack,
                listChecked: listRes.ok,
                listSource: listRes.source,
            };
        }

        const fallbackDetail: MarketEmojiPackDetail = {
            id: itemId,
            name: ownedTab?.name || req.faceName || `商城表情 #${itemId}`,
            mark: "",
            author: "",
            filesize: "",
            coverUrl: buildCoverUrl(itemId),
            imgs: [],
        };

        return {
            ok: false,
            itemId,
            detail: fallbackDetail,
            owned,
            localDownloaded: false,
            listChecked: listRes.ok,
            listSource: listRes.source,
            error: detailSettled.error,
        };
    }

    private async fetchVipAuth(): Promise<{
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
                "vip.qq.com",
                "zb.vip.qq.com",
            ]);
            pskey = (pskeys["vip.qq.com"] || pskeys["zb.vip.qq.com"] || "").trim();
        }
        catch (err) {
            ctx.logger.debug(`getPskeys(vip.qq.com) failed: ${String(err)}`);
        }

        if (!pskey) {
            try {
                const creds = await ctx.nt.ticket.getWebCredentials("vip.qq.com");
                pskey = (creds.pskey || "").trim();
                cookie = (creds.cookies || "").trim();
            }
            catch (err) {
                ctx.logger.debug(`getWebCredentials(vip.qq.com) failed: ${String(err)}`);
            }
        }

        if (!pskey) {
            throw new Error("无法获取 vip.qq.com 登录凭据 (p_skey)");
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

    private async addMarketEmoji(
        req: AddMarketEmojiRequest,
    ): Promise<AddMarketEmojiResult> {
        const { ctx, config } = this.env;
        const itemId = Math.trunc(Number(req?.itemId));
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
            return {
                ok: false,
                itemId: 0,
                error: "无效的商城表情包 ID",
            };
        }

        let auth: { uin: string; pskey: string; cookie: string; gtk: number };
        try {
            auth = await this.fetchVipAuth();
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            ctx.logger.warn(`addMarketEmoji(${itemId}) auth failed: ${message}`);
            return {
                ok: false,
                itemId,
                error: message,
            };
        }

        const platformMode = req?.platform ?? config.get().marketEmoji.platform;
        const platformIds = resolvePlatformIds(platformMode);

        const headers: Record<string, string> = {
            "user-agent": MOBILE_QQ_USER_AGENT,
            "accept": "application/json, text/plain, */*",
            "qname-service": "390593:65536",
            "qname-space": "Production",
            "referer": `${VIP_ORIGIN}/hybrid/emoticonmall/detail?id=${itemId}&traceDetail=${TRACE_DETAIL}`,
            "accept-language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
            "cookie": auth.cookie,
        };

        const outcomes: AddMarketEmojiPlatformOutcome[] = await Promise.all(
            platformIds.map(async platformId => {
                const url = `${VIP_ORIGIN}${BQ_ADD_PATH}?itemId=${itemId}&platformId=${platformId}&formId=${FORM_ID}&g_tk=${auth.gtk}`;
                try {
                    const res = await fetchWithRedirects(url, headers);
                    ctx.logger.info(
                        `bq_add itemId=${itemId} platformId=${platformId} status=${res.status} body=${res.text.slice(0, 200)}`,
                    );
                    return parseBqAddResponse(platformId, res.status, res.text);
                }
                catch (err) {
                    const msg = err instanceof Error ? err.message : String(err);
                    ctx.logger.warn(
                        `bq_add itemId=${itemId} platformId=${platformId} failed: ${msg}`,
                    );
                    return {
                        platformId,
                        ok: false,
                        message: msg,
                    };
                }
            }),
        );

        const anyOk = outcomes.some(o => o.ok);
        const failedOutcomes = outcomes.filter(o => !o.ok);
        const allAlreadyAdded = anyOk && failedOutcomes.length === 0 && outcomes.every(o => o.ok && o.alreadyAdded);

        if (anyOk) {
            const pcAdded = outcomes.some(o => o.ok && o.platformId === 2) || platformIds.length === 1;
            if (pcAdded) {
                this.listFetchGen += 1;
                const knownName = this.detailCache.get(itemId)?.name || req.faceName || "";
                if (!this.ownedTabs.has(itemId) || (!this.ownedTabs.get(itemId) && knownName)) {
                    this.ownedTabs.set(itemId, knownName);
                }
                this.hasListSnapshot = true;
                this.lastListFetchedAt = Date.now();
                void this.fetchOwnedMarketEmojis(true);
            }

            const warning = failedOutcomes.length > 0
                ? failedOutcomes
                        .map(o => `${formatPlatformLabel(o.platformId)}：${formatOutcomeReason(o)}`)
                        .join("；")
                : undefined;

            const customOkMsg = outcomes
                .filter(o => o.ok && o.message && !/^(?:ok|success|成功)$/i.test(o.message.trim()))
                .map(o => o.message!.trim())[0];

            return {
                ok: true,
                alreadyAdded: allAlreadyAdded,
                itemId,
                message: allAlreadyAdded
                    ? (customOkMsg || "该商城表情已在列表中")
                    : (customOkMsg || undefined),
                warning,
                outcomes,
            };
        }

        const errorText = summarizeFailedOutcomes(outcomes) || "添加商城表情失败";
        return {
            ok: false,
            itemId,
            error: errorText,
            outcomes,
        };
    }

    private async removeMarketEmoji(
        req: RemoveMarketEmojiRequest,
    ): Promise<RemoveMarketEmojiResult> {
        const { ctx, config, refreshSelf } = this.env;
        const itemId = Math.trunc(Number(req?.itemId));
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
            return {
                ok: false,
                itemId: 0,
                error: "无效的商城表情包 ID",
            };
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                itemId,
                packetLocked: true,
                error: "需先在 CloverNT 开发者选项中解锁 Packet 接口",
            };
        }

        const self = await refreshSelf();
        if (!self.uin) {
            return {
                ok: false,
                itemId,
                error: "当前未登录账号",
            };
        }

        const uinBigInt = BigInt(self.uin);
        const platformMode = req?.platform ?? config.get().marketEmoji.platform;
        const platIds = resolveDelTabPlatIds(platformMode);

        const outcomes = await Promise.all(
            platIds.map(async platId => {
                const label = platId === 109 ? "Win/Android" : "iOS/Mac";
                try {
                    const reqBody = encodeDelTabReq(uinBigInt, itemId, platId);
                    const rspBytes = await ctx.nt.system.sendMsfRequest(
                        BQMALL_TAB_OP_CMD,
                        reqBody,
                        TAB_SSO_TIMEOUT_MS,
                    );
                    const decoded = decodeDelTabRsp(rspBytes);
                    ctx.logger.info(
                        `BQMallSvc.TabOpReq(subcmd=1) itemId=${itemId} platId=${platId} decoded=${JSON.stringify(decoded)}`,
                    );
                    if (!decoded) {
                        return { platId, label, ok: false, message: "删除响应解析失败" };
                    }
                    if (decoded.result !== 0) {
                        return { platId, label, ok: false, message: `删除失败 (${decoded.result})` };
                    }
                    return { platId, label, ok: true, message: "ok" };
                }
                catch (err) {
                    const msg = err instanceof Error ? err.message : String(err);
                    ctx.logger.warn(
                        `BQMallSvc.TabOpReq(subcmd=1) itemId=${itemId} platId=${platId} failed: ${msg}`,
                    );
                    return { platId, label, ok: false, message: msg };
                }
            }),
        );

        const anyOk = outcomes.some(o => o.ok);
        const failed = outcomes.filter(o => !o.ok);

        if (anyOk) {
            const pcRemoved = outcomes.some(o => o.ok && o.platId === 109) || platIds.length === 1;
            if (pcRemoved) {
                this.listFetchGen += 1;
                this.ownedTabs.delete(itemId);
                this.hasListSnapshot = true;
                this.lastListFetchedAt = Date.now();
                void this.fetchOwnedMarketEmojis(true);
            }

            const warning = failed.length > 0
                ? failed.map(o => `${o.label}：${o.message}`).join("；")
                : undefined;

            return {
                ok: true,
                itemId,
                warning,
            };
        }

        const reasons = [...new Set(failed.map(o => o.message))];
        const errorText = reasons.length === 1
            ? reasons[0]!
            : failed.map(o => `${o.label}：${o.message}`).join("；");

        return {
            ok: false,
            itemId,
            error: errorText || "移除商城表情失败",
        };
    }
}
