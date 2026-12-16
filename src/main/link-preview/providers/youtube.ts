import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { SHARED_PROXY_PARTITION } from "../types";
import { asText, cleanText, normalizeMediaUrl } from "../utils";

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export class YouTubeLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "youtube";
    readonly meta: LinkPreviewProviderMeta = {
        id: "youtube",
        name: "YouTube",
        description: "YouTube 视频、Shorts 与直播链接预览（官方免 Key oEmbed，建议配置通用代理）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && VIDEO_ID_RE.test(rawTarget.id)
            ? rawTarget.id
            : "";
        return id ? JSON.stringify(["video", id]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const id = typeof rawTarget.id === "string" && VIDEO_ID_RE.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (!id) {
            return { status: "skipped" };
        }
        const kind = rawTarget.kind === "shorts" || rawTarget.kind === "live"
            ? rawTarget.kind
            : "video";

        const canonicalUrl = kind === "shorts"
            ? `https://www.youtube.com/shorts/${id}`
            : `https://www.youtube.com/watch?v=${id}`;
        const watchUrl = `https://www.youtube.com/watch?v=${id}`;
        const proxyAddress = this.providerCtx.getSharedProxyAddress();

        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
            {
                proxyPartition: SHARED_PROXY_PARTITION,
                proxyAddress,
                allowedRedirectOrigins: ["https://www.youtube.com"],
            },
        );

        if (res.status === 404 || res.status === 400 || res.status === 401) {
            return { status: "not-found", message: "该 YouTube 视频不存在、已私密或禁止嵌入" };
        }
        if (!res.ok || !res.data) {
            return {
                status: "error",
                message: proxyAddress
                    ? "YouTube 预览获取失败，请检查代理连通性"
                    : "YouTube 预览获取失败（如直连受限，可在设置页配置通用代理）",
            };
        }

        const title = cleanText(asText(res.data.title), 180) || "YouTube 视频";
        const authorName = cleanText(asText(res.data.author_name), 100);
        const thumbnailUrl = normalizeMediaUrl(asText(res.data.thumbnail_url))
            || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

        return {
            status: "ok",
            data: {
                providerId: "youtube",
                providerLabel: "YouTube",
                kind,
                url: canonicalUrl,
                title,
                subtitle: authorName ? `频道 · ${authorName}` : undefined,
                sourceText: "YouTube",
                sourceIcon: "play",
                thumbnailUrl,
                badge: {
                    label: kind === "shorts" ? "Shorts" : kind === "live" ? "Live" : "Video",
                    tone: "closed",
                },
                byline: authorName || undefined,
            },
        };
    }
}
