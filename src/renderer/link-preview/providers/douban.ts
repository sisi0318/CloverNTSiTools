import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const ID_RE = /^\d{4,12}$/;

function parseDoubanUrl(raw: string): ExtractedLinkItem | null {
    if (!raw.toLowerCase().includes("douban.com")) {
        return null;
    }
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
    const parts = parsed.pathname.split("/").filter(Boolean);

    let kind: "movie" | "book" | "music" | "game" | null = null;
    let id = "";

    if (host === "movie.douban.com" && parts[0] === "subject" && parts[1] && ID_RE.test(parts[1])) {
        kind = "movie";
        id = parts[1];
    }
    else if (host === "book.douban.com" && parts[0] === "subject" && parts[1] && ID_RE.test(parts[1])) {
        kind = "book";
        id = parts[1];
    }
    else if (host === "music.douban.com" && parts[0] === "subject" && parts[1] && ID_RE.test(parts[1])) {
        kind = "music";
        id = parts[1];
    }
    else if ((host === "www.douban.com" || host === "douban.com" || host === "m.douban.com") && parts[0] === "game" && parts[1] && ID_RE.test(parts[1])) {
        kind = "game";
        id = parts[1];
    }
    else if (host === "m.douban.com" && parts[1] === "subject" && parts[2] && ID_RE.test(parts[2])) {
        const sub = parts[0]?.toLowerCase();
        if (sub === "movie" || sub === "book" || sub === "music") {
            kind = sub;
            id = parts[2];
        }
    }

    if (!kind || !id) {
        return null;
    }
    const url = kind === "game"
        ? `https://www.douban.com/game/${id}/`
        : `https://${kind}.douban.com/subject/${id}/`;

    return {
        providerId: "douban",
        key: `${kind}:${id}`,
        url,
        target: { kind, id },
    };
}

export const doubanLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "douban",
    name: "豆瓣",
    description: "电影、剧集、读书、音乐与游戏评分",
    defaultEnabled: true,
    loadingText: "正在读取豆瓣条目预览…",
    matchesUrl: url => parseDoubanUrl(url) !== null,
    extract({ explicitUrls }) {
        if (explicitUrls.length === 0) {
            return [];
        }
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseDoubanUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
