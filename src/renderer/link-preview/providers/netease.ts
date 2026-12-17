import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const NUMERIC_ID_RE = /^\d{1,16}$/;

function resolveNeteaseRoute(parsed: URL): { pathname: string; searchParams: URLSearchParams } {
    if (parsed.hash.startsWith("#/")) {
        try {
            const hashUrl = new URL(parsed.hash.slice(1), "https://music.163.com");
            return {
                pathname: hashUrl.pathname,
                searchParams: hashUrl.searchParams,
            };
        }
        catch {}
    }
    return {
        pathname: parsed.pathname,
        searchParams: parsed.searchParams,
    };
}

function parseNeteaseUrl(raw: string): ExtractedLinkItem | null {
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

    if (host === "163cn.tv" || host.endsWith(".163cn.tv")) {
        const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, "");
        if (!cleanPath || cleanPath.length > 80) {
            return null;
        }
        const canonical = `${parsed.protocol}//${host}/${cleanPath}${parsed.search}`;
        return {
            providerId: "netease",
            key: `short:${host}/${cleanPath}`,
            url: canonical,
            target: { kind: "short", shortUrl: canonical },
        };
    }

    if (host !== "music.163.com" && !host.endsWith(".music.163.com")) {
        return null;
    }

    const { pathname: rawPath, searchParams } = resolveNeteaseRoute(parsed);
    const normalizedPath = rawPath
        .replace(/^\/(?:my\/m\/music|m)(?=\/|$)/i, "")
        .replace(/\/+$/, "");

    // 外链播放器：/outchain/player?type=2&id=...（2=单曲 1=专辑 0=歌单）
    if (/^\/outchain\/player$/i.test(normalizedPath)) {
        const id = searchParams.get("id")?.trim() ?? "";
        const type = searchParams.get("type")?.trim() ?? "";
        if (NUMERIC_ID_RE.test(id)) {
            if (type === "2") {
                return {
                    providerId: "netease",
                    key: `song:${id}`,
                    url: parsed.href,
                    target: { kind: "song", id },
                };
            }
            if (type === "1") {
                return {
                    providerId: "netease",
                    key: `album:${id}`,
                    url: parsed.href,
                    target: { kind: "album", id },
                };
            }
            if (type === "0") {
                return {
                    providerId: "netease",
                    key: `playlist:${id}`,
                    url: parsed.href,
                    target: { kind: "playlist", id },
                };
            }
        }
        return null;
    }

    const pathKindMatch = normalizedPath.match(/^\/(song|album|playlist)(?:\/(\d{1,16}))?$/i);
    if (!pathKindMatch?.[1]) {
        return null;
    }
    const kind = pathKindMatch[1].toLowerCase() as "song" | "album" | "playlist";
    const id = pathKindMatch[2] || searchParams.get("id")?.trim() || "";
    if (!NUMERIC_ID_RE.test(id)) {
        return null;
    }

    return {
        providerId: "netease",
        key: `${kind}:${id}`,
        url: parsed.href,
        target: { kind, id },
    };
}

export const neteaseLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "netease",
    name: "网易云音乐",
    description: "歌曲、专辑、歌单与 163cn.tv 短链（含音乐卡片）",
    defaultEnabled: true,
    loadingText: "正在读取网易云音乐预览…",
    matchesUrl: url => parseNeteaseUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseNeteaseUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
