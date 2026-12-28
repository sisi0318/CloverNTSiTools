import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const ID_RE = /^\d{1,10}$/;
const BGM_HOSTS = new Set(["bgm.tv", "www.bgm.tv", "bangumi.tv", "www.bangumi.tv", "chii.in", "www.chii.in"]);

function parseBangumiUrl(raw: string): ExtractedLinkItem | null {
    const lower = raw.toLowerCase();
    if (!lower.includes("bgm.tv") && !lower.includes("bangumi.tv") && !lower.includes("chii.in")) {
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
    if (!BGM_HOSTS.has(parsed.hostname.toLowerCase())) {
        return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    const kind = parts[0]?.toLowerCase();
    const id = parts[1] ?? "";
    if ((kind !== "subject" && kind !== "character" && kind !== "person") || !ID_RE.test(id)) {
        return null;
    }
    return {
        providerId: "bangumi",
        key: `${kind}:${id}`,
        url: `https://bgm.tv/${kind}/${id}`,
        target: { kind, id },
    };
}

export const bangumiLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "bangumi",
    name: "Bangumi",
    description: "番组计划条目、角色与人物评分",
    defaultEnabled: true,
    loadingText: "正在读取 Bangumi 预览…",
    matchesUrl: url => parseBangumiUrl(url) !== null,
    extract({ explicitUrls }) {
        if (explicitUrls.length === 0) {
            return [];
        }
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseBangumiUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
