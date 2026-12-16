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
    stripHtmlTags,
    toIsoFromUnix,
} from "../utils";

function extractJsVar(html: string, name: string): string {
    const patterns = [
        new RegExp(`var\\s+${name}\\s*=\\s*["']([^"'\\r\\n]+)["']`),
        new RegExp(`\\b${name}\\s*:\\s*JsDecode\\(\\s*["']([^"'\\r\\n]+)["']\\s*\\)`),
        new RegExp(`\\b${name}\\s*=\\s*["']([^"'\\r\\n]+)["']`),
    ];
    for (const re of patterns) {
        const match = html.match(re);
        if (match?.[1]) {
            return cleanText(
                match[1]
                    .replace(/\\x26/gi, "&")
                    .replace(/\\x27/gi, "'")
                    .replace(/\\x22/gi, "\"")
                    .replace(/\\\//g, "/"),
                400,
            );
        }
    }
    return "";
}

function extractElementById(html: string, id: string): string {
    const re = new RegExp(`<[^>]+\\bid\\s*=\\s*["']${id}["'][^>]*>([\\s\\S]*?)<\\/(?:h1|div|span|a)>`, "i");
    const match = html.match(re);
    return match?.[1] ? stripHtmlTags(match[1]) : "";
}

function extractCreateTimeIso(html: string): string | undefined {
    const ctRaw = extractJsVar(html, "ct");
    if (/^\d{9,11}$/.test(ctRaw)) {
        return toIsoFromUnix(Number(ctRaw));
    }
    const createTimeMatch = html.match(/\bcreate_time\s*:\s*["'](\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?)["']/);
    if (createTimeMatch?.[1]) {
        const normalized = createTimeMatch[1].replace(" ", "T");
        const withSeconds = normalized.length === 16 ? `${normalized}:00` : normalized;
        const parsed = Date.parse(`${withSeconds}+08:00`);
        if (Number.isFinite(parsed)) {
            return new Date(parsed).toISOString();
        }
    }
    return undefined;
}

export class WeixinLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "weixin";
    readonly meta: LinkPreviewProviderMeta = {
        id: "weixin",
        name: "微信公众号",
        description: "微信公众号文章标题、公众号名、封面与摘要预览",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>, originalUrl: string): string | null {
        const key = typeof rawTarget.key === "string" && rawTarget.key.length > 0 && rawTarget.key.length <= 240
            ? rawTarget.key
            : "";
        if (!key || !hostMatches(originalUrl, ["mp.weixin.qq.com"])) {
            return null;
        }
        return JSON.stringify(["article", key]);
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        if (!hostMatches(originalUrl, ["mp.weixin.qq.com"])) {
            return { status: "skipped" };
        }
        const fetchUrl = typeof rawTarget.url === "string" && hostMatches(rawTarget.url, ["mp.weixin.qq.com"])
            ? rawTarget.url
            : originalUrl;

        const res = await this.providerCtx.http.requestText(fetchUrl, {
            headers: {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "zh-CN,zh;q=0.9",
            },
            allowedRedirectOrigins: next => hostMatches(next.href, ["mp.weixin.qq.com"]),
            maxBytes: 2_000_000,
            truncateOnMaxBytes: true,
        });

        if (res.status === 404) {
            return { status: "not-found", message: "该公众号文章不存在或已删除" };
        }
        if (!res.ok || !res.data) {
            return { status: "error", message: "微信公众号文章读取失败" };
        }

        const html = res.data;
        const title = firstNonEmpty(
            extractHtmlMeta(html, "og:title"),
            extractJsVar(html, "msg_title"),
            extractElementById(html, "activity-name"),
        );
        if (!title) {
            if (/该内容已被发布者删除|此内容因违规无法查看|已被删除/.test(html)) {
                return { status: "not-found", message: "该公众号文章已删除或无法查看" };
            }
            return { status: "error", message: "未能解析公众号文章标题" };
        }

        const nickname = firstNonEmpty(
            extractJsVar(html, "nickname"),
            extractElementById(html, "js_name"),
            extractHtmlMeta(html, "author"),
        );
        const description = firstNonEmpty(
            extractHtmlMeta(html, "og:description"),
            extractHtmlMeta(html, "description"),
            extractJsVar(html, "msg_desc"),
        );
        const rawCover = firstNonEmpty(
            extractHtmlMeta(html, "og:image"),
            extractJsVar(html, "msg_cdn_url"),
            extractHtmlImages(html)[0],
        );
        const timestamp = extractCreateTimeIso(html);

        return {
            status: "ok",
            data: {
                providerId: "weixin",
                providerLabel: "微信公众号",
                kind: "article",
                url: res.finalUrl || fetchUrl,
                title,
                sourceText: "微信公众号",
                sourceIcon: "article",
                description: description || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: normalizeMediaUrl(rawCover) || undefined,
                byline: nickname || undefined,
                timestamp,
            },
        };
    }
}
