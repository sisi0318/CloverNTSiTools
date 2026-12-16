import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { hostMatches } from "../http";
import { SHARED_PROXY_PARTITION } from "../types";
import { asText, firstObject } from "../utils";
import { mapAwemeToCardData } from "./aweme-mapper";

const TIKTOK_ITEM_RE = /\/(?:video|photo)\/(\d{6,25})/i;
const TIKTOK_HOSTS = ["tiktok.com"] as const;

export class TikTokLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "tiktok";
    readonly meta: LinkPreviewProviderMeta = {
        id: "tiktok",
        name: "TikTok",
        description: "TikTok 视频与短链预览（国内环境建议配置通用代理）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && /^\d{6,25}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (id) {
            return JSON.stringify(["item", id]);
        }
        const shortUrl = typeof rawTarget.shortUrl === "string" && hostMatches(rawTarget.shortUrl, TIKTOK_HOSTS)
            ? rawTarget.shortUrl
            : "";
        return shortUrl ? JSON.stringify(["short", shortUrl]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const proxyAddress = this.providerCtx.getSharedProxyAddress();
        let id = typeof rawTarget.id === "string" && /^\d{6,25}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        let resolvedUrl = originalUrl;

        if (!id) {
            const shortUrl = typeof rawTarget.shortUrl === "string" ? rawTarget.shortUrl : originalUrl;
            const expanded = await this.providerCtx.http.resolveRedirect(shortUrl, {
                proxyPartition: SHARED_PROXY_PARTITION,
                proxyAddress,
                allowedHosts: TIKTOK_HOSTS,
                stopWhen: candidate => TIKTOK_ITEM_RE.test(candidate),
            });
            if (!expanded || !hostMatches(expanded, TIKTOK_HOSTS)) {
                return {
                    status: "error",
                    message: proxyAddress
                        ? "TikTok 短链展开失败"
                        : "TikTok 短链展开失败（国内环境请在设置页配置通用代理）",
                };
            }
            resolvedUrl = expanded;
            const match = expanded.match(TIKTOK_ITEM_RE);
            id = match?.[1] ?? "";
        }

        if (!id) {
            return { status: "skipped" };
        }

        const query = new URLSearchParams({
            iid: "7318518857994389254",
            device_id: "7318517321748022790",
            channel: "googleplay",
            app_name: "musical_ly",
            version_code: "300904",
            device_platform: "android",
            device_type: "SM-ASUS_Z01QD",
            os_version: "9",
            aweme_id: id,
        });
        const apiUrl = `https://api22-normal-c-alisg.tiktokv.com/aweme/v1/feed/?${query.toString()}`;

        let parsedRoot: Record<string, unknown> | null = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const res = await this.providerCtx.http.requestText(apiUrl, {
                proxyPartition: SHARED_PROXY_PARTITION,
                proxyAddress,
                retries: 0,
                allowedRedirectOrigins: ["https://api22-normal-c-alisg.tiktokv.com"],
            });
            if (!res.ok || !res.data) {
                return {
                    status: "error",
                    message: proxyAddress
                        ? "TikTok 预览获取失败，请检查代理连通性"
                        : "TikTok 预览获取失败（如直连受限，可在设置页配置通用代理）",
                };
            }
            if (res.data.toLowerCase().includes("ratelimit triggered")) {
                if (attempt === 2) {
                    return { status: "rate-limited", message: "TikTok 接口当前限流，请稍后再试" };
                }
                await new Promise(resolve => setTimeout(resolve, 900));
                continue;
            }
            try {
                const json = JSON.parse(res.data);
                if (json && typeof json === "object" && !Array.isArray(json)) {
                    parsedRoot = json as Record<string, unknown>;
                }
            }
            catch {
                return { status: "error", message: "TikTok 响应解析失败" };
            }
            break;
        }

        const aweme = firstObject(parsedRoot?.aweme_list);
        if (!aweme || asText(aweme.aweme_id) !== id) {
            return { status: "not-found", message: "该 TikTok 视频不存在或已删除" };
        }

        return {
            status: "ok",
            data: mapAwemeToCardData({
                providerId: "tiktok",
                providerLabel: "TikTok",
                canonicalUrl: resolvedUrl,
                aweme,
            }),
        };
    }
}
