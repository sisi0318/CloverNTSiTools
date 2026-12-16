import type {
    GenericLinkPreviewCardData,
    LinkPreviewActionResult,
    LinkPreviewFetchResult,
    LinkPreviewProviderId,
    LinkPreviewProviderMeta,
    LinkPreviewRequest,
} from "../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../link-preview";
import type { MainFeature, MainFeatureEnv } from "./types";

import { BRIDGE_RPC } from "../../shared";
import {
    createMainLinkPreviewProviders,
    LinkPreviewCache,
    LinkPreviewHttpClient,
    normalizeProxyAddress,
    SHARED_PROXY_PARTITION,
} from "../link-preview";

const DEFAULT_OK_TTL_MS = 15 * 60_000;
const DEFAULT_NOT_FOUND_TTL_MS = 30_000;

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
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

    init(env: MainFeatureEnv): void {
        this.env = env;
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
                normalizeProxyAddress(this.env.config.get().linkCards.proxyAddress) ?? "",
        };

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
            BRIDGE_RPC.SET_LINK_PREVIEW_PROXY,
            (address: string): Promise<LinkPreviewActionResult> => this.setSharedProxy(address),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        for (const provider of this.providers.values()) {
            try {
                provider.dispose?.();
            }
            catch {}
        }
        this.providers.clear();
        this.cache?.dispose();
        this.http?.dispose();
    }

    private isProviderEnabled(provider: MainLinkPreviewProvider): boolean {
        const cfg = this.env.config.get().linkCards;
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
        const provider = this.providers.get(req.providerId);
        if (!provider || !this.isProviderEnabled(provider)) {
            return { status: "skipped" };
        }

        const target = isRecord(req.target) ? req.target : {};
        const cacheKey = provider.resolveCacheKey(target, req.url);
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
