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
    asRecord,
    asText,
    cleanText,
    compactCount,
    normalizeMediaUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

const APP_ID_RE = /^\d{1,10}$/;

function buildSteamAssetUrl(assetFormat: string, file: string): string {
    if (!assetFormat || !file) {
        return "";
    }
    const rel = assetFormat.replace("${FILENAME}", file);
    if (/^https?:\/\//i.test(rel)) {
        return normalizeMediaUrl(rel);
    }
    return normalizeMediaUrl(`https://shared.fastly.steamstatic.com/store_item_assets/${rel.replace(/^\/+/, "")}`);
}

export class SteamLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "steam";
    readonly meta: LinkPreviewProviderMeta = {
        id: "steam",
        name: "Steam",
        description: "Steam 商店应用链接预览（国区价格、折扣、好评率与评价数）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const appId = typeof rawTarget.appId === "string" && APP_ID_RE.test(rawTarget.appId)
            ? rawTarget.appId
            : "";
        return appId ? JSON.stringify(["app", appId]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const appId = typeof rawTarget.appId === "string" && APP_ID_RE.test(rawTarget.appId)
            ? rawTarget.appId
            : "";
        if (!appId) {
            return { status: "skipped" };
        }

        const canonicalUrl = `https://store.steampowered.com/app/${appId}/`;
        const proxyAddress = this.providerCtx.getSharedProxyAddress();

        const inputJson = JSON.stringify({
            ids: [{ appid: Number(appId) }],
            context: { language: "schinese", country_code: "CN" },
            data_request: {
                include_basic_info: true,
                include_reviews: true,
                include_assets: true,
                include_release: true,
                include_all_purchase_options: true,
            },
        });

        const proxyPartition = proxyAddress ? SHARED_PROXY_PARTITION : undefined;
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(inputJson)}`,
            {
                proxyPartition,
                proxyAddress: proxyAddress || undefined,
                allowedRedirectOrigins: ["https://api.steampowered.com"],
                retries: 0,
                timeoutMs: 8_000,
            },
        );

        if (res.ok && res.data) {
            const response = asRecord(res.data.response);
            const items = asArray(response.store_items);
            const item = asRecord(items[0]);
            if (item && Number(item.success) === 1 && asText(item.name)) {
                return {
                    status: "ok",
                    data: this.buildFromBrowseItem(appId, canonicalUrl, item),
                };
            }
            if (item && Number(item.success) && Number(item.success) !== 1) {
                return { status: "not-found", message: "未找到对应的 Steam 商店应用或已锁区" };
            }
        }

        // 回退至经典 store.steampowered.com/api/appdetails
        const fallbackRes = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&cc=cn&l=schinese`,
            {
                proxyPartition,
                proxyAddress: proxyAddress || undefined,
                allowedRedirectOrigins: ["https://store.steampowered.com"],
                retries: 0,
                timeoutMs: 6_000,
            },
        );

        if (!fallbackRes.ok || !fallbackRes.data) {
            return {
                status: "error",
                message: proxyAddress
                    ? "Steam 商店信息获取失败，请检查代理连通性"
                    : "Steam 商店信息获取失败（如直连超时，可在设置页配置通用代理）",
            };
        }

        const entry = asRecord(fallbackRes.data[appId]);
        if (entry.success !== true) {
            return { status: "not-found", message: "未找到对应的 Steam 商店应用" };
        }
        const data = asRecord(entry.data);
        const title = singleLineTitle(asText(data.name), 120) || `Steam App ${appId}`;
        const desc = cleanText(asText(data.short_description), 260);
        const devs = asArray(data.developers).map(v => asText(v)).filter(Boolean);
        const pubs = asArray(data.publishers).map(v => asText(v)).filter(Boolean);
        const byline = (devs.length > 0 ? devs : pubs).slice(0, 2).join(" / ");
        const priceObj = asRecord(data.price_overview);
        const isFree = data.is_free === true;
        const discount = asInt(priceObj.discount_percent, 0);
        const finalFormatted = asText(priceObj.final_formatted);
        const initialFormatted = asText(priceObj.initial_formatted);

        const badge = isFree
            ? { label: "免费开玩", tone: "open" as const }
            : discount > 0 && finalFormatted
                ? { label: `-${discount}% · ${finalFormatted}`, tone: "open" as const }
                : finalFormatted
                    ? { label: finalFormatted, tone: "accent" as const }
                    : undefined;

        const metrics: LinkPreviewMetricItem[] = [];
        if (discount > 0 && initialFormatted) {
            metrics.push({ label: "原价", value: `原价 ${initialFormatted}` });
        }
        const recs = asInt(asRecord(data.recommendations).total, 0);
        if (recs > 0) {
            metrics.push({ icon: "comments", label: "评测数", value: compactCount(recs) });
        }

        return {
            status: "ok",
            data: {
                providerId: "steam",
                providerLabel: "Steam",
                kind: "game",
                url: canonicalUrl,
                title,
                sourceText: "Steam",
                sourceIcon: "globe",
                description: desc || undefined,
                thumbnailUrl: normalizeMediaUrl(asText(data.header_image)) || undefined,
                badge,
                byline: byline || undefined,
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }

    private buildFromBrowseItem(
        appId: string,
        canonicalUrl: string,
        item: Record<string, unknown>,
    ): GenericLinkPreviewCardData {
        const title = singleLineTitle(asText(item.name), 120) || `Steam App ${appId}`;
        const basic = asRecord(item.basic_info);
        const desc = cleanText(asText(basic.short_description), 260);
        const devs = asArray(basic.developers)
            .map(d => asText(asRecord(d).name))
            .filter(Boolean);
        const pubs = asArray(basic.publishers)
            .map(p => asText(asRecord(p).name))
            .filter(Boolean);
        const byline = (devs.length > 0 ? devs : pubs).slice(0, 2).join(" / ");

        const isFree = item.is_free === true;
        const best = asRecord(item.best_purchase_option);
        const discountPct = asInt(best.discount_pct, 0);
        const finalPrice = asText(best.formatted_final_price);
        const origPrice = asText(best.formatted_original_price);
        const release = asRecord(item.release);
        const releaseTs = asInt(release.steam_release_date, 0);
        const isComingSoon = release.is_coming_soon === true;

        let badge: GenericLinkPreviewCardData["badge"];
        if (isFree) {
            badge = { label: "免费开玩", tone: "open" };
        }
        else if (discountPct > 0 && finalPrice) {
            badge = { label: `-${discountPct}% · ${finalPrice}`, tone: "open" };
        }
        else if (finalPrice) {
            badge = { label: finalPrice, tone: "accent" };
        }
        else if (isComingSoon) {
            badge = { label: "即将推出", tone: "neutral" };
        }

        const reviews = asRecord(item.reviews);
        const summary = asRecord(reviews.summary_filtered);
        const summaryFallback = asRecord(reviews.summary_unfiltered);
        const reviewCount = asInt(summary.review_count, 0) || asInt(summaryFallback.review_count, 0);
        const percentPositive = asInt(summary.percent_positive, 0) || asInt(summaryFallback.percent_positive, 0);
        const scoreLabel = asText(summary.review_score_label) || asText(summaryFallback.review_score_label);

        const metrics: LinkPreviewMetricItem[] = [];
        if (discountPct > 0 && origPrice) {
            metrics.push({ label: "原价", value: `原价 ${origPrice}` });
        }
        if (reviewCount > 0 && percentPositive > 0) {
            const tone: LinkPreviewMetricItem["tone"] = percentPositive >= 80
                ? "add"
                : percentPositive < 50
                    ? "delete"
                    : "default";
            metrics.push({
                icon: "like",
                label: scoreLabel || "好评率",
                value: scoreLabel ? `${scoreLabel} ${percentPositive}%` : `${percentPositive}%`,
                tone,
            });
            metrics.push({
                icon: "comments",
                label: "总评测",
                value: compactCount(reviewCount),
            });
        }

        const assets = asRecord(item.assets);
        const assetFormat = asText(assets.asset_url_format);
        const thumbnailUrl
            = buildSteamAssetUrl(assetFormat, asText(assets.header))
                || buildSteamAssetUrl(assetFormat, asText(assets.main_capsule))
                || buildSteamAssetUrl(assetFormat, asText(assets.small_capsule))
                || `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;

        const subtitleParts: string[] = [];
        if (release.custom_release_date_message) {
            subtitleParts.push(asText(release.custom_release_date_message));
        }

        return {
            providerId: "steam",
            providerLabel: "Steam",
            kind: "game",
            url: canonicalUrl,
            title,
            subtitle: subtitleParts.length > 0 ? subtitleParts.join(" · ") : undefined,
            sourceText: "Steam",
            sourceIcon: "globe",
            description: desc || undefined,
            thumbnailUrl,
            badge,
            byline: byline || undefined,
            timestamp: releaseTs > 0 ? toIsoFromUnix(releaseTs) : undefined,
            metrics: metrics.length > 0 ? metrics : undefined,
        };
    }
}
