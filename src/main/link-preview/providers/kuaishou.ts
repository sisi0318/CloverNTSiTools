import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { KuaishouParam } from "../sign/kuaishou-sign";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { Buffer } from "node:buffer";
import { hostMatches } from "../http";
import { signKuaishouRequest } from "../sign/kuaishou-sign";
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
    normalizeMediaUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

const KUAISHOU_API_BASE = "https://az2-api-js.gifshow.com";
const KUAISHOU_API_PATH = "/rest/n/openShare/feed/view/list";
const KUAISHOU_HOSTS = ["kuaishou.com", "gifshow.com", "chenzhongtech.com"] as const;
const KUAISHOU_MOBILE_UA
    = "Mozilla/5.0 (Linux; Android 16; 2510DRK44C Build/BP2A.250605.031.A3; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.7204.157 Mobile Safari/537.36";

const KUAISHOU_URL_ID_RE = /^[A-Za-z0-9_]{1,64}$/;

const KUAISHOU_QUERY_TEMPLATE: readonly KuaishouParam[] = [
    { key: "earphoneMode", value: "1" },
    { key: "mod", value: "Xiaomi(2510DRK44C)" },
    { key: "appver", value: "12.3.31.6662" },
    { key: "isp", value: "" },
    { key: "language", value: "zh-cn" },
    { key: "ud", value: "0" },
    { key: "did_tag", value: "0" },
    { key: "egid", value: "DFP4FAF6A6A34B269B8BD19CF30850181444CEC8FDF34FF6EBF0FB9864BA4275" },
    { key: "thermal", value: "10000" },
    { key: "net", value: "WIFI" },
    { key: "kcv", value: "1630" },
    { key: "app", value: "0" },
    { key: "kpf", value: "ANDROID_PHONE" },
    { key: "bottom_navigation", value: "false" },
    { key: "ver", value: "12.3" },
    { key: "android_os", value: "0" },
    { key: "oDid", value: "ANDROID_c35232084f27a4d2" },
    { key: "boardPlatform", value: "sun" },
    { key: "kpn", value: "KUAISHOU" },
    { key: "newOc", value: "XIAOMI_YZ_2025" },
    { key: "androidApiLevel", value: "36" },
    { key: "slh", value: "0" },
    { key: "country_code", value: "CN" },
    { key: "nbh", value: "48" },
    { key: "hotfix_ver", value: "" },
    { key: "did_gt", value: "1785661570779" },
    { key: "keyconfig_state", value: "2" },
    { key: "cdid_tag", value: "7" },
    { key: "sys", value: "ANDROID_16" },
    { key: "max_memory", value: "256" },
    { key: "cold_launch_time_ms", value: "1785661564169" },
    { key: "oc", value: "XIAOMI_YZ_2025" },
    { key: "sh", value: "2510" },
    { key: "deviceBit", value: "0" },
    { key: "browseType", value: "4" },
    { key: "ddpi", value: "480" },
    { key: "socName", value: "Qualcomm Snapdragon 8750" },
    { key: "is_background", value: "0" },
    { key: "c", value: "XIAOMI_YZ_2025" },
    { key: "sw", value: "1156" },
    { key: "ftt", value: "" },
    { key: "abi", value: "arm64" },
    { key: "userRecoBit", value: "0" },
    { key: "device_abi", value: "arm64" },
    { key: "totalMemory", value: "11121" },
    { key: "grant_browse_type", value: "AUTHORIZED" },
    { key: "iuid", value: "" },
    { key: "rdid", value: "ANDROID_03c7023e8237a545" },
    { key: "sbh", value: "144" },
    { key: "darkMode", value: "false" },
    { key: "did", value: "ANDROID_c35232084f27a4d2" },
];

function extractKuaishouPhotoId(rawUrl: string): string {
    try {
        const parsed = new URL(rawUrl);
        for (const key of ["photoId", "photo_id"]) {
            const val = (parsed.searchParams.get(key) ?? "").trim();
            if (KUAISHOU_URL_ID_RE.test(val)) {
                return val;
            }
        }
        const segments = parsed.pathname.split("/").filter(Boolean);
        for (let i = 0; i + 1 < segments.length; i += 1) {
            const seg = segments[i]!.toLowerCase();
            if (seg === "photo" || seg === "short-video" || seg === "long-video") {
                const candidate = decodeURIComponent(segments[i + 1]!);
                if (KUAISHOU_URL_ID_RE.test(candidate)) {
                    return candidate;
                }
            }
        }
    }
    catch {}
    return "";
}

function firstAssetUrl(value: unknown): string {
    for (const item of asArray(value)) {
        const url = normalizeMediaUrl(asText(asRecord(item).url));
        if (url) {
            return url;
        }
    }
    return "";
}

function toUrlSearchParams(params: readonly KuaishouParam[]): URLSearchParams {
    const out = new URLSearchParams();
    for (const p of params) {
        out.append(p.key, p.value);
    }
    return out;
}

