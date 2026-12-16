import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const NOTE_PATH_RE = /^\/(?:discovery\/item|explore|user\/profile\/[^/]+)\/([a-f0-9]{16,32})(?:\/|$)/i;

function parseXiaohongshuUrl(raw: string): ExtractedLinkItem | null {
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

    if (host === "xhslink.com" || host.endsWith(".xhslink.com")) {
        const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, "");
        if (!cleanPath || cleanPath.length > 120) {
            return null;
        }
        const canonical = `${parsed.protocol}//${host}/${cleanPath}${parsed.search}`;
        return {
            providerId: "xiaohongshu",
            key: `short:${host}/${cleanPath}`,
            url: canonical,
            target: { kind: "short", shortUrl: canonical },
        };
    }

    if (host !== "xiaohongshu.com" && !host.endsWith(".xiaohongshu.com")) {
        return null;
    }

    const match = parsed.pathname.match(NOTE_PATH_RE);
    if (!match?.[1]) {
        return null;
    }
    const id = match[1].toLowerCase();
    const xsecToken = parsed.searchParams.get("xsec_token")?.trim() ?? "";
    const xsecSource = parsed.searchParams.get("xsec_source")?.trim() ?? "";
    return {
        providerId: "xiaohongshu",
        key: `note:${id}`,
        url: parsed.href,
        target: {
            kind: "note",
            id,
            xsecToken: xsecToken || undefined,
            xsecSource: xsecSource || undefined,
        },
    };
}

export const xiaohongshuLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "xiaohongshu",
    name: "小红书",
    description: "图文/视频笔记与 xhslink.com 短链",
    defaultEnabled: true,
    loadingText: "正在读取小红书笔记预览…",
    matchesUrl: url => parseXiaohongshuUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseXiaohongshuUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
