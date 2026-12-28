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

const ID_RE = /^\d{1,10}$/;
const BGM_USER_AGENT = "CloverNTSiTools/0.1.0 (https://github.com/sisi0318/CloverNTSiTools)";

const SUBJECT_TYPE_LABELS: Record<number, string> = {
    1: "书籍",
    2: "动画",
    3: "音乐",
    4: "游戏",
    6: "三次元",
};

type BangumiKind = "subject" | "character" | "person";

export class BangumiLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "bangumi";
    readonly meta: LinkPreviewProviderMeta = {
        id: "bangumi",
        name: "Bangumi 番组计划",
        description: "Bangumi 条目、角色与人物链接预览（评分、排名、集数与标签）",
        defaultEnabled: true,
        supportsProxy: true,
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

    private normalizeKind(raw: unknown): BangumiKind | null {
        if (raw === "subject" || raw === "character" || raw === "person") {
            return raw;
        }
        return null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const kind = this.normalizeKind(rawTarget.kind);
        const id = typeof rawTarget.id === "string" && ID_RE.test(rawTarget.id) ? rawTarget.id : "";
        if (!kind || !id) {
            return { status: "skipped" };
        }

        const apiPath = kind === "subject"
            ? `subjects/${id}`
            : kind === "character"
                ? `characters/${id}`
                : `persons/${id}`;
        const canonicalUrl = `https://bgm.tv/${kind}/${id}`;
        const proxyAddress = this.providerCtx.getSharedProxyAddress();

        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://api.bgm.tv/v0/${apiPath}`,
            {
                headers: {
                    "User-Agent": BGM_USER_AGENT,
                    "Accept": "application/json",
                },
                proxyPartition: proxyAddress ? SHARED_PROXY_PARTITION : undefined,
                proxyAddress: proxyAddress || undefined,
                allowedRedirectOrigins: ["https://api.bgm.tv"],
            },
        );

        if (res.status === 404) {
            return { status: "not-found", message: "该 Bangumi 条目不存在或已删除" };
        }
        if (res.status === 429) {
            return { status: "rate-limited", message: "Bangumi API 请求过于频繁，请稍后重试" };
        }
        if (!res.ok || !res.data) {
            return { status: "error", message: "Bangumi 预览获取失败" };
        }

        const d = res.data;
        if (kind === "subject") {
            const nameCn = singleLineTitle(asText(d.name_cn), 120);
            const nameOrig = singleLineTitle(asText(d.name), 120);
            const title = nameCn || nameOrig || `Bangumi #${id}`;
            const subtitle = nameCn && nameOrig && nameCn !== nameOrig ? nameOrig : undefined;
            const typeNum = asInt(d.type, 0);
            const typeLabel = SUBJECT_TYPE_LABELS[typeNum] || "条目";
            const platform = asText(d.platform);
            const sourceText = platform ? `Bangumi · ${platform}` : `Bangumi · ${typeLabel}`;
            const dateStr = asText(d.date);
            const eps = asInt(d.total_episodes, 0) || asInt(d.eps, 0);
            const rating = asRecord(d.rating);
            const score = asNumber(rating.score, 0);
            const rank = asInt(rating.rank, 0);
            const totalVotes = asInt(rating.total, 0);
            const images = asRecord(d.images);
            const thumbnailUrl = normalizeMediaUrl(
                asText(images.common) || asText(images.medium) || asText(images.large),
            );
            const tags = asArray(d.tags)
                .slice(0, 3)
                .map(t => asText(asRecord(t).name))
                .filter(Boolean);

            const metrics: LinkPreviewMetricItem[] = [];
            if (score > 0) {
                metrics.push({
                    icon: "star",
                    label: "评分",
                    value: score.toFixed(1),
                    tone: score >= 7.5 ? "add" : "default",
                });
            }
            if (rank > 0) {
                metrics.push({ label: "排名", value: `#${rank}` });
            }
            if (totalVotes > 0) {
                metrics.push({ icon: "comments", label: "评分人数", value: `${compactCount(totalVotes)}人` });
            }

            const bylineParts = [dateStr, eps > 0 ? `共 ${eps} 话` : ""].filter(Boolean);

            return {
                status: "ok",
                data: {
                    providerId: "bangumi",
                    providerLabel: "Bangumi",
                    kind: "subject",
                    url: canonicalUrl,
                    title,
                    subtitle,
                    sourceText,
                    sourceIcon: typeNum === 3 ? "music" : typeNum === 2 ? "video" : "article",
                    description: cleanText(asText(d.summary), 260) || undefined,
                    thumbnailUrl: thumbnailUrl || undefined,
                    badge: {
                        label: score > 0 ? `${typeLabel} · ★ ${score.toFixed(1)}` : typeLabel,
                        tone: "accent",
                    },
                    byline: bylineParts.join(" · ") || undefined,
                    footerTags: tags.length > 0 ? tags : undefined,
                    metrics: metrics.length > 0 ? metrics : undefined,
                },
            };
        }

        // Character / Person
        const name = singleLineTitle(asText(d.name), 120) || `Bangumi #${id}`;
        const images = asRecord(d.images);
        const avatarUrl = normalizeMediaUrl(
            asText(images.medium) || asText(images.large) || asText(images.small),
        );
        const stat = asRecord(d.stat);
        const collects = asInt(stat.collects, 0);
        const comments = asInt(stat.comments, 0);
        const metrics: LinkPreviewMetricItem[] = [];
        if (collects > 0) {
            metrics.push({ icon: "like", label: "收藏", value: compactCount(collects) });
        }
        if (comments > 0) {
            metrics.push({ icon: "comments", label: "吐槽", value: compactCount(comments) });
        }
        const kindLabel = kind === "character" ? "角色" : "人物";

        return {
            status: "ok",
            data: {
                providerId: "bangumi",
                providerLabel: "Bangumi",
                kind,
                url: canonicalUrl,
                title: name,
                sourceText: `Bangumi · ${kindLabel}`,
                sourceIcon: "profile",
                description: cleanText(asText(d.summary), 260) || undefined,
                avatarUrl: avatarUrl || undefined,
                avatarShape: "profile",
                badge: { label: kindLabel, tone: "neutral" },
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
