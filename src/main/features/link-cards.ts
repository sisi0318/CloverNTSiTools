import type {
    GenericLinkPreviewCardData,
    LinkPreviewActionResult,
    LinkPreviewFetchResult,
    LinkPreviewImageRequest,
    LinkPreviewImageResult,
    LinkPreviewProviderId,
    LinkPreviewProviderMeta,
    LinkPreviewRequest,
} from "../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../link-preview";
import type { MainFeature, MainFeatureEnv } from "./types";

import { BRIDGE_RPC } from "../../shared";
import {
    createMainLinkPreviewProviders,
    hostMatches,
    LinkPreviewCache,
    LinkPreviewHttpClient,
    normalizeProxyAddress,
    SHARED_PROXY_PARTITION,
} from "../link-preview";
import { assertPublicDnsHost, parseSafeExternalUrl } from "../utils/net-safety";

const DEFAULT_OK_TTL_MS = 15 * 60_000;
const DEFAULT_NOT_FOUND_TTL_MS = 30_000;
const IMAGE_CACHE_TTL_MS = 20 * 60_000;
const MAX_IMAGE_CACHE_ENTRIES = 96;
const MAX_IMAGE_CACHE_BYTES = 8 * 1024 * 1024;
const MAX_SINGLE_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_SWEEP_INTERVAL_MS = 5 * 60_000;

const OVERSEAS_IMAGE_HOSTS = [
    "twimg.com",
    "ytimg.com",
    "ggpht.com",
    "tiktokcdn.com",
    "tiktokcdn-us.com",
    "tiktokcdn-eu.com",
    "githubusercontent.com",
    "steamstatic.com",
    "bgm.tv",
] as const;

interface CachedImageEntry {
    dataUrl: string;
    bytes: number;
    expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
    return parseSafeExternalUrl(rawUrl, { httpsOnly: true }) !== null;
}

function detectImageMime(buf: Buffer, headerContentType: string | null): string | null {
    if (buf.byteLength < 12) {
        return null;
    }
    if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
        return "image/jpeg";
    }
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
        return "image/png";
    }
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
        return "image/gif";
    }
    if (
        buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
        && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
    ) {
        return "image/webp";
    }
    if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
        const brand = buf.subarray(8, 12).toString("ascii");
        if (brand === "avif" || brand === "avis" || brand === "mif1") {
            return "image/avif";
        }
    }
    const ct = (headerContentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (ct.startsWith("image/") && ct !== "image/svg+xml") {
        return ct;
    }
    return null;
}

function resolveImageReferer(rawUrl: string): string | undefined {
    if (hostMatches(rawUrl, ["hdslb.com"])) {
        return "https://www.bilibili.com/";
    }
    if (hostMatches(rawUrl, ["baidu.com", "bdstatic.com"])) {
        return "https://tieba.baidu.com/";
    }
    if (hostMatches(rawUrl, ["coolapk.com"])) {
        return "https://www.coolapk.com/";
    }
    if (hostMatches(rawUrl, ["xhscdn.com"])) {
        return "https://www.xiaohongshu.com/";
    }
    if (hostMatches(rawUrl, ["gtimg.cn", "y.qq.com"])) {
        return "https://y.qq.com/";
    }
    if (hostMatches(rawUrl, ["music.126.net"])) {
        return "https://music.163.com/";
    }
    if (hostMatches(rawUrl, ["doubanio.com"])) {
        return "https://m.douban.com/";
    }
    return undefined;
}

/**
 * 多平台链接预览主进程编排器：
 * - 统一管理 Provider 注册表、共享 HTTP/代理客户端与 LRU+磁盘缓存
 * - 对渲染进程暴露统一的 `previewLink` / `listLinkPreviewProviders` / `setLinkPreviewProxy` RPC
 */
export class LinkCardsFeature implements MainFeature {
    readonly id = "link-cards";

