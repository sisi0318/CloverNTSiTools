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
} from "../utils";

const QQ_MUSIC_HOSTS = ["y.qq.com"] as const;
const QQ_MUSICU_API = "https://u.y.qq.com/cgi-bin/musicu.fcg";
const QQ_SONG_PATH_RE = /^\/n\/(?:yqq\/song|ryqq(?:_v2)?\/songDetail)\/([0-9A-Za-z]+?)(?:\.html)?\/?$/i;
const QQ_ALBUM_PATH_RE = /^\/n\/(?:yqq\/album|ryqq(?:_v2)?\/albumDetail)\/([0-9A-Za-z]+?)(?:\.html)?\/?$/i;
const QQ_PLAYLIST_PATH_RE = /^\/n\/(?:yqq\/(?:playsquare|playlist)|ryqq(?:_v2)?\/playlist)\/(\d{4,16})(?:\.html)?\/?$/i;
const NUMERIC_ID_RE = /^\d{1,16}$/;
const MID_RE = /^[0-9A-Za-z]{8,32}$/;
const COVER_KEY_RE = /^[0-9A-Za-z_]{6,48}$/;

type ResolvedQqMusicTarget =
    | { kind: "song"; songId?: string; songMid?: string }
    | { kind: "album"; albumId?: string; albumMid?: string }
    | { kind: "playlist"; disstid: string };

function getParamCaseInsensitive(params: URLSearchParams, names: readonly string[]): string {
    const wanted = new Set(names.map(name => name.toLowerCase()));
    for (const [key, value] of params.entries()) {
        if (wanted.has(key.toLowerCase()) && value.trim()) {
            return value.trim();
        }
    }
    return "";
}

function extractQqMusicTargetFromUrl(rawUrl: string): ResolvedQqMusicTarget | null {
    try {
        const parsed = new URL(rawUrl);
        if (!hostMatches(parsed.href, QQ_MUSIC_HOSTS)) {
            return null;
        }
        const pathname = parsed.pathname;

        const songMatch = pathname.match(QQ_SONG_PATH_RE);
        if (songMatch?.[1]) {
            const token = songMatch[1];
            if (NUMERIC_ID_RE.test(token)) {
                return { kind: "song", songId: token };
            }
            if (MID_RE.test(token)) {
                return { kind: "song", songMid: token };
            }
        }
        if (/^\/(?:v8\/playsong\.html|n2\/m\/share\/details\/song\.html)$/i.test(pathname)) {
            const songId = getParamCaseInsensitive(parsed.searchParams, ["songid"]);
            if (NUMERIC_ID_RE.test(songId)) {
                return { kind: "song", songId };
            }
            const songMid = getParamCaseInsensitive(parsed.searchParams, ["songmid", "mid"]);
            if (MID_RE.test(songMid)) {
                return { kind: "song", songMid };
            }
        }

        const albumMatch = pathname.match(QQ_ALBUM_PATH_RE);
        if (albumMatch?.[1]) {
            const token = albumMatch[1];
            if (NUMERIC_ID_RE.test(token)) {
                return { kind: "album", albumId: token };
            }
            if (MID_RE.test(token)) {
                return { kind: "album", albumMid: token };
            }
        }
        if (/^\/n2\/m\/share\/details\/album\.html$/i.test(pathname)) {
            const albumMid = getParamCaseInsensitive(parsed.searchParams, ["albummid", "mid"]);
            if (MID_RE.test(albumMid)) {
                return { kind: "album", albumMid };
            }
            const albumId = getParamCaseInsensitive(parsed.searchParams, ["albumid", "id"]);
            if (NUMERIC_ID_RE.test(albumId)) {
                return { kind: "album", albumId };
            }
        }

        const playlistMatch = pathname.match(QQ_PLAYLIST_PATH_RE);
        if (playlistMatch?.[1]) {
            return { kind: "playlist", disstid: playlistMatch[1] };
        }
        if (/^\/n2\/m\/share\/details\/taoge\.html$/i.test(pathname)) {
            const disstid = getParamCaseInsensitive(parsed.searchParams, ["id", "disstid"]);
            if (/^\d{4,16}$/.test(disstid)) {
                return { kind: "playlist", disstid };
            }
        }
    }
    catch {}
    return null;
}

