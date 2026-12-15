import type { Session } from "electron";
import type {
    GitHubActionResult,
    GitHubLanguageShare,
    GitHubLinkSettings,
    GitHubLinkTarget,
    GitHubPreviewData,
    GitHubPreviewDetails,
    GitHubPreviewKind,
    GitHubPreviewResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import { BRIDGE_RPC, BRIDGE_STREAM } from "../../shared";

const API_ORIGIN = "https://api.github.com";
const API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 12_000;
const LANGUAGES_TIMEOUT_MS = 6_000;
const RETRY_DELAY_MS = 350;
const MAX_SAME_ORIGIN_REDIRECTS = 2;
const CACHE_TTL_MS = 15 * 60_000;
const COMMIT_CACHE_TTL_MS = 60 * 60_000;
const NOT_FOUND_CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 200;
const MAX_MARKDOWN_PREVIEW_LENGTH = 4_000;
const MAX_RESPONSE_BYTES = 1_000_000;

const STORAGE_KEY_SETTINGS = "sitools-github-link-settings-v1";
const STORAGE_KEY_CACHE = "sitools-github-preview-cache-v1";
const CACHE_SCHEMA_VERSION = 2;

interface StoredAuthSettings {
    encryptedToken: string;
    enhanced: boolean;
    proxyAddress: string;
}

interface CacheEntry {
    expiresAt: number;
    result: Extract<GitHubPreviewResult, { status: "ok" | "not-found" }>;
}

interface PersistedCacheEntry extends CacheEntry {
    key: string;
}

interface PersistedCacheEnvelope {
    version: number;
    entries: PersistedCacheEntry[];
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

function normalizeProxyAddress(value: unknown): string | null {
    if (typeof value !== "string") {
        return null;
    }
    const candidate = value.trim();
    if (!candidate) {
        return "";
    }
    if (candidate.length > 255 || /[\s@\\]/.test(candidate)) {
        return null;
    }
    const scheme = candidate.match(/^([a-z][a-z\d+.-]*):\/\//i)?.[1]?.toLowerCase();
    if (scheme && !["http", "https", "socks4", "socks5"].includes(scheme)) {
        return null;
    }
    if (!scheme && /[/?#]/.test(candidate)) {
        return null;
    }
    try {
        const url = new URL(scheme ? candidate : `http://${candidate}`);
        const port = Number(url.port);
        if (!url.hostname || !url.port || !Number.isInteger(port) || port < 1 || port > 65535) {
            return null;
        }
        const validPath = url.pathname === "/"
            || (["socks4", "socks5"].includes(scheme ?? "") && url.pathname === "");
        if (url.username || url.password || !validPath || url.search || url.hash) {
            return null;
        }
        return (scheme ? `${url.protocol}//` : "") + url.host;
    }
    catch {
        return null;
    }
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

function targetPath(target: GitHubLinkTarget): string | null {
    if (!target || typeof target !== "object") {
        return null;
    }
    if (target.kind === "profile") {
        return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(target.login)
            ? `/users/${encodeURIComponent(target.login)}`
            : null;
    }
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(target.owner)) {
        return null;
    }
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(target.repo) || target.repo === "." || target.repo === "..") {
        return null;
    }
    const base = `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;
    if (target.kind === "repo") {
        return base;
    }
    if (target.kind === "issue" || target.kind === "pull") {
        return Number.isSafeInteger(target.number) && target.number > 0 && target.number < 1e7
            ? `${base}/${target.kind === "issue" ? "issues" : "pulls"}/${target.number}`
            : null;
    }
    if (target.kind === "commit") {
        return /^[a-f\d]{7,40}$/i.test(target.sha)
            ? `${base}/commits/${encodeURIComponent(target.sha)}`
            : null;
    }
    if (target.kind === "release") {
        if (target.tag === undefined) {
            return `${base}/releases/latest`;
        }
        return target.tag.length > 0 && target.tag.length <= 200 && !/[\r\n\0]/.test(target.tag)
            ? `${base}/releases/tags/${encodeURIComponent(target.tag)}`
            : null;
    }
    return null;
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

function isPersistedResult(
    value: unknown,
): value is Extract<GitHubPreviewResult, { status: "ok" | "not-found" }> {
    const result = asRecord(value);
    if (result.status === "not-found") {
        return true;
    }
    return result.status === "ok" && isGitHubPreview(result.data);
}

function isPersistedEntry(value: unknown): value is PersistedCacheEntry {
    const entry = asRecord(value);
    return typeof entry.key === "string"
        && entry.key.length > 0
        && entry.key.length <= 512
        && typeof entry.expiresAt === "number"
        && Number.isSafeInteger(entry.expiresAt)
        && entry.expiresAt > 0
        && isPersistedResult(entry.result);
}

function isPersistedEnvelope(value: unknown): value is PersistedCacheEnvelope {
    const env = asRecord(value);
    return env.version === CACHE_SCHEMA_VERSION && Array.isArray(env.entries);
}

function resetTimestamp(response: Response): number | null {
    const raw = response.headers.get("x-ratelimit-reset");
    if (!raw || !/^\d+$/.test(raw)) {
        return null;
    }
    const parsed = Number(raw) * 1_000;
    return Number.isSafeInteger(parsed) ? parsed : null;
}

async function readJsonLimited(response: Response): Promise<Record<string, unknown> | null> {
    if (Number(response.headers.get("content-length") ?? 0) > MAX_RESPONSE_BYTES) {
        await response.body?.cancel().catch(() => undefined);
        return null;
    }
    const reader = response.body?.getReader();
    if (!reader) {
        const body = await response.text();
        if (body.length > MAX_RESPONSE_BYTES) {
            return null;
        }
        try {
            return asRecord(JSON.parse(body));
        }
        catch {
            return null;
        }
    }

    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
        while (size <= MAX_RESPONSE_BYTES) {
            const { done, value } = await reader.read();
            if (done || !value) {
                break;
            }
            size += value.byteLength;
            if (size > MAX_RESPONSE_BYTES) {
                await reader.cancel().catch(() => undefined);
                return null;
            }
            chunks.push(value);
        }
    }
    finally {
        await reader.cancel().catch(() => undefined);
    }

    const merged = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }
    try {
        return asRecord(JSON.parse(new TextDecoder().decode(merged)));
    }
    catch {
        return null;
    }
}

function statusFromResponse(response: Response): GitHubApiResponse {
    const resetAt = resetTimestamp(response);
    const remaining = response.headers.get("x-ratelimit-remaining");
    const limited = response.status === 429 || (response.status === 403 && remaining === "0");
    return {
        status: response.status,
        data: null,
        resetAt,
        rateLimited: limited,
    };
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

function mapPreview(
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

export class LinkCardsFeature implements MainFeature {
    readonly id = "link-cards";

    private env!: MainFeatureEnv;
    private readonly cache = new Map<string, CacheEntry>();
    private readonly pending = new Map<string, Promise<GitHubPreviewResult>>();

    private storedSettings: StoredAuthSettings = {
        encryptedToken: "",
        enhanced: false,
        proxyAddress: "",
    };

    private token = "";
    private rateLimitedUntil: number | null = null;
    private cacheGeneration = 0;

    private githubSession: Session | null = null;
    private appliedProxyAddress: string | null = null;
    private proxyConfigurationQueue: Promise<void> = Promise.resolve();

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        this.loadAuthSettings();
        this.hydrateCache();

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
            BRIDGE_RPC.PREVIEW_GITHUB_LINK,
            (
                target: GitHubLinkTarget,
                url: string,
                options?: { forceRefresh?: boolean },
            ): Promise<GitHubPreviewResult> => this.preview(target, url, options),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.REFRESH_GITHUB_LINK,
            (target: GitHubLinkTarget, url: string): Promise<GitHubPreviewResult> =>
                this.preview(target, url, { forceRefresh: true }),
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
        try {
            this.env.ctx.bridge.closeStream(BRIDGE_STREAM.GITHUB_LINK_SETTINGS_CHANGED);
        }
        catch {}
        this.cacheGeneration += 1;
        this.cache.clear();
        this.pending.clear();
        void this.githubSession?.closeAllConnections().catch(() => undefined);
        this.githubSession = null;
        this.appliedProxyAddress = null;
    }

    private secureStorageAvailable(): boolean {
        try {
            const safeStorage = this.env.ctx.electron.safeStorage;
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
        const { storage, logger, electron } = this.env.ctx;
        try {
            const raw = asRecord(storage.get(STORAGE_KEY_SETTINGS));
            const encryptedToken = typeof raw.encryptedToken === "string" ? raw.encryptedToken : "";
            const enhanced = raw.enhanced === true;
            const proxyAddress = normalizeProxyAddress(raw.proxyAddress) ?? "";
            this.storedSettings = { encryptedToken, enhanced, proxyAddress };

            if (
                encryptedToken
                && /^[A-Za-z0-9+/]+={0,2}$/.test(encryptedToken)
                && this.secureStorageAvailable()
            ) {
                this.token = electron.safeStorage.decryptString(
                    Buffer.from(encryptedToken, "base64"),
                );
            }
        }
        catch {
            this.token = "";
            logger.warn("GitHub Token 无法解密，已按空值处理");
        }
    }

    private saveAuthSettings(): void {
        try {
            this.env.ctx.storage.set(STORAGE_KEY_SETTINGS, this.storedSettings);
        }
        catch {
            this.env.ctx.logger.warn("GitHub 链接卡片设置保存失败");
        }
    }

    private publishSettings(): void {
        try {
            this.env.ctx.bridge.pushStream(
                BRIDGE_STREAM.GITHUB_LINK_SETTINGS_CHANGED,
                this.getSettings(),
            );
        }
        catch {}
    }

    private getSettings(): GitHubLinkSettings {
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

    private async prepareProxySession(address: string): Promise<Session | null> {
        if (!address && !this.githubSession) {
            return null;
        }
        if (!this.githubSession) {
            this.githubSession = this.env.ctx.electron.session.fromPartition(
                "sitools-github-link-cards",
            );
        }
        const session = this.githubSession;
        const configuration = this.proxyConfigurationQueue.then(async () => {
            if (this.appliedProxyAddress === address) {
                return;
            }
            await session.setProxy(
                address
                    ? { mode: "fixed_servers", proxyRules: address }
                    : { mode: "system" },
            );
            await session.closeAllConnections();
            this.appliedProxyAddress = address;
        });
        this.proxyConfigurationQueue = configuration.then(
            () => undefined,
            () => undefined,
        );
        await configuration;
        return session;
    }

    private clearPersistedCache(): void {
        const { storage, logger } = this.env.ctx;
        try {
            if (typeof storage.remove === "function") {
                storage.remove(STORAGE_KEY_CACHE);
            }
            else if (typeof storage.delete === "function") {
                storage.delete(STORAGE_KEY_CACHE);
            }
            else {
                storage.set(STORAGE_KEY_CACHE, undefined);
            }
        }
        catch {
            logger.warn("GitHub 预览缓存清理失败");
        }
    }

    private persistCache(): void {
        // 含 Token 时不落盘缓存，避免私有仓库信息写入本地磁盘
        if (this.token.length > 0) {
            return;
        }
        try {
            const entries: PersistedCacheEntry[] = [...this.cache.entries()].map(
                ([key, entry]) => ({
                    key,
                    expiresAt: entry.expiresAt,
                    result: entry.result,
                }),
            );
            this.env.ctx.storage.set(STORAGE_KEY_CACHE, {
                version: CACHE_SCHEMA_VERSION,
                entries,
            } satisfies PersistedCacheEnvelope);
        }
        catch {
            this.env.ctx.logger.warn("GitHub 预览缓存保存失败");
        }
    }

    private hydrateCache(): void {
        if (this.token.length > 0) {
            this.clearPersistedCache();
            return;
        }
        let raw: unknown;
        try {
            raw = this.env.ctx.storage.get(STORAGE_KEY_CACHE);
        }
        catch {
            this.env.ctx.logger.warn("GitHub 预览缓存读取失败");
            return;
        }
        if (raw === undefined || raw === null) {
            return;
        }
        if (!isPersistedEnvelope(raw)) {
            this.clearPersistedCache();
            return;
        }
        const now = Date.now();
        let changed = false;
        for (const item of raw.entries) {
            if (!isPersistedEntry(item) || item.expiresAt <= now || this.cache.has(item.key)) {
                changed = true;
                continue;
            }
            this.cache.set(item.key, {
                expiresAt: item.expiresAt,
                result: item.result,
            });
        }
        while (this.cache.size > MAX_CACHE_ENTRIES) {
            const oldest = this.cache.keys().next().value;
            if (oldest === undefined) {
                break;
            }
            this.cache.delete(oldest);
            changed = true;
        }
        if (changed || this.cache.size !== raw.entries.length) {
            this.persistCache();
        }
    }

    private invalidatePreviews(): void {
        this.cacheGeneration += 1;
        this.cache.clear();
        this.pending.clear();
        this.clearPersistedCache();
    }

    private removeExpiredEntries(now: number): boolean {
        let changed = false;
        for (const [key, entry] of this.cache) {
            if (entry.expiresAt <= now) {
                this.cache.delete(key);
                changed = true;
            }
        }
        return changed;
    }

    private getCachedResult(
        key: string,
        now: number,
    ): Extract<GitHubPreviewResult, { status: "ok" | "not-found" }> | null {
        if (this.removeExpiredEntries(now)) {
            this.persistCache();
        }
        const entry = this.cache.get(key);
        if (!entry) {
            return null;
        }
        // LRU refresh
        this.cache.delete(key);
        this.cache.set(key, entry);
        return entry.result;
    }

    private setCachedResult(
        key: string,
        result: Extract<GitHubPreviewResult, { status: "ok" | "not-found" }>,
        ttlMs: number,
        now: number,
    ): void {
        if (ttlMs <= 0) {
            return;
        }
        this.removeExpiredEntries(now);
        this.cache.delete(key);
        this.cache.set(key, {
            expiresAt: now + ttlMs,
            result,
        });
        while (this.cache.size > MAX_CACHE_ENTRIES) {
            const oldest = this.cache.keys().next().value;
            if (oldest === undefined) {
                break;
            }
            this.cache.delete(oldest);
        }
        this.persistCache();
    }

    private async requestOnce(
        path: string,
        providedToken: string,
        options: {
            recordRateLimit?: boolean;
            generation?: number;
            timeoutMs?: number;
        },
    ): Promise<GitHubApiResponse> {
        if (!path.startsWith("/")) {
            return { status: 400, data: null, resetAt: null, rateLimited: false };
        }
        try {
            const proxy = this.storedSettings.proxyAddress;
            const session = proxy ? await this.prepareProxySession(proxy) : null;
            const fetchFn = session
                ? session.fetch.bind(session)
                : this.env.ctx.electron.net.fetch.bind(this.env.ctx.electron.net);

            const headers: Record<string, string> = {
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": API_VERSION,
                "User-Agent": "CloverNT-SiTools",
            };
            if (providedToken) {
                headers.Authorization = `Bearer ${providedToken}`;
            }

            let currentUrl = API_ORIGIN + path;
            let response: Response | null = null;
            const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

            for (let hop = 0; hop <= MAX_SAME_ORIGIN_REDIRECTS; hop += 1) {
                response = await fetchFn(currentUrl, {
                    method: "GET",
                    redirect: "manual",
                    cache: "no-store",
                    signal: AbortSignal.timeout(timeoutMs),
                    headers,
                });
                if ([301, 302, 307, 308].includes(response.status)) {
                    const location = response.headers.get("location");
                    await response.body?.cancel().catch(() => undefined);
                    if (!location || hop === MAX_SAME_ORIGIN_REDIRECTS) {
                        return { status: response.status, data: null, resetAt: null, rateLimited: false };
                    }
                    const next = new URL(location, API_ORIGIN);
                    if (next.origin !== API_ORIGIN || !next.pathname.startsWith("/")) {
                        return { status: response.status, data: null, resetAt: null, rateLimited: false };
                    }
                    currentUrl = next.href;
                    continue;
                }
                break;
            }

            if (!response) {
                return { status: 0, data: null, resetAt: null, rateLimited: false };
            }

            const result = statusFromResponse(response);
            const shouldRecordRateLimit = options.recordRateLimit !== false
                && (options.generation === undefined || options.generation === this.cacheGeneration);
            if (result.rateLimited && shouldRecordRateLimit) {
                this.rateLimitedUntil = result.resetAt ?? Date.now() + 60_000;
            }
            if (response.ok) {
                result.data = await readJsonLimited(response);
            }
            else {
                await response.body?.cancel().catch(() => undefined);
            }
            return result;
        }
        catch (err) {
            this.env.ctx.logger.debug(
                `GitHub API request failed (${path}): ${err instanceof Error ? err.message : String(err)}`,
            );
            return { status: 0, data: null, resetAt: null, rateLimited: false };
        }
    }

    private async request(
        path: string,
        providedToken = this.token,
        options: {
            recordRateLimit?: boolean;
            generation?: number;
            bypassCache?: boolean;
            timeoutMs?: number;
            retries?: number;
        } = {},
    ): Promise<GitHubApiResponse> {
        const retries = options.retries ?? 1;
        let lastResult: GitHubApiResponse = { status: 0, data: null, resetAt: null, rateLimited: false };
        for (let attempt = 0; attempt <= retries; attempt += 1) {
            if (attempt > 0) {
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
                if (options.generation !== undefined && options.generation !== this.cacheGeneration) {
                    return { status: 0, data: null, resetAt: null, rateLimited: false };
                }
            }
            lastResult = await this.requestOnce(path, providedToken, options);
            const isTransient = lastResult.status === 0
                || lastResult.status === 502
                || lastResult.status === 503
                || lastResult.status === 504;
            if (!isTransient) {
                return lastResult;
            }
        }
        return lastResult;
    }

    private async testToken(candidate: string): Promise<GitHubActionResult> {
        const clean = typeof candidate === "string" ? candidate.trim() : "";
        if (clean.length < 10 || clean.length > 500 || /\s/.test(clean)) {
            return { ok: false, message: "Token 格式不正确" };
        }
        const response = await this.request("/user", clean, { recordRateLimit: false });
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
            const encrypted = this.env.ctx.electron.safeStorage.encryptString(clean);
            this.storedSettings.encryptedToken = Buffer.from(encrypted).toString("base64");
            this.token = clean;
            this.rateLimitedUntil = null;
            this.saveAuthSettings();
            this.invalidatePreviews();
            return { ok: true, message: "Token 已加密保存到本地" };
        }
        catch {
            return { ok: false, message: "安全存储失败，未保存 Token" };
        }
    }

    private clearToken(): GitHubLinkSettings {
        this.token = "";
        this.storedSettings.encryptedToken = "";
        this.storedSettings.enhanced = false;
        this.rateLimitedUntil = null;
        this.saveAuthSettings();
        this.invalidatePreviews();
        return this.getSettings();
    }

    private setEnhanced(enabled: boolean): GitHubLinkSettings {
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
            await this.prepareProxySession(normalized);
            this.storedSettings.proxyAddress = normalized;
            this.saveAuthSettings();
            this.invalidatePreviews();
            return {
                ok: true,
                message: normalized ? "GitHub 请求代理已保存" : "GitHub 请求已恢复默认网络",
            };
        }
        catch {
            return { ok: false, message: "代理设置失败，原配置保持不变" };
        }
    }

    private async preview(
        target: GitHubLinkTarget,
        originalUrl: string,
        options?: { forceRefresh?: boolean } | null,
    ): Promise<GitHubPreviewResult> {
        const path = targetPath(target);
        if (!path) {
            return { status: "skipped" };
        }
        const forceRefresh = options?.forceRefresh === true;
        const now = Date.now();
        const key = targetKey(target);
        if (!forceRefresh) {
            const cached = this.getCachedResult(key, now);
            if (cached) {
                return cached;
            }
        }
        if (this.rateLimitedUntil && this.rateLimitedUntil > now) {
            return { status: "rate-limited", resetAt: this.rateLimitedUntil };
        }
        const active = this.pending.get(key);
        if (active) {
            return active;
        }
        const operation = this.loadPreview(
            target,
            path,
            originalUrl,
            key,
            this.cacheGeneration,
            this.token,
            forceRefresh,
        );
        this.pending.set(key, operation);
        try {
            return await operation;
        }
        finally {
            if (this.pending.get(key) === operation) {
                this.pending.delete(key);
            }
        }
    }

    private async loadPreview(
        target: GitHubLinkTarget,
        path: string,
        originalUrl: string,
        key: string,
        generation: number,
        requestToken: string,
        forceRefresh: boolean,
        generationRetried = false,
    ): Promise<GitHubPreviewResult> {
        const languagesPromise = target.kind === "repo"
            ? this.request(`${path}/languages`, requestToken, {
                generation,
                bypassCache: forceRefresh,
                timeoutMs: LANGUAGES_TIMEOUT_MS,
                retries: 0,
                recordRateLimit: false,
            })
            : null;

        const response = await this.request(path, requestToken, {
            generation,
            bypassCache: forceRefresh,
            retries: 1,
        });
        if (generation !== this.cacheGeneration) {
            if (!generationRetried) {
                return this.loadPreview(
                    target,
                    path,
                    originalUrl,
                    key,
                    this.cacheGeneration,
                    this.token,
                    forceRefresh,
                    true,
                );
            }
            return { status: "error" };
        }
        if (response.rateLimited) {
            return { status: "rate-limited", resetAt: this.rateLimitedUntil ?? undefined };
        }
        if (response.status === 404) {
            const result: Extract<GitHubPreviewResult, { status: "not-found" }> = {
                status: "not-found",
            };
            this.setCachedResult(key, result, NOT_FOUND_CACHE_TTL_MS, Date.now());
            return result;
        }
        if (response.status !== 200 || !response.data) {
            this.env.ctx.logger.debug(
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
            const pullPath = targetPath(pullTarget);
            if (pullPath) {
                const pullResponse = await this.request(pullPath, requestToken, {
                    generation,
                    bypassCache: forceRefresh,
                    retries: 1,
                });
                if (generation !== this.cacheGeneration) {
                    return { status: "error" };
                }
                if (pullResponse.rateLimited) {
                    return { status: "rate-limited", resetAt: this.rateLimitedUntil ?? undefined };
                }
                if (pullResponse.status === 200 && pullResponse.data) {
                    pullData = pullResponse.data;
                    previewTarget = pullTarget;
                }
            }
        }

        let languages: GitHubLanguageShare[] | undefined;
        if (languagesPromise && typeof response.data.languages_url === "string") {
            const languageResponse = await languagesPromise;
            if (
                generation === this.cacheGeneration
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

        const data = mapPreview(previewTarget, response.data, originalUrl, pullData);
        if (languages?.length && data.kind === "repo") {
            data.details = {
                ...data.details,
                languages,
            };
        }

        const result: Extract<GitHubPreviewResult, { status: "ok" }> = {
            status: "ok",
            data,
        };
        this.setCachedResult(
            key,
            result,
            target.kind === "commit" ? COMMIT_CACHE_TTL_MS : CACHE_TTL_MS,
            Date.now(),
        );
        return result;
    }
}
