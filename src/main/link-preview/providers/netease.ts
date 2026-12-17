import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { hostMatches } from "../http";
import {
    asArray,
    asInt,
    asNumber,
    asRecord,
    asText,
    cleanText,
    compactCount,
    firstNonEmpty,
    formatDuration,
    getPath,
    normalizeMediaUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

const NETEASE_HOSTS = ["music.163.com", "163cn.tv"] as const;
const NUMERIC_ID_RE = /^\d{1,16}$/;

interface ResolvedNeteaseTarget {
    kind: "song" | "album" | "playlist";
    id: string;
}

function extractNeteaseTargetFromUrl(rawUrl: string): ResolvedNeteaseTarget | null {
    try {
        const parsed = new URL(rawUrl);
        if (!hostMatches(parsed.href, ["music.163.com"])) {
            return null;
        }
        let pathname = parsed.pathname;
        let searchParams = parsed.searchParams;
        if (parsed.hash.startsWith("#/")) {
            try {
                const hashUrl = new URL(parsed.hash.slice(1), "https://music.163.com");
                pathname = hashUrl.pathname;
                searchParams = hashUrl.searchParams;
            }
            catch {}
        }
        const normalizedPath = pathname
            .replace(/^\/(?:my\/m\/music|m)(?=\/|$)/i, "")
            .replace(/\/+$/, "");

        if (/^\/outchain\/player$/i.test(normalizedPath)) {
            const id = searchParams.get("id")?.trim() ?? "";
            const type = searchParams.get("type")?.trim() ?? "";
            if (NUMERIC_ID_RE.test(id)) {
                if (type === "2") {
                    return { kind: "song", id };
                }
                if (type === "1") {
                    return { kind: "album", id };
                }
                if (type === "0") {
                    return { kind: "playlist", id };
                }
            }
            return null;
        }

        const match = normalizedPath.match(/^\/(song|album|playlist)(?:\/(\d{1,16}))?$/i);
        if (!match?.[1]) {
            return null;
        }
        const kind = match[1].toLowerCase() as ResolvedNeteaseTarget["kind"];
        const id = match[2] || searchParams.get("id")?.trim() || "";
        if (!NUMERIC_ID_RE.test(id)) {
            return null;
        }
        return { kind, id };
    }
    catch {
        return null;
    }
}

function normalizeNeteaseCoverUrl(rawUrl: string): string {
    const normalized = normalizeMediaUrl(rawUrl);
    if (!normalized) {
        return "";
    }
    try {
        const parsed = new URL(normalized);
        if (parsed.hostname.toLowerCase().endsWith(".music.126.net") && !parsed.searchParams.has("param")) {
            parsed.searchParams.set("param", "300y300");
            return parsed.href;
        }
    }
    catch {}
    return normalized;
}

function joinArtists(items: unknown[], limit = 4): string {
    const names: string[] = [];
    const seen = new Set<string>();
    for (const item of items) {
        const name = cleanText(asText(asRecord(item).name), 40);
        if (name && !seen.has(name)) {
            seen.add(name);
            names.push(name);
            if (names.length >= limit) {
                break;
            }
        }
    }
    return names.join(" / ");
}

export class NeteaseLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "netease";
    readonly meta: LinkPreviewProviderMeta = {
        id: "netease",
        name: "网易云音乐",
        description: "网易云音乐歌曲、专辑、歌单与 163cn.tv 短链预览（支持音乐卡片）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>, originalUrl: string): string | null {
        if (!hostMatches(originalUrl, NETEASE_HOSTS)) {
            return null;
        }
        const kind = asText(rawTarget.kind);
        if (kind === "song" || kind === "album" || kind === "playlist") {
            const id = asText(rawTarget.id);
            if (NUMERIC_ID_RE.test(id)) {
                return JSON.stringify([kind, id]);
            }
        }
        if (kind === "short") {
            const shortUrl = asText(rawTarget.shortUrl);
            if (shortUrl && hostMatches(shortUrl, ["163cn.tv"])) {
                return JSON.stringify(["short", shortUrl]);
            }
        }
        return null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        if (!hostMatches(originalUrl, NETEASE_HOSTS)) {
            return { status: "skipped" };
        }

        let target: ResolvedNeteaseTarget | null = null;
        const kind = asText(rawTarget.kind);
        if (kind === "song" || kind === "album" || kind === "playlist") {
            const id = asText(rawTarget.id);
            if (NUMERIC_ID_RE.test(id)) {
                target = { kind, id };
            }
        }
        else if (kind === "short") {
            const shortUrl = asText(rawTarget.shortUrl) || originalUrl;
            const expanded = await this.providerCtx.http.resolveRedirect(shortUrl, {
                allowedHosts: NETEASE_HOSTS,
                maxRedirects: 5,
                stopWhen: candidate => extractNeteaseTargetFromUrl(candidate) !== null,
            });
            if (!expanded) {
                return { status: "error", message: "网易云音乐短链展开失败" };
            }
            target = extractNeteaseTargetFromUrl(expanded);
        }

        if (!target) {
            target = extractNeteaseTargetFromUrl(originalUrl);
        }
        if (!target) {
            return { status: "error", message: "未能识别网易云音乐链接内容" };
        }

        if (target.kind === "song") {
            return this.fetchSong(target.id);
        }
        if (target.kind === "album") {
            return this.fetchAlbum(target.id);
        }
        return this.fetchPlaylist(target.id);
    }

    private async fetchSong(id: string): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const url = `https://music.163.com/api/song/detail/?ids=${encodeURIComponent(`[${id}]`)}`;
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(url, {
            headers: {
                Referer: "https://music.163.com/",
                Cookie: "os=pc; appver=2.0.2",
            },
            maxBytes: 1_000_000,
        });
        if (!res.ok || !res.data) {
            return { status: "error", message: "网易云音乐歌曲信息读取失败" };
        }
        const code = asNumber(res.data.code, 200);
        if (code !== 200) {
            return code === 404
                ? { status: "not-found", message: "未找到该网易云音乐歌曲或已下架" }
                : { status: "error", message: "网易云音乐接口暂时限流，请稍后重试" };
        }

        const songs = asArray(res.data.songs);
        const song = asRecord(songs[0]);
        const title = singleLineTitle(asText(song.name), 120);
        if (!title) {
            return { status: "not-found", message: "未找到该网易云音乐歌曲或已下架" };
        }

        const artistText = joinArtists(asArray(song.artists));
        const album = asRecord(song.album);
        const albumName = cleanText(asText(album.name), 100);
        const alias = cleanText(asText(asArray(song.alias)[0]), 80);
        const descParts: string[] = [];
        if (alias && alias !== title) {
            descParts.push(alias);
        }
        if (albumName) {
            descParts.push(`专辑：${albumName}`);
        }

        const durationMs = asNumber(song.duration);
        const durationText = durationMs > 0 ? formatDuration(durationMs / 1000) : "";
        const thumbnailUrl = normalizeNeteaseCoverUrl(asText(album.picUrl));

        return {
            status: "ok",
            data: {
                providerId: "netease",
                providerLabel: "网易云音乐",
                kind: "music",
                url: `https://music.163.com/#/song?id=${encodeURIComponent(id)}`,
                title,
                sourceText: "网易云音乐",
                sourceIcon: "music",
                description: descParts.join(" · ") || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: durationText ? { label: durationText, tone: "accent" } : undefined,
                byline: artistText || undefined,
                timestamp: toIsoFromUnix(asNumber(album.publishTime)),
            },
        };
    }

    private async fetchAlbum(id: string): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const url = `https://music.163.com/api/v1/album/${encodeURIComponent(id)}`;
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(url, {
            headers: {
                Referer: "https://music.163.com/",
                Cookie: "os=pc; appver=2.0.2",
            },
            maxBytes: 1_500_000,
        });
        if (!res.ok || !res.data) {
            return { status: "error", message: "网易云音乐专辑信息读取失败" };
        }
        const code = asNumber(res.data.code, 200);
        if (code !== 200) {
            return code === 404
                ? { status: "not-found", message: "未找到该网易云音乐专辑或已下架" }
                : { status: "error", message: "网易云音乐专辑接口暂时限流，请稍后重试" };
        }

        const album = asRecord(res.data.album);
        const title = singleLineTitle(asText(album.name), 120);
        if (!title) {
            return { status: "not-found", message: "未找到该网易云音乐专辑或已下架" };
        }

        const artists = joinArtists(asArray(album.artists))
            || cleanText(asText(getPath(album, "artist", "name")), 60);
        const desc = cleanText(firstNonEmpty(asText(album.description), asText(album.company)), 400);
        const thumbnailUrl = normalizeNeteaseCoverUrl(asText(album.picUrl));
        const size = asInt(album.size);
        const metrics: LinkPreviewMetricItem[] = size > 0
            ? [{ icon: "music", value: `${size}首`, label: "曲目" }]
            : [];

        return {
            status: "ok",
            data: {
                providerId: "netease",
                providerLabel: "网易云音乐",
                kind: "music",
                url: `https://music.163.com/#/album?id=${encodeURIComponent(id)}`,
                title,
                sourceText: "网易云音乐 · 专辑",
                sourceIcon: "music",
                description: desc || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                byline: artists || undefined,
                timestamp: toIsoFromUnix(asNumber(album.publishTime)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }

    private async fetchPlaylist(id: string): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const url = `https://music.163.com/api/v6/playlist/detail?id=${encodeURIComponent(id)}&n=0`;
        const res = await this.providerCtx.http.requestJson<Record<string, unknown>>(url, {
            headers: {
                Referer: "https://music.163.com/",
                Cookie: "os=pc; appver=2.0.2",
            },
            maxBytes: 1_500_000,
        });
        if (!res.ok || !res.data) {
            return { status: "error", message: "网易云音乐歌单信息读取失败" };
        }
        const code = asNumber(res.data.code, 200);
        if (code !== 200) {
            return code === 404
                ? { status: "not-found", message: "未找到该网易云音乐歌单或已设为私密" }
                : { status: "error", message: "网易云音乐歌单接口暂时限流，请稍后重试" };
        }

        const playlist = asRecord(res.data.playlist);
        const title = singleLineTitle(asText(playlist.name), 120);
        if (!title) {
            return { status: "not-found", message: "未找到该网易云音乐歌单或已设为私密" };
        }

        const creator = cleanText(asText(getPath(playlist, "creator", "nickname")), 60);
        const desc = cleanText(asText(playlist.description), 400);
        const thumbnailUrl = normalizeNeteaseCoverUrl(asText(playlist.coverImgUrl));
        const trackCount = asInt(playlist.trackCount);
        const playCount = asInt(playlist.playCount);
        const metrics: LinkPreviewMetricItem[] = [];
        if (trackCount > 0) {
            metrics.push({ icon: "music", value: `${trackCount}首`, label: "曲目" });
        }
        if (playCount > 0) {
            metrics.push({ icon: "play", value: compactCount(playCount), label: "播放" });
        }

        return {
            status: "ok",
            data: {
                providerId: "netease",
                providerLabel: "网易云音乐",
                kind: "music",
                url: `https://music.163.com/#/playlist?id=${encodeURIComponent(id)}`,
                title,
                sourceText: "网易云音乐 · 歌单",
                sourceIcon: "music",
                description: desc || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                byline: creator || undefined,
                timestamp: toIsoFromUnix(asNumber(playlist.updateTime || playlist.createTime)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
