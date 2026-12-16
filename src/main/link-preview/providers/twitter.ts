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
    firstNonEmpty,
    formatDuration,
    getPath,
    normalizeMediaUrl,
} from "../utils";

// Twitter 公开 Web 客户端匿名 Bearer Token（非用户凭证）
const TWITTER_WEB_BEARER
    = "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

const TWITTER_FEATURES
    = "{\"creator_subscriptions_tweet_preview_api_enabled\":true,\"communities_web_enable_tweet_community_results_fetch\":true,\"c9s_tweet_anatomy_moderator_badge_enabled\":true,\"tweetypie_unmention_optimization_enabled\":true,\"responsive_web_edit_tweet_api_enabled\":true,\"graphql_is_translatable_rweb_tweet_is_translatable_enabled\":true,\"view_counts_everywhere_api_enabled\":true,\"longform_notetweets_consumption_enabled\":true,\"responsive_web_twitter_article_tweet_consumption_enabled\":true,\"tweet_awards_web_tipping_enabled\":false,\"creator_subscriptions_quote_tweet_preview_enabled\":false,\"freedom_of_speech_not_reach_fetch_enabled\":true,\"standardized_nudges_misinfo\":true,\"tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled\":true,\"tweet_with_visibility_results_prefer_gql_media_interstitial_enabled\":false,\"rweb_video_timestamps_enabled\":true,\"longform_notetweets_rich_text_read_enabled\":true,\"longform_notetweets_inline_media_enabled\":true,\"rweb_tipjar_consumption_enabled\":true,\"responsive_web_graphql_exclude_directive_enabled\":true,\"verified_phone_label_enabled\":false,\"responsive_web_graphql_skip_user_profile_image_extensions_enabled\":false,\"responsive_web_graphql_timeline_navigation_enabled\":true,\"responsive_web_enhance_cards_enabled\":false}";

const GRAPHQL_ENDPOINT
    = "https://api.twitter.com/graphql/kPLTRmMnzbPTv70___D06w/TweetResultByRestId";

function trimTrailingMediaTco(text: string, hasMedia: boolean): string {
    if (!hasMedia) {
        return cleanText(text, 600);
    }
    const stripped = text.replace(/\s+https:\/\/t\.co\/\S+\s*$/, "");
    return cleanText(stripped, 600);
}

function parseIsoDate(value: string): string | undefined {
    const ts = Date.parse(value);
    return Number.isFinite(ts) ? new Date(ts).toISOString() : undefined;
}

