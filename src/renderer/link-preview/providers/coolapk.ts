import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

function parseCoolapkUrl(raw: string): ExtractedLinkItem | null {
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
    if (host !== "coolapk.com" && !host.endsWith(".coolapk.com")) {
        return null;
    }
    const match = parsed.pathname.match(/^\/feed\/(\d{4,20})(?:\/|$)/i);
    if (!match?.[1]) {
        return null;
    }
    const feedId = match[1];
    return {
        providerId: "coolapk",
        key: `feed:${feedId}`,
        url: parsed.href,
        target: { kind: "feed", key: feedId, url: parsed.href },
    };
}

export const coolapkLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "coolapk",
    name: "酷安",
    description: "酷安动态（需保留 shareKey/s 参数）",
    defaultEnabled: true,
    loadingText: "正在读取酷安动态预览…",
    matchesUrl: url => parseCoolapkUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseCoolapkUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
