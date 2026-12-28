/** 链接预览平台标识；新增平台时只需追加字面量或在注册表注册 */
export type LinkPreviewProviderId =
    | "github"
    | "bilibili"
    | "twitter"
    | "youtube"
    | "weixin"
    | "tieba"
    | "douyin"
    | "xiaohongshu"
    | "tiktok"
    | "xiaoheihe"
    | "kuaishou"
    | "pipixia"
    | "zuiyou"
    | "coolapk"
    | "qqmusic"
    | "netease"
    | "steam"
    | "bangumi"
    | "douban"
    | "arxiv"
    | "huggingface"
    | "npm"
    | (string & {});

export type LinkPreviewBadgeTone =
    | "open"
    | "merged"
    | "closed"
    | "draft"
    | "neutral"
    | "accent"
    | "warn";

export type LinkPreviewIconName =
    | "link"
    | "repo"
    | "issue"
    | "pull"
    | "release"
    | "commit"
    | "profile"
    | "star"
    | "fork"
    | "comments"
    | "play"
    | "eye"
    | "like"
    | "video"
    | "image"
    | "article"
    | "music"
    | "globe"
    | "external"
    | "refresh";

export interface LinkPreviewMetricItem {
    icon?: LinkPreviewIconName;
    value: string;
    label: string;
    tone?: "default" | "add" | "delete" | "accent";
}

export interface LinkPreviewBarSegment {
    label: string;
    ratio: number;
    color: string;
    tooltip?: string;
}

/**
 * 跨平台统一的链接预览卡片数据模型。
 * 新平台（如 Bilibili / YouTube / X / Steam / ArXiv 等）只需在主进程返回此结构，
 * 即可直接复用渲染进程的通用卡片壳、轮播器、原生预览屏蔽与缓存机制。
 */
export interface GenericLinkPreviewCardData {
    providerId: LinkPreviewProviderId;
    providerLabel: string;
    kind: string;
    url: string;
    title: string;
    subtitle?: string;
    sourceText?: string;
    sourceIcon?: LinkPreviewIconName;
    description?: string;
    descriptionFormat?: "plain" | "markdown";
    avatarUrl?: string;
    avatarShape?: "square" | "circle" | "profile";
    thumbnailUrl?: string;
    badge?: {
        label: string;
        tone?: LinkPreviewBadgeTone;
    };
    byline?: string;
    timestamp?: string;
    footerTags?: string[];
    metrics?: LinkPreviewMetricItem[];
    accentBar?: LinkPreviewBarSegment[];
    /** 供平台专属渲染器使用的扩展字段（通用渲染器可忽略） */
    extra?: Record<string, unknown>;
}

export type LinkPreviewFetchResult<TData = GenericLinkPreviewCardData> =
    | { status: "ok"; data: TData }
    | { status: "not-found"; message?: string }
    | { status: "rate-limited"; resetAt?: number; message?: string }
    | { status: "skipped" }
    | { status: "error"; message?: string };

export interface LinkPreviewRequest {
    providerId: LinkPreviewProviderId;
    target: Record<string, unknown>;
    url: string;
    forceRefresh?: boolean;
}

export interface LinkPreviewImageRequest {
    url: string;
    providerId?: LinkPreviewProviderId;
}

export interface LinkPreviewImageResult {
    ok: boolean;
    dataUrl?: string;
}

export interface LinkPreviewProviderMeta {
    id: LinkPreviewProviderId;
    name: string;
    description: string;
    defaultEnabled: boolean;
    supportsProxy: boolean;
    supportsEnhanced?: boolean;
}

export interface LinkPreviewActionResult {
    ok: boolean;
    message: string;
}

/* ==================== GitHub 平台专属类型 ==================== */

export type GitHubPreviewKind =
    | "repo"
    | "issue"
    | "pull"
    | "release"
    | "commit"
    | "profile";

export type GitHubLinkTarget =
    | { kind: "repo"; owner: string; repo: string }
    | { kind: "issue"; owner: string; repo: string; number: number }
    | { kind: "pull"; owner: string; repo: string; number: number }
    | { kind: "release"; owner: string; repo: string; tag?: string }
    | { kind: "commit"; owner: string; repo: string; sha: string }
    | { kind: "profile"; login: string };

export interface GitHubLanguageShare {
    name: string;
    bytes: number;
}

export interface GitHubPreviewDetails {
    author?: string;
    date?: string;
    tag?: string;
    sha?: string;
    issueReason?: string;
    stars?: number;
    forks?: number;
    publicRepos?: number;
    followers?: number;
    comments?: number;
    additions?: number;
    deletions?: number;
    changedFiles?: number;
    labels?: string[];
    languages?: GitHubLanguageShare[];
    isOrg?: boolean;
    latest?: boolean;
}

export interface GitHubPreviewData {
    kind: GitHubPreviewKind;
    title: string;
    subtitle: string;
    description: string;
    url: string;
    status: string;
    avatarUrl: string;
    stats: string;
    details?: GitHubPreviewDetails;
}

export type GitHubPreviewResult =
    | { status: "ok"; data: GitHubPreviewData }
    | { status: "not-found" }
    | { status: "rate-limited"; resetAt?: number }
    | { status: "skipped" }
    | { status: "error" };

export interface GitHubLinkSettings {
    hasToken: boolean;
    enhanced: boolean;
    proxyAddress: string;
    rateLimitedUntil: number | null;
}

export interface GitHubActionResult {
    ok: boolean;
    message: string;
}
