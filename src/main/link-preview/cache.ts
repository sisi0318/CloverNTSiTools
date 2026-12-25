import type { CloverContext } from "@clovernt/sdk";
import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderId,
} from "../../shared";
import type { CacheableLinkPreviewResult, MainLinkPreviewProvider } from "./types";

const STORAGE_KEY_CACHE = "sitools-link-preview-cache-v2";
const LEGACY_GITHUB_CACHE_KEY = "sitools-github-preview-cache-v1";
const CACHE_SCHEMA_VERSION = 3;
const MAX_CACHE_ENTRIES = 200;

interface CacheEntry {
    providerId: LinkPreviewProviderId;
    key: string;
    expiresAt: number;
    result: CacheableLinkPreviewResult;
}

interface PersistedCacheEnvelope {
    version: number;
    entries: CacheEntry[];
}

function asRecord(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function isBasicCardData(value: unknown): value is GenericLinkPreviewCardData {
    const item = asRecord(value);
    return typeof item.providerId === "string"
        && item.providerId.length > 0
        && typeof item.providerLabel === "string"
        && typeof item.kind === "string"
        && typeof item.url === "string"
        && /^https?:\/\//i.test(item.url)
        && typeof item.title === "string";
}

function isPersistedEnvelope(value: unknown): value is PersistedCacheEnvelope {
    const env = asRecord(value);
    return env.version === CACHE_SCHEMA_VERSION && Array.isArray(env.entries);
}

function makeCompositeKey(providerId: LinkPreviewProviderId, key: string): string {
    return `${providerId}:${key}`;
}

/**
 * 跨平台统一的链接预览缓存层：
 * - 按 providerId 隔离命名空间与失效代际（generation）
 * - 内存 LRU（上限 200 条）+ 并发请求去重（in-flight dedup）
 * - 磁盘持久化自动跳过 `allowDiskCache() === false` 的平台（如配置了私有 Token 的 GitHub）
 */
export class LinkPreviewCache {
    private readonly cache = new Map<string, CacheEntry>();
    private readonly pending = new Map<
        string,
        Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>>
    >();
    private readonly generations = new Map<LinkPreviewProviderId, number>();

    constructor(
        private readonly ctx: CloverContext,
        private readonly providers: ReadonlyMap<LinkPreviewProviderId, MainLinkPreviewProvider>,
    ) {}

    getGeneration(providerId: LinkPreviewProviderId): number {
        return this.generations.get(providerId) ?? 0;
    }

    hydrate(): void {
        this.removeStorageKey(LEGACY_GITHUB_CACHE_KEY);

        let raw: unknown;
        try {
            raw = this.ctx.storage.get(STORAGE_KEY_CACHE);
        }
        catch {
            this.ctx.logger.warn("链接预览缓存读取失败");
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
        for (const rawItem of raw.entries) {
            const item = asRecord(rawItem);
            const providerId = typeof item.providerId === "string" ? item.providerId : "";
            const key = typeof item.key === "string" ? item.key : "";
            const expiresAt = typeof item.expiresAt === "number" ? item.expiresAt : 0;
            const result = asRecord(item.result);

            const provider = this.providers.get(providerId);
            if (
                !provider
                || provider.allowDiskCache?.() === false
                || !key
                || key.length > 512
                || !Number.isSafeInteger(expiresAt)
                || expiresAt <= now
            ) {
                changed = true;
                continue;
            }

            let validResult: CacheableLinkPreviewResult | null = null;
            if (result.status === "not-found") {
                validResult = {
                    status: "not-found",
                    ...(typeof result.message === "string" ? { message: result.message } : {}),
                };
            }
            else if (
                result.status === "ok"
                && isBasicCardData(result.data)
                && result.data.providerId === providerId
                && (provider.validateCachedData ? provider.validateCachedData(result.data) : true)
            ) {
                validResult = {
                    status: "ok",
                    data: result.data,
                };
            }

            if (!validResult) {
                changed = true;
                continue;
            }

            const compositeKey = makeCompositeKey(providerId, key);
            if (this.cache.has(compositeKey)) {
                changed = true;
                continue;
            }
            this.cache.set(compositeKey, {
                providerId,
                key,
                expiresAt,
                result: validResult,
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
            this.persist();
        }
    }

    get(
        providerId: LinkPreviewProviderId,
        key: string,
        now = Date.now(),
    ): CacheableLinkPreviewResult | null {
        if (this.removeExpiredEntries(now)) {
            this.persist();
        }
        const compositeKey = makeCompositeKey(providerId, key);
        const entry = this.cache.get(compositeKey);
        if (!entry) {
            return null;
        }
        // LRU refresh
        this.cache.delete(compositeKey);
        this.cache.set(compositeKey, entry);
        return entry.result;
    }

    set(
        providerId: LinkPreviewProviderId,
        key: string,
        result: CacheableLinkPreviewResult,
        ttlMs: number,
        now = Date.now(),
    ): void {
        if (ttlMs <= 0) {
            return;
        }
        this.removeExpiredEntries(now);
        const compositeKey = makeCompositeKey(providerId, key);
        this.cache.delete(compositeKey);
        this.cache.set(compositeKey, {
            providerId,
            key,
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
        this.persist();
    }

    async runDedup(
        providerId: LinkPreviewProviderId,
        key: string,
        runner: () => Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const compositeKey = makeCompositeKey(providerId, key);
        const active = this.pending.get(compositeKey);
        if (active) {
            return active;
        }
        const operation = runner();
        this.pending.set(compositeKey, operation);
        try {
            return await operation;
        }
        finally {
            if (this.pending.get(compositeKey) === operation) {
                this.pending.delete(compositeKey);
            }
        }
    }

    invalidateProvider(providerId: LinkPreviewProviderId): void {
        this.generations.set(providerId, this.getGeneration(providerId) + 1);
        const prefix = `${providerId}:`;
        for (const compositeKey of [...this.cache.keys()]) {
            if (compositeKey.startsWith(prefix)) {
                this.cache.delete(compositeKey);
            }
        }
        for (const compositeKey of [...this.pending.keys()]) {
            if (compositeKey.startsWith(prefix)) {
                this.pending.delete(compositeKey);
            }
        }
        this.persist();
    }

    dispose(): void {
        for (const providerId of this.providers.keys()) {
            this.generations.set(providerId, this.getGeneration(providerId) + 1);
        }
        this.cache.clear();
        this.pending.clear();
    }

    private removeExpiredEntries(now: number): boolean {
        let changed = false;
        for (const [compositeKey, entry] of this.cache) {
            if (entry.expiresAt <= now) {
                this.cache.delete(compositeKey);
                changed = true;
            }
        }
        return changed;
    }

    private removeStorageKey(key: string): void {
        const { storage } = this.ctx;
        try {
            if (typeof storage.remove === "function") {
                storage.remove(key);
            }
            else if (typeof storage.delete === "function") {
                storage.delete(key);
            }
            else {
                storage.set(key, undefined);
            }
            storage.flush?.();
        }
        catch {}
    }

    private clearPersistedCache(): void {
        try {
            this.removeStorageKey(STORAGE_KEY_CACHE);
        }
        catch {
            this.ctx.logger.warn("链接预览缓存清理失败");
        }
    }

    private persist(): void {
        const entries: CacheEntry[] = [];
        for (const entry of this.cache.values()) {
            const provider = this.providers.get(entry.providerId);
            if (!provider || provider.allowDiskCache?.() === false) {
                continue;
            }
            entries.push(entry);
        }

        if (entries.length === 0) {
            this.clearPersistedCache();
            return;
        }

        try {
            this.ctx.storage.set(STORAGE_KEY_CACHE, {
                version: CACHE_SCHEMA_VERSION,
                entries,
            } satisfies PersistedCacheEnvelope);
            this.ctx.storage.flush?.();
        }
        catch {
            this.ctx.logger.warn("链接预览缓存保存失败");
        }
    }
}
