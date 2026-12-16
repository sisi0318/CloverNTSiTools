import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const ALLOWED_HOSTS = new Set([
    "twitter.com",
    "www.twitter.com",
    "mobile.twitter.com",
    "x.com",
    "www.x.com",
    "mobile.x.com",
    "fixupx.com",
    "www.fixupx.com",
    "fxtwitter.com",
    "www.fxtwitter.com",
    "vxtwitter.com",
    "www.vxtwitter.com",
]);

const STATUS_RE = /\/status(?:es)?\/(\d{1,25})/i;

function parseTwitterUrl(raw: string): ExtractedLinkItem | null {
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
    if (!ALLOWED_HOSTS.has(host)) {
        return null;
    }
    const match = parsed.pathname.match(STATUS_RE);
    if (!match?.[1]) {
        return null;
    }
    const id = match[1];
    return {
        providerId: "twitter",
        key: `status:${id}`,
        url: `https://x.com/i/status/${id}`,
        target: { kind: "status", id },
    };
}

export const twitterLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "twitter",
    name: "Twitter / X",
    description: "公开推文、长推与文章（需代理）",
    defaultEnabled: true,
    loadingText: "正在读取 X / Twitter 预览…",
    matchesUrl: url => parseTwitterUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseTwitterUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