    private env!: MainFeatureEnv;
    private http!: LinkPreviewHttpClient;
    private cache!: LinkPreviewCache;
    private readonly providers = new Map<LinkPreviewProviderId, MainLinkPreviewProvider>();
    private readonly imageCache = new Map<string, CachedImageEntry>();
    private readonly imageInFlight = new Map<string, Promise<LinkPreviewImageResult>>();
    private imageCacheBytes = 0;
    private imageSweepTimer: ReturnType<typeof setInterval> | null = null;
    private disposed = false;

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;

        this.http = new LinkPreviewHttpClient(ctx);
        for (const provider of createMainLinkPreviewProviders()) {
            this.providers.set(provider.id, provider);
        }
        this.cache = new LinkPreviewCache(ctx, this.providers);

        const providerCtx: MainLinkPreviewProviderContext = {
            env,
            http: this.http,
            invalidateProviderCache: providerId => this.cache.invalidateProvider(providerId),
            getProviderGeneration: providerId => this.cache.getGeneration(providerId),
            getSharedProxyAddress: () =>
                normalizeProxyAddress(this.env.config.peek().linkCards.proxyAddress) ?? "",
        };

        this.imageSweepTimer = setInterval(() => this.pruneExpiredImages(Date.now()), IMAGE_SWEEP_INTERVAL_MS);
        this.imageSweepTimer.unref?.();

        for (const provider of this.providers.values()) {
            provider.init?.(providerCtx);
        }
        this.cache.hydrate();

