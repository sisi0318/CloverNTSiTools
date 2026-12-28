import type { LinkCardsConfig, LinkPreviewProviderId } from "../../shared";
import type { ExtractedLinkItem, LinkPreviewScanContext, RendererLinkPreviewProvider } from "./types";

import { arxivLinkPreviewProvider } from "./providers/arxiv";
import { bangumiLinkPreviewProvider } from "./providers/bangumi";
import { bilibiliLinkPreviewProvider } from "./providers/bilibili";
import { coolapkLinkPreviewProvider } from "./providers/coolapk";
import { doubanLinkPreviewProvider } from "./providers/douban";
import { douyinLinkPreviewProvider } from "./providers/douyin";
import { githubLinkPreviewProvider } from "./providers/github";
import { huggingFaceLinkPreviewProvider } from "./providers/huggingface";
import { kuaishouLinkPreviewProvider } from "./providers/kuaishou";
import { neteaseLinkPreviewProvider } from "./providers/netease";
import { npmLinkPreviewProvider } from "./providers/npm";
import { pipixiaLinkPreviewProvider } from "./providers/pipixia";
import { qqMusicLinkPreviewProvider } from "./providers/qqmusic";
import { steamLinkPreviewProvider } from "./providers/steam";
import { tiebaLinkPreviewProvider } from "./providers/tieba";
import { tiktokLinkPreviewProvider } from "./providers/tiktok";
import { twitterLinkPreviewProvider } from "./providers/twitter";
import { weixinLinkPreviewProvider } from "./providers/weixin";
import { xiaoheiheLinkPreviewProvider } from "./providers/xiaoheihe";
import { xiaohongshuLinkPreviewProvider } from "./providers/xiaohongshu";
import { youtubeLinkPreviewProvider } from "./providers/youtube";
import { zuiyouLinkPreviewProvider } from "./providers/zuiyou";

export {
    appendCardsToMessage,
    CARD_RENDER_HELPERS,
    clearCardImageBlobCache,
    createLinkPreviewCard,
    createLinkPreviewCarousel,
    LINK_CARD_HEIGHT,
    LINK_PREVIEW_CARD_STYLES,
    renderGenericLinkCardContent,
    suppressNativeLinkPreviews,
} from "./card-shell";
export type { CreateLinkPreviewCardOptions, LinkPreviewCarousel } from "./card-shell";
export { githubLinkPreviewProvider, parseGitHubUrl } from "./providers/github";
export type {
    ExtractedLinkItem,
    LinkCardRenderHelpers,
    LinkPreviewScanContext,
    RendererLinkPreviewProvider,
} from "./types";
export { EXPLICIT_URL_RE, extractExplicitUrls, isSafeHttpsMediaUrl, trimUrlCandidate } from "./url-utils";

/**
 * 集中注册所有渲染进程链接预览平台 Provider。
 * 顺序决定设置页展示与多链接提取优先级。
 */
export const LINK_PREVIEW_PROVIDERS: readonly RendererLinkPreviewProvider[] = [
    githubLinkPreviewProvider,
    bilibiliLinkPreviewProvider,
    douyinLinkPreviewProvider,
    xiaohongshuLinkPreviewProvider,
    twitterLinkPreviewProvider,
    youtubeLinkPreviewProvider,
    weixinLinkPreviewProvider,
    tiebaLinkPreviewProvider,
    xiaoheiheLinkPreviewProvider,
    kuaishouLinkPreviewProvider,
    tiktokLinkPreviewProvider,
    pipixiaLinkPreviewProvider,
    zuiyouLinkPreviewProvider,
    coolapkLinkPreviewProvider,
    qqMusicLinkPreviewProvider,
    neteaseLinkPreviewProvider,
    steamLinkPreviewProvider,
    bangumiLinkPreviewProvider,
    doubanLinkPreviewProvider,
    arxivLinkPreviewProvider,
    huggingFaceLinkPreviewProvider,
    npmLinkPreviewProvider,
];

export function isLinkPreviewProviderEnabled(
    cfg: LinkCardsConfig,
    provider: Pick<RendererLinkPreviewProvider, "id" | "defaultEnabled">,
): boolean {
    const override = cfg.providers[provider.id];
    return typeof override === "boolean" ? override : provider.defaultEnabled;
}

export function getActiveLinkPreviewProviders(
    cfg: LinkCardsConfig,
): RendererLinkPreviewProvider[] {
    if (!cfg.enabled) {
        return [];
    }
    return LINK_PREVIEW_PROVIDERS.filter(provider => isLinkPreviewProviderEnabled(cfg, provider));
}

export function getRendererLinkPreviewProvider(
    id: LinkPreviewProviderId,
): RendererLinkPreviewProvider | undefined {
    return LINK_PREVIEW_PROVIDERS.find(provider => provider.id === id);
}

export interface CollectedLinkCard {
    compositeKey: string;
    provider: RendererLinkPreviewProvider;
    item: ExtractedLinkItem;
}

export function collectExtractedLinks(
    providers: readonly RendererLinkPreviewProvider[],
    baseCtx: Omit<LinkPreviewScanContext, "options">,
    providerOptions?: ReadonlyMap<string, Record<string, unknown>>,
    maxCards = 6,
): CollectedLinkCard[] {
    const out: CollectedLinkCard[] = [];
    const seen = new Set<string>();

    const pushItem = (provider: RendererLinkPreviewProvider, item: ExtractedLinkItem): boolean => {
        const compositeKey = `${provider.id}:${item.key}`;
        if (seen.has(compositeKey)) {
            return false;
        }
        seen.add(compositeKey);
        out.push({ compositeKey, provider, item });
        return out.length >= maxCards;
    };

    // 1. 先严格按显式链接在消息中的出现顺序逐条匹配平台
    for (const url of baseCtx.explicitUrls) {
        const singleUrlList = [url];
        for (const provider of providers) {
            const opts = providerOptions?.get(provider.id);
            if (!provider.matchesUrl(url, opts)) {
                continue;
            }
            const items = provider.extract({
                text: "",
                hrefs: singleUrlList,
                explicitUrls: singleUrlList,
                options: opts,
            });
            for (const item of items) {
                if (pushItem(provider, item)) {
                    return out;
                }
            }
            break;
        }
    }

    // 2. 再补齐仅靠正文规则提取的非显式链接（例如 GitHub 增强识别 `owner/repo`）
    if (baseCtx.text) {
        for (const provider of providers) {
            const items = provider.extract({
                ...baseCtx,
                hrefs: [],
                explicitUrls: [],
                options: providerOptions?.get(provider.id),
            });
            for (const item of items) {
                if (pushItem(provider, item)) {
                    return out;
                }
            }
        }
    }

    return out;
}
