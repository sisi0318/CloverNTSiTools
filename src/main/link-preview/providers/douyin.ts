import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { hostMatches } from "../http";
import { fourSign } from "../sign/four-sign";
import { asRecord, asText, getPath } from "../utils";
import { mapAwemeToCardData } from "./aweme-mapper";

const DOUYIN_ITEM_RE = /\/(?:video|note)\/(\d{6,25})/i;
const DOUYIN_HOSTS = ["douyin.com", "iesdouyin.com"] as const;
const DOUYIN_UA
    = "com.ss.android.ugc.aweme/290001 (Linux; U; Android 13; zh_CN; M2104K10AC; Build/TP1A.220624.014;tt-ok/3.12.13.1)";
const SPIDER_UA
    = "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)";

function extractDouyinId(rawUrl: string): string {
    const match = rawUrl.match(DOUYIN_ITEM_RE);
    if (match?.[1]) {
        return match[1];
    }
    try {
        const parsed = new URL(rawUrl);
        const modalId = parsed.searchParams.get("modal_id") ?? "";
        if (/^\d{6,25}$/.test(modalId)) {
            return modalId;
        }
    }
    catch {}
    return "";
}

export class DouyinLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "douyin";
    readonly meta: LinkPreviewProviderMeta = {
        id: "douyin",
        name: "抖音",
        description: "抖音视频、图文与 v.douyin.com 短链预览（无需 Cookie）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && /^\d{6,25}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (id) {
            return JSON.stringify(["item", id]);
        }
        const shortUrl = typeof rawTarget.shortUrl === "string" && hostMatches(rawTarget.shortUrl, DOUYIN_HOSTS)
            ? rawTarget.shortUrl
            : "";
        return shortUrl ? JSON.stringify(["short", shortUrl]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        let id = typeof rawTarget.id === "string" && /^\d{6,25}$/.test(rawTarget.id)
            ? rawTarget.id
            : "";
        let resolvedUrl = originalUrl;

        if (!id) {
            const shortUrl = typeof rawTarget.shortUrl === "string" ? rawTarget.shortUrl : originalUrl;
            const expanded = await this.providerCtx.http.resolveRedirect(shortUrl, {
                headers: { "User-Agent": SPIDER_UA },
                allowedHosts: DOUYIN_HOSTS,
                stopWhen: candidate => Boolean(extractDouyinId(candidate)),
            });
            if (!expanded || !hostMatches(expanded, DOUYIN_HOSTS)) {
                return { status: "error", message: "抖音短链展开失败或非视频/图文链接" };
            }
            resolvedUrl = expanded;
            id = extractDouyinId(expanded);
        }

        if (!id) {
            return { status: "skipped" };
        }

        const nowMs = Date.now();
        const nowSec = Math.floor(nowMs / 1000);
        const query = new URLSearchParams({
            aweme_id: id,
            origin_type: "related_long_video",
            request_source: "22",
            is_story: "0",
            tab_index: "0",
            location_permission: "0",
            aweme_type: "1",
            recommend_collect_feedback: "-1",
            from_push: "0",
            item_level: "0",
            iid: "3915817871478391",
            device_id: "3915817871244919",
            ac: "wifi",
            channel: "douyin-huidu-gw-huidu-3150",
            aid: "1128",
            app_name: "aweme",
            version_code: "310500",
            version_name: "31.5.0",
            device_platform: "android",
            os: "android",
            ssmix: "a",
            device_type: "M2012K11AC",
            device_brand: "Redmi",
            language: "zh",
            os_api: "33",
            os_version: "13",
            manifest_version_code: "310500",
            resolution: "1080*2276",
            dpi: "440",
            update_version_code: "31500100",
            _rticket: String(nowMs),
            first_launch_timestamp: "0",
            last_deeplink_update_version_code: "31500100",
            cpu_support64: "true",
            host_abi: "arm64-v8a",
            is_guest_mode: "0",
            app_type: "normal",
            minor_status: "0",
            appTheme: "light",
            is_preinstall: "0",
            need_personal_recommend: "1",
            is_android_pad: "0",
            is_android_fold: "0",
            ts: String(nowSec),
        });

        const apiUrl = `https://api3-normal-c.amemv.com/aweme/v1/aweme/detail/?${query.toString()}`;
        const signedHeaders = fourSign(apiUrl, 1128);
        signedHeaders["User-Agent"] = DOUYIN_UA;

        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(apiUrl, {
            headers: signedHeaders,
            allowedRedirectOrigins: ["https://api3-normal-c.amemv.com"],
        });
        if (!res.ok || !res.data) {
            return { status: "error", message: "抖音作品信息获取失败" };
        }

        const filterReason = asText(getPath(res.data, "filter_detail", "filter_reason"));
        if (filterReason) {
            return { status: "not-found", message: `抖音作品不可访问：${filterReason}` };
        }

        const aweme = asRecord(res.data.aweme_detail);
        if (Object.keys(aweme).length === 0) {
            return { status: "not-found", message: "该抖音作品不存在或已设为私密" };
        }

        const canonicalUrl = `https://www.douyin.com/video/${id}`;
        return {
            status: "ok",
            data: mapAwemeToCardData({
                providerId: "douyin",
                providerLabel: "抖音",
                canonicalUrl: resolvedUrl.includes("/note/")
                    ? `https://www.douyin.com/note/${id}`
                    : canonicalUrl,
                aweme,
            }),
        };
    }
}
