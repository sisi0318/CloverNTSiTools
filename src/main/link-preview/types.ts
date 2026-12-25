import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderId,
    LinkPreviewProviderMeta,
} from "../../shared";
import type { MainFeatureEnv } from "../features/types";
import type { LinkPreviewHttpClient } from "./http";

export const SHARED_PROXY_PARTITION = "sitools-link-preview-shared";

export type CacheableLinkPreviewResult = Extract<
    LinkPreviewFetchResult<GenericLinkPreviewCardData>,
    { status: "ok" | "not-found" }
>;

export interface MainLinkPreviewFetchContext {
    readonly forceRefresh: boolean;
    /** 当前请求基准代际号；缓存失效时递增 */
    readonly generation: number;
    /** 读取该平台当前最新代际号 */
    getCurrentGeneration: () => number;
    /** 当 Provider 主动使用新凭证/代理重试时，将预期代际同步到最新值 */
    syncGeneration: () => number;
}

export interface MainLinkPreviewProviderContext {
    readonly env: MainFeatureEnv;
    readonly http: LinkPreviewHttpClient;
    /** 清空该平台的内存/磁盘缓存并递增代际号 */
    invalidateProviderCache: (providerId: LinkPreviewProviderId) => void;
    /** 读取该平台当前缓存代际号 */
    getProviderGeneration: (providerId: LinkPreviewProviderId) => number;
    /** 读取跨平台共享链接预览代理地址（空字符串表示沿用系统网络） */
    getSharedProxyAddress: () => string;
}

/**
 * 主进程链接预览平台 Provider 协议。
 * 新增平台（如 Bilibili / YouTube / X / Douyin 等）只需实现此接口并在
 * `src/main/link-preview/index.ts` 注册即可复用统一缓存、代理、去重与 IPC 通道。
 */
export interface MainLinkPreviewProvider {
    readonly id: LinkPreviewProviderId;
    readonly meta: LinkPreviewProviderMeta;
    init?: (ctx: MainLinkPreviewProviderContext) => void;
    dispose?: () => void;
    /**
     * 校验渲染进程传入的 target 并生成规范化缓存键（无需包含 providerId 前缀）。
     * 返回 `null` 时编排器直接返回 `{ status: "skipped" }`。
     */
    resolveCacheKey: (target: Record<string, unknown>, url: string) => string | null;
    /** 拉取并映射为统一的 GenericLinkPreviewCardData */
    fetchPreview: (
        target: Record<string, unknown>,
        url: string,
        reqCtx: MainLinkPreviewFetchContext,
    ) => Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>>;
    /** 若当前处于限流窗口内，返回解封时间戳（ms），供未命中缓存时快速失败 */
    getRateLimitResetAt?: () => number | null;
    /** 是否允许持久化到磁盘缓存（默认 true；含私有 Token 时可返回 false） */
    allowDiskCache?: () => boolean;
    /** 计算缓存 TTL（ms），默认 ok=15分钟、not-found=30秒 */
    getCacheTtlMs?: (
        result: CacheableLinkPreviewResult,
        target: Record<string, unknown>,
    ) => number;
    /** 从磁盘恢复缓存时的平台级数据校验 */
    validateCachedData?: (data: GenericLinkPreviewCardData) => boolean;
    /** 可选：返回平台专属代理配置（供图片反代复用） */
    getProxyConfig?: () => { proxyPartition: string; proxyAddress: string } | null;
}
