import type {
    SuperQQShow2DBundleRequest,
    SuperQQShow2DBundleResult,
    SuperQQShow2DProfile,
    SuperQQShowAioAvatarEntry,
    SuperQQShowBatchAioAvatarsRequest,
    SuperQQShowBatchAioAvatarsResult,
    SuperQQShowCacheStatsResult,
    SuperQQShowImageRequest,
    SuperQQShowImageResult,
    SuperQQShowProfileRequest,
    SuperQQShowProfileResult,
} from "../../shared";
import type { SpinePackageFiles } from "../super-qqshow/spine-merger";
import type { MainFeature, MainFeatureEnv } from "./types";

import type { Buffer } from "node:buffer";
import * as path from "node:path";
import { BRIDGE_RPC, normalizeNumericId, normalizeUid } from "../../shared";
import { decodeOidbPkg } from "../proto/oidb";
import {
    CMD_QQSHOW_2D_GET,
    CMD_QQSHOW_2D_SWITCH_FE1,
    decodeBatch2DQQShowRsp,
    decodeGet2DQQShowRsp,
    decodeGet2DSwitchByUinRsp,
    encodeGet2DQQShowReq,
    encodeGet2DSwitchByUinReq,
} from "../proto/super-qqshow";
import { SuperQQShowAssetCache, unzipBuffer } from "../super-qqshow/asset-cache";
import { mergeSpine42Packages } from "../super-qqshow/spine-merger";
import { parseSafeExternalUrl } from "../utils/net-safety";

const SSO_TIMEOUT_MS = 12_000;
const PROFILE_CACHE_TTL_MS = 5 * 60_000;
const AIO_AVATAR_POSITIVE_TTL_MS = 10 * 60_000;
const AIO_AVATAR_NEGATIVE_TTL_MS = 15 * 60_000;
const AIO_AVATAR_CACHE_MAX = 2000;
const AIO_BATCH_CHUNK_SIZE = 40;
const DEFAULT_2D_ACTION_ID = "2000000086";

const SPINE_CDN_BASE = "https://res.qqshow.gtimg.com/qqshow/resources/1.9/spine_4.2/v03";
const SPINE_AIGC_CDN_BASE = "https://qqshow.gtimg.com/resources";
const SPINE_CDN_HOSTS = new Set(["res.qqshow.gtimg.com", "qqshow.gtimg.com"]);
const SAFE_SEGMENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SAFE_AIGC_PATH_RE = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;
const MAX_2D_BUNDLE_ITEMS = 64;

const ALLOWED_IMAGE_HOSTS = new Set([
    "images.qqshow.gtimg.com",
    "res.qqshow.gtimg.com",
    "qqshow.gtimg.com",
    "q1.qlogo.cn",
    "q2.qlogo.cn",
    "q3.qlogo.cn",
    "q4.qlogo.cn",
    "q.qlogo.cn",
    "qh.qlogo.cn",
    "thirdqq.qlogo.cn",
]);
const ALLOWED_IMAGE_HOST_SUFFIXES = ["qlogo.cn", "gtimg.com", "qpic.cn"] as const;

interface CachedProfileEntry {
    fetchedAt: number;
    result: SuperQQShowProfileResult;
}

interface CachedAioAvatarMeta {
    fetchedAt: number;
    entry: Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">;
}

function sniffImageMime(buf: Buffer): string | null {
    if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
        return "image/png";
    }
    if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
        return "image/jpeg";
    }
    if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
        return "image/webp";
    }
    if (buf.length >= 6 && buf.subarray(0, 4).toString("ascii") === "GIF8") {
        return "image/gif";
    }
    return null;
}

function normalizeAllowedImageUrl(rawUrl: string): URL | null {
    const trimmed = (rawUrl ?? "").trim();
    if (!trimmed) {
        return null;
    }
    const upgraded = trimmed.startsWith("http://") ? `https://${trimmed.slice(7)}` : trimmed;
    return parseSafeExternalUrl(upgraded, {
        httpsOnly: true,
        allowedExactHosts: ALLOWED_IMAGE_HOSTS,
        allowedHostSuffixes: ALLOWED_IMAGE_HOST_SUFFIXES,
    });
}

