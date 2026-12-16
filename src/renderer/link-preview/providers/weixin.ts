import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

function parseWeixinUrl(raw: string): ExtractedLinkItem | null {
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
    if (parsed.hostname.toLowerCase() !== "mp.weixin.qq.com") {
        return null;
    }

    if (parsed.pathname.startsWith("/s/")) {
        const slug = parsed.pathname.slice(3).split("/")[0]?.trim() ?? "";
        if (!slug || slug.length > 160) {
            return null;
        }
        return {
            providerId: "weixin",
            key: `s:${slug}`,
            url: parsed.href,
            target: { kind: "article", key: `s:${slug}`, url: parsed.href },
        };
    }

    if (parsed.pathname === "/s") {
        const biz = parsed.searchParams.get("__biz") ?? "";
        const mid = parsed.searchParams.get("mid") ?? "";
        const idx = parsed.searchParams.get("idx") ?? "1";
        if (!biz || !mid) {
            return null;
        }
        const key = `${biz}:${mid}:${idx}`;
        return {
            providerId: "weixin",
            key,
            url: parsed.href,
            target: { kind: "article", key, url: parsed.href },
        };
    }

    return null;
}

export const weixinLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "weixin",
    name: "微信公众号",
    description: "公众号文章",
    defaultEnabled: true,
    loadingText: "正在读取公众号文章预览…",
    matchesUrl: url => parseWeixinUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseWeixinUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
