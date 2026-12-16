import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { hostMatches } from "../http";
import {
    cleanText,
    extractHtmlImages,
    extractHtmlMeta,
    firstNonEmpty,
    normalizeMediaUrl,
    singleLineTitle,
    stripHtmlTags,
} from "../utils";

const COOLAPK_HOSTS = ["coolapk.com"] as const;

function extractBlockByClass(html: string, className: string): string {
    const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(
        `<([a-z0-9]+)\\b[^>]*\\bclass\\s*=\\s*["'][^"']*\\b${escaped}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/\\1>`,
        "i",
    );
    return html.match(re)?.[2] ?? "";
}

export class CoolapkLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "coolapk";
    readonly meta: LinkPreviewProviderMeta = {
        id: "coolapk",
        name: "酷安",
        description: "酷安动态与图文分享链接预览（分享链接需保留 shareKey 或 s 参数）",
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
        if (!key || !hostMatches(originalUrl, COOLAPK_HOSTS)) {
            return null;
        }
        return JSON.stringify(["feed", key]);
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const fetchUrl = typeof rawTarget.url === "string" && hostMatches(rawTarget.url, COOLAPK_HOSTS)
            ? rawTarget.url
            : originalUrl;

        const res = await this.providerCtx.http.requestText(fetchUrl, {
            headers: {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "zh-CN,zh;q=0.9",
            },
            allowedRedirectOrigins: next => hostMatches(next.href, COOLAPK_HOSTS),
            maxBytes: 3_000_000,
            truncateOnMaxBytes: true,
        });

        if (res.status === 404) {
            return { status: "not-found", message: "该酷安动态不存在或已删除" };
        }
        if (!res.ok || !res.data) {
            return { status: "error", message: "酷安页面读取失败" };
        }

        const html = res.data;
        const titleRaw = stripHtmlTags(extractBlockByClass(html, "message-title"));
        const contentHtml = extractBlockByClass(html, "feed-article-message")
            || extractBlockByClass(html, "feed-message");
        const contentText = contentHtml ? stripHtmlTags(contentHtml) : "";

        const ogTitle = extractHtmlMeta(html, "og:title");
        const ogDesc = extractHtmlMeta(html, "og:description") || extractHtmlMeta(html, "description");
        const title = cleanText(firstNonEmpty(titleRaw, ogTitle), 180);
        const description = cleanText(firstNonEmpty(contentText, ogDesc), 450);

        if (!title && !description) {
            let missingShareParam = false;
            try {
                const parsed = new URL(fetchUrl);
                missingShareParam = !parsed.searchParams.get("s") && !parsed.searchParams.get("shareKey");
            }
            catch {}
            return {
                status: "error",
                message: missingShareParam
                    ? "酷安分享链接缺少 shareKey 或 s 参数，无法读取详情"
                    : "未能从酷安页面提取动态内容",
            };
        }

        const imageGroupHtml = extractBlockByClass(html, "message-image-group") || contentHtml;
        const images = imageGroupHtml ? extractHtmlImages(imageGroupHtml) : [];
        const thumbnailUrl = images[0] || normalizeMediaUrl(extractHtmlMeta(html, "og:image"));
        const authorName = cleanText(
            stripHtmlTags(extractBlockByClass(html, "feed-user-name"))
                || stripHtmlTags(extractBlockByClass(html, "user-name")),
            60,
        );

        return {
            status: "ok",
            data: {
                providerId: "coolapk",
                providerLabel: "酷安",
                kind: "post",
                url: res.finalUrl || fetchUrl,
                title: singleLineTitle(title || description, 120) || "酷安动态",
                sourceText: "酷安",
                sourceIcon: images.length > 0 ? "image" : "article",
                description: description && description !== title ? description : undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: {
                    label: images.length > 1 ? `${images.length} 图` : images.length === 1 ? "图文" : "动态",
                    tone: "open",
                },
                byline: authorName || undefined,
            },
        };
    }
}