function isAllowedImageUrl(parsed: URL): boolean {
    return parseSafeExternalUrl(parsed.href, {
        httpsOnly: true,
        allowedExactHosts: ALLOWED_IMAGE_HOSTS,
        allowedHostSuffixes: ALLOWED_IMAGE_HOST_SUFFIXES,
    }) !== null;
}

function isAllowedSpineCdnUrl(parsed: URL): boolean {
    return parsed.protocol === "https:" && SPINE_CDN_HOSTS.has(parsed.hostname.toLowerCase());
}

function isSafeAigcId(raw: string): boolean {
    return raw.length > 0 && raw.length <= 128 && SAFE_AIGC_PATH_RE.test(raw);
}

function isSafeReplacementDst(raw: string): boolean {
    return raw.length > 0
        && raw.length <= 128
        && !raw.includes("..")
        && !/[\r\n\0\\]/.test(raw)
        && raw.toLowerCase().endsWith(".png");
}

function formatPacketErr(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口";
    }
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "请求超时，请稍后重试";
    }
    return raw || fallback;
}

export class SuperQQShowFeature implements MainFeature {
    readonly id = "super-qqshow";

    private env!: MainFeatureEnv;
    private cache!: SuperQQShowAssetCache;
    private disposed = false;
    private sweepTimer: ReturnType<typeof setInterval> | null = null;
    private readonly profileCache = new Map<string, CachedProfileEntry>();
    private readonly aioAvatarCache = new Map<string, CachedAioAvatarMeta>();
    private readonly aioInflight = new Map<string, Promise<Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">>>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;

        const cacheDir = path.join(ctx.dataDir, "super-qqshow-cache");
        this.cache = new SuperQQShowAssetCache(cacheDir);
        this.sweepTimer = setInterval(() => this.pruneExpiredCaches(Date.now()), 120_000);
        this.sweepTimer.unref?.();

