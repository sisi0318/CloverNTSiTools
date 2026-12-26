import type {
    GenericLinkPreviewCardData,
    GitHubActionResult,
    GitHubLanguageShare,
    GitHubLinkSettings,
    GitHubLinkTarget,
    GitHubPreviewData,
    GitHubPreviewDetails,
    GitHubPreviewKind,
    LinkPreviewBadgeTone,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type {
    CacheableLinkPreviewResult,
    MainLinkPreviewFetchContext,
    MainLinkPreviewProvider,
    MainLinkPreviewProviderContext,
} from "../types";

import { Buffer } from "node:buffer";
import { BRIDGE_RPC, BRIDGE_STREAM } from "../../../shared";
import { normalizeProxyAddress } from "../http";

const API_ORIGIN = "https://api.github.com";
const API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 12_000;
const LANGUAGES_TIMEOUT_MS = 6_000;
const CACHE_TTL_MS = 15 * 60_000;
const COMMIT_CACHE_TTL_MS = 60 * 60_000;
const NOT_FOUND_CACHE_TTL_MS = 5 * 60_000;
const MAX_MARKDOWN_PREVIEW_LENGTH = 4_000;

/** 保持原存储键不变，无缝继承已加密保存的 Token、增强模式和代理配置 */
const STORAGE_KEY_SETTINGS = "sitools-github-link-settings-v1";
const PROXY_PARTITION = "sitools-github-link-cards";

interface StoredAuthSettings {
    encryptedToken: string;
    enhanced: boolean;
    proxyAddress: string;
}

interface GitHubApiResponse {
    status: number;
    data: Record<string, unknown> | null;
    resetAt: number | null;
    rateLimited: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function asText(value: unknown, fallback = ""): string {
    return typeof value === "string" ? value : fallback;
}

function asInteger(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.max(0, Math.trunc(value))
        : 0;
}

function safeAvatar(value: unknown): string {
    if (typeof value !== "string") {
        return "";
    }
    try {
        const url = new URL(value);
        return url.protocol === "https:"
            && (url.hostname === "github.com" || url.hostname.endsWith(".githubusercontent.com"))
            ? url.href
            : "";
    }
    catch {
        return "";
    }
}

function isoDate(value: unknown): string | undefined {
    if (typeof value !== "string" || value.length > 40) {
        return undefined;
    }
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

function detailsNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
        ? value
        : undefined;
}

function detailsString(value: unknown, limit = 200): string | undefined {
    return typeof value === "string" && value.length > 0 && value.length <= limit
        ? value
        : undefined;
}

function detailsLabels(value: unknown): string[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const labels = value
        .slice(0, 3)
        .map(item => detailsString(typeof item === "string" ? item : asRecord(item).name))
        .filter((label): label is string => Boolean(label));
    return labels.length > 0 ? labels : undefined;
}

function compactDetails(details: GitHubPreviewDetails): GitHubPreviewDetails {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(details)) {
        if (v !== undefined) {
            out[k] = v;
        }
    }
    return out as GitHubPreviewDetails;
}

function parseGitHubTarget(raw: Record<string, unknown>): GitHubLinkTarget | null {
    const kind = raw.kind;
    if (kind === "profile") {
        const login = typeof raw.login === "string" ? raw.login : "";
        return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login)
            ? { kind: "profile", login }
            : null;
    }
    const owner = typeof raw.owner === "string" ? raw.owner : "";
    const repo = typeof raw.repo === "string" ? raw.repo : "";
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner)) {
        return null;
    }
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(repo) || repo === "." || repo === "..") {
        return null;
    }
    if (kind === "repo") {
        return { kind: "repo", owner, repo };
    }
    if (kind === "issue" || kind === "pull") {
        const number = typeof raw.number === "number" ? raw.number : Number.NaN;
        return Number.isSafeInteger(number) && number > 0 && number < 1e7
            ? { kind, owner, repo, number }
            : null;
    }
    if (kind === "commit") {
        const sha = typeof raw.sha === "string" ? raw.sha : "";
        return /^[a-f\d]{7,40}$/i.test(sha)
            ? { kind: "commit", owner, repo, sha }
            : null;
    }
    if (kind === "release") {
        if (raw.tag === undefined) {
            return { kind: "release", owner, repo };
        }
        const tag = typeof raw.tag === "string" ? raw.tag : "";
        return tag.length > 0 && tag.length <= 200 && !/[\r\n\0]/.test(tag)
            ? { kind: "release", owner, repo, tag }
            : null;
    }
    return null;
}

