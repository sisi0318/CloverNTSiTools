import type {
    GenericLinkPreviewCardData,
    LinkPreviewBadgeTone,
    LinkPreviewIconName,
    LinkPreviewProviderId,
} from "../../shared";

export interface LinkPreviewScanContext {
    /** 清理后的消息纯文本 */
    text: string;
    /** 消息内 <a> 标签提取的链接 */
    hrefs: string[];
    /** 预提取并去尾标点后的所有显式 http(s) URL */
    explicitUrls: string[];
    /** 平台专属运行时选项（例如 GitHub 的 `{ enhanced: true }`） */
    options?: Record<string, unknown>;
}

export interface ExtractedLinkItem<
    TTarget extends Record<string, unknown> = Record<string, unknown>,
> {
    providerId: LinkPreviewProviderId;
    /** 平台内唯一去重键 */
    key: string;
    url: string;
    target: TTarget;
    /**
     * 推测性匹配标记（例如 GitHub 增强识别提取的裸 `owner/repo` 短写）：
     * 预请求解析成功后才挂载卡片；若返回 404 / 限流 / 失败则静默忽略，不显示错误卡片且不触发消息高度抖动。
     */
    silentOnFailure?: boolean;
}

export interface LinkCardRenderHelpers {
    createEl: <K extends keyof HTMLElementTagNameMap>(
        tag: K,
        className: string,
        text?: string,
    ) => HTMLElementTagNameMap[K];
    appendIcon: (parent: HTMLElement, name: LinkPreviewIconName, className: string) => void;
    compactCount: (value: number) => string;
    relativeTime: (value: string) => string;
    makeBadge: (label: string, tone?: LinkPreviewBadgeTone) => HTMLSpanElement;
    makeSourceLine: (label: string, icon: LinkPreviewIconName) => HTMLDivElement;
    addLinkedTitle: (
        parent: HTMLElement,
        title: string,
        url: string,
        ariaLabel?: string,
    ) => HTMLAnchorElement;
    addDescription: (
        parent: HTMLElement,
        text: string,
        format?: "plain" | "markdown",
    ) => void;
    appendSafeAvatar: (
        parent: HTMLElement,
        url: string | undefined,
        fallbackText: string,
        shape?: "square" | "circle" | "profile",
        isSafeUrl?: (url: string) => boolean,
        providerId?: LinkPreviewProviderId,
    ) => void;
}

/**
 * 渲染进程链接预览平台 Provider 协议。
 * 新增平台只需：
 * 1. 实现 `matchesUrl` 与 `extract` 识别目标链接
 * 2. 如通用卡片样式满足需求，可省略 `renderContent` 直接复用默认卡片渲染器；
 *    如需专属排版（如 GitHub 语言占比条、视频时长角标等），可提供 `renderContent`
 * 3. 在 `src/renderer/link-preview/index.ts` 注册即可自动接入消息监听、原生预览屏蔽与设置页开关
 */
export interface RendererLinkPreviewProvider<
    TTarget extends Record<string, unknown> = Record<string, unknown>,
> {
    readonly id: LinkPreviewProviderId;
    readonly name: string;
    readonly description: string;
    readonly defaultEnabled: boolean;
    readonly loadingText?: string;
    readonly notFoundText?: string;
    readonly rateLimitedText?: string;
    readonly errorText?: string;
    /** 快速判断一个显式 URL 是否归本平台接管（用于决定是否隐藏 QQ 原生 .link-info） */
    matchesUrl: (url: string, options?: Record<string, unknown>) => boolean;
    /** 从消息文本与超链接中提取待预览条目 */
    extract: (ctx: LinkPreviewScanContext) => ExtractedLinkItem<TTarget>[];
    /** 可选：拉取平台运行时选项（如增强识别开关） */
    getRuntimeOptions?: () => Promise<Record<string, unknown>>;
    /** 可选：订阅平台自身设置变更以触发活跃消息卡片刷新 */
    subscribeChanges?: (onChange: () => void) => Promise<() => void>;
    /** 可选：自定义头像/缩略图 URL 白名单校验（默认允许任意 https URL） */
    isAllowedMediaUrl?: (url: string) => boolean;
    /** 可选：自定义卡片内部 DOM 渲染；未提供时自动使用通用卡片渲染器 */
    renderContent?: (
        card: HTMLElement,
        data: GenericLinkPreviewCardData,
        helpers: LinkCardRenderHelpers,
    ) => void;
}
