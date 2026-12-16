import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { hostMatches } from "../http";
import {
    asArray,
    asInt,
    asNumber,
    asRecord,
    asText,
    cleanText,
    compactCount,
    firstNonEmpty,
    formatDuration,
    getPath,
    normalizeMediaUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

const PIPIX_HOSTS = ["pipix.com"] as const;
const RENDER_DATA_RE = /<script\b[^>]*\bid\s*=\s*["']RENDER_DATA["'][^>]*>([\s\S]*?)<\/script>/i;

function firstObjectUrl(value: unknown): string {
    for (const entry of asArray(value)) {
        const url = normalizeMediaUrl(asText(asRecord(entry).url));
        if (url) {
            return url;
        }
    }
    return "";
}

export class PipixiaLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "pipixia";
    readonly meta: LinkPreviewProviderMeta = {
        id: "pipixia",
        name: "皮皮虾",
        description: "皮皮虾视频、图文与短链预览（无需 Cookie）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>, originalUrl: string): string | null {
        const key = typeof rawTarget.key === "string" && rawTarget.key.length > 0 && rawTarget.key.length <= 128
            ? rawTarget.key
            : "";
        if (!key || !hostMatches(originalUrl, PIPIX_HOSTS)) {
            return null;
        }
        return JSON.stringify(["item", key]);
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        let fetchUrl = typeof rawTarget.url === "string" && hostMatches(rawTarget.url, PIPIX_HOSTS)
            ? rawTarget.url
            : originalUrl;

        if (fetchUrl.includes("/s/")) {
            const expanded = await this.providerCtx.http.resolveRedirect(fetchUrl, {
                allowedHosts: PIPIX_HOSTS,
            });
            if (!expanded || !hostMatches(expanded, PIPIX_HOSTS)) {
                return { status: "error", message: "皮皮虾短链展开失败" };
            }
            fetchUrl = expanded;
        }

        const res = await this.providerCtx.http.requestText(fetchUrl, {
            allowedRedirectOrigins: next => hostMatches(next.href, PIPIX_HOSTS),
            maxBytes: 3_000_000,
        });
        if (res.status === 404) {
            return { status: "not-found", message: "该皮皮虾内容不存在或已删除" };
        }
        if (!res.ok || !res.data) {
            return { status: "error", message: "皮皮虾页面读取失败" };
        }

        const scriptMatch = res.data.match(RENDER_DATA_RE);
        if (!scriptMatch?.[1]) {
            return { status: "error", message: "皮皮虾页面缺少渲染数据" };
        }

        let payload: Record<string, unknown>;
        try {
            payload = asRecord(JSON.parse(decodeURIComponent(scriptMatch[1].trim())));
        }
        catch {
            return { status: "error", message: "皮皮虾页面数据解码失败" };
        }

        const item = asRecord(getPath(payload, "ppxItemDetail", "item"));
        if (Object.keys(item).length === 0) {
            return { status: "not-found", message: "该皮皮虾帖子不存在或已删除" };
        }

        const itemType = asInt(item.item_type);
        const isVideo = itemType === 2;
        const content = cleanText(asText(item.content), 400);
        const author = asRecord(item.author);
        const authorName = cleanText(asText(author.name), 60);
        const stats = asRecord(item.stats);

        let thumbnailUrl = "";
        let durationText = "";
        if (isVideo) {
            const video = asRecord(getPath(item, "video", "video_download"));
            thumbnailUrl = firstObjectUrl(getPath(video, "cover_image", "download_list"))
                || firstObjectUrl(getPath(item, "cover", "download_list"));
            durationText = formatDuration(Math.ceil(asNumber(video.duration)));
        }
        else {
            thumbnailUrl = firstObjectUrl(getPath(item, "cover", "download_list"));
        }

        const metrics: LinkPreviewMetricItem[] = [];
        const likes = asInt(stats.like_count);
        const comments = asInt(stats.comment_count);
        if (likes > 0) {
            metrics.push({ icon: "like", value: compactCount(likes), label: "点赞" });
        }
        if (comments > 0) {
            metrics.push({ icon: "comments", value: compactCount(comments), label: "评论" });
        }

        return {
            status: "ok",
            data: {
                providerId: "pipixia",
                providerLabel: "皮皮虾",
                kind: isVideo ? "video" : "image",
                url: res.finalUrl || fetchUrl,
                title: singleLineTitle(content, 120) || "皮皮虾帖子",
                sourceText: "皮皮虾",
                sourceIcon: isVideo ? "video" : "image",
                description: content && content !== singleLineTitle(content, 120) ? content : undefined,
                thumbnailUrl: thumbnailUrl || undefined,
                badge: { label: isVideo ? (durationText || "视频") : "图文", tone: "warn" },
                byline: authorName || undefined,
                timestamp: toIsoFromUnix(asInt(item.create_time)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
