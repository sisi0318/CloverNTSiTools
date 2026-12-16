import type {
    GenericLinkPreviewCardData,
    LinkPreviewMetricItem,
    LinkPreviewProviderId,
} from "../../../shared";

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
    lastHttpUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

export function mapAwemeToCardData(params: {
    providerId: LinkPreviewProviderId;
    providerLabel: string;
    canonicalUrl: string;
    aweme: Record<string, unknown>;
}): GenericLinkPreviewCardData {
    const { providerId, providerLabel, canonicalUrl, aweme } = params;
    const author = asRecord(aweme.author);
    const video = asRecord(aweme.video);
    const stats = asRecord(aweme.statistics);
    const images = asArray(aweme.images);

    const authorName = cleanText(
        firstNonEmpty(asText(author.nickname), asText(author.unique_id)),
        60,
    );
    const avatarUrl = lastHttpUrl(getPath(author, "avatar_medium", "url_list"))
        || lastHttpUrl(getPath(author, "avatar_thumb", "url_list"));

    const rawTitle = firstNonEmpty(
        asText(getPath(aweme, "share_info", "share_title")),
        asText(aweme.desc),
    );
    const desc = cleanText(asText(aweme.desc), 400);
    const title = singleLineTitle(rawTitle, 120) || `${providerLabel}作品`;

    let thumbnailUrl = "";
    let isPhotoSet = false;
    let photoCount = 0;
    let durationText = "";

    if (images.length > 0) {
        isPhotoSet = true;
        photoCount = images.length;
        for (const rawImg of images) {
            const img = asRecord(rawImg);
            const candidate = lastHttpUrl(img.url_list);
            if (candidate) {
                thumbnailUrl = candidate;
                break;
            }
        }
    }
    else {
        thumbnailUrl = lastHttpUrl(getPath(video, "origin_cover", "url_list"))
            || lastHttpUrl(getPath(video, "cover", "url_list"))
            || lastHttpUrl(getPath(video, "dynamic_cover", "url_list"));
        const durationMs = asNumber(video.duration);
        if (durationMs > 0) {
            durationText = formatDuration(durationMs / 1000);
        }
    }

    const metrics: LinkPreviewMetricItem[] = [];
    const playCount = asInt(stats.play_count);
    const diggCount = asInt(stats.digg_count);
    const commentCount = asInt(stats.comment_count);
    if (playCount > 0) {
        metrics.push({ icon: "eye", value: compactCount(playCount), label: "播放" });
    }
    if (diggCount > 0) {
        metrics.push({ icon: "like", value: compactCount(diggCount), label: "点赞" });
    }
    if (commentCount > 0) {
        metrics.push({ icon: "comments", value: compactCount(commentCount), label: "评论" });
    }

    const badgeLabel = isPhotoSet
        ? (photoCount > 1 ? `图文 · ${photoCount}P` : "图文")
        : (durationText || "视频");

    return {
        providerId,
        providerLabel,
        kind: isPhotoSet ? "image" : "video",
        url: canonicalUrl,
        title,
        sourceText: providerLabel,
        sourceIcon: isPhotoSet ? "image" : "video",
        description: desc && desc !== title ? desc : undefined,
        descriptionFormat: "plain",
        avatarUrl: avatarUrl || undefined,
        avatarShape: "circle",
        thumbnailUrl: thumbnailUrl || undefined,
        badge: { label: badgeLabel, tone: "accent" },
        byline: authorName || undefined,
        timestamp: toIsoFromUnix(asInt(aweme.create_time)),
        metrics: metrics.length > 0 ? metrics : undefined,
    };
}