        ctx.bridge.handle(
            BRIDGE_RPC.GET_SUPER_QQSHOW_PROFILE,
            async (req?: SuperQQShowProfileRequest): Promise<SuperQQShowProfileResult> =>
                this.getProfile(req ?? {}),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.BATCH_GET_SUPER_QQSHOW_AIO_AVATARS,
            async (req?: SuperQQShowBatchAioAvatarsRequest): Promise<SuperQQShowBatchAioAvatarsResult> =>
                this.batchGetAioAvatars(req ?? { targets: [] }),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_SUPER_QQSHOW_2D_BUNDLE,
            async (req: SuperQQShow2DBundleRequest): Promise<SuperQQShow2DBundleResult> =>
                this.get2DBundle(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.FETCH_SUPER_QQSHOW_IMAGE,
            async (req: SuperQQShowImageRequest): Promise<SuperQQShowImageResult> =>
                this.fetchImageDataUrl(req?.url ?? ""),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_SUPER_QQSHOW_CACHE_STATS,
            async (): Promise<SuperQQShowCacheStatsResult> => ({
                ok: true,
                ...this.cache.getStats(),
            }),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.CLEAR_SUPER_QQSHOW_CACHE,
            async (): Promise<SuperQQShowCacheStatsResult> => {
                this.profileCache.clear();
                this.aioAvatarCache.clear();
                return {
                    ok: true,
                    ...this.cache.clear(),
                };
            },
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        if (this.sweepTimer) {
            clearInterval(this.sweepTimer);
            this.sweepTimer = null;
        }
        this.cache?.dispose();
        this.profileCache.clear();
        this.aioAvatarCache.clear();
        this.aioInflight.clear();
    }

    private pruneExpiredCaches(now: number): void {
        for (const [k, v] of [...this.profileCache.entries()]) {
            if (now - v.fetchedAt > PROFILE_CACHE_TTL_MS) {
                this.profileCache.delete(k);
            }
        }
        for (const [k, v] of [...this.aioAvatarCache.entries()]) {
            const ttl = v.entry.show ? AIO_AVATAR_POSITIVE_TTL_MS : AIO_AVATAR_NEGATIVE_TTL_MS;
            if (now - v.fetchedAt > ttl) {
                this.aioAvatarCache.delete(k);
            }
        }
    }

    private async resolveTargetIdentity(
        req: SuperQQShowProfileRequest,
    ): Promise<{ uin: string; uid: string; displayName: string }> {
        const { ctx, refreshSelf } = this.env;
        let uin = normalizeNumericId(req.targetUin);
        let uid = normalizeUid(req.targetUid);
        let displayName = (req.displayName ?? "").trim();

        if (!uin && !uid) {
            const self = await refreshSelf();
            uin = self.uin;
            uid = self.uid;
            if (!displayName) {
                displayName = self.nickname || self.uin;
            }
        }

        if (uin && !uid) {
            const self = await refreshSelf();
            if (uin === self.uin) {
                uid = self.uid;
                if (!displayName)
                    displayName = self.nickname || uin;
            }
            else {
                try {
                    const fr = await ctx.nt.friend.getByUin(uin);
                    if (fr?.uid) {
                        uid = normalizeUid(fr.uid);
                    }
                    if (!displayName && (fr?.remark || fr?.nickname)) {
                        displayName = (fr.remark || fr.nickname || "").trim();
                    }
                }
                catch {}
                if (!uid) {
                    try {
                        const info = await ctx.nt.user.getProfile(uin, false);
                        if (info?.uid)
                            uid = normalizeUid(info.uid);
                        if (!displayName && info?.nickname)
                            displayName = info.nickname.trim();
                    }
                    catch {}
                }
            }
        }

        if (!uin && uid) {
            const self = await refreshSelf();
            if (uid === self.uid) {
                uin = self.uin;
                if (!displayName)
                    displayName = self.nickname || uin;
            }
            else {
                try {
                    const info = await ctx.nt.user.getProfileByUid(uid, false);
                    if (info?.uin)
                        uin = normalizeNumericId(info.uin);
                    if (!displayName && info?.nickname)
                        displayName = info.nickname.trim();
                }
                catch {}
                if (!uin) {
                    try {
                        const resolved = await ctx.nt.user.resolveUin(uid);
                        if (resolved)
                            uin = normalizeNumericId(resolved);
                    }
                    catch {}
                }
            }
        }

        if (!displayName) {
            displayName = uin || uid || "QQ 用户";
        }

        return { uin, uid, displayName };
    }

    private async getProfile(
        req: SuperQQShowProfileRequest,
    ): Promise<SuperQQShowProfileResult> {
        const { ctx } = this.env;
        const { uin, uid, displayName } = await this.resolveTargetIdentity(req);

        const empty2d: SuperQQShow2DProfile = {
            available: false,
            uin,
            dressKey: "",
            updateTime: 0,
            actionId: DEFAULT_2D_ACTION_ID,
            firstFrameIcon: "",
            hdImage: "",
            items: [],
        };

        if (!uin) {
            return {
                ok: false,
                error: "无法解析目标 QQ 号",
                uin: "",
                uid,
                displayName,
                avatarUrl: "",
                profile2d: empty2d,
            };
        }

        if (!req.forceRefresh) {
            const cached = this.profileCache.get(uin);
            if (cached && Date.now() - cached.fetchedAt < PROFILE_CACHE_TTL_MS) {
                return {
                    ...cached.result,
                    displayName: displayName || cached.result.displayName,
                };
            }
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                error: "查询 QQ 秀需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
                uin,
                uid,
                displayName,
                avatarUrl: `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=140`,
                profile2d: empty2d,
            };
        }

        let avatarUrl = `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=140`;
        try {
            const nativeUrl = ctx.nt.avatar.getUserAvatarUrl(uin, 140);
            if (nativeUrl && /^https?:\/\//i.test(nativeUrl)) {
                avatarUrl = nativeUrl;
            }
        }
        catch {}

        const errors: string[] = [];

        const [profile2d, switchEntry] = await Promise.all([
            // 1. 2D 新版 QQ 秀 / AI 形象 (OIDB 0x9572_0)
            (async (): Promise<SuperQQShow2DProfile> => {
                try {
                    const rsp = await ctx.nt.system.sendMsfRequest(
                        CMD_QQSHOW_2D_GET,
                        encodeGet2DQQShowReq([BigInt(uin)]),
                        SSO_TIMEOUT_MS,
                    );
                    const pkg = decodeOidbPkg(rsp);
                    if (pkg && pkg.errorCode === 0) {
                        return decodeGet2DQQShowRsp(pkg.body, uin);
                    }
                    if (pkg && pkg.errorCode !== 0) {
                        errors.push(`2D(${pkg.errorCode})`);
                    }
                }
                catch (err) {
                    errors.push(formatPacketErr(err, "拉取 2D QQ 秀失败"));
                }
                return empty2d;
            })(),

            // 2. 2D QQ 秀开关状态 (OIDB 0xfe1_8: 47233 / 47237 / 47257)
            (async () => {
                try {
                    const rsp = await ctx.nt.system.sendMsfRequest(
                        CMD_QQSHOW_2D_SWITCH_FE1,
                        encodeGet2DSwitchByUinReq([BigInt(uin)]),
                        SSO_TIMEOUT_MS,
                    );
                    const pkg = decodeOidbPkg(rsp);
                    if (pkg && pkg.errorCode === 0) {
                        return decodeGet2DSwitchByUinRsp(pkg.body).get(uin) ?? null;
                    }
                }
                catch {}
                return null;
            })(),
        ]);

        if (switchEntry) {
            profile2d.globalSwitch = switchEntry.globalSwitch ?? 0;
            profile2d.aioSwitch = switchEntry.aioSwitch ?? 0;
            if (!profile2d.firstFrameIcon && switchEntry.qqShowFlag && /^https?:\/\//i.test(switchEntry.qqShowFlag)) {
                profile2d.firstFrameIcon = switchEntry.qqShowFlag;
                profile2d.available = true;
            }
        }

        const ok = errors.length === 0 || profile2d.available;
        const result: SuperQQShowProfileResult = {
            ok,
            error: ok ? undefined : (errors.join("；") || "未拉取到 2D QQ 秀数据"),
            uin,
            uid,
            displayName,
            avatarUrl,
            profile2d,
        };

        if (ok && !this.disposed) {
            const now = Date.now();
            this.pruneExpiredCaches(now);
            this.profileCache.delete(uin);
            this.profileCache.set(uin, {
                fetchedAt: now,
                result,
            });
            while (this.profileCache.size > 60) {
                const oldestKey = this.profileCache.keys().next().value;
                if (!oldestKey) {
                    break;
                }
                this.profileCache.delete(oldestKey);
            }
        }

        return result;
    }

