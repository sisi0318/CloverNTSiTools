import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const LINK_ID_RE = /^[A-Za-z0-9_-]{3,64}$/;

function parseXiaoheiheUrl(raw: string): ExtractedLinkItem | null {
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
    if (host !== "xiaoheihe.cn" && !host.endsWith(".xiaoheihe.cn")) {
        return null;
    }

    let id = (parsed.searchParams.get("link_id") ?? "").trim();
    if (!id) {
        const segments = parsed.pathname.split("/").filter(Boolean);
        for (let i = segments.length - 2; i >= 0; i -= 1) {
            if (segments[i] === "link" && segments[i + 1]) {
                id = segments[i + 1]!;
                break;
            }
        }
    }

    if (!id || !LINK_ID_RE.test(id)) {
        return null;
    }
    return {
        providerId: "xiaoheihe",
        key: `link:${id}`,
        url: `https://www.xiaoheihe.cn/app/bbs/link/${encodeURIComponent(id)}`,
        target: { kind: "link", id },
    };
}

export const xiaoheiheLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "xiaoheihe",
    name: "小黑盒",
    description: "帖子、图文与视频",
    defaultEnabled: true,
    loadingText: "正在读取小黑盒帖子预览…",
    matchesUrl: url => parseXiaoheiheUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseXiaoheiheUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
