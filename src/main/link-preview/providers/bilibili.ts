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
    asRecord,
    asText,
    cleanText,
    compactCount,
    firstNonEmpty,
    formatDuration,
    normalizeMediaUrl,
    toIsoFromUnix,
} from "../utils";

const BVID_RE = /\/video\/(BV[0-9A-Za-z]+)/i;
const AID_RE = /\/video\/av([0-9]+)/i;
const ALLOWED_HOSTS = ["bilibili.com", "b23.tv", "bili2233.cn"] as const;

interface BilibiliTarget {
    bvid?: string;
    aid?: string;
    page?: number;
    shortUrl?: string;
}

function parseTarget(raw: Record<string, unknown>): BilibiliTarget | null {
    const bvid = typeof raw.bvid === "string" && /^BV[0-9A-Za-z]{6,20}$/i.test(raw.bvid)
        ? raw.bvid
        : undefined;
    const aid = typeof raw.aid === "string" && /^\d{1,16}$/.test(raw.aid)
        ? raw.aid
        : undefined;
    const page = typeof raw.page === "number" && Number.isSafeInteger(raw.page) && raw.page > 0
        ? raw.page
        : undefined;
    const shortUrl = typeof raw.shortUrl === "string" && hostMatches(raw.shortUrl, ["b23.tv", "bili2233.cn"])
        ? raw.shortUrl
        : undefined;
    if (!bvid && !aid && !shortUrl) {
        return null;
    }
    return { bvid, aid, page, shortUrl };
}

function extractIdFromUrl(rawUrl: string): { bvid?: string; aid?: string; page?: number } {
    try {
        const parsed = new URL(rawUrl);
        const pageNum = Number.parseInt(parsed.searchParams.get("p") ?? "", 10);
        const page = Number.isSafeInteger(pageNum) && pageNum > 0 ? pageNum : undefined;
        const bvMatch = parsed.pathname.match(BVID_RE);
        if (bvMatch?.[1]) {
            return { bvid: bvMatch[1], page };
        }
        const avMatch = parsed.pathname.match(AID_RE);
        if (avMatch?.[1]) {
            return { aid: avMatch[1], page };
        }
    }
    catch {}
    return {};
}

export class BilibiliLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "bilibili";
    readonly meta: LinkPreviewProviderMeta = {
        id: "bilibili",
        name: "Bilibili",
        description: "B 站视频与 b23.tv 短链预览（封面、UP 主、时长与播放互动数据）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const target = parseTarget(rawTarget);
        if (!target) {
            return null;
        }
        if (target.bvid) {
            return JSON.stringify(["bv", target.bvid, target.page ?? 1]);
        }
        if (target.aid) {
            return JSON.stringify(["av", target.aid, target.page ?? 1]);
        }
        return JSON.stringify(["short", target.shortUrl]);
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const target = parseTarget(rawTarget);
        if (!target) {
            return { status: "skipped" };
        }

        let bvid = target.bvid;
        let aid = target.aid;
        let page = target.page ?? 1;
        let resolvedUrl = originalUrl;

        if (!bvid && !aid && target.shortUrl) {
            const expanded = await this.providerCtx.http.resolveRedirect(target.shortUrl, {
                allowedHosts: ALLOWED_HOSTS,
                stopWhen: candidate => BVID_RE.test(candidate) || AID_RE.test(candidate),
            });
            if (!expanded || !hostMatches(expanded, ["bilibili.com"])) {
                return { status: "error", message: "Bilibili 短链展开失败或非视频链接" };
            }
            resolvedUrl = expanded;
            const extracted = extractIdFromUrl(expanded);
            bvid = extracted.bvid;
            aid = extracted.aid;
            if (extracted.page) {
                page = extracted.page;
            }
        }

        if (!bvid && !aid) {
            return { status: "skipped" };
        }

        const params = new URLSearchParams();
        if (bvid) {
            params.set("bvid", bvid);
        }
        else if (aid) {
            params.set("aid", aid);
        }

        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://api.bilibili.com/x/web-interface/view?${params.toString()}`,
            {
                headers: {
                    Referer: "https://www.bilibili.com/",
                    Accept: "application/json, text/plain, */*",
                },
                allowedRedirectOrigins: ["https://api.bilibili.com"],
            },
        );
        if (!res.ok || !res.data) {
            return { status: "error", message: "Bilibili 视频信息获取失败" };
        }

        const code = Number(res.data.code);
        if (code === -404 || code === 62002 || code === 62004) {
            return { status: "not-found", message: "该 Bilibili 视频不存在或已下架" };
        }
        if (code !== 0) {
            const msg = asText(res.data.message);
            return { status: "error", message: msg ? `Bilibili 接口提示：${msg}` : "Bilibili 视频信息获取失败" };
        }

        const data = asRecord(res.data.data);
        const canonicalBvid = asText(data.bvid, bvid ?? "");
        const canonicalUrl = canonicalBvid
            ? `https://www.bilibili.com/video/${canonicalBvid}${page > 1 ? `?p=${page}` : ""}`
            : resolvedUrl;

        const pages = asArray(data.pages);
        const pageObj = pages.length > 0
            ? asRecord(pages[Math.min(page - 1, pages.length - 1)])
            : {};
        const durationSec = asInt(pageObj.duration) || asInt(data.duration);
        const durationText = formatDuration(durationSec);
        const partTitle = pages.length > 1 ? cleanText(asText(pageObj.part), 80) : "";

        const owner = asRecord(data.owner);
        const stat = asRecord(data.stat);
        const tname = cleanText(firstNonEmpty(asText(data.tname), asText(data.tname_v2)), 32);
        const rawDesc = cleanText(asText(data.desc), 400);
        const description = rawDesc === "-" ? "" : rawDesc;

        const metrics: LinkPreviewMetricItem[] = [];
        const views = asInt(stat.view);
        const likes = asInt(stat.like);
        const replies = asInt(stat.reply);
        if (views > 0) {
            metrics.push({ icon: "eye", value: compactCount(views), label: "播放" });
        }
        if (likes > 0) {
            metrics.push({ icon: "like", value: compactCount(likes), label: "点赞" });
        }
        if (replies > 0) {
            metrics.push({ icon: "comments", value: compactCount(replies), label: "评论" });
        }

        const badgeLabel = pages.length > 1
            ? `P${page}/${pages.length}${durationText ? ` · ${durationText}` : ""}`
            : durationText || "视频";

        return {
            status: "ok",
            data: {
                providerId: "bilibili",
                providerLabel: "Bilibili",
                kind: "video",
                url: canonicalUrl,
                title: cleanText(asText(data.title), 180) || canonicalBvid || "Bilibili 视频",
                subtitle: partTitle ? `P${page} ${partTitle}` : undefined,
                sourceText: tname ? `Bilibili · ${tname}` : "Bilibili",
                sourceIcon: "video",
                description: description || undefined,
                descriptionFormat: "plain",
                avatarUrl: normalizeMediaUrl(asText(owner.face)) || undefined,
                avatarShape: "circle",
                thumbnailUrl: normalizeMediaUrl(asText(data.pic)) || undefined,
                badge: { label: badgeLabel, tone: "accent" },
                byline: firstNonEmpty(asText(owner.name)) || undefined,
                timestamp: toIsoFromUnix(asInt(data.pubdate)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
