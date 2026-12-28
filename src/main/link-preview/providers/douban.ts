import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { SHARED_PROXY_PARTITION } from "../types";
import {
    asArray,
    asInt,
    asNumber,
    asRecord,
    asText,
    cleanText,
    compactCount,
    normalizeMediaUrl,
    singleLineTitle,
} from "../utils";

const ID_RE = /^\d{4,12}$/;
const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

type DoubanKind = "movie" | "book" | "music" | "game";

const KIND_META: Record<DoubanKind, { label: string; host: string; refererPrefix: string; icon: "video" | "article" | "music" | "globe" }> = {
    movie: { label: "电影/剧集", host: "movie.douban.com", refererPrefix: "https://m.douban.com/movie/subject/", icon: "video" },
    book: { label: "读书", host: "book.douban.com", refererPrefix: "https://m.douban.com/book/subject/", icon: "article" },
    music: { label: "音乐", host: "music.douban.com", refererPrefix: "https://m.douban.com/music/subject/", icon: "music" },
    game: { label: "游戏", host: "www.douban.com", refererPrefix: "https://m.douban.com/game/", icon: "globe" },
};

export class DoubanLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "douban";
    readonly meta: LinkPreviewProviderMeta = {
        id: "douban",
        name: "豆瓣",
        description: "豆瓣电影、剧集、读书、音乐与游戏条目预览（评分、人数与简介）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const kind = this.normalizeKind(rawTarget.kind);
        const id = typeof rawTarget.id === "string" && ID_RE.test(rawTarget.id) ? rawTarget.id : "";
        return kind && id ? JSON.stringify([kind, id]) : null;
    }

    private normalizeKind(raw: unknown): DoubanKind | null {
        if (raw === "movie" || raw === "book" || raw === "music" || raw === "game") {
            return raw;
        }
        return null;
    }

    private async fetchRexxar(
        apiType: "movie" | "tv" | "book" | "music" | "game",
        id: string,
        referer: string,
    ): Promise<{ status: number; data: Record<string, unknown> | null }> {
        const proxyAddress = this.providerCtx.getSharedProxyAddress();
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://m.douban.com/rexxar/api/v2/${apiType}/${id}`,
            {
                headers: {
                    "User-Agent": MOBILE_UA,
                    "Referer": referer,
                    "Accept": "application/json",
                },
                proxyPartition: proxyAddress ? SHARED_PROXY_PARTITION : undefined,
                proxyAddress: proxyAddress || undefined,
                allowedRedirectOrigins: ["https://m.douban.com"],
            },
        );
        return { status: res.status, data: res.ok && res.data ? res.data : null };
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const kind = this.normalizeKind(rawTarget.kind);
        const id = typeof rawTarget.id === "string" && ID_RE.test(rawTarget.id) ? rawTarget.id : "";
        if (!kind || !id) {
            return { status: "skipped" };
        }

        const meta = KIND_META[kind];
        const referer = `${meta.refererPrefix}${id}/`;
        const canonicalUrl = kind === "game"
            ? `https://www.douban.com/game/${id}/`
            : `https://${meta.host}/subject/${id}/`;

        let res = await this.fetchRexxar(kind, id, referer);
        let resolvedType: string = kind;
        // 豆瓣电视剧链接同样使用 movie.douban.com/subject/<id>，404 时回退 tv 端点
        if (!res.data && kind === "movie" && (res.status === 404 || res.status === 400)) {
            res = await this.fetchRexxar("tv", id, referer);
            if (res.data) {
                resolvedType = "tv";
            }
        }

        if (res.status === 404) {
            return { status: "not-found", message: "该豆瓣条目不存在或暂不可访问" };
        }
        if (res.status === 403 || res.status === 429) {
            return { status: "rate-limited", message: "豆瓣接口当前限流，普通链接仍可直接打开" };
        }
        if (!res.data) {
            return { status: "error", message: "豆瓣预览获取失败" };
        }

        const d = res.data;
        const title = singleLineTitle(asText(d.title), 120) || `豆瓣 #${id}`;
        const origTitle = singleLineTitle(asText(d.original_title), 100);
        const year = asText(d.year);
        const rating = asRecord(d.rating);
        const score = asNumber(rating.value, 0);
        const count = asInt(rating.count, 0);
        const genres = asArray(d.genres).map(g => asText(g)).filter(Boolean);
        const cardSub = cleanText(asText(d.card_subtitle), 120);
        const intro = cleanText(asText(d.intro), 260);

        const picObj = asRecord(d.pic);
        const coverObj = asRecord(d.cover);
        const thumbnailUrl = normalizeMediaUrl(
            asText(picObj.normal)
            || asText(picObj.large)
            || asText(d.cover_url)
            || asText(coverObj.url),
        );

        let byline = "";
        if (kind === "movie") {
            const dirs = asArray(d.directors).slice(0, 2).map(p => asText(asRecord(p).name)).filter(Boolean);
            const actors = asArray(d.actors).slice(0, 2).map(p => asText(asRecord(p).name)).filter(Boolean);
            byline = [...dirs, ...actors].slice(0, 3).join(" / ");
        }
        else if (kind === "book") {
            const authors = asArray(d.author).slice(0, 2).map(a => asText(a)).filter(Boolean);
            const press = asArray(d.press).slice(0, 1).map(p => asText(p)).filter(Boolean);
            byline = [...authors, ...press].join(" · ");
        }
        else if (kind === "music") {
            const singers = asArray(d.singer).slice(0, 2).map(s => asText(s)).filter(Boolean);
            byline = singers.join(" / ");
        }
        else {
            const devs = asArray(d.developers).slice(0, 2).map(x => asText(x)).filter(Boolean);
            byline = devs.join(" / ");
        }

        const typeLabel = resolvedType === "tv"
            ? "剧集"
            : kind === "movie"
                ? "电影"
                : meta.label;
        const subtitle = origTitle && origTitle !== title
            ? (year ? `${origTitle} (${year})` : origTitle)
            : (cardSub || (year ? `${year} 年` : undefined));

        const metrics: LinkPreviewMetricItem[] = [];
        if (score > 0) {
            metrics.push({
                icon: "star",
                label: "豆瓣评分",
                value: score.toFixed(1),
                tone: score >= 8 ? "add" : "default",
            });
        }
        if (count > 0) {
            metrics.push({
                icon: "comments",
                label: "评价人数",
                value: `${compactCount(count)}人`,
            });
        }

        return {
            status: "ok",
            data: {
                providerId: "douban",
                providerLabel: "豆瓣",
                kind: kind === "music" ? "music" : resolvedType,
                url: canonicalUrl,
                title,
                subtitle: subtitle || undefined,
                sourceText: `豆瓣${typeLabel}`,
                sourceIcon: meta.icon,
                description: intro || cardSub || undefined,
                thumbnailUrl: thumbnailUrl || undefined,
                badge: {
                    label: score > 0 ? `★ ${score.toFixed(1)}` : typeLabel,
                    tone: score >= 8 ? "open" : "accent",
                },
                byline: byline || undefined,
                footerTags: genres.length > 0 ? genres.slice(0, 3) : undefined,
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
