import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const QQ_SONG_PATH_RE = /^\/n\/(?:yqq\/song|ryqq(?:_v2)?\/songDetail)\/([0-9A-Za-z]+?)(?:\.html)?\/?$/i;
const QQ_ALBUM_PATH_RE = /^\/n\/(?:yqq\/album|ryqq(?:_v2)?\/albumDetail)\/([0-9A-Za-z]+?)(?:\.html)?\/?$/i;
const QQ_PLAYLIST_PATH_RE = /^\/n\/(?:yqq\/(?:playsquare|playlist)|ryqq(?:_v2)?\/playlist)\/(\d{4,16})(?:\.html)?\/?$/i;
const NUMERIC_ID_RE = /^\d{1,16}$/;
const MID_RE = /^[0-9A-Za-z]{8,32}$/;

function getParamCaseInsensitive(params: URLSearchParams, names: readonly string[]): string {
    const wanted = new Set(names.map(name => name.toLowerCase()));
    for (const [key, value] of params.entries()) {
        if (wanted.has(key.toLowerCase()) && value.trim()) {
            return value.trim();
        }
    }
    return "";
}

function makeSongItem(idOrMid: string, url: string): ExtractedLinkItem | null {
    if (NUMERIC_ID_RE.test(idOrMid)) {
        return {
            providerId: "qqmusic",
            key: `song:id:${idOrMid}`,
            url,
            target: { kind: "song", songId: idOrMid },
        };
    }
    if (MID_RE.test(idOrMid)) {
        return {
            providerId: "qqmusic",
            key: `song:mid:${idOrMid}`,
            url,
            target: { kind: "song", songMid: idOrMid },
        };
    }
    return null;
}

function makeAlbumItem(idOrMid: string, url: string): ExtractedLinkItem | null {
    if (NUMERIC_ID_RE.test(idOrMid)) {
        return {
            providerId: "qqmusic",
            key: `album:id:${idOrMid}`,
            url,
            target: { kind: "album", albumId: idOrMid },
        };
    }
    if (MID_RE.test(idOrMid)) {
        return {
            providerId: "qqmusic",
            key: `album:mid:${idOrMid}`,
            url,
            target: { kind: "album", albumMid: idOrMid },
        };
    }
    return null;
}

function parseQqMusicUrl(raw: string): ExtractedLinkItem | null {
    let parsed: URL;
    try {
        parsed = new URL(raw);
    }
    catch {
        return null;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== "y.qq.com" && !host.endsWith(".y.qq.com")) {
        return null;
    }

    const pathname = parsed.pathname;

    // 1. 短链（c6.y.qq.com / c.y.qq.com / /base/fcgi-bin/u）
    if (
        (host === "c.y.qq.com" || host === "c6.y.qq.com" || /^\/base\/fcgi-bin\/u$/i.test(pathname))
        && parsed.search.length > 1
    ) {
        const canonical = `${parsed.protocol}//${host}${pathname}${parsed.search}`;
        return {
            providerId: "qqmusic",
            key: `short:${host}${pathname}${parsed.search}`,
            url: canonical,
            target: { kind: "short", shortUrl: canonical },
        };
    }

    // 2. 歌曲路径
    const songMatch = pathname.match(QQ_SONG_PATH_RE);
    if (songMatch?.[1]) {
        return makeSongItem(songMatch[1], parsed.href);
    }

    // 3. 移动端/旧版歌曲页（playsong.html / share/details/song.html）
    if (/^\/(?:v8\/playsong\.html|n2\/m\/share\/details\/song\.html)$/i.test(pathname)) {
        const songId = getParamCaseInsensitive(parsed.searchParams, ["songid"]);
        if (NUMERIC_ID_RE.test(songId)) {
            return makeSongItem(songId, parsed.href);
        }
        const songMid = getParamCaseInsensitive(parsed.searchParams, ["songmid", "mid"]);
        if (MID_RE.test(songMid)) {
            return makeSongItem(songMid, parsed.href);
        }
    }

    // 4. 专辑路径与分享页
    const albumMatch = pathname.match(QQ_ALBUM_PATH_RE);
    if (albumMatch?.[1]) {
        return makeAlbumItem(albumMatch[1], parsed.href);
    }
    if (/^\/n2\/m\/share\/details\/album\.html$/i.test(pathname)) {
        const albumMid = getParamCaseInsensitive(parsed.searchParams, ["albummid", "mid"]);
        if (MID_RE.test(albumMid)) {
            return makeAlbumItem(albumMid, parsed.href);
        }
        const albumId = getParamCaseInsensitive(parsed.searchParams, ["albumid", "id"]);
        if (NUMERIC_ID_RE.test(albumId)) {
            return makeAlbumItem(albumId, parsed.href);
        }
    }

    // 5. 歌单路径与分享页
    const playlistMatch = pathname.match(QQ_PLAYLIST_PATH_RE);
    if (playlistMatch?.[1]) {
        const disstid = playlistMatch[1];
        return {
            providerId: "qqmusic",
            key: `playlist:${disstid}`,
            url: parsed.href,
            target: { kind: "playlist", disstid },
        };
    }
    if (/^\/n2\/m\/share\/details\/taoge\.html$/i.test(pathname)) {
        const disstid = getParamCaseInsensitive(parsed.searchParams, ["id", "disstid"]);
        if (/^\d{4,16}$/.test(disstid)) {
            return {
                providerId: "qqmusic",
                key: `playlist:${disstid}`,
                url: parsed.href,
                target: { kind: "playlist", disstid },
            };
        }
    }

    return null;
}

export const qqMusicLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "qqmusic",
    name: "QQ 音乐",
    description: "歌曲、专辑、歌单与分享短链（含音乐卡片）",
    defaultEnabled: true,
    loadingText: "正在读取 QQ 音乐预览…",
    matchesUrl: url => parseQqMusicUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseQqMusicUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