    private putAioAvatarCache(meta: Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">): void {
        if (this.disposed) {
            return;
        }
        const now = Date.now();
        this.aioAvatarCache.delete(meta.uin);
        this.aioAvatarCache.set(meta.uin, {
            fetchedAt: now,
            entry: meta,
        });
        if (this.aioAvatarCache.size > 1000) {
            this.pruneExpiredCaches(now);
        }
        while (this.aioAvatarCache.size > 1000) {
            const oldestKey = this.aioAvatarCache.keys().next().value;
            if (!oldestKey) {
                break;
            }
            this.aioAvatarCache.delete(oldestKey);
        }
    }

    private getFreshAioAvatarCache(uin: string): Omit<SuperQQShowAioAvatarEntry, "imageDataUrl"> | null {
        const cached = this.aioAvatarCache.get(uin);
        if (!cached) {
            return null;
        }
        const ttl = cached.entry.show ? AIO_AVATAR_POSITIVE_TTL_MS : AIO_AVATAR_NEGATIVE_TTL_MS;
        if (Date.now() - cached.fetchedAt > ttl) {
            this.aioAvatarCache.delete(uin);
            return null;
        }
        // Touch LRU order
        this.aioAvatarCache.delete(uin);
        this.aioAvatarCache.set(uin, cached);
        return cached.entry;
    }

    private async fetchAioAvatarMetaChunk(
        targets: Array<{ uin: string; uid: string }>,
    ): Promise<Map<string, Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">>> {
        const { ctx } = this.env;
        const result = new Map<string, Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">>();
        if (targets.length === 0) {
            return result;
        }

