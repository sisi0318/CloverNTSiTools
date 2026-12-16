import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const ITEM_RE = /\/(?:video|note)\/(\d{6,25})/i;

function parseDouyinUrl(raw: string): ExtractedLinkItem | null {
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
    const isDouyin = host === "douyin.com"
        || host.endsWith(".douyin.com")
        || host === "iesdouyin.com"
        || host.endsWith(".iesdouyin.com");
    if (!isDouyin) {
        return null;
    }

    const itemMatch = parsed.pathname.match(ITEM_RE);
    const modalId = parsed.searchParams.get("modal_id") ?? "";
    const directId = itemMatch?.[1] || (/^\d{6,25}$/.test(modalId) ? modalId : "");
    if (directId) {
        const isNote = parsed.pathname.toLowerCase().includes("/note/");
        return {
            providerId: "douyin",
            key: `item:${directId}`,
            url: `https://www.douyin.com/${isNote ? "note" : "video"}/${directId}`,
            target: { kind: "item", id: directId },
        };
    }

    // 短链（v.douyin.com/xxxxx/ 或 iesdouyin.com/share/...）
    if (host === "v.douyin.com" || parsed.pathname.startsWith("/share/")) {
        const seg = parsed.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
        if (!seg || seg.length < 3 || seg.length > 64) {
            return null;
        }
        const canonical = parsed.href;
        return {
            providerId: "douyin",
            key: `short:${host}${parsed.pathname}`,
            url: canonical,
            target: { kind: "short", shortUrl: canonical },
        };
    }

    return null;
}

export const douyinLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "douyin",
    name: "抖音",
    description: "视频、图文与 v.douyin.com 短链",
    defaultEnabled: true,
    loadingText: "正在读取抖音作品预览…",
    matchesUrl: url => parseDouyinUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseDouyinUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
