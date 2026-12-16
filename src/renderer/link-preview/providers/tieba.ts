import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const POST_RE = /\/p\/(\d{4,20})/i;

function parseTiebaUrl(raw: string): ExtractedLinkItem | null {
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
    if (host !== "tieba.baidu.com" && host !== "c.tieba.baidu.com" && host !== "tiebac.baidu.com") {
        return null;
    }
    const match = parsed.pathname.match(POST_RE);
    if (!match?.[1]) {
        return null;
    }
    const id = match[1];
    return {
        providerId: "tieba",
        key: `post:${id}`,
        url: `https://tieba.baidu.com/p/${id}`,
        target: { kind: "post", id },
    };
}

export const tiebaLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "tieba",
    name: "百度贴吧",
    description: "贴吧帖子与封面",
    defaultEnabled: true,
    loadingText: "正在读取贴吧帖子预览…",
    matchesUrl: url => parseTiebaUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseTiebaUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
