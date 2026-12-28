import type { MainLinkPreviewProvider } from "./types";

import { ArxivLinkPreviewProvider } from "./providers/arxiv";
import { BangumiLinkPreviewProvider } from "./providers/bangumi";
import { BilibiliLinkPreviewProvider } from "./providers/bilibili";
import { CoolapkLinkPreviewProvider } from "./providers/coolapk";
import { DoubanLinkPreviewProvider } from "./providers/douban";
import { DouyinLinkPreviewProvider } from "./providers/douyin";
import { GitHubLinkPreviewProvider } from "./providers/github";
import { HuggingFaceLinkPreviewProvider } from "./providers/huggingface";
import { KuaishouLinkPreviewProvider } from "./providers/kuaishou";
import { NeteaseLinkPreviewProvider } from "./providers/netease";
import { NpmLinkPreviewProvider } from "./providers/npm";
import { PipixiaLinkPreviewProvider } from "./providers/pipixia";
import { QqMusicLinkPreviewProvider } from "./providers/qqmusic";
import { SteamLinkPreviewProvider } from "./providers/steam";
import { TiebaLinkPreviewProvider } from "./providers/tieba";
import { TikTokLinkPreviewProvider } from "./providers/tiktok";
import { TwitterLinkPreviewProvider } from "./providers/twitter";
import { WeixinLinkPreviewProvider } from "./providers/weixin";
import { XiaoheiheLinkPreviewProvider } from "./providers/xiaoheihe";
import { XiaohongshuLinkPreviewProvider } from "./providers/xiaohongshu";
import { YouTubeLinkPreviewProvider } from "./providers/youtube";
import { ZuiyouLinkPreviewProvider } from "./providers/zuiyou";

export { LinkPreviewCache } from "./cache";
export { DEFAULT_DESKTOP_UA, hostMatches, LinkPreviewHttpClient, normalizeProxyAddress } from "./http";
export { SHARED_PROXY_PARTITION } from "./types";
export type {
    CacheableLinkPreviewResult,
    MainLinkPreviewFetchContext,
    MainLinkPreviewProvider,
    MainLinkPreviewProviderContext,
} from "./types";

/**
 * 集中注册所有主进程链接预览平台 Provider。
 */
export function createMainLinkPreviewProviders(): MainLinkPreviewProvider[] {
    return [
        new GitHubLinkPreviewProvider(),
        new BilibiliLinkPreviewProvider(),
        new DouyinLinkPreviewProvider(),
        new XiaohongshuLinkPreviewProvider(),
        new TwitterLinkPreviewProvider(),
        new YouTubeLinkPreviewProvider(),
        new WeixinLinkPreviewProvider(),
        new TiebaLinkPreviewProvider(),
        new XiaoheiheLinkPreviewProvider(),
        new KuaishouLinkPreviewProvider(),
        new TikTokLinkPreviewProvider(),
        new PipixiaLinkPreviewProvider(),
        new ZuiyouLinkPreviewProvider(),
        new CoolapkLinkPreviewProvider(),
        new QqMusicLinkPreviewProvider(),
        new NeteaseLinkPreviewProvider(),
        new SteamLinkPreviewProvider(),
        new BangumiLinkPreviewProvider(),
        new DoubanLinkPreviewProvider(),
        new ArxivLinkPreviewProvider(),
        new HuggingFaceLinkPreviewProvider(),
        new NpmLinkPreviewProvider(),
    ];
}