function parseDateStringIso(raw: string): string | undefined {
    const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) {
        return undefined;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
        return undefined;
    }
    const ts = Date.UTC(year, month - 1, day);
    return Number.isFinite(ts) ? new Date(ts).toISOString() : undefined;
}

function joinUniqueNames(items: unknown[], limit = 4): string {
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

function buildQqCoverUrl(
    pmid: string,
    albumMid: string,
    vsCoverMid = "",
    fallbackSingerMid = "",
): string {
    // 1. 正常归属专辑的歌曲/专辑：优先使用专辑 pmid（含修订后缀）或 albumMid
    const cleanAlbumMid = albumMid.trim();
    const cleanPmid = pmid.trim();
    if (cleanAlbumMid) {
        const albumKey = cleanPmid && COVER_KEY_RE.test(cleanPmid) ? cleanPmid : cleanAlbumMid;
        if (COVER_KEY_RE.test(albumKey)) {
            return `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumKey}.jpg`;
        }
    }
    // 2. 无归属专辑（album.id === 0 / album.mid === ""）的单曲：QQ 音乐在 track_info.vs[1] 下发 T062 真实封面，
    //    此时 album.pmid 仅为官方默认绿碟占位图，需优先采用 T062
    const cleanVsCover = vsCoverMid.trim();
    if (cleanVsCover && COVER_KEY_RE.test(cleanVsCover)) {
        return `https://y.gtimg.cn/music/photo_new/T062R300x300M000${cleanVsCover}.jpg`;
    }
    if (cleanPmid && COVER_KEY_RE.test(cleanPmid)) {
        return `https://y.gtimg.cn/music/photo_new/T002R300x300M000${cleanPmid}.jpg`;
    }
    const singerKey = fallbackSingerMid.trim();
    if (singerKey && COVER_KEY_RE.test(singerKey)) {
        return `https://y.gtimg.cn/music/photo_new/T001R300x300M000${singerKey}.jpg`;
    }
    return "";
}

export class QqMusicLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "qqmusic";
    readonly meta: LinkPreviewProviderMeta = {
        id: "qqmusic",
        name: "QQ 音乐",
        description: "QQ 音乐歌曲、专辑、歌单与分享短链预览（支持音乐卡片）",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>, originalUrl: string): string | null {
        if (!hostMatches(originalUrl, QQ_MUSIC_HOSTS)) {
            return null;
        }
        const kind = asText(rawTarget.kind);
        if (kind === "song") {
            const songId = asText(rawTarget.songId);
            if (NUMERIC_ID_RE.test(songId)) {
                return JSON.stringify(["song", "id", songId]);
            }
            const songMid = asText(rawTarget.songMid);
            if (MID_RE.test(songMid)) {
                return JSON.stringify(["song", "mid", songMid]);
            }
        }
        if (kind === "album") {
            const albumId = asText(rawTarget.albumId);
            if (NUMERIC_ID_RE.test(albumId)) {
                return JSON.stringify(["album", "id", albumId]);
            }
            const albumMid = asText(rawTarget.albumMid);
            if (MID_RE.test(albumMid)) {
                return JSON.stringify(["album", "mid", albumMid]);
            }
        }
        if (kind === "playlist") {
            const disstid = asText(rawTarget.disstid);
            if (/^\d{4,16}$/.test(disstid)) {
                return JSON.stringify(["playlist", disstid]);
            }
        }
        if (kind === "short") {
            const shortUrl = asText(rawTarget.shortUrl);
            if (shortUrl && hostMatches(shortUrl, QQ_MUSIC_HOSTS)) {
                return JSON.stringify(["short", shortUrl]);
            }
        }
        return null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        if (!hostMatches(originalUrl, QQ_MUSIC_HOSTS)) {
            return { status: "skipped" };
        }

        let target: ResolvedQqMusicTarget | null = null;
        const kind = asText(rawTarget.kind);
        if (kind === "song") {
            const songId = asText(rawTarget.songId);
            const songMid = asText(rawTarget.songMid);
            if (NUMERIC_ID_RE.test(songId)) {
                target = { kind: "song", songId };
            }
            else if (MID_RE.test(songMid)) {
                target = { kind: "song", songMid };
            }
        }
        else if (kind === "album") {
            const albumId = asText(rawTarget.albumId);
            const albumMid = asText(rawTarget.albumMid);
            if (NUMERIC_ID_RE.test(albumId)) {
                target = { kind: "album", albumId };
            }
            else if (MID_RE.test(albumMid)) {
                target = { kind: "album", albumMid };
            }
        }
        else if (kind === "playlist") {
            const disstid = asText(rawTarget.disstid);
            if (/^\d{4,16}$/.test(disstid)) {
                target = { kind: "playlist", disstid };
            }
        }
        else if (kind === "short") {
            const shortUrl = asText(rawTarget.shortUrl) || originalUrl;
            const expanded = await this.providerCtx.http.resolveRedirect(shortUrl, {
                allowedHosts: QQ_MUSIC_HOSTS,
                maxRedirects: 5,
                stopWhen: candidate => extractQqMusicTargetFromUrl(candidate) !== null,
            });
            if (!expanded) {
                return { status: "error", message: "QQ 音乐短链展开失败" };
            }
            target = extractQqMusicTargetFromUrl(expanded);
        }

        if (!target) {
            target = extractQqMusicTargetFromUrl(originalUrl);
        }
        if (!target) {
            return { status: "error", message: "未能识别 QQ 音乐链接内容" };
        }

        if (target.kind === "song") {
            return this.fetchSong(target, originalUrl);
        }
        if (target.kind === "album") {
            return this.fetchAlbum(target, originalUrl);
        }
        return this.fetchPlaylist(target.disstid, originalUrl);
    }

    private async postMusicu(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
        const res = await this.providerCtx.http.postJson<Record<string, unknown>>(QQ_MUSICU_API, payload, {
            headers: {
                Referer: "https://y.qq.com/",
                Origin: "https://y.qq.com",
            },
            maxBytes: 1_500_000,
        });
        if (!res.ok || !res.data) {
            return null;
        }
        return asRecord(res.data);
    }

    private async fetchSong(
        target: { songId?: string; songMid?: string },
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const songIdNum = target.songId ? Number(target.songId) : 0;
        const param = target.songId && Number.isSafeInteger(songIdNum) && songIdNum > 0
            ? { song_id: songIdNum }
            : { song_mid: target.songMid ?? "" };

        const data = await this.postMusicu({
            songinfo: {
                method: "get_song_detail_yqq",
                module: "music.pf_song_detail_svr",
                param,
            },
        });
        if (!data) {
            return { status: "error", message: "QQ 音乐歌曲信息读取失败" };
        }

        const songInfo = asRecord(data.songinfo);
        const trackInfo = asRecord(getPath(songInfo, "data", "track_info"));
        const trackName = singleLineTitle(asText(trackInfo.name), 120);
        if (!trackName) {
            return { status: "not-found", message: "未找到该 QQ 音乐歌曲或已下架" };
        }

        const singers = asArray(trackInfo.singer);
        const singerText = joinUniqueNames(singers);
        const firstSingerMid = asText(asRecord(singers[0]).mid);
        const album = asRecord(trackInfo.album);
        const albumName = cleanText(firstNonEmpty(asText(album.name), asText(album.title)), 100);
        const trackSubtitle = cleanText(asText(trackInfo.subtitle), 100);
        const descParts: string[] = [];
        if (trackSubtitle && trackSubtitle !== trackName) {
            descParts.push(trackSubtitle);
        }
        if (albumName) {
            descParts.push(`专辑：${albumName}`);
        }
        const description = descParts.join(" · ");

        const interval = asNumber(trackInfo.interval);
        const durationText = formatDuration(interval);
        const vsCoverMid = asText(asArray(trackInfo.vs)[1]);
        const thumbnailUrl = buildQqCoverUrl(
            asText(album.pmid),
            asText(album.mid),
            vsCoverMid,
            firstSingerMid,
        );
        const songMid = asText(trackInfo.mid).trim();
        const canonicalUrl = songMid
            ? `https://y.qq.com/n/ryqq/songDetail/${encodeURIComponent(songMid)}`
            : originalUrl.replace(/^http:\/\//i, "https://");
        const timestamp = parseDateStringIso(
            firstNonEmpty(asText(trackInfo.time_public), asText(album.time_public)),
        );

        return {
            status: "ok",
            data: {
                providerId: "qqmusic",
                providerLabel: "QQ 音乐",
                kind: "music",
                url: canonicalUrl,
                title: trackName,
                sourceText: "QQ 音乐",
                sourceIcon: "music",
                description: description || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: durationText ? { label: durationText, tone: "accent" } : undefined,
                byline: singerText || undefined,
                timestamp,
            },
        };
    }

    private async fetchAlbum(
        target: { albumId?: string; albumMid?: string },
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const albumIdNum = target.albumId ? Number(target.albumId) : 0;
        const param = target.albumMid
            ? { albumMid: target.albumMid }
            : { albumId: Number.isSafeInteger(albumIdNum) ? albumIdNum : 0 };

        const data = await this.postMusicu({
            album: {
                module: "music.musichallAlbum.AlbumInfoServer",
                method: "GetAlbumDetail",
                param,
            },
        });
        if (!data) {
            return { status: "error", message: "QQ 音乐专辑信息读取失败" };
        }

        const albumData = asRecord(getPath(data, "album", "data"));
        const basic = asRecord(albumData.basicInfo);
        const albumName = singleLineTitle(asText(basic.albumName), 120);
        if (!albumName) {
            return { status: "not-found", message: "未找到该 QQ 音乐专辑或已下架" };
        }

        const singerList = asArray(getPath(albumData, "singer", "singerList"));
        const singerText = joinUniqueNames(singerList);
        const desc = cleanText(firstNonEmpty(asText(basic.desc), asText(basic.recText)), 400);
        const albumMid = asText(basic.albumMid).trim();
        const thumbnailUrl = buildQqCoverUrl(asText(basic.pmid), albumMid);
        const canonicalUrl = albumMid
            ? `https://y.qq.com/n/ryqq/albumDetail/${encodeURIComponent(albumMid)}`
            : originalUrl.replace(/^http:\/\//i, "https://");
        const tag = cleanText(firstNonEmpty(asText(basic.albumType), asText(basic.language)), 24);

        return {
            status: "ok",
            data: {
                providerId: "qqmusic",
                providerLabel: "QQ 音乐",
                kind: "music",
                url: canonicalUrl,
                title: albumName,
                sourceText: "QQ 音乐 · 专辑",
                sourceIcon: "music",
                description: desc || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                byline: singerText || undefined,
                footerTags: tag ? [tag] : undefined,
                timestamp: parseDateStringIso(asText(basic.publishDate)),
            },
        };
    }

    private async fetchPlaylist(
        disstid: string,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const disstidNum = Number(disstid);
        if (!Number.isSafeInteger(disstidNum) || disstidNum <= 0) {
            return { status: "skipped" };
        }

        const data = await this.postMusicu({
            playlist: {
                module: "music.srfDissInfo.aiDissInfo",
                method: "uniform_get_Dissinfo",
                param: { disstid: disstidNum, song_begin: 0, song_num: 1 },
            },
        });
        if (!data) {
            return { status: "error", message: "QQ 音乐歌单信息读取失败" };
        }

        const dir = asRecord(getPath(data, "playlist", "data", "dirinfo"));
        const title = singleLineTitle(asText(dir.title), 120);
        if (!title) {
            return { status: "not-found", message: "未找到该 QQ 音乐歌单或已设为私密" };
        }

        const creator = cleanText(asText(getPath(dir, "creator", "nick")), 60);
        const desc = cleanText(asText(dir.desc), 400);
        const thumbnailUrl = normalizeMediaUrl(asText(dir.picurl));
        const songNum = asInt(dir.songnum);
        const listenNum = asInt(dir.listennum);
        const metrics: LinkPreviewMetricItem[] = [];
        if (songNum > 0) {
            metrics.push({ icon: "music", value: `${songNum}首`, label: "曲目" });
        }
        if (listenNum > 0) {
            metrics.push({ icon: "play", value: compactCount(listenNum), label: "播放" });
        }

        return {
            status: "ok",
            data: {
                providerId: "qqmusic",
                providerLabel: "QQ 音乐",
                kind: "music",
                url: `https://y.qq.com/n/ryqq/playlist/${encodeURIComponent(disstid)}` || originalUrl,
                title,
                sourceText: "QQ 音乐 · 歌单",
                sourceIcon: "music",
                description: desc || undefined,
                descriptionFormat: "plain",
                thumbnailUrl: thumbnailUrl || undefined,
                byline: creator || undefined,
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
