import type { Session } from "electron";
import type {
    SynthIdActionResult,
    SynthIdDetectionData,
    SynthIdDetectLocalFileRequest,
    SynthIdDetectMessageRequest,
    SynthIdDetectResult,
    SynthIdSaveCredentialsRequest,
    SynthIdSettingsStatus,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { BRIDGE_RPC, normalizeNumericId, normalizeUid } from "../../shared";
import { normalizeProxyAddress } from "../link-preview";
import { assertPublicDnsHost, parseSafeExternalUrl } from "../utils/net-safety";
import {
    BATCHEXECUTE_URL,
    decodeJwtPayload,
    DEFAULT_FIREBASE_API_KEY,
    DEFAULT_PUSH_ID,
    DEFAULT_SCOTTY_BASIC_AUTH,
    DEFAULT_SYNTHID_UA,
    getJwtExpiresAtMs,
    getModalityFromMime,
    isJwtExpired,
    maskPushFilename,
    MAX_SYNTHID_FILE_BYTES,
    normalizeBgToken,
    normalizePushFilename,
    parseBatchExecuteResponse,
    SCOTTY_UPLOAD_URL,
    SECURETOKEN_URL,
    sniffSynthIdMimeType,
    SYNTHID_RPC_ID,
    SynthIdRpcError,
} from "../synthid/protocol";

const STORAGE_KEY_CREDS = "sitools-synthid-credentials-v1";
const STORAGE_KEY_CACHE = "sitools-synthid-cache-v1";
const CACHE_SCHEMA_VERSION = 1;
const MAX_CACHE_ENTRIES = 500;
const SYNTHID_PROXY_PARTITION = "sitools-synthid";
const REQUEST_TIMEOUT_MS = 45_000;
const MAX_IMAGE_PREVIEW_BYTES = 4 * 1024 * 1024;
const MD5_HEX_RE = /^[0-9a-f]{32}$/;

interface StoredSynthIdCacheEntry {
    md5: string;
    cachedAt: number;
    data: Omit<SynthIdDetectionData, "previewDataUrl" | "fromCache">;
}

interface StoredSynthIdCacheEnvelope {
    version: number;
    entries: StoredSynthIdCacheEntry[];
}

function normalizeMd5Hex(raw: unknown): string {
    if (typeof raw !== "string") {
        return "";
    }
    const lower = raw.trim().toLowerCase();
    return MD5_HEX_RE.test(lower) ? lower : "";
}

function computeMd5Hex(data: Buffer): string {
    return createHash("md5").update(data).digest("hex");
}

function isCacheableStatus(status: SynthIdDetectionData["status"]): boolean {
    return status === "detected" || status === "not_detected" || status === "uncertain";
}

function buildImagePreviewDataUrl(data: Buffer, mimeType: string): string | undefined {
    if (
        !mimeType.startsWith("image/")
        || data.length === 0
        || data.length > MAX_IMAGE_PREVIEW_BYTES
    ) {
        return undefined;
    }
    return `data:${mimeType};base64,${data.toString("base64")}`;
}

interface StoredSynthIdCredentials {
    refreshToken: string;
    pushFilename: string;
    bgToken: string;
    idToken: string;
    userId: string;
}

interface RawNetResponse {
    status: number;
    headers: Record<string, string>;
    body: Buffer;
    redirectUrl?: string | null;
}

const LOCAL_FILE_TOKEN_PREFIX = "synthid-local:";
const MAX_LOCAL_FILE_TOKENS = 32;
const SCOTTY_ALLOWED_ORIGIN = new URL(SCOTTY_UPLOAD_URL).origin;

function isAllowedMessageMediaPath(rawPath: string, dataDir: string): boolean {
    if (!rawPath || !path.isAbsolute(rawPath)) {
        return false;
    }
    const resolved = path.resolve(rawPath);
    const lower = resolved.toLowerCase();
    const tmpLower = path.resolve(os.tmpdir()).toLowerCase();
    const dataLower = dataDir ? path.resolve(dataDir).toLowerCase() : "";
    return (
        lower.startsWith(`${tmpLower}${path.sep}`)
        || (Boolean(dataLower) && lower.startsWith(`${dataLower}${path.sep}`))
        || /[\\/](?:tencent files|nt_qq|qq|nt_data|pic|image|thumb|video|ptt|audio|file_recv|filerecv)[\\/]/i.test(resolved)
    );
}

async function existingRegularFileSize(filePath: string): Promise<number | null> {
    if (!filePath) {
        return null;
    }
    try {
        const st = await fs.promises.stat(filePath);
        return st.isFile() ? st.size : null;
    }
    catch {
        return null;
    }
}

function asRecord(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function asStr(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeQqImageUrl(raw: string): string {
    const s = raw.trim();
    if (!s) {
        return "";
    }
    if (s.startsWith("http://") || s.startsWith("https://")) {
        return s;
    }
    if (s.startsWith("/download?")) {
        return `https://multimedia.nt.qq.com.cn${s}`;
    }
    if (s.startsWith("/")) {
        return `https://gchat.qpic.cn${s}`;
    }
    return "";
}

export class SynthIdFeature implements MainFeature {
    readonly id = "synthid";

    private env!: MainFeatureEnv;
    private creds: StoredSynthIdCredentials = {
        refreshToken: "",
        pushFilename: "",
        bgToken: "",
        idToken: "",
        userId: "",
    };

    private proxySession: Session | null = null;
    private appliedProxyAddress: string | null = null;
    private proxyQueue: Promise<void> = Promise.resolve();
    /** Scotty 共享固定 push_filename，必须串行化每次上传+检测防止并发覆写 */
    private detectChain: Promise<unknown> = Promise.resolve();
    /** 按资源 32 位小写 MD5 索引的本地 LRU 检测结果缓存 */
    private readonly resultCache = new Map<string, StoredSynthIdCacheEntry>();
    /** 冷启动阶段 safeStorage 尚未就绪时暂存密文，待 app ready 或首次访问时自动解密 */
    private pendingEncryptedBlob = "";
    private stopAppReady: (() => void) | null = null;
    private disposed = false;
    /** 仅允许重检当前会话中通过系统文件对话框选中的本地文件（禁止渲染进程传入任意磁盘路径） */
    private readonly localFileTokens = new Map<string, string>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;

        this.loadCredentials();
        this.hydrateCache();

        if (this.pendingEncryptedBlob) {
            this.stopAppReady = ctx.app.on("ready", () => {
                if (!this.disposed) {
                    this.tryDecryptPendingCredentials();
                }
            });
            const maybeStop = ctx.onReady(() => {
                if (!this.disposed) {
                    this.tryDecryptPendingCredentials();
                }
            }) as unknown;
            this.stopCtxReady = typeof maybeStop === "function" ? (maybeStop as () => void) : null;
        }

        ctx.bridge.handle(
            BRIDGE_RPC.GET_SYNTHID_SETTINGS,
            (): SynthIdSettingsStatus => this.getSettingsStatus(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SAVE_SYNTHID_CREDENTIALS,
            (req: SynthIdSaveCredentialsRequest): Promise<SynthIdActionResult> =>
                this.saveCredentials(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.CLEAR_SYNTHID_CREDENTIALS,
            (): SynthIdActionResult => this.clearCredentials(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.REFRESH_SYNTHID_TOKEN,
            (): Promise<SynthIdActionResult> => this.refreshTokenAction(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_SYNTHID_PROXY,
            (address: string): Promise<SynthIdActionResult> => this.setProxy(address),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.CLEAR_SYNTHID_CACHE,
            (): SynthIdActionResult => this.clearCacheAction(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.DETECT_SYNTHID_MESSAGE,
            (req: SynthIdDetectMessageRequest): Promise<SynthIdDetectResult> =>
                this.detectFromMessage(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.DETECT_SYNTHID_LOCAL_FILE,
            (req?: SynthIdDetectLocalFileRequest): Promise<SynthIdDetectResult> =>
                this.detectFromLocalFile(req),
            { exposure: "renderer" },
        );
    }

    private stopCtxReady: (() => void) | null = null;
    private readonly activeRequestAborts = new Set<() => void>();

    dispose(): void {
        this.disposed = true;
        this.stopAppReady?.();
        this.stopAppReady = null;
        this.stopCtxReady?.();
        this.stopCtxReady = null;
        for (const abortFn of [...this.activeRequestAborts]) {
            try {
                abortFn();
            }
            catch {}
        }
        this.activeRequestAborts.clear();
        this.pendingEncryptedBlob = "";
        this.creds = {
            refreshToken: "",
            pushFilename: "",
            bgToken: "",
            idToken: "",
            userId: "",
        };
        this.localFileTokens.clear();
        if (this.proxySession) {
            void this.proxySession.closeAllConnections().catch(() => undefined);
            void this.proxySession.clearCache().catch(() => undefined);
            void this.proxySession.clearStorageData().catch(() => undefined);
            this.proxySession = null;
        }
        this.appliedProxyAddress = null;
        this.resultCache.clear();
    }

    private registerLocalFileToken(filePath: string): string {
        const token = `${LOCAL_FILE_TOKEN_PREFIX}${randomUUID()}`;
        this.localFileTokens.set(token, filePath);
        while (this.localFileTokens.size > MAX_LOCAL_FILE_TOKENS) {
            const oldest = this.localFileTokens.keys().next().value;
            if (!oldest) {
                break;
            }
            this.localFileTokens.delete(oldest);
        }
        return token;
    }

    private secureStorageAvailable(): boolean {
        try {
            const safeStorage = this.env.ctx.electron.safeStorage;
            if (!safeStorage.isEncryptionAvailable()) {
                return false;
            }
            if (process.platform !== "linux") {
                return true;
            }
            const getter = safeStorage.getSelectedStorageBackend;
            const backend = typeof getter === "function" ? getter.call(safeStorage) : undefined;
            return backend === "gnome_libsecret"
                || backend === "kwallet"
                || backend === "kwallet5"
                || backend === "kwallet6";
        }
        catch {
            return false;
        }
    }

    private loadCredentials(): void {
        const { storage } = this.env.ctx;
        try {
            const raw = asRecord(storage.get(STORAGE_KEY_CREDS));
            const encryptedBlob = asStr(raw.encryptedBlob);
            if (!encryptedBlob || !/^[A-Za-z0-9+/]+={0,2}$/.test(encryptedBlob)) {
                this.pendingEncryptedBlob = "";
                return;
            }
            this.pendingEncryptedBlob = encryptedBlob;
            this.tryDecryptPendingCredentials();
        }
        catch {
            this.pendingEncryptedBlob = "";
        }
    }

    private tryDecryptPendingCredentials(): void {
        if (!this.pendingEncryptedBlob) {
            return;
        }
        if (!this.secureStorageAvailable()) {
            return;
        }
        const blob = this.pendingEncryptedBlob;
        this.pendingEncryptedBlob = "";
        this.stopAppReady?.();
        this.stopAppReady = null;

        const { electron, logger } = this.env.ctx;
        try {
            const decrypted = electron.safeStorage.decryptString(
                Buffer.from(blob, "base64"),
            );
            const parsed = asRecord(JSON.parse(decrypted));
            this.creds = {
                refreshToken: asStr(parsed.refreshToken),
                pushFilename: normalizePushFilename(asStr(parsed.pushFilename)),
                bgToken: normalizeBgToken(parsed.bgToken).bgToken,
                idToken: asStr(parsed.idToken),
                userId: asStr(parsed.userId),
            };
        }
        catch {
            logger.warn("SynthID 本地加密凭证无法解密，已按未配置处理");
        }
    }

    private persistCredentials(): boolean {
        const { storage, electron, logger } = this.env.ctx;
        if (!this.creds.refreshToken && !this.creds.pushFilename && !this.creds.bgToken) {
            try {
                if (typeof storage.remove === "function") {
                    storage.remove(STORAGE_KEY_CREDS);
                }
                else if (typeof storage.delete === "function") {
                    storage.delete(STORAGE_KEY_CREDS);
                }
                else {
                    storage.set(STORAGE_KEY_CREDS, undefined);
                }
                storage.flush?.();
            }
            catch {}
            return true;
        }
        if (!this.secureStorageAvailable()) {
            return false;
        }
        try {
            const encrypted = electron.safeStorage.encryptString(JSON.stringify(this.creds));
            storage.set(STORAGE_KEY_CREDS, {
                encryptedBlob: Buffer.from(encrypted).toString("base64"),
            });
            storage.flush?.();
            return true;
        }
        catch (err) {
            logger.warn(`SynthID 加密凭证保存失败: ${String(err)}`);
            return false;
        }
    }

    private isConfigured(): boolean {
        this.tryDecryptPendingCredentials();
        return Boolean(
            this.creds.refreshToken
            && this.creds.pushFilename
            && this.creds.bgToken,
        );
    }

    private getEffectiveProxyAddress(): string {
        const cfg = this.env.config.get();
        return normalizeProxyAddress(cfg.synthId.proxyAddress)
            || normalizeProxyAddress(cfg.linkCards.proxyAddress)
            || "";
    }

    private getSettingsStatus(): SynthIdSettingsStatus {
        this.tryDecryptPendingCredentials();
        const cfg = this.env.config.get();
        const expiresAt = getJwtExpiresAtMs(this.creds.idToken);
        return {
            configured: this.isConfigured(),
            userId: this.creds.userId,
            pushFilenamePreview: maskPushFilename(this.creds.pushFilename),
            hasRefreshToken: Boolean(this.creds.refreshToken),
            hasBgToken: Boolean(this.creds.bgToken),
            tokenValid: Boolean(this.creds.idToken && !isJwtExpired(this.creds.idToken, 60)),
            tokenExpiresAt: expiresAt,
            proxyAddress: cfg.synthId.proxyAddress,
            cacheCount: this.resultCache.size,
        };
    }

    private hydrateCache(): void {
        const { storage, logger } = this.env.ctx;
        try {
            const raw = asRecord(storage.get(STORAGE_KEY_CACHE));
            if (raw.version !== CACHE_SCHEMA_VERSION || !Array.isArray(raw.entries)) {
                return;
            }
            for (const rawEntry of raw.entries) {
                const entry = asRecord(rawEntry);
                const md5 = normalizeMd5Hex(entry.md5);
                const cachedAt = typeof entry.cachedAt === "number" && Number.isSafeInteger(entry.cachedAt)
                    ? entry.cachedAt
                    : 0;
                const data = asRecord(entry.data);
                const modality = data.modality;
                const status = data.status;
                if (
                    !md5
                    || cachedAt <= 0
                    || (modality !== "image" && modality !== "audio" && modality !== "video")
                    || (status !== "detected" && status !== "not_detected" && status !== "uncertain")
                    || typeof data.mimeType !== "string"
                    || typeof data.fileName !== "string"
                ) {
                    continue;
                }
                const sanitized = { ...(data as unknown as StoredSynthIdCacheEntry["data"]) };
                delete (sanitized as Record<string, unknown>).previewDataUrl;
                delete (sanitized as Record<string, unknown>).fromCache;
                sanitized.md5 = md5;
                sanitized.cachedAt = cachedAt;
                this.resultCache.set(md5, { md5, cachedAt, data: sanitized });
            }
            while (this.resultCache.size > MAX_CACHE_ENTRIES) {
                const oldest = this.resultCache.keys().next().value;
                if (oldest === undefined) {
                    break;
                }
                this.resultCache.delete(oldest);
            }
        }
        catch (err) {
            logger.warn(`SynthID 本地结果缓存读取失败: ${String(err)}`);
        }
    }

    private persistCache(): void {
        const { storage, logger } = this.env.ctx;
        try {
            if (this.resultCache.size === 0) {
                if (typeof storage.remove === "function") {
                    storage.remove(STORAGE_KEY_CACHE);
                }
                else if (typeof storage.delete === "function") {
                    storage.delete(STORAGE_KEY_CACHE);
                }
                else {
                    storage.set(STORAGE_KEY_CACHE, undefined);
                }
                storage.flush?.();
                return;
            }
            const envelope: StoredSynthIdCacheEnvelope = {
                version: CACHE_SCHEMA_VERSION,
                entries: [...this.resultCache.values()],
            };
            storage.set(STORAGE_KEY_CACHE, envelope);
            storage.flush?.();
        }
        catch (err) {
            logger.warn(`SynthID 本地结果缓存写入失败: ${String(err)}`);
        }
    }

    private getCachedByMd5(md5: string): StoredSynthIdCacheEntry | null {
        const key = normalizeMd5Hex(md5);
        if (!key) {
            return null;
        }
        const entry = this.resultCache.get(key);
        if (!entry) {
            return null;
        }
        // LRU refresh
        this.resultCache.delete(key);
        this.resultCache.set(key, entry);
        return entry;
    }

    private setCachedByMd5(md5: string, data: SynthIdDetectionData): void {
        if (this.disposed) {
            return;
        }
        const key = normalizeMd5Hex(md5);
        if (!key || !isCacheableStatus(data.status)) {
            return;
        }
        const cachedAt = Date.now();
        const { previewDataUrl: _omitPreview, fromCache: _omitFlag, ...rest } = data;
        const storedData: StoredSynthIdCacheEntry["data"] = {
            ...rest,
            md5: key,
            cachedAt,
        };
        this.resultCache.delete(key);
        this.resultCache.set(key, { md5: key, cachedAt, data: storedData });
        while (this.resultCache.size > MAX_CACHE_ENTRIES) {
            const oldest = this.resultCache.keys().next().value;
            if (oldest === undefined) {
                break;
            }
            this.resultCache.delete(oldest);
        }
        this.persistCache();
    }

    private clearCacheAction(): SynthIdActionResult {
        const prevCount = this.resultCache.size;
        this.resultCache.clear();
        this.persistCache();
        return {
            ok: true,
            message: prevCount > 0
                ? `已清空 ${prevCount} 条 SynthID 本地检测缓存`
                : "本地检测缓存为空",
            status: this.getSettingsStatus(),
        };
    }

    private async prepareProxySession(address: string): Promise<Session | null> {
        if (!address && !this.proxySession) {
            return null;
        }
        if (!this.proxySession) {
            this.proxySession = this.env.ctx.electron.session.fromPartition(SYNTHID_PROXY_PARTITION);
        }
        const session = this.proxySession;
        const op = this.proxyQueue.then(async () => {
            if (this.appliedProxyAddress === address) {
                return;
            }
            await session.setProxy(
                address
                    ? { mode: "fixed_servers", proxyRules: address }
                    : { mode: "system" },
            );
            await session.closeAllConnections();
            this.appliedProxyAddress = address;
        });
        this.proxyQueue = op.then(() => undefined, () => undefined);
        await op;
        return session;
    }

    private async netRequest(options: {
        method: "GET" | "POST";
        url: string;
        headers?: Record<string, string>;
        body?: Buffer | string;
        useProxy?: boolean;
        timeoutMs?: number;
        retries?: number;
    }): Promise<RawNetResponse> {
        const retries = options.retries ?? 2;
        let lastErr: Error | null = null;
        const effectiveProxy = options.useProxy !== false ? this.getEffectiveProxyAddress() : "";
        const session = effectiveProxy ? await this.prepareProxySession(effectiveProxy) : null;

        for (let attempt = 0; attempt <= retries; attempt += 1) {
            if (attempt > 0) {
                await new Promise(resolve => setTimeout(resolve, 500 * attempt));
            }
            try {
                const res = await this.performSingleNetRequest({
                    method: options.method,
                    url: options.url,
                    headers: options.headers ?? {},
                    body: options.body,
                    session,
                    timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS,
                });
                if (res.status === 502 || res.status === 503 || res.status === 504) {
                    lastErr = new Error(`HTTP ${res.status}`);
                    continue;
                }
                return res;
            }
            catch (err) {
                lastErr = err instanceof Error ? err : new Error(String(err));
            }
        }
        throw lastErr ?? new Error("网络请求失败");
    }

    private performSingleNetRequest(opts: {
        method: "GET" | "POST";
        url: string;
        headers: Record<string, string>;
        body?: Buffer | string;
        session: Session | null;
        timeoutMs: number;
    }): Promise<RawNetResponse> {
        if (this.disposed) {
            return Promise.reject(new Error("插件已卸载"));
        }
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (fn: () => void): void => {
                if (settled) {
                    return;
                }
                settled = true;
                clearTimeout(timer);
                this.activeRequestAborts.delete(abortNow);
                fn();
            };

            const req = this.env.ctx.electron.net.request({
                method: opts.method,
                url: opts.url,
                redirect: "manual",
                cache: "no-store",
                ...(opts.session ? { session: opts.session } : {}),
            });

            const abortNow = (): void => {
                try {
                    req.abort();
                }
                catch {}
                finish(() => reject(new Error("请求已取消")));
            };
            this.activeRequestAborts.add(abortNow);

            for (const [k, v] of Object.entries(opts.headers)) {
                try {
                    req.setHeader(k, v);
                }
                catch {}
            }

            const timer = setTimeout(() => {
                try {
                    req.abort();
                }
                catch {}
                finish(() => reject(new Error("请求超时（如国内直连超时，请配置代理）")));
            }, opts.timeoutMs);

            req.on("redirect", (statusCode, _method, redirectUrl, responseHeaders) => {
                const headers: Record<string, string> = {};
                for (const [k, v] of Object.entries(responseHeaders ?? {})) {
                    headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v ?? "");
                }
                const location = redirectUrl || headers.location || null;
                try {
                    req.abort();
                }
                catch {}
                finish(() =>
                    resolve({
                        status: statusCode,
                        headers,
                        body: Buffer.alloc(0),
                        redirectUrl: location,
                    }),
                );
            });

            req.on("response", response => {
                const status = response.statusCode ?? 0;
                const headers: Record<string, string> = {};
                for (const [k, v] of Object.entries(response.headers)) {
                    headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v ?? "");
                }

                if ([301, 302, 303, 307, 308].includes(status)) {
                    const location = headers.location || null;
                    try {
                        req.abort();
                    }
                    catch {}
                    finish(() =>
                        resolve({
                            status,
                            headers,
                            body: Buffer.alloc(0),
                            redirectUrl: location,
                        }),
                    );
                    return;
                }

                const chunks: Buffer[] = [];
                let totalSize = 0;
                response.on("data", (chunk: Buffer) => {
                    if (settled) {
                        return;
                    }
                    totalSize += chunk.byteLength;
                    if (totalSize > MAX_SYNTHID_FILE_BYTES + 1024 * 1024) {
                        try {
                            req.abort();
                        }
                        catch {}
                        finish(() => reject(new Error("响应体积超出 100 MB 上限")));
                        return;
                    }
                    chunks.push(chunk);
                });
                response.on("end", () => {
                    finish(() =>
                        resolve({
                            status,
                            headers,
                            body: Buffer.concat(chunks, totalSize),
                        }),
                    );
                });
                response.on("aborted", () => {
                    finish(() => reject(new Error("网络连接中断")));
                });
                response.on("error", err => {
                    finish(() => reject(err instanceof Error ? err : new Error(String(err))));
                });
            });

            req.on("error", err => {
                finish(() => reject(err instanceof Error ? err : new Error(String(err))));
            });

            if (opts.body !== undefined) {
                req.write(opts.body);
            }
            req.end();
        });
    }

    private async ensureValidIdToken(
        targetCreds: StoredSynthIdCredentials = this.creds,
        forceRefresh = false,
        persistOnSuccess = true,
    ): Promise<string> {
        if (!forceRefresh && !isJwtExpired(targetCreds.idToken, 180)) {
            return targetCreds.idToken;
        }
        if (!targetCreds.refreshToken) {
            throw new Error("未配置 refresh_token，无法刷新 Firebase id_token");
        }

        const form = new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: targetCreds.refreshToken,
        }).toString();

        const res = await this.netRequest({
            method: "POST",
            url: `${SECURETOKEN_URL}?key=${DEFAULT_FIREBASE_API_KEY}`,
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Origin": "https://synthid.com",
                "Referer": "https://synthid.com/",
                "User-Agent": DEFAULT_SYNTHID_UA,
            },
            body: form,
            timeoutMs: 20_000,
        });

        const bodyText = res.body.toString("utf8");
        if (res.status < 200 || res.status >= 300) {
            throw new Error(`Firebase Token 刷新失败 (HTTP ${res.status})：${bodyText.slice(0, 220)}`);
        }

        const data = asRecord(JSON.parse(bodyText));
        const nextIdToken = asStr(data.id_token);
        if (!nextIdToken) {
            throw new Error("Firebase 返回中缺少 id_token");
        }
        targetCreds.idToken = nextIdToken;
        const nextRefresh = asStr(data.refresh_token);
        if (nextRefresh) {
            targetCreds.refreshToken = nextRefresh;
        }
        const nextUserId = asStr(data.user_id);
        if (nextUserId) {
            targetCreds.userId = nextUserId;
        }
        if (persistOnSuccess && targetCreds === this.creds) {
            this.persistCredentials();
        }
        return nextIdToken;
    }

    private async saveCredentials(req: SynthIdSaveCredentialsRequest): Promise<SynthIdActionResult> {
        let refreshToken = asStr(req?.refreshToken);
        let pushFilenameRaw = asStr(req?.pushFilename);
        let bgTokenRaw: unknown = req?.bgToken ?? "";
        let idToken = asStr(req?.idToken);

        const rawJson = asStr(req?.rawJson);
        if (rawJson) {
            try {
                const parsed = asRecord(JSON.parse(rawJson));
                refreshToken = asStr(parsed.refresh_token ?? parsed.refreshToken) || refreshToken;
                pushFilenameRaw = asStr(parsed.push_filename ?? parsed.pushFilename) || pushFilenameRaw;
                if (parsed.bg_token !== undefined || parsed.bgToken !== undefined) {
                    bgTokenRaw = parsed.bg_token ?? parsed.bgToken;
                }
                idToken = asStr(parsed.id_token ?? parsed.idToken) || idToken;
            }
            catch {
                return { ok: false, message: "JSON 格式解析失败，请确认已完整复制 F12 控制台输出的 JSON" };
            }
        }

        const pushFilename = normalizePushFilename(pushFilenameRaw);
        const { bgToken, extractedIdToken } = normalizeBgToken(bgTokenRaw);
        if (!idToken && extractedIdToken) {
            idToken = extractedIdToken;
        }

        if (!refreshToken) {
            return { ok: false, message: "缺少 refresh_token" };
        }
        if (!pushFilename || !pushFilename.includes("/files/")) {
            return { ok: false, message: "push_filename 格式无效（应为 users/{uid}/files/{uuid}）" };
        }
        if (!bgToken || !bgToken.startsWith("!")) {
            return { ok: false, message: "bg_token 格式无效（应为以 ! 开头的 BotGuard 令牌）" };
        }
        if (!this.secureStorageAvailable()) {
            return { ok: false, message: "系统安全存储不可用，未保存 SynthID 凭证" };
        }

        let userId = "";
        if (pushFilename.startsWith("users/")) {
            userId = pushFilename.split("/")[1] ?? "";
        }
        if (!userId && idToken) {
            const claims = decodeJwtPayload(idToken);
            userId = asStr(claims.user_id || claims.sub);
        }

        const candidate: StoredSynthIdCredentials = {
            refreshToken,
            pushFilename,
            bgToken,
            idToken,
            userId,
        };

        try {
            await this.ensureValidIdToken(candidate, true, false);
        }
        catch (err) {
            return {
                ok: false,
                message: err instanceof Error ? err.message : "验证 refresh_token 失败，请检查凭证与网络/代理",
            };
        }

        this.pendingEncryptedBlob = "";
        this.stopAppReady?.();
        this.stopAppReady = null;
        this.creds = candidate;
        if (!this.persistCredentials()) {
            return { ok: false, message: "系统加密存储写入失败" };
        }

        return {
            ok: true,
            message: `SynthID 凭证已验证并加密保存${this.creds.userId ? `（UID: ${this.creds.userId.slice(0, 8)}…）` : ""}`,
            status: this.getSettingsStatus(),
        };
    }

    private clearCredentials(): SynthIdActionResult {
        this.pendingEncryptedBlob = "";
        this.stopAppReady?.();
        this.stopAppReady = null;
        this.creds = {
            refreshToken: "",
            pushFilename: "",
            bgToken: "",
            idToken: "",
            userId: "",
        };
        this.persistCredentials();
        return {
            ok: true,
            message: "已清除本地加密保存的 SynthID 凭证",
            status: this.getSettingsStatus(),
        };
    }

    private async refreshTokenAction(): Promise<SynthIdActionResult> {
        if (!this.isConfigured()) {
            return { ok: false, message: "尚未配置 SynthID 凭证" };
        }
        try {
            await this.ensureValidIdToken(this.creds, true, true);
            return {
                ok: true,
                message: "Firebase id_token 已刷新",
                status: this.getSettingsStatus(),
            };
        }
        catch (err) {
            return {
                ok: false,
                message: err instanceof Error ? err.message : "Token 刷新失败",
                status: this.getSettingsStatus(),
            };
        }
    }

    private async setProxy(rawAddress: string): Promise<SynthIdActionResult> {
        const normalized = normalizeProxyAddress(rawAddress);
        if (normalized === null) {
            return {
                ok: false,
                message: "代理地址格式无效，请填写主机名或 IP 加端口，例如 127.0.0.1:7890",
            };
        }
        try {
            const effective = normalized
                || normalizeProxyAddress(this.env.config.get().linkCards.proxyAddress)
                || "";
            await this.prepareProxySession(effective);
            this.env.config.patch({ synthId: { proxyAddress: normalized } });
            return {
                ok: true,
                message: normalized
                    ? "SynthID 专属代理已保存"
                    : "已清除 SynthID 专属代理（自动沿用链接预览通用代理或默认网络）",
                status: this.getSettingsStatus(),
            };
        }
        catch {
            return { ok: false, message: "SynthID 代理设置失败" };
        }
    }

    private async uploadBytesToScotty(data: Buffer, fileName: string): Promise<string> {
        if (data.length === 0) {
            throw new Error("媒体文件为空（0 字节）");
        }
        if (data.length > MAX_SYNTHID_FILE_BYTES) {
            throw new Error(`文件体积（${(data.length / 1024 / 1024).toFixed(1)} MB）超出 100 MB 检测上限`);
        }

        const baseHeaders: Record<string, string> = {
            "Authorization": DEFAULT_SCOTTY_BASIC_AUTH,
            "Push-ID": DEFAULT_PUSH_ID,
            "Push-Filename": this.creds.pushFilename,
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            "Origin": "https://synthid.com",
            "Referer": "https://synthid.com/",
            "User-Agent": DEFAULT_SYNTHID_UA,
        };

        const safeName = path.basename(fileName || "media.bin").replace(/[\r\n]/g, "_");
        const startRes = await this.netRequest({
            method: "POST",
            url: SCOTTY_UPLOAD_URL,
            headers: {
                ...baseHeaders,
                "X-Goog-Upload-Protocol": "resumable",
                "X-Goog-Upload-Command": "start",
                "X-Goog-Upload-Header-Content-Length": String(data.length),
            },
            body: `file_name ${safeName}`,
            timeoutMs: 25_000,
        });

        const uploadUrl = startRes.headers["x-goog-upload-url"];
        if (startRes.status < 200 || startRes.status >= 300 || !uploadUrl) {
            throw new Error(`Scotty 上传会话初始化失败 (HTTP ${startRes.status})`);
        }
        let parsedUploadUrl: URL;
        try {
            parsedUploadUrl = new URL(uploadUrl);
        }
        catch {
            throw new Error("Scotty 返回的上传地址无效");
        }
        if (parsedUploadUrl.origin !== SCOTTY_ALLOWED_ORIGIN) {
            throw new Error("Scotty 上传地址域名不受信任，已拒绝发送凭据");
        }

        const uploadRes = await this.netRequest({
            method: "POST",
            url: parsedUploadUrl.href,
            headers: {
                ...baseHeaders,
                "X-Goog-Upload-Command": "upload, finalize",
                "X-Goog-Upload-Offset": "0",
            },
            body: data,
            timeoutMs: 60_000,
            retries: 1,
        });

        const uploadStatus = uploadRes.headers["x-goog-upload-status"] ?? "";
        const blobId = uploadRes.body.toString("utf8").trim();
        if (uploadRes.status < 200 || uploadRes.status >= 300 || uploadStatus !== "final" || !blobId) {
            throw new Error(`Scotty 媒体上传失败 (HTTP ${uploadRes.status}, status=${uploadStatus || "unknown"})`);
        }
        return blobId;
    }

    private async callDetectBlob(
        blobId: string,
        mimeType: string,
        fileName: string,
        fileSize: number,
        forceRefreshToken = false,
    ): Promise<SynthIdDetectionData> {
        const modality = getModalityFromMime(mimeType);
        if (!modality) {
            throw new Error(`不支持的媒体格式：${mimeType || "未知格式"}`);
        }

        await this.ensureValidIdToken(this.creds, forceRefreshToken, true);

        const mediaEntry = [mimeType, null, null, null, null, null, blobId];
        const innerCore = modality === "video"
            ? [null, [[mediaEntry]], 0, null, null, null, 30]
            : [null, [[mediaEntry]], 0];
        const innerReq = [innerCore];
        const innerJson = JSON.stringify(innerReq);
        const fReq = JSON.stringify([[[SYNTHID_RPC_ID, innerJson, null, "generic"]]]);
        const formBody = new URLSearchParams({ "f.req": fReq }).toString();

        const query = new URLSearchParams({
            "rpcids": SYNTHID_RPC_ID,
            "source-path": `/${modality}-detection`,
            "hl": "en",
            "rt": "c",
        }).toString();

        const extHeader = JSON.stringify([
            this.creds.idToken,
            null,
            null,
            null,
            null,
            this.creds.bgToken,
        ]);

        const res = await this.netRequest({
            method: "POST",
            url: `${BATCHEXECUTE_URL}?${query}`,
            headers: {
                "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                "X-Same-Domain": "1",
                "X-Goog-Ext-525006476-Jspb": extHeader,
                "Origin": "https://synthid.com",
                "Referer": "https://synthid.com/",
                "User-Agent": DEFAULT_SYNTHID_UA,
            },
            body: formBody,
            timeoutMs: 45_000,
            retries: 1,
        });

        const rawText = res.body.toString("utf8");
        if (res.status < 200 || res.status >= 300) {
            throw new Error(`SynthID 检测接口返回 HTTP ${res.status}`);
        }

        return parseBatchExecuteResponse(rawText, {
            modality,
            mimeType,
            fileName,
            fileSize,
        });
    }

    private runSerializedDetection(
        data: Buffer,
        fileName: string,
        options: {
            forceRefresh?: boolean;
            preferredMd5?: string;
        } = {},
    ): Promise<SynthIdDetectionData> {
        const forceRefresh = options.forceRefresh === true;
        const preferredMd5 = normalizeMd5Hex(options.preferredMd5);
        const byteMd5 = computeMd5Hex(data);
        const mimeType = sniffSynthIdMimeType(fileName, data);
        const modality = getModalityFromMime(mimeType);

        const lookupCache = (): StoredSynthIdCacheEntry | null =>
            this.getCachedByMd5(byteMd5)
            ?? (preferredMd5 && preferredMd5 === byteMd5 ? this.getCachedByMd5(preferredMd5) : null);

        // 先按资源 MD5（优先 QQ 返回的 md5HexStr，兜底文件字节 MD5）查本地缓存
        if (!forceRefresh) {
            const hit = lookupCache();
            if (hit) {
                const effectiveMime = mimeType || hit.data.mimeType;
                return Promise.resolve({
                    ...hit.data,
                    fileName: fileName || hit.data.fileName,
                    fileSize: data.length || hit.data.fileSize,
                    md5: hit.md5,
                    fromCache: true,
                    cachedAt: hit.cachedAt,
                    previewDataUrl: hit.data.modality === "image"
                        ? buildImagePreviewDataUrl(data, effectiveMime)
                        : undefined,
                });
            }
        }

        if (!mimeType || !modality) {
            return Promise.reject(
                new Error(
                    `不支持的媒体类型（${path.extname(fileName) || "未知"}）；支持常见图片、音频（MP3/WAV/OGG/FLAC/AAC/M4A）和视频（MP4/MOV/WEBM）`,
                ),
            );
        }

        const job = this.detectChain.then(async (): Promise<SynthIdDetectionData> => {
            // 排队等待期间可能已被前一个相同资源请求写入缓存
            if (!forceRefresh) {
                const hitAfterWait = lookupCache();
                if (hitAfterWait) {
                    return {
                        ...hitAfterWait.data,
                        fileName: fileName || hitAfterWait.data.fileName,
                        fileSize: data.length || hitAfterWait.data.fileSize,
                        md5: hitAfterWait.md5,
                        fromCache: true,
                        cachedAt: hitAfterWait.cachedAt,
                        previewDataUrl: hitAfterWait.data.modality === "image"
                            ? buildImagePreviewDataUrl(data, mimeType)
                            : undefined,
                    };
                }
            }

            const blobId = await this.uploadBytesToScotty(data, fileName);
            let result: SynthIdDetectionData;
            try {
                result = await this.callDetectBlob(blobId, mimeType, fileName, data.length, false);
            }
            catch (err) {
                // 若返回 UNAUTHENTICATED(16)，强制刷新一次 id_token 并重新上传检测
                if (err instanceof SynthIdRpcError && err.grpcCode === 16) {
                    const freshBlobId = await this.uploadBytesToScotty(data, fileName);
                    result = await this.callDetectBlob(freshBlobId, mimeType, fileName, data.length, true);
                }
                else {
                    throw err;
                }
            }

            const now = Date.now();
            result.md5 = byteMd5;
            result.fromCache = false;
            if (!this.disposed && isCacheableStatus(result.status)) {
                result.cachedAt = now;
                this.setCachedByMd5(byteMd5, result);
            }
            if (modality === "image") {
                result.previewDataUrl = buildImagePreviewDataUrl(data, mimeType);
            }
            return result;
        });

        this.detectChain = job.then(() => undefined, () => undefined);
        return job;
    }

    private async downloadMediaBytes(
        url: string,
        options?: { httpsOnly?: boolean },
    ): Promise<Buffer> {
        let currentUrl = url;
        for (let hop = 0; hop <= 3; hop += 1) {
            const parsed = parseSafeExternalUrl(currentUrl, {
                httpsOnly: options?.httpsOnly === true,
            });
            if (!parsed) {
                throw new Error("媒体下载地址不受允许或属于受限内网地址");
            }
            await assertPublicDnsHost(parsed.hostname);
            const res = await this.netRequest({
                method: "GET",
                url: parsed.href,
                useProxy: false,
                headers: { "User-Agent": DEFAULT_SYNTHID_UA },
                timeoutMs: 30_000,
                retries: 1,
            });
            if (res.redirectUrl && hop < 3) {
                let nextUrl: URL;
                try {
                    nextUrl = new URL(res.redirectUrl, parsed);
                }
                catch {
                    throw new Error("媒体重定向地址无效");
                }
                currentUrl = nextUrl.href;
                continue;
            }
            if (res.status < 200 || res.status >= 300 || res.body.length === 0) {
                throw new Error(`下载 QQ 媒体失败 (HTTP ${res.status})`);
            }
            return res.body;
        }
        throw new Error("媒体重定向次数过多");
    }

    private async resolveMessageMediaBuffer(
        req: SynthIdDetectMessageRequest,
    ): Promise<{ data: Buffer; fileName: string; md5HexStr?: string }> {
        const { ctx } = this.env;
        const chatType = Math.trunc(Number(req.chatType));
        const peerUid = asStr(req.peerUid);
        const guildId = asStr(req.guildId);
        const msgId = asStr(req.msgId);
        let elementId = asStr(req.elementId);
        let fileName = asStr(req.fileName);
        let localPath = asStr(req.filePath);
        let fileUuid = asStr(req.fileUuid);
        let fileId = asStr(req.fileId);
        let md5HexStr = normalizeMd5Hex(req.md5HexStr) || normalizeMd5Hex(req.fileHash);
        let remoteUrl = normalizeQqImageUrl(asStr(req.imageUrl));

        if (localPath && (!isAllowedMessageMediaPath(localPath, ctx.dataDir) || (await existingRegularFileSize(localPath)) === null)) {
            localPath = "";
        }

        // 语音优先通过 getRecordInfo("mp3") 获取 SynthID 支持的 MP3（避免原始 silk/amr 无法检测）
        if (req.mediaKind === "voice") {
            if ((!fileUuid || !md5HexStr) && peerUid && msgId && chatType > 0) {
                try {
                    const rec = await ctx.nt.msg.getMessage({ chatType, peerUid, guildId }, msgId);
                    const pttSeg = (rec?.segments ?? []).find(s =>
                        ["record", "ptt", "voice"].includes((s.type || "").toLowerCase()),
                    );
                    if (pttSeg) {
                        if (!fileUuid) {
                            fileUuid = asStr(pttSeg.id || pttSeg.extra?.fileUuid);
                        }
                        if (!md5HexStr) {
                            md5HexStr = normalizeMd5Hex(
                                pttSeg.md5 || pttSeg.extra?.md5HexStr || pttSeg.extra?.fileMd5,
                            );
                        }
                        if (!fileName && pttSeg.name) {
                            fileName = pttSeg.name;
                        }
                        if (!elementId && pttSeg.extra?.elementId) {
                            elementId = pttSeg.extra.elementId;
                        }
                    }
                }
                catch {}
            }
            if (fileUuid) {
                try {
                    const mp3Info = await ctx.nt.file.getRecordInfo(fileUuid, "mp3");
                    const mp3Size = mp3Info?.path ? await existingRegularFileSize(mp3Info.path) : null;
                    if (mp3Info?.path && mp3Size !== null && mp3Size <= MAX_SYNTHID_FILE_BYTES) {
                        const buf = await fs.promises.readFile(mp3Info.path);
                        return {
                            data: buf,
                            fileName: fileName || path.basename(mp3Info.path) || "voice.mp3",
                            md5HexStr: md5HexStr || undefined,
                        };
                    }
                    if (mp3Info?.url && mp3Info.url.startsWith("http")) {
                        const buf = await this.downloadMediaBytes(mp3Info.url);
                        return {
                            data: buf,
                            fileName: fileName || "voice.mp3",
                            md5HexStr: md5HexStr || undefined,
                        };
                    }
                }
                catch {}
            }
        }

        const isDirectRemoteCover = Boolean(
            req.mediaKind === "image"
            && !localPath
            && !fileUuid
            && remoteUrl
            && /^https?:\/\//i.test(asStr(req.imageUrl)),
        );

        // 图片 / 视频：若没有本地原图/视频缓存，优先通过 richMedia 拉取原媒体（外部直链封面如 Ark 卡片跳过）
        if (
            !isDirectRemoteCover
            && !localPath
            && peerUid
            && msgId
            && chatType > 0
            && (req.mediaKind === "image" || req.mediaKind === "video")
        ) {
            try {
                const level = req.mediaKind === "video" ? 2 : 1;
                const downloaded = await ctx.nt.richMedia.downloadMessageMedia(
                    { chatType, peerUid, guildId },
                    msgId,
                    elementId || undefined,
                    level,
                    0,
                );
                if (downloaded && (await existingRegularFileSize(downloaded)) !== null) {
                    localPath = downloaded;
                }
            }
            catch {}
        }

        // 兜底查询完整消息补充路径、URL 或 md5HexStr
        if (!isDirectRemoteCover && ((!localPath && !remoteUrl) || !md5HexStr) && peerUid && msgId && chatType > 0) {
            try {
                const rec = await ctx.nt.msg.getMessage({ chatType, peerUid, guildId }, msgId);
                for (const seg of rec?.segments ?? []) {
                    const t = (seg.type || "").toLowerCase();
                    if (
                        (req.mediaKind === "image" && (t === "image" || t === "pic"))
                        || (req.mediaKind === "video" && t === "video")
                        || (req.mediaKind === "file" && t === "file")
                    ) {
                        if (elementId && seg.extra?.elementId && seg.extra.elementId !== elementId) {
                            continue;
                        }
                        if (!md5HexStr) {
                            md5HexStr = normalizeMd5Hex(
                                seg.md5 || seg.extra?.md5HexStr || seg.extra?.fileMd5,
                            );
                        }
                        if (!localPath && seg.file && (await existingRegularFileSize(seg.file)) !== null) {
                            localPath = seg.file;
                            if (!fileName && seg.name) {
                                fileName = seg.name;
                            }
                        }
                        const candidateUrl = normalizeQqImageUrl(asStr(seg.url));
                        if (!remoteUrl && candidateUrl) {
                            remoteUrl = candidateUrl;
                            if (!fileName && seg.name) {
                                fileName = seg.name;
                            }
                        }
                        if (!fileUuid && (seg.id || seg.extra?.fileUuid)) {
                            fileUuid = asStr(seg.id || seg.extra?.fileUuid);
                        }
                        if (localPath && md5HexStr) {
                            break;
                        }
                    }
                }
            }
            catch {}
        }

        // 群文件 / 私聊文件若未下载到本地，且 Packet 已解锁时自动获取直链拉取
        if (!localPath && !remoteUrl && req.mediaKind === "file" && !ctx.packet.packetLocked()) {
            const targetFileId = fileUuid || fileId;
            if (targetFileId && peerUid) {
                try {
                    if (chatType === 2) {
                        const groupId = normalizeNumericId(peerUid);
                        if (groupId) {
                            const url = await ctx.nt.file.getGroupFileUrl(
                                groupId,
                                targetFileId,
                                req.busId && req.busId > 0 ? req.busId : 102,
                            );
                            if (typeof url === "string" && url.startsWith("http")) {
                                remoteUrl = url;
                            }
                        }
                    }
                    else {
                        let uin = normalizeNumericId(peerUid);
                        const uid = normalizeUid(peerUid);
                        if (!uin && uid) {
                            uin = normalizeNumericId(ctx.nt.user.getCachedUin(uid))
                                || normalizeNumericId(await ctx.nt.user.resolveUin(uid).catch(() => ""));
                        }
                        if (uin) {
                            const url = await ctx.nt.file.getPrivateFileUrl(
                                uin,
                                targetFileId,
                                asStr(req.fileHash) || undefined,
                            );
                            if (typeof url === "string" && url.startsWith("http")) {
                                remoteUrl = url;
                            }
                        }
                    }
                }
                catch {}
            }
        }

        const localSize = localPath ? await existingRegularFileSize(localPath) : null;
        if (localPath && localSize !== null) {
            if (localSize > MAX_SYNTHID_FILE_BYTES) {
                throw new Error(`文件体积（${(localSize / 1024 / 1024).toFixed(1)} MB）超出 100 MB 检测上限`);
            }
            return {
                data: await fs.promises.readFile(localPath),
                fileName: fileName || path.basename(localPath),
                md5HexStr: md5HexStr || undefined,
            };
        }

        if (remoteUrl) {
            const data = await this.downloadMediaBytes(remoteUrl, {
                httpsOnly: isDirectRemoteCover,
            });
            return {
                data,
                fileName: fileName || `media.${req.mediaKind === "video" ? "mp4" : req.mediaKind === "voice" ? "mp3" : "jpg"}`,
                md5HexStr: md5HexStr || undefined,
            };
        }

        throw new Error(
            req.mediaKind === "file"
                ? "无法读取该文件（请先下载到本地，或在开发者选项解锁 Packet 后再试）"
                : "无法获取该媒体原文件，请先点击查看/播放加载后再试",
        );
    }

    private async detectFromMessage(req: SynthIdDetectMessageRequest): Promise<SynthIdDetectResult> {
        if (!this.env.config.get().synthId.enabled) {
            return { ok: false, error: "SynthID 检测功能已关闭" };
        }
        const forceRefresh = req?.forceRefresh === true;

        // 1. 优先用 QQ 媒体资源返回的 md5HexStr 查本地缓存，命中后免下载、免上传直接返回
        const resourceMd5 = normalizeMd5Hex(req?.md5HexStr) || normalizeMd5Hex(req?.fileHash);
        if (!forceRefresh && resourceMd5) {
            const cached = this.getCachedByMd5(resourceMd5);
            if (cached) {
                let previewDataUrl: string | undefined;
                if (cached.data.modality === "image") {
                    for (const candidatePath of [asStr(req?.filePath), asStr(req?.previewPath)]) {
                        if (!candidatePath || !isAllowedMessageMediaPath(candidatePath, this.env.ctx.dataDir)) {
                            continue;
                        }
                        try {
                            const size = await existingRegularFileSize(candidatePath);
                            if (size !== null && size > 0 && size <= MAX_IMAGE_PREVIEW_BYTES) {
                                const buf = await fs.promises.readFile(candidatePath);
                                const mime = sniffSynthIdMimeType(candidatePath, buf) || cached.data.mimeType;
                                previewDataUrl = buildImagePreviewDataUrl(buf, mime);
                                if (previewDataUrl) {
                                    break;
                                }
                            }
                        }
                        catch {}
                    }
                }
                return {
                    ok: true,
                    data: {
                        ...cached.data,
                        fileName: asStr(req?.fileName) || cached.data.fileName,
                        md5: cached.md5,
                        fromCache: true,
                        cachedAt: cached.cachedAt,
                        previewDataUrl,
                    },
                };
            }
        }

        if (!this.isConfigured()) {
            return {
                ok: false,
                notConfigured: true,
                error: "尚未配置 SynthID 账号凭证，请先在插件设置页完成配置",
            };
        }

        try {
            const { data, fileName, md5HexStr } = await this.resolveMessageMediaBuffer(req);
            const result = await this.runSerializedDetection(data, fileName, {
                forceRefresh,
                preferredMd5: md5HexStr || resourceMd5 || undefined,
            });
            if (result.modality === "image" && !result.previewDataUrl) {
                const thumbPath = asStr(req?.previewPath);
                if (thumbPath && isAllowedMessageMediaPath(thumbPath, this.env.ctx.dataDir)) {
                    try {
                        const size = await existingRegularFileSize(thumbPath);
                        if (size !== null && size > 0 && size <= MAX_IMAGE_PREVIEW_BYTES) {
                            const buf = await fs.promises.readFile(thumbPath);
                            const mime = sniffSynthIdMimeType(thumbPath, buf) || result.mimeType;
                            result.previewDataUrl = buildImagePreviewDataUrl(buf, mime);
                        }
                    }
                    catch {}
                }
            }
            return { ok: true, data: result };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            this.env.ctx.logger.warn(`SynthID detectFromMessage failed: ${message}`);
            return { ok: false, error: message };
        }
    }

    private async detectFromLocalFile(
        req?: SynthIdDetectLocalFileRequest,
    ): Promise<SynthIdDetectResult> {
        if (!this.env.config.get().synthId.enabled) {
            return { ok: false, error: "SynthID 检测功能已关闭" };
        }
        const forceRefresh = req?.forceRefresh === true;
        const rawToken = asStr(req?.filePath);
        let selectedPath = "";
        let activeToken = "";

        if (rawToken) {
            if (!rawToken.startsWith(LOCAL_FILE_TOKEN_PREFIX)) {
                return { ok: false, error: "无效的本地文件令牌，请通过文件选择器重新选择" };
            }
            const mapped = this.localFileTokens.get(rawToken) ?? "";
            if (!mapped || (await existingRegularFileSize(mapped)) === null) {
                return { ok: false, error: "本地文件令牌已失效或文件不存在，请重新选择文件" };
            }
            selectedPath = mapped;
            activeToken = rawToken;
        }

        if (!selectedPath) {
            if (!this.isConfigured() && this.resultCache.size === 0) {
                return {
                    ok: false,
                    notConfigured: true,
                    error: "尚未配置 SynthID 账号凭证，请先在插件设置页完成配置",
                };
            }
            try {
                const electronMod = await import("electron");
                const dialogRes = await electronMod.dialog.showOpenDialog({
                    title: "选择要进行 SynthID AI 水印检测的媒体文件",
                    properties: ["openFile"],
                    filters: [
                        {
                            name: "受支持的媒体文件（图片 / 音频 / 视频）",
                            extensions: [
                                "jpg", "jpeg", "png", "webp", "bmp", "avif", "heic", "heif", "tif", "tiff", "gif",
                                "mp3", "wav", "ogg", "flac", "aac", "m4a",
                                "mp4", "mov", "webm",
                            ],
                        },
                        { name: "所有文件", extensions: ["*"] },
                    ],
                });
                if (dialogRes.canceled || !dialogRes.filePaths[0]) {
                    return { ok: false, cancelled: true };
                }
                selectedPath = dialogRes.filePaths[0];
                activeToken = this.registerLocalFileToken(selectedPath);
            }
            catch (err) {
                return { ok: false, error: `打开文件选择框失败：${String(err)}` };
            }
        }

        try {
            const fileSize = await existingRegularFileSize(selectedPath);
            if (fileSize === null) {
                return { ok: false, error: "所选文件不存在或无法读取" };
            }
            if (fileSize > MAX_SYNTHID_FILE_BYTES) {
                return {
                    ok: false,
                    error: `文件体积（${(fileSize / 1024 / 1024).toFixed(1)} MB）超出 100 MB 检测上限`,
                };
            }
            const data = await fs.promises.readFile(selectedPath);
            const md5 = computeMd5Hex(data);
            if (!forceRefresh && !this.isConfigured() && !this.getCachedByMd5(md5)) {
                return {
                    ok: false,
                    notConfigured: true,
                    error: "尚未配置 SynthID 账号凭证，请先在插件设置页完成配置",
                };
            }
            if (forceRefresh && !this.isConfigured()) {
                return {
                    ok: false,
                    notConfigured: true,
                    error: "尚未配置 SynthID 账号凭证，请先在插件设置页完成配置",
                };
            }
            const result = await this.runSerializedDetection(
                data,
                path.basename(selectedPath),
                { forceRefresh },
            );
            return {
                ok: true,
                localFilePath: activeToken || this.registerLocalFileToken(selectedPath),
                data: result,
            };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            this.env.ctx.logger.warn(`SynthID detectFromLocalFile failed: ${message}`);
            return { ok: false, error: message };
        }
    }
}
