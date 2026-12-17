import type { MainLinkPreviewProvider } from "./types";

import { BilibiliLinkPreviewProvider } from "./providers/bilibili";
import { CoolapkLinkPreviewProvider } from "./providers/coolapk";
import { DouyinLinkPreviewProvider } from "./providers/douyin";
import { GitHubLinkPreviewProvider } from "./providers/github";
import { KuaishouLinkPreviewProvider } from "./providers/kuaishou";
import { NeteaseLinkPreviewProvider } from "./providers/netease";
import { PipixiaLinkPreviewProvider } from "./providers/pipixia";
import { QqMusicLinkPreviewProvider } from "./providers/qqmusic";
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
    ];
}
