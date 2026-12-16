import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

function parsePipixiaUrl(raw: string): ExtractedLinkItem | null {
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
    if (host !== "pipix.com" && !host.endsWith(".pipix.com")) {
        return null;
    }
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length < 2) {
        return null;
    }
    let head = segments[0]!.toLowerCase();
    let slug = segments[1]!;
    if (head === "ppx" && segments[1]?.toLowerCase() === "item" && segments[2]) {
        head = "item";
        slug = segments[2]!;
    }
    if (head !== "s" && head !== "item") {
        return null;
    }
    if (!slug || slug.length > 64) {
        return null;
    }
    const key = `${head}:${slug}`;
    return {
        providerId: "pipixia",
        key,
        url: parsed.href,
        target: { kind: "item", key, url: parsed.href },
    };
}

export const pipixiaLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "pipixia",
    name: "皮皮虾",
    description: "视频、图文与短链",
    defaultEnabled: true,
    loadingText: "正在读取皮皮虾预览…",
    matchesUrl: url => parsePipixiaUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parsePipixiaUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
