import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const APP_ID_RE = /^\d{1,10}$/;

function parseSteamUrl(raw: string): ExtractedLinkItem | null {
    const lower = raw.toLowerCase();
    if (!lower.includes("steampowered.com") && !lower.includes("steamcommunity.com") && !lower.includes("s.team")) {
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
    let appId = "";

    if ((host === "store.steampowered.com" || host === "steamcommunity.com") && parts[0] === "app" && parts[1] && APP_ID_RE.test(parts[1])) {
        appId = parts[1];
    }
    else if (host === "s.team" && parts[0] === "a" && parts[1] && APP_ID_RE.test(parts[1])) {
        appId = parts[1];
    }

    if (!appId) {
        return null;
    }

    return {
        providerId: "steam",
        key: `app:${appId}`,
        url: `https://store.steampowered.com/app/${appId}/`,
        target: { appId },
    };
}

export const steamLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "steam",
    name: "Steam",
    description: "商店应用价格、折扣与好评率",
    defaultEnabled: true,
    loadingText: "正在读取 Steam 商店预览…",
    matchesUrl: url => parseSteamUrl(url) !== null,
    extract({ explicitUrls }) {
        if (explicitUrls.length === 0) {
            return [];
        }
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseSteamUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