        ctx.bridge.handle(
            BRIDGE_RPC.LIST_LINK_PREVIEW_PROVIDERS,
            (): LinkPreviewProviderMeta[] =>
                [...this.providers.values()].map(provider => provider.meta),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.PREVIEW_LINK,
            (req: LinkPreviewRequest): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> =>
                this.handlePreviewLink(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.FETCH_LINK_PREVIEW_IMAGE,
            (req: LinkPreviewImageRequest): Promise<LinkPreviewImageResult> =>
                this.handleFetchPreviewImage(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_LINK_PREVIEW_PROXY,
            (address: string): Promise<LinkPreviewActionResult> => this.setSharedProxy(address),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        if (this.imageSweepTimer) {
            clearInterval(this.imageSweepTimer);
            this.imageSweepTimer = null;
        }
        for (const provider of this.providers.values()) {
            try {
                provider.dispose?.();
            }
            catch {}
        }
        this.providers.clear();
        this.imageCache.clear();
        this.imageInFlight.clear();
        this.imageCacheBytes = 0;
        this.cache?.dispose();
        this.http?.dispose();
    }

    private pruneExpiredImages(now: number): void {
        for (const [k, entry] of [...this.imageCache.entries()]) {
            if (entry.expiresAt <= now) {
                this.imageCache.delete(k);
                this.imageCacheBytes = Math.max(0, this.imageCacheBytes - entry.bytes);
            }
        }
    }

    private getCachedImage(url: string, now: number): string | null {
        const entry = this.imageCache.get(url);
        if (!entry) {
            return null;
        }
        if (entry.expiresAt <= now) {
            this.imageCache.delete(url);
            this.imageCacheBytes = Math.max(0, this.imageCacheBytes - entry.bytes);
            return null;
        }
        // Touch LRU order
        this.imageCache.delete(url);
        this.imageCache.set(url, entry);
        return entry.dataUrl;
    }

    private setCachedImage(url: string, dataUrl: string, bytes: number, now: number): void {
        if (this.disposed) {
            return;
        }
        this.pruneExpiredImages(now);
        const existing = this.imageCache.get(url);
        if (existing) {
            this.imageCache.delete(url);
            this.imageCacheBytes = Math.max(0, this.imageCacheBytes - existing.bytes);
        }
        this.imageCache.set(url, {
            dataUrl,
            bytes,
            expiresAt: now + IMAGE_CACHE_TTL_MS,
        });
        this.imageCacheBytes += bytes;

        while (
            this.imageCache.size > MAX_IMAGE_CACHE_ENTRIES
            || this.imageCacheBytes > MAX_IMAGE_CACHE_BYTES
        ) {
            const oldestKey = this.imageCache.keys().next().value;
            if (!oldestKey) {
                break;
            }
            const oldest = this.imageCache.get(oldestKey);
            this.imageCache.delete(oldestKey);
            if (oldest) {
                this.imageCacheBytes = Math.max(0, this.imageCacheBytes - oldest.bytes);
            }
        }
    }

    private async handleFetchPreviewImage(
        req: LinkPreviewImageRequest,
    ): Promise<LinkPreviewImageResult> {
        if (!isRecord(req) || typeof req.url !== "string") {
            return { ok: false };
        }
        const url = req.url.trim();
        const parsedInitial = parseSafeExternalUrl(url, { httpsOnly: true });
        if (!parsedInitial) {
            return { ok: false };
        }

        const now = Date.now();
        const cached = this.getCachedImage(url, now);
        if (cached) {
            return { ok: true, dataUrl: cached };
        }

        const existingTask = this.imageInFlight.get(url);
        if (existingTask) {
            return existingTask;
        }

        let task!: Promise<LinkPreviewImageResult>;
        task = (async (): Promise<LinkPreviewImageResult> => {
            try {
                const provider = typeof req.providerId === "string"
                    ? this.providers.get(req.providerId)
                    : undefined;
                const providerProxy = provider?.getProxyConfig?.() ?? null;
                const useProxy = Boolean(
                    providerProxy
                    || provider?.meta.supportsProxy
                    || hostMatches(url, OVERSEAS_IMAGE_HOSTS),
                );
                const sharedProxy = useProxy && !providerProxy
                    ? (normalizeProxyAddress(this.env.config.peek().linkCards.proxyAddress) ?? "")
                    : "";
                const proxyAddress = providerProxy?.proxyAddress || sharedProxy;
                const proxyPartition = providerProxy?.proxyPartition
                    || (sharedProxy ? SHARED_PROXY_PARTITION : undefined);

                if (!proxyAddress) {
                    await assertPublicDnsHost(parsedInitial.hostname);
                }

                const referer = resolveImageReferer(url);
                const headers: Record<string, string> = {
                    "Accept": "image/webp,image/apng,image/jpeg,image/png,image/*;q=0.8",
                    ...(referer ? { Referer: referer } : {}),
                };

                const res = await this.http.requestBuffer(url, {
                    headers,
                    proxyPartition: proxyAddress ? proxyPartition : undefined,
                    proxyAddress: proxyAddress || undefined,
                    timeoutMs: 10_000,
                    retries: 1,
                    maxRedirects: 3,
                    allowedRedirectOrigins: async next => {
                        const safeNext = parseSafeExternalUrl(next.href, { httpsOnly: true });
                        if (!safeNext) {
                            return false;
                        }
                        if (!proxyAddress) {
                            try {
                                await assertPublicDnsHost(safeNext.hostname);
                            }
                            catch {
                                return false;
                            }
                        }
                        return true;
                    },
                    maxBytes: MAX_SINGLE_IMAGE_BYTES,
                });

                if (!res.ok || !res.data || res.data.byteLength === 0) {
                    return { ok: false };
                }

                const mime = detectImageMime(res.data, res.headers?.get("content-type") ?? null);
                if (!mime) {
                    return { ok: false };
                }

                const dataUrl = `data:${mime};base64,${res.data.toString("base64")}`;
                // 按实际 base64 字符串长度计入内存配额（而非原始二进制字节数）
                this.setCachedImage(url, dataUrl, dataUrl.length, Date.now());
                return { ok: true, dataUrl };
            }
            catch {
                return { ok: false };
            }
            finally {
                if (this.imageInFlight.get(url) === task) {
                    this.imageInFlight.delete(url);
                }
            }
        })();

        this.imageInFlight.set(url, task);
        return task;
    }

    private isProviderEnabled(provider: MainLinkPreviewProvider): boolean {
        const cfg = this.env.config.peek().linkCards;
        if (!cfg.enabled) {
            return false;
        }
        const override = cfg.providers[provider.id];
        return typeof override === "boolean" ? override : provider.meta.defaultEnabled;
    }

    private async setSharedProxy(rawAddress: string): Promise<LinkPreviewActionResult> {
        const normalized = normalizeProxyAddress(rawAddress);
        if (normalized === null) {
            return {
                ok: false,
                message: "代理地址格式无效，请填写主机名或 IP 加端口，例如 127.0.0.1:7890",
            };
        }
        const current = normalizeProxyAddress(this.env.config.get().linkCards.proxyAddress) ?? "";
        if (normalized === current) {
            return {
                ok: true,
                message: normalized ? "通用代理未变更" : "已使用默认网络",
            };
        }
        try {
            await this.http.configureProxySession(SHARED_PROXY_PARTITION, normalized);
            this.env.config.patch({ linkCards: { proxyAddress: normalized } });
            for (const provider of this.providers.values()) {
                if (provider.meta.supportsProxy) {
                    this.cache.invalidateProvider(provider.id);
                }
            }
            return {
                ok: true,
                message: normalized
                    ? "链接预览通用代理已保存（海外平台自动生效）"
                    : "已清除通用代理，恢复默认网络",
            };
        }
        catch {
            return { ok: false, message: "代理设置失败，原配置保持不变" };
        }
    }

    private async handlePreviewLink(
        req: LinkPreviewRequest,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        if (!isRecord(req) || typeof req.providerId !== "string" || typeof req.url !== "string") {
            return { status: "skipped" };
        }
        const trimmedUrl = req.url.trim();
        try {
            const parsed = new URL(trimmedUrl);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                return { status: "skipped" };
            }
        }
        catch {
            return { status: "skipped" };
        }
        const provider = this.providers.get(req.providerId);
        if (!provider || !this.isProviderEnabled(provider)) {
            return { status: "skipped" };
        }

        const target = isRecord(req.target) ? req.target : {};
        const cacheKey = provider.resolveCacheKey(target, trimmedUrl);
        if (!cacheKey) {
            return { status: "skipped" };
        }

        const forceRefresh = req.forceRefresh === true;
        const now = Date.now();
        if (!forceRefresh) {
            const cached = this.cache.get(provider.id, cacheKey, now);
            if (cached) {
                return cached;
            }
        }

        const rateLimitedUntil = provider.getRateLimitResetAt?.() ?? null;
        if (rateLimitedUntil && rateLimitedUntil > now) {
            return {
                status: "rate-limited",
                resetAt: rateLimitedUntil,
            };
        }

        return this.cache.runDedup(provider.id, cacheKey, async () => {
            let expectedGeneration = this.cache.getGeneration(provider.id);
            const result = await provider.fetchPreview(target, req.url, {
                forceRefresh,
                generation: expectedGeneration,
                getCurrentGeneration: () => this.cache.getGeneration(provider.id),
                syncGeneration: () => {
                    expectedGeneration = this.cache.getGeneration(provider.id);
                    return expectedGeneration;
                },
            });

            if (
                (result.status === "ok" || result.status === "not-found")
                && expectedGeneration === this.cache.getGeneration(provider.id)
            ) {
                const ttlMs = provider.getCacheTtlMs
                    ? provider.getCacheTtlMs(result, target)
                    : result.status === "not-found"
                        ? DEFAULT_NOT_FOUND_TTL_MS
                        : DEFAULT_OK_TTL_MS;
                this.cache.set(provider.id, cacheKey, result, ttlMs, Date.now());
            }
            return result;
        });
    }
}
