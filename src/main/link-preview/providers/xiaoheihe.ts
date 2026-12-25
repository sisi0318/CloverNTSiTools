import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { xhhBuildDeviceRequestPayload, xhhHKey } from "../sign/xiaoheihe-sign";
import {
    asArray,
    asInt,
    asRecord,
    asText,
    cleanText,
    compactCount,
    firstNonEmpty,
    getPath,
    normalizeMediaUrl,
    singleLineTitle,
    stripHtmlTags,
    toIsoFromUnix,
} from "../utils";

const XHH_API_BASE = "https://api.xiaoheihe.cn";
const XHH_DEVICE_URL = "https://fp-it.portal101.cn/deviceprofile/v4";
const TOKEN_TTL_MS = 6 * 60 * 60_000;

function toBool(value: unknown): boolean {
    if (typeof value === "boolean") {
        return value;
    }
    if (typeof value === "string") {
        return value === "1" || value.toLowerCase() === "true";
    }
    return Number(value) !== 0 && Number.isFinite(Number(value));
}

export class XiaoheiheLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "xiaoheihe";
    readonly meta: LinkPreviewProviderMeta = {
        id: "xiaoheihe",
        name: "小黑盒",
        description: "小黑盒帖子、图文与视频链接预览（自动生成短期匿名设备令牌）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;
    private cachedToken = "";
    private tokenExpiresAt = 0;
    private tokenPending: Promise<string | null> | null = null;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    dispose(): void {
        this.cachedToken = "";
        this.tokenExpiresAt = 0;
        this.tokenPending = null;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && /^[A-Za-z0-9_-]{3,64}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        return id ? JSON.stringify(["link", id]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const linkId = typeof rawTarget.id === "string" && /^[A-Za-z0-9_-]{3,64}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (!linkId) {
            return { status: "skipped" };
        }

        const first = await this.fetchWithToken(linkId, originalUrl, "");
        if (first.retryRejectedToken) {
            const second = await this.fetchWithToken(linkId, originalUrl, first.retryRejectedToken);
            return second.result;
        }
        return first.result;
    }

    private async getDeviceToken(rejected: string): Promise<string | null> {
        if (rejected && this.cachedToken === rejected) {
            this.cachedToken = "";
            this.tokenExpiresAt = 0;
        }
        if (this.cachedToken && Date.now() < this.tokenExpiresAt) {
            return this.cachedToken;
        }
        if (this.tokenPending) {
            return this.tokenPending;
        }

        const task = (async (): Promise<string | null> => {
            try {
                const payload = xhhBuildDeviceRequestPayload();
                const res = await this.providerCtx.http.postJson<Record<string, unknown>>(
                    XHH_DEVICE_URL,
                    payload,
                    {
                        retries: 1,
                        allowedRedirectOrigins: ["https://fp-it.portal101.cn"],
                    },
                );
                if (!res.ok || !res.data || Number(res.data.code) !== 1100) {
                    return null;
                }
                const deviceId = asText(getPath(res.data, "detail", "deviceId"));
                if (!deviceId) {
                    return null;
                }
                const token = `B${deviceId}`;
                this.cachedToken = token;
                this.tokenExpiresAt = Date.now() + TOKEN_TTL_MS;
                return token;
            }
            catch {
                return null;
            }
        })();

        this.tokenPending = task;
        try {
            return await task;
        }
        finally {
            if (this.tokenPending === task) {
                this.tokenPending = null;
            }
        }
    }

    private async fetchWithToken(
        linkId: string,
        originalUrl: string,
        rejectedToken: string,
    ): Promise<{
        result: LinkPreviewFetchResult<GenericLinkPreviewCardData>;
        retryRejectedToken?: string;
    }> {
        const token = await this.getDeviceToken(rejectedToken);
        if (!token) {
            return { result: { status: "error", message: "小黑盒匿名设备令牌生成失败" } };
        }

        const { hkey, nonce, unixSec } = xhhHKey("/bbs/app/link/tree");
        const query = new URLSearchParams({
            os_type: "web",
            app: "heybox",
            client_type: "web",
            version: "999.0.4",
            web_version: "2.5",
            x_client_type: "web",
            x_app: "heybox_website",
            heybox_id: "",
            x_os_type: "Windows",
            device_info: "Chrome",
            link_id: linkId,
            owner_only: "1",
            hkey,
            _time: String(unixSec),
            nonce,
        });

        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `${XHH_API_BASE}/bbs/app/link/tree?${query.toString()}`,
            {
                headers: {
                    Cookie: `x_xhh_tokenid=${token}`,
                    Referer: "https://www.xiaoheihe.cn/",
                },
                allowedRedirectOrigins: [XHH_API_BASE],
            },
        );

        if (!res.ok || !res.data) {
            return { result: { status: "error", message: "小黑盒帖子读取失败" } };
        }

        const status = asText(res.data.status);
        if (status !== "ok") {
            const msg = asText(res.data.msg);
            if (status === "lack_token") {
                return {
                    result: { status: "error", message: "小黑盒设备令牌已失效，请稍后重试" },
                    retryRejectedToken: token,
                };
            }
            if (status === "show_captcha") {
                return { result: { status: "rate-limited", message: "小黑盒触发风控验证，普通链接仍可直接打开" } };
            }
            if (/不存在|删除/.test(msg)) {
                return { result: { status: "not-found", message: "该小黑盒帖子不存在或已删除" } };
            }
            return {
                result: {
                    status: "error",
                    message: msg ? `小黑盒接口提示：${msg}` : "小黑盒帖子读取失败",
                },
            };
        }

        const link = asRecord(getPath(res.data, "result", "link"));
        if (Object.keys(link).length === 0) {
            return { result: { status: "not-found", message: "未找到该小黑盒帖子内容" } };
        }

        const title = cleanText(asText(link.title), 180);
        const rawText = asText(link.text);
        let description = cleanText(rawText, 450);
        let thumbnailUrl = "";
        let imageCount = 0;
        const hasVideo = toBool(link.has_video);

        if (hasVideo) {
            thumbnailUrl = normalizeMediaUrl(asText(link.video_thumb));
        }
        else if (rawText.trim().startsWith("[")) {
            try {
                const parts = JSON.parse(rawText);
                if (Array.isArray(parts) && parts.length > 0) {
                    const firstPart = asRecord(parts[0]);
                    const firstRaw = asText(firstPart.text);
                    description = asText(firstPart.type) === "html"
                        ? cleanText(stripHtmlTags(firstRaw), 450)
                        : cleanText(firstRaw, 450);
                    for (const rawPart of parts.slice(1)) {
                        const part = asRecord(rawPart);
                        if (asText(part.type) === "img") {
                            const url = normalizeMediaUrl(asText(part.url));
                            if (url) {
                                if (!thumbnailUrl) {
                                    thumbnailUrl = url;
                                }
                                imageCount += 1;
                            }
                        }
                    }
                }
            }
            catch {}
        }

        if (!thumbnailUrl) {
            thumbnailUrl = normalizeMediaUrl(firstNonEmpty(asText(link.thumb), asText(link.img)));
        }

        const user = asRecord(link.user);
        const authorName = cleanText(
            firstNonEmpty(asText(user.username), asText(user.name)),
            60,
        );
        const avatarUrl = normalizeMediaUrl(asText(user.avatar));
        const topicName = cleanText(
            asText(asRecord(asArray(link.topics)[0]).name) || asText(asRecord(link.topic).name),
            32,
        );

        const metrics: LinkPreviewMetricItem[] = [];
        const likes = asInt(link.link_award_num) || asInt(link.favour_count);
        const comments = asInt(link.comment_num);
        const clicks = asInt(link.click);
        if (clicks > 0) {
            metrics.push({ icon: "eye", value: compactCount(clicks), label: "浏览" });
        }
        if (likes > 0) {
            metrics.push({ icon: "like", value: compactCount(likes), label: "点赞" });
        }
        if (comments > 0) {
            metrics.push({ icon: "comments", value: compactCount(comments), label: "评论" });
        }

        const badgeLabel = hasVideo
            ? "视频"
            : imageCount > 1
                ? `${imageCount} 图`
                : imageCount === 1
                    ? "图文"
                    : "帖子";

        return {
            result: {
                status: "ok",
                data: {
                    providerId: "xiaoheihe",
                    providerLabel: "小黑盒",
                    kind: hasVideo ? "video" : "post",
                    url: `https://www.xiaoheihe.cn/app/bbs/link/${encodeURIComponent(linkId)}`,
                    title: singleLineTitle(title || description, 120) || originalUrl,
                    sourceText: topicName ? `小黑盒 · ${topicName}` : "小黑盒",
                    sourceIcon: hasVideo ? "video" : "article",
                    description: description && description !== title ? description : undefined,
                    descriptionFormat: "plain",
                    avatarUrl: avatarUrl || undefined,
                    avatarShape: "circle",
                    thumbnailUrl: thumbnailUrl || undefined,
                    badge: { label: badgeLabel, tone: "neutral" },
                    byline: authorName || undefined,
                    timestamp: toIsoFromUnix(asInt(link.create_at)),
                    metrics: metrics.length > 0 ? metrics : undefined,
                },
            },
        };
    }
}