function targetPath(target: GitHubLinkTarget): string {
    if (target.kind === "profile") {
        return `/users/${encodeURIComponent(target.login)}`;
    }
    const base = `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;
    if (target.kind === "repo") {
        return base;
    }
    if (target.kind === "issue" || target.kind === "pull") {
        return `${base}/${target.kind === "issue" ? "issues" : "pulls"}/${target.number}`;
    }
    if (target.kind === "commit") {
        return `${base}/commits/${encodeURIComponent(target.sha)}`;
    }
    return target.tag === undefined
        ? `${base}/releases/latest`
        : `${base}/releases/tags/${encodeURIComponent(target.tag)}`;
}

function targetKey(target: GitHubLinkTarget): string {
    if (target.kind === "profile") {
        return JSON.stringify([target.kind, target.login.toLowerCase()]);
    }
    const base = [target.kind, target.owner.toLowerCase(), target.repo.toLowerCase()];
    if (target.kind === "repo") {
        return JSON.stringify(base);
    }
    if (target.kind === "issue" || target.kind === "pull") {
        return JSON.stringify([...base, target.number]);
    }
    if (target.kind === "commit") {
        return JSON.stringify([...base, target.sha.toLowerCase()]);
    }
    return JSON.stringify([...base, target.tag]);
}

function isPreviewKind(value: unknown): value is GitHubPreviewKind {
    return value === "repo"
        || value === "issue"
        || value === "pull"
        || value === "release"
        || value === "commit"
        || value === "profile";
}

function isGitHubPreviewDetails(value: unknown): value is GitHubPreviewDetails {
    const item = asRecord(value);
    const stringKeys = ["author", "date", "tag", "sha", "issueReason"] as const;
    const numberKeys = [
        "stars",
        "forks",
        "publicRepos",
        "followers",
        "comments",
        "additions",
        "deletions",
        "changedFiles",
    ] as const;

    for (const key of stringKeys) {
        const val = item[key];
        if (val !== undefined && (typeof val !== "string" || val.length > 200)) {
            return false;
        }
    }
    if (item.date !== undefined && Number.isNaN(Date.parse(String(item.date)))) {
        return false;
    }
    for (const key of numberKeys) {
        const val = item[key];
        if (val !== undefined && (typeof val !== "number" || !Number.isSafeInteger(val) || val < 0)) {
            return false;
        }
    }
    if (
        item.labels !== undefined
        && (
            !Array.isArray(item.labels)
            || item.labels.length > 3
            || item.labels.some(l => typeof l !== "string" || l.length > 200)
        )
    ) {
        return false;
    }
    if (
        item.languages !== undefined
        && (
            !Array.isArray(item.languages)
            || item.languages.length > 100
            || item.languages.some(lang => {
                const entry = asRecord(lang);
                return typeof entry.name !== "string"
                    || entry.name.length === 0
                    || entry.name.length > 100
                    || typeof entry.bytes !== "number"
                    || !Number.isSafeInteger(entry.bytes)
                    || entry.bytes <= 0;
            })
        )
    ) {
        return false;
    }
    if (item.isOrg !== undefined && typeof item.isOrg !== "boolean") {
        return false;
    }
    if (item.latest !== undefined && typeof item.latest !== "boolean") {
        return false;
    }
    return true;
}

function isGitHubPreview(value: unknown): value is GitHubPreviewData {
    const item = asRecord(value);
    return isPreviewKind(item.kind)
        && typeof item.title === "string"
        && typeof item.subtitle === "string"
        && typeof item.description === "string"
        && typeof item.url === "string"
        && typeof item.status === "string"
        && typeof item.avatarUrl === "string"
        && typeof item.stats === "string"
        && (item.details === undefined || isGitHubPreviewDetails(item.details));
}

function resetTimestamp(headers: Headers | null): number | null {
    const raw = headers?.get("x-ratelimit-reset");
    if (!raw || !/^\d+$/.test(raw)) {
        return null;
    }
    const parsed = Number(raw) * 1_000;
    return Number.isSafeInteger(parsed) ? parsed : null;
}

function parseBody(body: unknown): string {
    if (typeof body !== "string") {
        return "";
    }
    const normalized = body
        .replace(/\r\n?/g, "\n")
        .replace(/^(?:[ \t]*\n)+/, "")
        .replace(/(?:\n[ \t]*)+$/, "");
    if (normalized.length <= MAX_MARKDOWN_PREVIEW_LENGTH) {
        return normalized;
    }
    const contentLimit = MAX_MARKDOWN_PREVIEW_LENGTH - 2;
    const lineBreak = normalized.lastIndexOf("\n", contentLimit);
    const cutoff = lineBreak >= contentLimit / 2 ? lineBreak : contentLimit;
    return `${normalized.slice(0, cutoff)}\n…`;
}

function mapGitHubPreview(
    target: GitHubLinkTarget,
    rawValue: Record<string, unknown>,
    originalUrl: string,
    pullExtra?: Record<string, unknown>,
): GitHubPreviewData {
    const raw = asRecord(rawValue);
    const owner = asRecord(raw.owner);
    const author = asRecord(raw.user);
    const htmlUrl = asText(raw.html_url, originalUrl);
    const preview: GitHubPreviewData = {
        kind: target.kind,
        title: "",
        subtitle: "",
        description: "",
        url: htmlUrl.startsWith("https://github.com/") ? htmlUrl : originalUrl,
        status: "",
        avatarUrl: safeAvatar(owner.avatar_url ?? author.avatar_url),
        stats: "",
    };

    if (target.kind === "repo") {
        const repositoryOwner = asRecord(raw.owner);
        preview.title = asText(raw.full_name, `${target.owner}/${target.repo}`);
        preview.subtitle = asText(raw.language);
        preview.description = asText(raw.description).slice(0, 400);
        preview.status = raw.archived === true ? "已归档" : "";
        preview.stats = `★ ${asInteger(raw.stargazers_count)} · Fork ${asInteger(raw.forks_count)}`;
        preview.avatarUrl = safeAvatar(repositoryOwner.avatar_url);
        preview.details = compactDetails({
            author: detailsString(repositoryOwner.login) ?? target.owner,
            stars: asInteger(raw.stargazers_count),
            forks: asInteger(raw.forks_count),
        });
        return preview;
    }

    if (target.kind === "profile") {
        preview.title = asText(raw.name, asText(raw.login, target.login));
        preview.subtitle = `@${asText(raw.login, target.login)}`;
        preview.description = asText(raw.bio).slice(0, 400);
        preview.avatarUrl = safeAvatar(raw.avatar_url);
        preview.stats = `仓库 ${asInteger(raw.public_repos)} · 关注者 ${asInteger(raw.followers)}`;
        preview.details = compactDetails({
            author: asText(raw.login, target.login),
            publicRepos: asInteger(raw.public_repos),
            followers: asInteger(raw.followers),
            isOrg: asText(raw.type) === "Organization",
        });
        return preview;
    }

    if (target.kind === "issue" || target.kind === "pull") {
        const pull = target.kind === "pull" ? asRecord(pullExtra ?? raw) : {};
        const state = asText(pull.state, asText(raw.state));
        const issueLabels = detailsLabels(raw.labels);
        preview.title = asText(raw.title, "未命名条目");
        preview.subtitle = `${target.owner}/${target.repo} #${target.number} · ${asText(author.login)}`;
        preview.description = parseBody(raw.body);
        preview.status = pull.merged === true
            ? "已合并"
            : pull.draft === true
                ? "草稿"
                : state === "closed"
                    ? "已关闭"
                    : "进行中";
        const labels = issueLabels?.join(", ") ?? "";
        const changes = pull.additions !== undefined || pull.deletions !== undefined
            ? ` · +${asInteger(pull.additions)} / -${asInteger(pull.deletions)}`
            : "";
        preview.stats = `评论 ${asInteger(raw.comments)}${labels ? ` · ${labels}` : ""}${changes}`;
        preview.avatarUrl = safeAvatar(author.avatar_url);
        preview.details = compactDetails({
            author: detailsString(author.login),
            date: isoDate(raw.created_at),
            comments: asInteger(raw.comments) + (target.kind === "pull" ? asInteger(raw.review_comments) : 0),
            labels: issueLabels,
            additions: detailsNumber(pull.additions),
            deletions: detailsNumber(pull.deletions),
            changedFiles: detailsNumber(pull.changed_files),
            issueReason: detailsString(raw.state_reason),
        });
        return preview;
    }

    if (target.kind === "release") {
        const releaseAuthor = asRecord(raw.author);
        preview.title = asText(raw.name, asText(raw.tag_name, "Release"));
        preview.subtitle = `${target.owner}/${target.repo} · ${asText(raw.tag_name)}`;
        preview.description = parseBody(raw.body);
        preview.status = raw.prerelease === true ? "预发布" : "Release";
        preview.avatarUrl = safeAvatar(releaseAuthor.avatar_url);
        preview.details = compactDetails({
            author: detailsString(releaseAuthor.login) ?? target.owner,
            date: isoDate(raw.published_at) ?? isoDate(raw.created_at),
            tag: detailsString(raw.tag_name, 200),
            latest: target.tag === undefined && raw.prerelease !== true,
        });
        return preview;
    }

    // commit
    const commit = asRecord(raw.commit);
    const authorInfo = asRecord(commit.author);
    const commitAuthor = asRecord(raw.author);
    const message = asText(commit.message, "Commit");
    preview.title = message.split(/\r?\n/, 1)[0]!.slice(0, 180);
    preview.subtitle = `${target.owner}/${target.repo} · ${target.sha.slice(0, 10)}`;
    preview.description = message.slice(preview.title.length).trim().slice(0, 400);
    preview.status = asText(
        commitAuthor.login,
        asText(authorInfo.name, asText(asRecord(commit.committer).name)),
    );
    preview.avatarUrl = safeAvatar(commitAuthor.avatar_url);
    preview.stats = `提交 ${asText(authorInfo.date, "")}`;
    preview.details = compactDetails({
        author: detailsString(preview.status),
        date: isoDate(authorInfo.date),
        sha: detailsString(raw.sha, 40) ?? target.sha,
        additions: detailsNumber(asRecord(raw.stats).additions),
        deletions: detailsNumber(asRecord(raw.stats).deletions),
    });
    return preview;
}

