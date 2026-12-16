import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
]);

function parseYouTubeUrl(raw: string): ExtractedLinkItem | null {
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
    let id = "";
    let kind: "video" | "shorts" | "live" = "video";

    if (host === "youtu.be" || host === "www.youtu.be") {
        const seg = parsed.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
        if (VIDEO_ID_RE.test(seg)) {
            id = seg;
        }
    }
    else if (YOUTUBE_HOSTS.has(host)) {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (parts[0] === "watch") {
            const v = parsed.searchParams.get("v") ?? "";
            if (VIDEO_ID_RE.test(v)) {
                id = v;
            }
        }
        else if ((parts[0] === "shorts" || parts[0] === "live" || parts[0] === "embed") && parts[1]) {
            if (VIDEO_ID_RE.test(parts[1])) {
                id = parts[1];
                kind = parts[0] === "shorts" ? "shorts" : parts[0] === "live" ? "live" : "video";
            }
        }
    }

    if (!id) {
        return null;
    }
    return {
        providerId: "youtube",
        key: `video:${id}`,
        url: kind === "shorts"
            ? `https://www.youtube.com/shorts/${id}`
            : `https://www.youtube.com/watch?v=${id}`,
        target: { kind, id },
    };
}

export const youtubeLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "youtube",
    name: "YouTube",
    description: "视频、Shorts 与直播（需代理）",
    defaultEnabled: true,
    loadingText: "正在读取 YouTube 预览…",
    matchesUrl: url => parseYouTubeUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseYouTubeUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