export class TwitterLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "twitter";
    readonly meta: LinkPreviewProviderMeta = {
        id: "twitter",
        name: "Twitter / X",
        description: "公开推文、长推文、X Article 与媒体预览（国内环境建议配置通用代理）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && /^\d{1,25}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        return id ? JSON.stringify(["status", id]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const tweetId = typeof rawTarget.id === "string" && /^\d{1,25}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (!tweetId) {
            return { status: "skipped" };
        }

        const proxyAddress = this.providerCtx.getSharedProxyAddress();
        const gqlResult = await this.fetchViaGraphQL(tweetId, originalUrl, proxyAddress);
        if (gqlResult.status === "ok" || gqlResult.status === "not-found") {
            return gqlResult;
        }

        // GraphQL queryId 轮换或匿名受限时自动回退官方公开 Syndication 接口
        const synResult = await this.fetchViaSyndication(tweetId, originalUrl, proxyAddress);
        if (synResult.status === "ok") {
            return synResult;
        }
        return gqlResult;
    }

    private async fetchViaGraphQL(
        tweetId: string,
        originalUrl: string,
        proxyAddress: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const params = new URLSearchParams({
            variables: JSON.stringify({
                tweetId,
                withCommunity: false,
                includePromotedContent: false,
                withVoice: false,
            }),
            features: TWITTER_FEATURES,
            fieldToggles: "{\"withArticleRichContentState\":true,\"withArticlePlainText\":false}",
        });

        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `${GRAPHQL_ENDPOINT}?${params.toString()}`,
            {
                proxyPartition: SHARED_PROXY_PARTITION,
                proxyAddress,
                headers: {
                    "Authorization": `Bearer ${TWITTER_WEB_BEARER}`,
                    "Accept-Language": "zh-CN,zh;q=0.9",
                    "Content-Type": "application/json",
                    "X-Twitter-Active-User": "yes",
                    "X-Twitter-Client-Language": "zh-cn",
                },
                allowedRedirectOrigins: ["https://api.twitter.com", "https://api.x.com"],
            },
        );

        if (res.status === 429) {
            return { status: "rate-limited", message: "Twitter / X 接口当前限流，请稍后再试" };
        }
        if (!res.ok || !res.data) {
            return {
                status: "error",
                message: proxyAddress
                    ? "Twitter / X 预览获取失败，请检查代理连通性"
                    : "Twitter / X 预览获取失败（如直连受限，可在设置页配置通用代理）",
            };
        }

        const result = asRecord(getPath(res.data, "data", "tweetResult", "result"));
        if (Object.keys(result).length === 0) {
            return { status: "not-found", message: "推文不存在或已删除" };
        }
        if (asText(result.__typename) === "TweetTombstone") {
            return { status: "error", message: "该推文受限或需要登录查看，普通链接仍可直接打开" };
        }

        const container = Object.keys(asRecord(result.tweet)).length > 0
            ? asRecord(result.tweet)
            : result;
        const legacy = asRecord(container.legacy);
        if (Object.keys(legacy).length === 0) {
            return { status: "error", message: "未获取到公开推文内容" };
        }

        let description = asText(legacy.full_text);
        const noteText = asText(getPath(container, "note_tweet", "note_tweet_results", "result", "text"));
        if (noteText) {
            description = noteText;
        }

        let articleTitle = "";
        let isArticle = false;
        const article = asRecord(getPath(container, "article", "article_results", "result"));
        if (Object.keys(article).length > 0) {
            isArticle = true;
            articleTitle = cleanText(asText(article.title), 180);
            const blocks = asArray(getPath(article, "content_state", "blocks"));
            const lines = blocks
                .map(b => cleanText(asText(asRecord(b).text), 300))
                .filter(Boolean);
            if (lines.length > 0) {
                description = lines.join("\n");
            }
        }

        const mediaEntries = asArray(getPath(legacy, "extended_entities", "media"));
        const fallbackMedia = mediaEntries.length > 0
            ? mediaEntries
            : asArray(getPath(legacy, "entities", "media"));

        let thumbnailUrl = "";
        let videoDurationSec = 0;
        let hasVideo = false;
        let photoCount = 0;

        for (const rawItem of fallbackMedia) {
            const item = asRecord(rawItem);
            const mediaType = asText(item.type);
            const mediaThumb = normalizeMediaUrl(asText(item.media_url_https));
            if (!thumbnailUrl && mediaThumb) {
                thumbnailUrl = `${mediaThumb}?name=small`;
            }
            if (mediaType === "video" || mediaType === "animated_gif") {
                hasVideo = true;
                const durationMs = asNumber(getPath(item, "video_info", "duration_millis"));
                if (durationMs > 0) {
                    videoDurationSec = durationMs / 1000;
                }
            }
            else if (mediaType === "photo") {
                photoCount += 1;
            }
        }

        if (!thumbnailUrl && isArticle) {
            const articleMedia = asArray(article.media_entities);
            for (const rawM of articleMedia) {
                const info = asRecord(asRecord(rawM).media_info);
                const candidate = normalizeMediaUrl(
                    firstNonEmpty(
                        asText(info.original_img_url),
                        asText(getPath(info, "preview_image", "original_img_url")),
                    ),
                );
                if (candidate) {
                    thumbnailUrl = candidate;
                    break;
                }
            }
        }

        const cleanedDesc = trimTrailingMediaTco(description, fallbackMedia.length > 0);
        const user = asRecord(getPath(container, "core", "user_results", "result"));
        const userLegacy = asRecord(user.legacy);
        const userCore = asRecord(user.core);
        const screenName = firstNonEmpty(asText(userLegacy.screen_name), asText(userCore.screen_name));
        const displayName = firstNonEmpty(asText(userLegacy.name), asText(userCore.name), screenName);
        const avatarUrl = normalizeMediaUrl(
            firstNonEmpty(
                asText(userLegacy.profile_image_url_https),
                asText(getPath(user, "avatar", "image_url")),
            ),
        );

        const canonicalUrl = screenName
            ? `https://x.com/${encodeURIComponent(screenName)}/status/${tweetId}`
            : originalUrl;

        const metrics: LinkPreviewMetricItem[] = [];
        const viewsCount = asInt(getPath(container, "views", "count"));
        const likesCount = asInt(legacy.favorite_count);
        const replyCount = asInt(legacy.reply_count);
        if (viewsCount > 0) {
            metrics.push({ icon: "eye", value: compactCount(viewsCount), label: "浏览" });
        }
        if (likesCount > 0) {
            metrics.push({ icon: "like", value: compactCount(likesCount), label: "喜欢" });
        }
        if (replyCount > 0) {
            metrics.push({ icon: "comments", value: compactCount(replyCount), label: "回复" });
        }

        const badgeLabel = isArticle
            ? "X Article"
            : hasVideo
                ? (videoDurationSec > 0 ? `视频 · ${formatDuration(videoDurationSec)}` : "视频")
                : photoCount > 1
                    ? `${photoCount} 图`
                    : photoCount === 1
                        ? "图片"
                        : "推文";

        const title = articleTitle
            || (displayName && screenName ? `${displayName} (@${screenName})` : displayName || "X / Twitter");

        return {
            status: "ok",
            data: {
                providerId: "twitter",
                providerLabel: "X / Twitter",
                kind: isArticle ? "article" : hasVideo ? "video" : "post",
                url: canonicalUrl,
                title,
                sourceText: "X / Twitter",
                sourceIcon: isArticle ? "article" : hasVideo ? "video" : "globe",
                description: cleanedDesc || undefined,
                descriptionFormat: "plain",
                avatarUrl: avatarUrl || undefined,
                avatarShape: "circle",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: { label: badgeLabel, tone: "neutral" },
                byline: displayName || (screenName ? `@${screenName}` : undefined),
                timestamp: parseIsoDate(asText(legacy.created_at)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }

    private async fetchViaSyndication(
        tweetId: string,
        originalUrl: string,
        proxyAddress: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(tweetId)}&token=0`,
            {
                proxyPartition: SHARED_PROXY_PARTITION,
                proxyAddress,
                retries: 0,
                allowedRedirectOrigins: ["https://cdn.syndication.twimg.com"],
            },
        );
        if (!res.ok || !res.data || asText(res.data.__typename) === "TweetTombstone") {
            return { status: "error" };
        }
        const text = asText(res.data.text);
        const user = asRecord(res.data.user);
        const screenName = asText(user.screen_name);
        const displayName = firstNonEmpty(asText(user.name), screenName);
        if (!text && !displayName) {
            return { status: "error" };
        }

        const photos = asArray(res.data.photos);
        const video = asRecord(res.data.video);
        const hasVideo = Object.keys(video).length > 0;
        const thumbnailUrl = normalizeMediaUrl(
            firstNonEmpty(
                asText(video.poster),
                asText(asRecord(photos[0]).url),
            ),
        );

        const metrics: LinkPreviewMetricItem[] = [];
        const likes = asInt(res.data.favorite_count);
        const replies = asInt(res.data.conversation_count);
        if (likes > 0) {
            metrics.push({ icon: "like", value: compactCount(likes), label: "喜欢" });
        }
        if (replies > 0) {
            metrics.push({ icon: "comments", value: compactCount(replies), label: "回复" });
        }

        return {
            status: "ok",
            data: {
                providerId: "twitter",
                providerLabel: "X / Twitter",
                kind: hasVideo ? "video" : "post",
                url: screenName
                    ? `https://x.com/${encodeURIComponent(screenName)}/status/${tweetId}`
                    : originalUrl,
                title: displayName && screenName ? `${displayName} (@${screenName})` : displayName || "X / Twitter",
                sourceText: "X / Twitter",
                sourceIcon: hasVideo ? "video" : "globe",
                description: trimTrailingMediaTco(text, hasVideo || photos.length > 0) || undefined,
                descriptionFormat: "plain",
                avatarUrl: normalizeMediaUrl(asText(user.profile_image_url_https)) || undefined,
                avatarShape: "circle",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: {
                    label: hasVideo ? "视频" : photos.length > 1 ? `${photos.length} 图` : photos.length === 1 ? "图片" : "推文",
                    tone: "neutral",
                },
                byline: displayName || (screenName ? `@${screenName}` : undefined),
                timestamp: parseIsoDate(asText(res.data.created_at)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