function compactCount(value: number): string {
    if (value >= 1e6) {
        return `${(value / 1e6).toFixed(1).replace(/\.0$/, "")}m`;
    }
    if (value >= 1e3) {
        return `${(value / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return String(value);
}

function toGenericCardData(data: GitHubPreviewData): GenericLinkPreviewCardData {
    const details = data.details;
    const metrics: LinkPreviewMetricItem[] = [];
    let badge: { label: string; tone?: LinkPreviewBadgeTone } | undefined;

    if (data.kind === "repo") {
        if (details?.stars !== undefined) {
            metrics.push({ icon: "star", value: compactCount(details.stars), label: "Stars" });
        }
        if (details?.forks !== undefined) {
            metrics.push({ icon: "fork", value: compactCount(details.forks), label: "Forks" });
        }
        if (data.status) {
            badge = { label: data.status, tone: "neutral" };
        }
    }
    else if (data.kind === "profile") {
        if (details?.publicRepos !== undefined) {
            metrics.push({ icon: "repo", value: compactCount(details.publicRepos), label: "公开仓库" });
        }
        if (details?.followers !== undefined) {
            metrics.push({ icon: "profile", value: compactCount(details.followers), label: "关注者" });
        }
        if (details?.isOrg) {
            badge = { label: "组织", tone: "neutral" };
        }
    }
    else if (data.kind === "issue" || data.kind === "pull") {
        if (details?.comments !== undefined) {
            metrics.push({ icon: "comments", value: compactCount(details.comments), label: "评论" });
        }
        if (data.kind === "pull") {
            if (details?.additions) {
                metrics.push({ value: `+${compactCount(details.additions)}`, label: "新增", tone: "add" });
            }
            if (details?.deletions) {
                metrics.push({ value: `−${compactCount(details.deletions)}`, label: "删除", tone: "delete" });
            }
        }
        if (details?.issueReason === "completed") {
            badge = { label: "Completed", tone: "merged" };
        }
        else if (details?.issueReason === "not_planned") {
            badge = { label: "Not planned", tone: "closed" };
        }
        else if (data.status === "已合并") {
            badge = { label: "Merged", tone: "merged" };
        }
        else if (data.status === "草稿") {
            badge = { label: "Draft", tone: "draft" };
        }
        else if (data.status === "已关闭") {
            badge = { label: "Closed", tone: "closed" };
        }
        else {
            badge = { label: "Open", tone: "open" };
        }
    }
    else if (data.kind === "release") {
        const tag = details?.tag || data.subtitle.split(" · ").at(-1) || "Release";
        badge = {
            label: `${details?.latest ? "★ " : ""}${tag}`,
            tone: details?.latest ? "open" : "neutral",
        };
    }
    else if (data.kind === "commit") {
        const sha = details?.sha || data.subtitle.split(" · ").at(-1) || "";
        badge = { label: sha.slice(0, 7), tone: "neutral" };
        if (details?.additions) {
            metrics.push({ value: `+${compactCount(details.additions)}`, label: "新增", tone: "add" });
        }
        if (details?.deletions) {
            metrics.push({ value: `−${compactCount(details.deletions)}`, label: "删除", tone: "delete" });
        }
    }

    return {
        providerId: "github",
        providerLabel: "GitHub",
        kind: data.kind,
        url: data.url,
        title: data.title,
        subtitle: data.subtitle || undefined,
        sourceText: data.kind === "repo" || data.kind === "profile"
            ? undefined
            : data.subtitle.split(" · ")[0] ?? data.subtitle,
        sourceIcon: data.kind,
        description: data.description || undefined,
        descriptionFormat: "markdown",
        avatarUrl: data.avatarUrl || undefined,
        avatarShape: data.kind === "profile" ? "profile" : "square",
        badge,
        byline: data.kind !== "repo" && data.kind !== "profile" ? details?.author : undefined,
        timestamp: details?.date,
        footerTags: details?.labels,
        metrics: metrics.length > 0 ? metrics : undefined,
        extra: {
            github: data,
        },
    };
}

export class GitHubLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "github";
    readonly meta: LinkPreviewProviderMeta = {
        id: "github",
        name: "GitHub",
        description: "仓库、Issue、Pull Request、Release、Commit 与用户主页预览",
        defaultEnabled: true,
        supportsProxy: true,
        supportsEnhanced: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;
    private storedSettings: StoredAuthSettings = {
        encryptedToken: "",
        enhanced: false,
        proxyAddress: "",
    };
    private token = "";
    private rateLimitedUntil: number | null = null;
    /** 冷启动阶段 safeStorage 尚未就绪时延后解密，待 app ready 或首次访问时自动完成 */
    private pendingTokenDecrypt = false;
    private disposed = false;
    private stopAppReady: (() => void) | null = null;
    private stopCtxReady: (() => void) | null = null;

    init(providerCtx: MainLinkPreviewProviderContext): void {
        this.providerCtx = providerCtx;
        this.disposed = false;
        const { ctx } = providerCtx.env;

        this.loadAuthSettings();

        if (this.pendingTokenDecrypt) {
            this.stopAppReady = ctx.app.on("ready", () => {
                if (!this.disposed) {
                    this.tryDecryptPendingToken(true);
                }
            });
            const maybeStop = ctx.onReady(() => {
                if (!this.disposed) {
                    this.tryDecryptPendingToken(true);
                }
            }) as unknown;
            this.stopCtxReady = typeof maybeStop === "function" ? (maybeStop as () => void) : null;
        }

        ctx.bridge.createStream(BRIDGE_STREAM.GITHUB_LINK_SETTINGS_CHANGED, {
            exposure: "renderer",
            capacity: 8,
            maxBatchSize: 1,
            overflow: "coalesceLatest",
        });

        ctx.bridge.handle(
            BRIDGE_RPC.GET_GITHUB_LINK_SETTINGS,
            (): GitHubLinkSettings => this.getSettings(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.TEST_GITHUB_TOKEN,
            (candidate: string): Promise<GitHubActionResult> => this.testToken(candidate),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SAVE_GITHUB_TOKEN,
            async (candidate: string): Promise<GitHubActionResult> => {
                const res = await this.saveToken(candidate);
                if (res.ok) {
                    this.publishSettings();
                }
                return res;
            },
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.CLEAR_GITHUB_TOKEN,
            (): GitHubLinkSettings => {
                const res = this.clearToken();
                this.publishSettings();
                return res;
            },
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_GITHUB_ENHANCED,
            (enabled: boolean): GitHubLinkSettings => {
                const res = this.setEnhanced(enabled);
                this.publishSettings();
                return res;
            },
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_GITHUB_PROXY,
            async (address: string): Promise<GitHubActionResult> => {
                const res = await this.setProxy(address);
                if (res.ok) {
                    this.publishSettings();
                }
                return res;
            },
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        this.stopAppReady?.();
        this.stopAppReady = null;
        this.stopCtxReady?.();
        this.stopCtxReady = null;
        this.pendingTokenDecrypt = false;
        try {
            this.providerCtx?.env.ctx.bridge.closeStream(
                BRIDGE_STREAM.GITHUB_LINK_SETTINGS_CHANGED,
            );
        }
        catch {}
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const target = parseGitHubTarget(rawTarget);
        return target ? targetKey(target) : null;
    }

    getRateLimitResetAt(): number | null {
        return this.rateLimitedUntil && this.rateLimitedUntil > Date.now()
            ? this.rateLimitedUntil
            : null;
    }

    allowDiskCache(): boolean {
        this.tryDecryptPendingToken(false);
        // 含 Token（含冷启动待解密的已存 Token）时不落盘缓存，避免私有仓库信息写入本地磁盘
        return this.token.length === 0 && !this.storedSettings.encryptedToken;
    }

    getCacheTtlMs(
        result: CacheableLinkPreviewResult,
        rawTarget: Record<string, unknown>,
    ): number {
        if (result.status === "not-found") {
            return NOT_FOUND_CACHE_TTL_MS;
        }
        return rawTarget.kind === "commit" ? COMMIT_CACHE_TTL_MS : CACHE_TTL_MS;
    }

    validateCachedData(data: GenericLinkPreviewCardData): boolean {
        return isGitHubPreview(data.extra?.github);
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
        reqCtx: MainLinkPreviewFetchContext,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        this.tryDecryptPendingToken(false);
        const target = parseGitHubTarget(rawTarget);
        if (!target) {
            return { status: "skipped" };
        }
        return this.loadPreview(
            target,
            targetPath(target),
            originalUrl,
            reqCtx,
            reqCtx.generation,
            this.token,
            false,
        );
    }

    private secureStorageAvailable(): boolean {
        try {
            const safeStorage = this.providerCtx.env.ctx.electron.safeStorage;
            if (!safeStorage.isEncryptionAvailable()) {
                return false;
            }
            if (process.platform !== "linux") {
                return true;
            }
            const getter = safeStorage.getSelectedStorageBackend;
            const backend = typeof getter === "function" ? getter.call(safeStorage) : undefined;
            return backend === "gnome_libsecret"
                || backend === "kwallet"
                || backend === "kwallet5"
                || backend === "kwallet6";
        }
        catch {
            return false;
        }
    }

    private loadAuthSettings(): void {
        const { storage } = this.providerCtx.env.ctx;
        try {
            const raw = asRecord(storage.get(STORAGE_KEY_SETTINGS));
            const encryptedToken = typeof raw.encryptedToken === "string" ? raw.encryptedToken : "";
            const enhanced = raw.enhanced === true;
            const proxyAddress = normalizeProxyAddress(raw.proxyAddress) ?? "";
            this.storedSettings = { encryptedToken, enhanced, proxyAddress };
            this.pendingTokenDecrypt = Boolean(
                encryptedToken && /^[A-Za-z0-9+/]+={0,2}$/.test(encryptedToken),
            );
            this.tryDecryptPendingToken(false);
        }
        catch {
            this.token = "";
            this.pendingTokenDecrypt = false;
        }
    }

    private tryDecryptPendingToken(notify: boolean): void {
        if (!this.pendingTokenDecrypt) {
            return;
        }
        const encryptedToken = this.storedSettings.encryptedToken;
        if (!encryptedToken || !/^[A-Za-z0-9+/]+={0,2}$/.test(encryptedToken)) {
            this.pendingTokenDecrypt = false;
            return;
        }
        if (!this.secureStorageAvailable()) {
            return;
        }
        this.pendingTokenDecrypt = false;
        this.stopAppReady?.();
        this.stopAppReady = null;

        const { logger, electron } = this.providerCtx.env.ctx;
        try {
            this.token = electron.safeStorage.decryptString(
                Buffer.from(encryptedToken, "base64"),
            );
            if (notify && this.token.length > 0) {
                this.providerCtx.invalidateProviderCache(this.id);
                this.publishSettings();
            }
        }
        catch {
            this.token = "";
            logger.warn("GitHub Token 无法解密，已按空值处理");
        }
    }

    private saveAuthSettings(): void {
        try {
            const { storage } = this.providerCtx.env.ctx;
            storage.set(STORAGE_KEY_SETTINGS, this.storedSettings);
            storage.flush?.();
        }
        catch {
            this.providerCtx.env.ctx.logger.warn("GitHub 链接卡片设置保存失败");
        }
    }

    private publishSettings(): void {
        try {
            this.providerCtx.env.ctx.bridge.pushStream(
                BRIDGE_STREAM.GITHUB_LINK_SETTINGS_CHANGED,
                this.getSettings(),
            );
        }
        catch {}
    }

    private getSettings(): GitHubLinkSettings {
        this.tryDecryptPendingToken(false);
        const now = Date.now();
        return {
            hasToken: this.token.length > 0,
            enhanced: this.storedSettings.enhanced && this.token.length > 0,
            proxyAddress: this.storedSettings.proxyAddress,
            rateLimitedUntil: this.rateLimitedUntil && this.rateLimitedUntil > now
                ? this.rateLimitedUntil
                : null,
        };
    }

    getProxyConfig(): { proxyPartition: string; proxyAddress: string } | null {
        const addr = normalizeProxyAddress(this.storedSettings.proxyAddress) ?? "";
        return addr ? { proxyPartition: PROXY_PARTITION, proxyAddress: addr } : null;
    }

    private async requestGitHubApi(
        path: string,
        providedToken = this.token,
        options: {
            recordRateLimit?: boolean;
            generation?: number;
            timeoutMs?: number;
            retries?: number;
        } = {},
    ): Promise<GitHubApiResponse> {
        if (!path.startsWith("/")) {
            return { status: 400, data: null, resetAt: null, rateLimited: false };
        }
        const headers: Record<string, string> = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": API_VERSION,
            "User-Agent": "CloverNT-SiTools",
        };
        if (providedToken) {
            headers.Authorization = `Bearer ${providedToken}`;
        }

        const effectiveProxy = this.storedSettings.proxyAddress
            || this.providerCtx.getSharedProxyAddress();
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(
            API_ORIGIN + path,
            {
                headers,
                proxyPartition: this.storedSettings.proxyAddress
                    ? PROXY_PARTITION
                    : "sitools-link-preview-shared",
                proxyAddress: effectiveProxy,
                timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS,
                retries: options.retries ?? 1,
                allowedRedirectOrigins: [API_ORIGIN],
                shouldAbort: () =>
                    options.generation !== undefined
                    && options.generation !== this.providerCtx.getProviderGeneration(this.id),
            },
        );

        const resetAt = resetTimestamp(res.headers);
        const remaining = res.headers?.get("x-ratelimit-remaining");
        const rateLimited = res.status === 429 || (res.status === 403 && remaining === "0");
        const shouldRecordRateLimit = options.recordRateLimit !== false
            && (
                options.generation === undefined
                || options.generation === this.providerCtx.getProviderGeneration(this.id)
            );
        if (rateLimited && shouldRecordRateLimit) {
            this.rateLimitedUntil = resetAt ?? Date.now() + 60_000;
        }

        return {
            status: res.status,
            data: res.ok && res.data && typeof res.data === "object" && !Array.isArray(res.data)
                ? res.data
                : null,
            resetAt,
            rateLimited,
        };
    }

    private async testToken(candidate: string): Promise<GitHubActionResult> {
        const clean = typeof candidate === "string" ? candidate.trim() : "";
        if (clean.length < 10 || clean.length > 500 || /\s/.test(clean)) {
            return { ok: false, message: "Token 格式不正确" };
        }
        const response = await this.requestGitHubApi("/user", clean, { recordRateLimit: false });
        if (response.status === 200 && response.data) {
            const login = asText(response.data.login);
            return { ok: true, message: login ? `Token 有效（@${login}）` : "Token 有效" };
        }
        if (response.rateLimited) {
            return { ok: false, message: "GitHub API 已限流" };
        }
        if (response.status === 401) {
            return { ok: false, message: "Token 无效或已过期" };
        }
        if (response.status === 403) {
            return { ok: false, message: "Token 权限不足或请求受限" };
        }
        return { ok: false, message: "Token 测试失败，请检查网络或代理后重试" };
    }

    private async saveToken(candidate: string): Promise<GitHubActionResult> {
        const clean = typeof candidate === "string" ? candidate.trim() : "";
        const tested = await this.testToken(clean);
        if (!tested.ok) {
            return tested;
        }
        if (!this.secureStorageAvailable()) {
            return { ok: false, message: "系统安全存储不可用，未保存 Token" };
        }
        try {
            const encrypted = this.providerCtx.env.ctx.electron.safeStorage.encryptString(clean);
            this.pendingTokenDecrypt = false;
            this.stopAppReady?.();
            this.stopAppReady = null;
            this.storedSettings.encryptedToken = Buffer.from(encrypted).toString("base64");
            this.token = clean;
            this.rateLimitedUntil = null;
            this.saveAuthSettings();
            this.providerCtx.invalidateProviderCache(this.id);
            return { ok: true, message: "Token 已加密保存到本地" };
        }
        catch {
            return { ok: false, message: "安全存储失败，未保存 Token" };
        }
    }

    private clearToken(): GitHubLinkSettings {
        this.pendingTokenDecrypt = false;
        this.stopAppReady?.();
        this.stopAppReady = null;
        this.token = "";
        this.storedSettings.encryptedToken = "";
        this.storedSettings.enhanced = false;
        this.rateLimitedUntil = null;
        this.saveAuthSettings();
        this.providerCtx.invalidateProviderCache(this.id);
        return this.getSettings();
    }

    private setEnhanced(enabled: boolean): GitHubLinkSettings {
        this.tryDecryptPendingToken(false);
        this.storedSettings.enhanced = Boolean(enabled) && this.token.length > 0;
        this.saveAuthSettings();
        return this.getSettings();
    }

    private async setProxy(value: string): Promise<GitHubActionResult> {
        const normalized = normalizeProxyAddress(value);
        if (normalized === null) {
            return {
                ok: false,
                message: "代理地址格式无效，请填写主机名或 IP 加端口，例如 127.0.0.1:7890",
            };
        }
        if (normalized === this.storedSettings.proxyAddress) {
            return {
                ok: true,
                message: normalized ? "代理设置未变更" : "已使用默认网络",
            };
        }
        try {
            await this.providerCtx.http.configureProxySession(PROXY_PARTITION, normalized);
            this.storedSettings.proxyAddress = normalized;
            this.saveAuthSettings();
            this.providerCtx.invalidateProviderCache(this.id);
            return {
                ok: true,
                message: normalized ? "GitHub 请求代理已保存" : "GitHub 请求已恢复默认网络",
            };
        }
        catch {
            return { ok: false, message: "代理设置失败，原配置保持不变" };
        }
    }

    private async loadPreview(
        target: GitHubLinkTarget,
        path: string,
        originalUrl: string,
        reqCtx: MainLinkPreviewFetchContext,
        generation: number,
        requestToken: string,
        generationRetried: boolean,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const response = await this.requestGitHubApi(path, requestToken, {
            generation,
            retries: 1,
        });

        if (generation !== reqCtx.getCurrentGeneration()) {
            if (!generationRetried) {
                const nextGen = reqCtx.syncGeneration();
                return this.loadPreview(
                    target,
                    path,
                    originalUrl,
                    reqCtx,
                    nextGen,
                    this.token,
                    true,
                );
            }
            return { status: "error" };
        }

        if (response.rateLimited) {
            return {
                status: "rate-limited",
                resetAt: this.rateLimitedUntil ?? undefined,
                message: "GitHub API 当前限流，普通链接仍可直接打开",
            };
        }
        if (response.status === 404) {
            return {
                status: "not-found",
                message: "GitHub API 返回 404，请检查链接路径或 Token 的仓库访问权限",
            };
        }
        if (response.status !== 200 || !response.data) {
            this.providerCtx.env.ctx.logger.debug(
                `GitHub preview failed (${path}): status=${response.status}`,
            );
            return { status: "error" };
        }

        let pullData: Record<string, unknown> | undefined;
        let previewTarget: GitHubLinkTarget = target;
        if (target.kind === "pull") {
            pullData = response.data;
        }
        else if (target.kind === "issue" && response.data.pull_request !== undefined) {
            const pullTarget: GitHubLinkTarget = { ...target, kind: "pull" };
            const pullResponse = await this.requestGitHubApi(
                targetPath(pullTarget),
                requestToken,
                {
                    generation,
                    retries: 1,
                },
            );
            if (generation !== reqCtx.getCurrentGeneration()) {
                return { status: "error" };
            }
            if (pullResponse.rateLimited) {
                return {
                    status: "rate-limited",
                    resetAt: this.rateLimitedUntil ?? undefined,
                    message: "GitHub API 当前限流，普通链接仍可直接打开",
                };
            }
            if (pullResponse.status === 200 && pullResponse.data) {
                pullData = pullResponse.data;
                previewTarget = pullTarget;
            }
        }

        let languages: GitHubLanguageShare[] | undefined;
        if (target.kind === "repo" && typeof response.data.languages_url === "string") {
            const languageResponse = await this.requestGitHubApi(`${path}/languages`, requestToken, {
                generation,
                timeoutMs: LANGUAGES_TIMEOUT_MS,
                retries: 0,
                recordRateLimit: false,
            });
            if (
                generation === reqCtx.getCurrentGeneration()
                && languageResponse.status === 200
                && languageResponse.data
            ) {
                languages = Object.entries(languageResponse.data)
                    .filter((entry): entry is [string, number] =>
                        typeof entry[1] === "number"
                        && Number.isSafeInteger(entry[1])
                        && entry[1] > 0,
                    )
                    .sort((left, right) => right[1] - left[1])
                    .slice(0, 100)
                    .map(([name, bytes]) => ({
                        name: name.slice(0, 100),
                        bytes,
                    }));
            }
        }

        const githubData = mapGitHubPreview(previewTarget, response.data, originalUrl, pullData);
        if (languages?.length && githubData.kind === "repo") {
            githubData.details = {
                ...githubData.details,
                languages,
            };
        }

        return {
            status: "ok",
            data: toGenericCardData(githubData),
        };
    }
}