export class KuaishouLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "kuaishou";
    readonly meta: LinkPreviewProviderMeta = {
        id: "kuaishou",
        name: "快手",
        description: "快手短视频与 v.kuaishou.com / /f/ 分享链接预览（无需 Cookie）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const photoId = typeof rawTarget.photoId === "string" && KUAISHOU_URL_ID_RE.test(rawTarget.photoId)
            ? rawTarget.photoId
            : "";
        if (photoId) {
            return JSON.stringify(["photo", photoId]);
        }
        const shortUrl = typeof rawTarget.shortUrl === "string" && hostMatches(rawTarget.shortUrl, KUAISHOU_HOSTS)
            ? rawTarget.shortUrl
            : "";
        return shortUrl ? JSON.stringify(["short", shortUrl]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        let photoId = typeof rawTarget.photoId === "string" && KUAISHOU_URL_ID_RE.test(rawTarget.photoId)
            ? rawTarget.photoId
            : "";

        if (!photoId) {
            const shortUrl = typeof rawTarget.shortUrl === "string" ? rawTarget.shortUrl : originalUrl;
            const expanded = await this.providerCtx.http.resolveRedirect(shortUrl, {
                headers: { "User-Agent": KUAISHOU_MOBILE_UA },
                allowedHosts: KUAISHOU_HOSTS,
                stopWhen: candidate => Boolean(extractKuaishouPhotoId(candidate)),
            });
            if (!expanded) {
                return { status: "error", message: "快手分享链接展开失败" };
            }
            photoId = extractKuaishouPhotoId(expanded);
        }

        if (!photoId) {
            return { status: "skipped" };
        }

        const extraB64 = Buffer.from(JSON.stringify({ photoId }), "utf8").toString("base64");
        const bodyParams: KuaishouParam[] = [
            { key: "selectedPhotoId", value: photoId },
            { key: "count", value: "1" },
            { key: "serverExtraInfo", value: extraB64 },
            { key: "cs", value: "false" },
            { key: "client_key", value: "3c2cd3f3" },
            { key: "os", value: "android" },
            { key: "videoModelCrowdTag", value: "" },
            { key: "uQaTag", value: "" },
        ];

        const nowMs = Date.now();
        const { sig, sig3 } = signKuaishouRequest(
            KUAISHOU_API_PATH,
            KUAISHOU_QUERY_TEMPLATE,
            bodyParams,
            nowMs,
        );
        const queryParams = toUrlSearchParams(KUAISHOU_QUERY_TEMPLATE);
        queryParams.set("sig", sig);
        queryParams.set("__NS_sig3", sig3);

        const endpoint = `${KUAISHOU_API_BASE}${KUAISHOU_API_PATH}?${queryParams.toString()}`;
        const res = await this.providerCtx.http.postForm<Record<string, unknown>>(
            endpoint,
            toUrlSearchParams(bodyParams),
            {
                headers: {
                    "User-Agent": "kwai-android aegon/3.46.0",
                    "Accept-Language": "zh-cn",
                    "X-REQUESTID": String(nowMs),
                    "X-Client-Info": "model=2510DRK44C;os=Android;nqe-score=9;network=WIFI;signal-strength=3;",
                },
                allowedRedirectOrigins: [KUAISHOU_API_BASE],
            },
        );

        if (!res.ok || !res.data) {
            return { status: "error", message: "快手作品信息获取失败" };
        }
        if (Number(res.data.result) !== 1) {
            const msg = asText(res.data.error_msg);
            return { status: "error", message: msg ? `快手接口提示：${msg}` : "快手作品信息获取失败" };
        }

        const feeds = asArray(res.data.feeds);
        const feed = feeds
            .map(asRecord)
            .find(item => asText(item.photo_id) === photoId)
            ?? (feeds.length > 0 ? asRecord(feeds[0]) : null);

        if (!feed || Object.keys(feed).length === 0) {
            return { status: "not-found", message: "该快手作品不存在或已删除" };
        }

        const actualId = firstNonEmpty(asText(feed.photo_id), photoId);
        const caption = cleanText(asText(feed.caption), 300);
        const authorName = cleanText(asText(feed.user_name), 60);
        const avatarUrl = normalizeMediaUrl(asText(feed.headurl)) || firstAssetUrl(feed.headurls);
        const thumbnailUrl = firstAssetUrl(feed.cover_thumbnail_urls) || firstAssetUrl(feed.thumbnail_urls);
        const durationText = formatDuration(asNumber(feed.duration) / 1000);

        const metrics: LinkPreviewMetricItem[] = [];
        const views = asInt(feed.view_count);
        const likes = asInt(feed.like_count);
        const comments = asInt(feed.comment_count);
        if (views > 0) {
            metrics.push({ icon: "eye", value: compactCount(views), label: "播放" });
        }
        if (likes > 0) {
            metrics.push({ icon: "like", value: compactCount(likes), label: "点赞" });
        }
        if (comments > 0) {
            metrics.push({ icon: "comments", value: compactCount(comments), label: "评论" });
        }

        return {
            status: "ok",
            data: {
                providerId: "kuaishou",
                providerLabel: "快手",
                kind: "video",
                url: `https://www.kuaishou.com/short-video/${encodeURIComponent(actualId)}`,
                title: singleLineTitle(caption, 120) || "快手视频",
                sourceText: "快手",
                sourceIcon: "video",
                avatarUrl: avatarUrl || undefined,
                avatarShape: "circle",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: { label: durationText || "视频", tone: "warn" },
                byline: authorName || undefined,
                timestamp: toIsoFromUnix(asInt(feed.timestamp)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
