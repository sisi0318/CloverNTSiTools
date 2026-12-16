import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

function parseZuiyouUrl(raw: string): ExtractedLinkItem | null {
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
    if (host !== "share.xiaochuankeji.cn") {
        return null;
    }
    const pid = (parsed.searchParams.get("pid") ?? "").trim();
    if (!/^\d{4,20}$/.test(pid)) {
        return null;
    }
    return {
        providerId: "zuiyou",
        key: `post:${pid}`,
        url: parsed.href,
        target: { kind: "post", pid },
    };
}

export const zuiyouLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "zuiyou",
    name: "最右",
    description: "最右分享帖",
    defaultEnabled: true,
    loadingText: "正在读取最右帖子预览…",
    matchesUrl: url => parseZuiyouUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseZuiyouUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
