import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import {
    asArray,
    asInt,
    asRecord,
    asText,
    cleanText,
    compactCount,
    getPath,
    normalizeMediaUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

function bestZuiyouImageUrl(variants: Record<string, unknown>): string {
    const keys = Object.keys(variants).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb)) {
            return nb - na;
        }
        return b.localeCompare(a);
    });
    for (const key of keys) {
        const urls = asArray(asRecord(variants[key]).urls);
        for (let i = urls.length - 1; i >= 0; i -= 1) {
            const url = normalizeMediaUrl(asText(urls[i]));
            if (url) {
                return url;
            }
        }
    }
    return "";
}

export class ZuiyouLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "zuiyou";
    readonly meta: LinkPreviewProviderMeta = {
        id: "zuiyou",
        name: "最右",
        description: "最右分享帖内容、封面图与互动数预览（无需 Cookie）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const pid = typeof rawTarget.pid === "string" && /^\d{4,20}$/.test(rawTarget.pid)
            ? rawTarget.pid
            : "";
        return pid ? JSON.stringify(["post", pid]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const pidStr = typeof rawTarget.pid === "string" && /^\d{4,20}$/.test(rawTarget.pid)
            ? rawTarget.pid
            : "";
        if (!pidStr) {
            return { status: "skipped" };
        }
        const pidNum = Number(pidStr);
        if (!Number.isSafeInteger(pidNum)) {
            return { status: "skipped" };
        }

        const res = await this.providerCtx.http.postJson<Record<string, unknown>>(
            "https://share.xiaochuankeji.cn/planck/share/post/detail_h5",
            { pid: pidNum },
            { allowedRedirectOrigins: ["https://share.xiaochuankeji.cn"] },
        );
        if (!res.ok || !res.data) {
            return { status: "error", message: "最右帖子信息获取失败" };
        }

        const post = asRecord(getPath(res.data, "data", "post"));
        if (Object.keys(post).length === 0) {
            return { status: "not-found", message: "该最右帖子不存在或已删除" };
        }

        const content = cleanText(asText(post.content), 400);
        const member = asRecord(post.member);
        const authorName = cleanText(asText(member.name), 60);
        const topicName = cleanText(asText(asRecord(post.topic).topic), 36);

        const imgs = asArray(post.imgs);
        let thumbnailUrl = "";
        let hasVideo = false;
        let imageCount = 0;
        for (const rawImg of imgs) {
            const img = asRecord(rawImg);
            if (img.video !== undefined && img.video !== null) {
                hasVideo = true;
            }
            const url = bestZuiyouImageUrl(asRecord(img.urls));
            if (url) {
                if (!thumbnailUrl) {
                    thumbnailUrl = url;
                }
                imageCount += 1;
            }
        }

        const metrics: LinkPreviewMetricItem[] = [];
        const likes = asInt(post.likes);
        const reviews = asInt(post.reviews);
        if (likes > 0) {
            metrics.push({ icon: "like", value: compactCount(likes), label: "点赞" });
        }
        if (reviews > 0) {
            metrics.push({ icon: "comments", value: compactCount(reviews), label: "评论" });
        }

        const badgeLabel = hasVideo
            ? "视频"
            : imageCount > 1
                ? `${imageCount} 图`
                : imageCount === 1
                    ? "图文"
                    : "帖子";

        return {
            status: "ok",
            data: {
                providerId: "zuiyou",
                providerLabel: "最右",
                kind: hasVideo ? "video" : "post",
                url: originalUrl,
                title: singleLineTitle(content, 120) || "最右帖子",
                sourceText: topicName ? `最右 · ${topicName}` : "最右",
                sourceIcon: hasVideo ? "video" : "comments",
                description: content && content !== singleLineTitle(content, 120) ? content : undefined,
                thumbnailUrl: thumbnailUrl || undefined,
                badge: { label: badgeLabel, tone: "accent" },
                byline: authorName || undefined,
                timestamp: toIsoFromUnix(asInt(post.ct)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
