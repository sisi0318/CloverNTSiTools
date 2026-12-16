import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { createHash } from "node:crypto";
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
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

const TIEBA_SIGN_SALT = "36770b1f34c9bbf2e7d1a99d2b82fa9e";

function tiebaSign(params: Record<string, string>): string {
    const base = Object.keys(params)
        .filter(k => k !== "sign")
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        .map(k => `${k}=${params[k]}`)
        .join("");
    return createHash("md5").update(`${base}${TIEBA_SIGN_SALT}`, "utf8").digest("hex");
}

export class TiebaLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "tieba";
    readonly meta: LinkPreviewProviderMeta = {
        id: "tieba",
        name: "百度贴吧",
        description: "贴吧帖子标题、吧名、正文摘要、首图/视频封面与回复数预览",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && /^\d{4,20}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        return id ? JSON.stringify(["post", id]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const postId = typeof rawTarget.id === "string" && /^\d{4,20}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (!postId) {
            return { status: "skipped" };
        }

        const tbsRes = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            "https://tieba.baidu.com/dc/common/tbs",
            { allowedRedirectOrigins: next => hostMatches(next.href, ["tieba.baidu.com"]) },
        );
        const tbs = asText(tbsRes.data?.tbs);
        if (!tbsRes.ok || !tbs) {
            return { status: "error", message: "百度贴吧临时令牌获取失败" };
        }

        const form: Record<string, string> = {
            pn: "1",
            lz: "0",
            r: "2",
            mark_type: "0",
            back: "0",
            fr: "personalize_page",
            kz: postId,
            session_request_times: "1",
            tbs,
            subapp_type: "pc",
            _client_type: "20",
        };
        form.sign = tiebaSign(form);

        const res = await this.providerCtx.http.postForm<Record<string, unknown>>(
            "https://tieba.baidu.com/c/f/pb/page_pc",
            form,
            { allowedRedirectOrigins: ["https://tieba.baidu.com"] },
        );
        if (!res.ok || !res.data) {
            return { status: "error", message: "百度贴吧帖子读取失败" };
        }

        const errCode = Number(res.data.error_code ?? 0);
        if (errCode !== 0) {
            const msg = asText(res.data.error_msg);
            if (errCode === 4 || /不存在|删除/.test(msg)) {
                return { status: "not-found", message: "该贴吧帖子不存在或已删除" };
            }
            return { status: "error", message: msg ? `贴吧接口提示：${msg}` : "百度贴吧帖子读取失败" };
        }

        const thread = asRecord(res.data.thread);
        const origin = asRecord(thread.origin_thread_info);
        const forum = asRecord(res.data.forum);
        const forumName = cleanText(asText(forum.name), 40);

        const title = cleanText(
            firstNonEmpty(asText(origin.title), asText(thread.title)),
            180,
        );
        const contentParts: string[] = [];
        for (const rawPart of asArray(origin.content)) {
            const part = asRecord(rawPart);
            if (Number(part.type) === 0) {
                const txt = cleanText(asText(part.text), 400);
                if (txt) {
                    contentParts.push(txt);
                }
            }
        }
        const description = cleanText(contentParts.join("\n"), 450);

        const mediaArr = asArray(origin.media);
        let thumbnailUrl = "";
        let imageCount = 0;
        for (const rawM of mediaArr) {
            const m = asRecord(rawM);
            const pic = normalizeMediaUrl(firstNonEmpty(asText(m.small_pic), asText(m.big_pic)));
            if (pic) {
                if (!thumbnailUrl) {
                    thumbnailUrl = pic;
                }
                imageCount += 1;
            }
        }

        const videoInfo = asRecord(thread.video_info);
        const hasVideo = Boolean(asText(videoInfo.video_url));
        const videoDuration = formatDuration(asInt(videoInfo.video_duration));
        if (!thumbnailUrl && hasVideo) {
            thumbnailUrl = normalizeMediaUrl(asText(videoInfo.thumbnail_url));
        }

        const author = asRecord(origin.author);
        const threadAuthor = asRecord(thread.author);
        const authorName = cleanText(
            firstNonEmpty(
                asText(author.name_show),
                asText(author.name),
                asText(threadAuthor.name_show),
                asText(threadAuthor.name),
            ),
            60,
        );

        const metrics: LinkPreviewMetricItem[] = [];
        const agreeNum = asInt(asRecord(thread.agree).agree_num);
        const replyNum = asInt(thread.reply_num);
        if (agreeNum > 0) {
            metrics.push({ icon: "like", value: compactCount(agreeNum), label: "点赞" });
        }
        if (replyNum > 0) {
            metrics.push({ icon: "comments", value: compactCount(replyNum), label: "回复" });
        }

        const badgeLabel = hasVideo
            ? (videoDuration ? `视频 · ${videoDuration}` : "视频")
            : imageCount > 1
                ? `${imageCount} 图`
                : imageCount === 1
                    ? "图文"
                    : "贴吧";

        return {
            status: "ok",
            data: {
                providerId: "tieba",
                providerLabel: "百度贴吧",
                kind: hasVideo ? "video" : "post",
                url: `https://tieba.baidu.com/p/${postId}`,
                title: singleLineTitle(title || description, 120) || `贴吧帖子 #${postId}`,
                sourceText: forumName ? `贴吧 · ${forumName}吧` : "百度贴吧",
                sourceIcon: hasVideo ? "video" : "comments",
                description: description && description !== title ? description : undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: { label: badgeLabel, tone: "accent" },
                byline: authorName || undefined,
                timestamp: toIsoFromUnix(asInt(thread.create_time)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
