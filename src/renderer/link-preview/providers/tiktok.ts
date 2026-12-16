import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const ITEM_RE = /\/(?:video|photo)\/(\d{6,25})/i;
const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);

function parseTikTokUrl(raw: string): ExtractedLinkItem | null {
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
    if (host !== "tiktok.com" && !host.endsWith(".tiktok.com")) {
        return null;
    }

    const match = parsed.pathname.match(ITEM_RE);
    if (match?.[1]) {
        const id = match[1];
        return {
            providerId: "tiktok",
            key: `item:${id}`,
            url: parsed.href,
            target: { kind: "item", id },
        };
    }

    if (SHORT_HOSTS.has(host) || parsed.pathname.startsWith("/t/")) {
        const path = parsed.pathname.replace(/^\/+|\/+$/g, "");
        if (!path || path.length < 4 || path.length > 64) {
            return null;
        }
        return {
            providerId: "tiktok",
            key: `short:${host}/${path}`,
            url: parsed.href,
            target: { kind: "short", shortUrl: parsed.href },
        };
    }

    return null;
}

export const tiktokLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "tiktok",
    name: "TikTok",
    description: "视频与短链（需代理）",
    defaultEnabled: true,
    loadingText: "正在读取 TikTok 预览…",
    matchesUrl: url => parseTikTokUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseTikTokUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