        // 1. 单包批量查询 OIDB 0xfe1_8（keys: 47233 存在标识、47237 总开关、47257 聊天展示开关）
        //    按手机 QQ AIAvatarSwitchApiImpl.isQQShowEnableForAIO 精确判定：
        //    存在 2D QQ 秀 (47233 非空) 且总开关 (47237 != 2) 且聊天开关 (47257 != 2)
        let switchMap: Map<string, { uin: string; qqShowFlag?: string; globalSwitch?: number; aioSwitch?: number }>;
        try {
            const rsp = await ctx.nt.system.sendMsfRequest(
                CMD_QQSHOW_2D_SWITCH_FE1,
                encodeGet2DSwitchByUinReq(targets.map(t => BigInt(t.uin))),
                SSO_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rsp);
            if (!pkg || pkg.errorCode !== 0) {
                return result;
            }
            switchMap = decodeGet2DSwitchByUinRsp(pkg.body);
        }
        catch {
            return result;
        }

        const activeCandidates: Array<{ uin: string; fallbackUrl: string; globalSwitch: number; aioSwitch: number }> = [];
        for (const t of targets) {
            const ext = switchMap.get(t.uin);
            const flagUrl = (ext?.qqShowFlag ?? "").trim();
            const globalSwitch = ext?.globalSwitch ?? 0;
            const aioSwitch = ext?.aioSwitch ?? 0;
            const isOpen = Boolean(flagUrl) && globalSwitch !== 2 && aioSwitch !== 2;

            if (isOpen) {
                activeCandidates.push({
                    uin: t.uin,
                    fallbackUrl: /^https?:\/\//i.test(flagUrl) ? flagUrl : "",
                    globalSwitch,
                    aioSwitch,
                });
            }
            else {
                const neg: Omit<SuperQQShowAioAvatarEntry, "imageDataUrl"> = {
                    uin: t.uin,
                    show: false,
                    globalSwitch,
                    aioSwitch,
                    switchSource: ext ? "fe1" : "default",
                };
                result.set(t.uin, neg);
                this.putAioAvatarCache(neg);
            }
        }

        if (activeCandidates.length === 0) {
            return result;
        }

        // 2. 仅对「已开启且存在」的活跃用户批量拉取 OIDB 0x9572_0 获取最新 v2 首帧透明全身图 (186×279)
        let profiles = new Map<string, SuperQQShow2DProfile>();
        try {
            const rsp = await ctx.nt.system.sendMsfRequest(
                CMD_QQSHOW_2D_GET,
                encodeGet2DQQShowReq(activeCandidates.map(c => BigInt(c.uin))),
                SSO_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rsp);
            if (pkg && pkg.errorCode === 0) {
                profiles = decodeBatch2DQQShowRsp(pkg.body);
            }
        }
        catch {}

        for (const c of activeCandidates) {
            const p = profiles.get(c.uin);
            const imageUrl = (p?.firstFrameIcon || p?.hdImage || c.fallbackUrl || "").trim();
            const show = Boolean(imageUrl);
            const meta: Omit<SuperQQShowAioAvatarEntry, "imageDataUrl"> = {
                uin: c.uin,
                show,
                imageUrl: show ? imageUrl : undefined,
                actionId: show && p?.items.length ? (p.actionId || DEFAULT_2D_ACTION_ID) : undefined,
                items: show && p?.items.length ? p.items : undefined,
                globalSwitch: c.globalSwitch,
                aioSwitch: c.aioSwitch,
                switchSource: "fe1",
            };
            result.set(c.uin, meta);
            this.putAioAvatarCache(meta);
        }

        return result;
    }

    private async batchGetAioAvatars(
        req: SuperQQShowBatchAioAvatarsRequest,
    ): Promise<SuperQQShowBatchAioAvatarsResult> {
        const { ctx } = this.env;
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                items: {},
            };
        }

        const deduped = new Map<string, string>();
        for (const raw of Array.isArray(req.targets) ? req.targets : []) {
            const uin = normalizeNumericId(raw?.uin);
            if (!uin) {
                continue;
            }
            const uid = normalizeUid(raw?.uid);
            const prevUid = deduped.get(uin) ?? "";
            if (!deduped.has(uin) || (!prevUid && uid)) {
                deduped.set(uin, uid);
            }
            if (deduped.size >= 80) {
                break;
            }
        }

        if (deduped.size === 0) {
            return { ok: true, items: {} };
        }

        const resolvedMeta = new Map<string, Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">>();
        const waitPromises: Array<Promise<void>> = [];
        const toQuery: Array<{ uin: string; uid: string }> = [];

        for (const [uin, uid] of deduped.entries()) {
            if (!req.forceRefresh) {
                const cached = this.getFreshAioAvatarCache(uin);
                if (cached) {
                    resolvedMeta.set(uin, cached);
                    continue;
                }
                const inflight = this.aioInflight.get(uin);
                if (inflight) {
                    waitPromises.push(
                        inflight.then(meta => {
                            resolvedMeta.set(uin, meta);
                        }).catch(() => {}),
                    );
                    continue;
                }
            }
            toQuery.push({ uin, uid });
        }

        const chunkPromises: Array<Promise<void>> = [];
        for (let i = 0; i < toQuery.length; i += AIO_BATCH_CHUNK_SIZE) {
            const chunk = toQuery.slice(i, i + AIO_BATCH_CHUNK_SIZE);
            const resolvers = new Map<string, (meta: Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">) => void>();
            const ownPromises = new Map<string, Promise<Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">>>();
            for (const t of chunk) {
                const p = new Promise<Omit<SuperQQShowAioAvatarEntry, "imageDataUrl">>(resolve => {
                    resolvers.set(t.uin, resolve);
                });
                ownPromises.set(t.uin, p);
                this.aioInflight.set(t.uin, p);
            }

            const run = this.fetchAioAvatarMetaChunk(chunk)
                .then(chunkMap => {
                    for (const t of chunk) {
                        const meta = chunkMap.get(t.uin) ?? { uin: t.uin, show: false };
                        resolvedMeta.set(t.uin, meta);
                        resolvers.get(t.uin)?.(meta);
                    }
                })
                .catch(() => {
                    for (const t of chunk) {
                        const fallback: Omit<SuperQQShowAioAvatarEntry, "imageDataUrl"> = { uin: t.uin, show: false };
                        resolvedMeta.set(t.uin, fallback);
                        resolvers.get(t.uin)?.(fallback);
                    }
                })
                .finally(() => {
                    for (const t of chunk) {
                        if (this.aioInflight.get(t.uin) === ownPromises.get(t.uin)) {
                            this.aioInflight.delete(t.uin);
                        }
                    }
                });

            chunkPromises.push(run);
        }

        await Promise.all([...waitPromises, ...chunkPromises]);

        const items: Record<string, SuperQQShowAioAvatarEntry> = {};
        await Promise.all(
            [...resolvedMeta.entries()].map(async ([uin, meta]) => {
                if (meta.show && meta.imageUrl) {
                    const imgRes = await this.fetchImageDataUrl(meta.imageUrl);
                    if (imgRes.ok && imgRes.dataUrl) {
                        items[uin] = {
                            ...meta,
                            imageDataUrl: imgRes.dataUrl,
                        };
                        return;
                    }
                    items[uin] = {
                        ...meta,
                        show: false,
                    };
                    return;
                }
                items[uin] = meta;
            }),
        );

        return {
            ok: true,
            items,
        };
    }

    private async fetchImageDataUrl(url: string): Promise<SuperQQShowImageResult> {
        const parsed = normalizeAllowedImageUrl(url);
        if (!parsed) {
            return { ok: false, error: "不支持的图片地址" };
        }
        const buf = await this.cache.fetchBinary(parsed.href, parsed.href, isAllowedImageUrl);
        if (!buf) {
            return { ok: false, error: "图片下载失败" };
        }
        const mime = sniffImageMime(buf);
        if (!mime) {
            return { ok: false, error: "响应内容不是有效图片" };
        }
        return {
            ok: true,
            dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
        };
    }

    private async get2DBundle(
        req: SuperQQShow2DBundleRequest,
    ): Promise<SuperQQShow2DBundleResult> {
        const rawActionId = (req.actionId ?? "").trim();
        const requestedActionId = SAFE_SEGMENT_ID_RE.test(rawActionId) ? rawActionId : DEFAULT_2D_ACTION_ID;
        const items = Array.isArray(req.items) ? req.items.slice(0, MAX_2D_BUNDLE_ITEMS) : [];

        const skipStatic = Boolean(req.skipStaticImages);
        const hdPromise = !skipStatic && req.hdImage
            ? this.fetchImageDataUrl(req.hdImage)
            : Promise.resolve({ ok: false } as SuperQQShowImageResult);
        const firstPromise = !skipStatic && req.firstFrameIcon
            ? this.fetchImageDataUrl(req.firstFrameIcon)
            : Promise.resolve({ ok: false } as SuperQQShowImageResult);

        let resolvedActionId = requestedActionId;
        const actionUrl = `${SPINE_CDN_BASE}/actions/${requestedActionId}.sasset`;
        let actionZipBuf = await this.cache.fetchBinary(actionUrl, actionUrl, isAllowedSpineCdnUrl);
        if (!actionZipBuf && requestedActionId !== DEFAULT_2D_ACTION_ID) {
            resolvedActionId = DEFAULT_2D_ACTION_ID;
            const defaultActionUrl = `${SPINE_CDN_BASE}/actions/${DEFAULT_2D_ACTION_ID}.sasset`;
            actionZipBuf = await this.cache.fetchBinary(defaultActionUrl, defaultActionUrl, isAllowedSpineCdnUrl);
        }

        const [hdRes, firstRes] = await Promise.all([hdPromise, firstPromise]);

        if (!actionZipBuf) {
            return {
                ok: false,
                error: "下载 2D Spine 动作骨架资源失败",
                actionId: resolvedActionId,
                animationNames: [],
                mergedSkeletonJson: "",
                combinedAtlasText: "",
                textures: {},
                hdImageDataUrl: hdRes.dataUrl,
                firstFrameDataUrl: firstRes.dataUrl,
                loadedItemCount: 0,
                failedItems: [],
            };
        }

        const actionFiles = unzipBuffer(actionZipBuf);
        const actionJsonBuf = actionFiles.get("action.json")
            ?? [...actionFiles.entries()].find(([k]) => k.endsWith(".json") && !k.includes("manifest"))?.[1];
        const actionAtlasBuf = actionFiles.get("action.atlas")
            ?? [...actionFiles.entries()].find(([k]) => k.endsWith(".atlas"))?.[1];

        if (!actionJsonBuf || !actionAtlasBuf) {
            return {
                ok: false,
                error: "动作资源包缺少 action.json / action.atlas",
                actionId: resolvedActionId,
                animationNames: [],
                mergedSkeletonJson: "",
                combinedAtlasText: "",
                textures: {},
                hdImageDataUrl: hdRes.dataUrl,
                firstFrameDataUrl: firstRes.dataUrl,
                loadedItemCount: 0,
                failedItems: [],
            };
        }

        const actionPngs = new Map<string, Buffer>();
        for (const [name, buf] of actionFiles.entries()) {
            if (name.toLowerCase().endsWith(".png")) {
                actionPngs.set(name, buf);
            }
        }

        const actionPkg: SpinePackageFiles = {
            prefix: "act/",
            partType: 0,
            itemId: resolvedActionId,
            jsonText: actionJsonBuf.toString("utf8"),
            atlasText: actionAtlasBuf.toString("utf8"),
            pngs: actionPngs,
        };

        const failedItems: string[] = [];
        const itemPkgs: SpinePackageFiles[] = [];

        // 限制单次 2D 装扮下载与解压并发度（最多 4 路），避免多件 ZIP 同时解压产生瞬时大内存峰值
        const ITEM_CONCURRENCY = 4;
        let nextItemIdx = 0;
        const worker = async (): Promise<void> => {
            while (nextItemIdx < items.length) {
                if (this.disposed) {
                    return;
                }
                const item = items[nextItemIdx++];
                if (!item) {
                    continue;
                }
                const itemId = (item.itemId ?? "").trim();
                if (!itemId || !SAFE_SEGMENT_ID_RE.test(itemId)) {
                    continue;
                }
                const cleanAigcId = typeof item.aigcId === "string" ? item.aigcId.trim() : "";
                const validAigcId = isSafeAigcId(cleanAigcId) ? cleanAigcId : "";

                const itemUrl = `${SPINE_CDN_BASE}/items/${itemId}.sasset`;
                const aigcUrl = validAigcId ? `${SPINE_AIGC_CDN_BASE}/${validAigcId}.sasset` : "";
                const [itemBuf, aigcBuf] = await Promise.all([
                    this.cache.fetchBinary(itemUrl, itemUrl, isAllowedSpineCdnUrl),
                    aigcUrl
                        ? this.cache.fetchBinary(aigcUrl, aigcUrl, isAllowedSpineCdnUrl)
                        : Promise.resolve(null),
                ]);

                if (!itemBuf) {
                    failedItems.push(itemId);
                    continue;
                }

                const files = unzipBuffer(itemBuf);
                const dressJsonBuf = files.get("dress.json")
                    ?? [...files.entries()].find(([k]) => k.endsWith(".json") && !k.includes("manifest"))?.[1];
                const dressAtlasBuf = files.get("dress.atlas")
                    ?? [...files.entries()].find(([k]) => k.endsWith(".atlas"))?.[1];
                if (!dressJsonBuf || !dressAtlasBuf) {
                    failedItems.push(itemId);
                    continue;
                }

                const pngs = new Map<string, Buffer>();
                for (const [name, buf] of files.entries()) {
                    if (name.toLowerCase().endsWith(".png")) {
                        pngs.set(name, buf);
                    }
                }

                if (aigcBuf) {
                    const aigcFiles = unzipBuffer(aigcBuf);
                    const aigcJsonBuf = aigcFiles.get("aigc.json");
                    if (aigcJsonBuf) {
                        try {
                            const cfg = JSON.parse(aigcJsonBuf.toString("utf8")) as {
                                replace?: Array<{ src?: string; dst?: string }>;
                            };
                            for (const rep of cfg.replace ?? []) {
                                if (rep.src && rep.dst && isSafeReplacementDst(rep.dst)) {
                                    const replacement = aigcFiles.get(rep.src);
                                    if (replacement) {
                                        pngs.set(rep.dst, replacement);
                                    }
                                }
                            }
                        }
                        catch {}
                    }
                    else {
                        for (const [name, buf] of aigcFiles.entries()) {
                            if (name.toLowerCase().endsWith(".png") && pngs.has(name)) {
                                pngs.set(name, buf);
                            }
                        }
                    }
                }

                itemPkgs.push({
                    prefix: `item_${itemId}/`,
                    partType: item.partType,
                    itemId,
                    jsonText: dressJsonBuf.toString("utf8"),
                    atlasText: dressAtlasBuf.toString("utf8"),
                    pngs,
                });
            }
        };

        await Promise.all(
            Array.from(
                { length: Math.min(ITEM_CONCURRENCY, Math.max(1, items.length)) },
                () => worker(),
            ),
        );

        try {
            const merged = mergeSpine42Packages(actionPkg, itemPkgs);
            return {
                ok: true,
                actionId: resolvedActionId,
                animationNames: merged.animationNames,
                mergedSkeletonJson: merged.mergedSkeletonJson,
                combinedAtlasText: merged.combinedAtlasText,
                textures: merged.textures,
                hdImageDataUrl: hdRes.dataUrl,
                firstFrameDataUrl: firstRes.dataUrl,
                loadedItemCount: itemPkgs.length,
                failedItems,
            };
        }
        catch (err) {
            return {
                ok: false,
                error: `合并 Spine 4.2 骨架失败: ${err instanceof Error ? err.message : String(err)}`,
                actionId: resolvedActionId,
                animationNames: [],
                mergedSkeletonJson: "",
                combinedAtlasText: "",
                textures: {},
                hdImageDataUrl: hdRes.dataUrl,
                firstFrameDataUrl: firstRes.dataUrl,
                loadedItemCount: itemPkgs.length,
                failedItems,
            };
        }
    }
}
