import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const BVID_RE = /\/video\/(BV[0-9A-Za-z]{6,20})/i;
const AID_RE = /\/video\/av([0-9]{1,16})/i;
const SHORT_HOSTS = new Set(["b23.tv", "bili2233.cn"]);

function parseBilibiliUrl(raw: string): ExtractedLinkItem | null {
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

    if (SHORT_HOSTS.has(host) || host.endsWith(".b23.tv")) {
        const seg = parsed.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
        if (!seg || !/^[A-Za-z0-9_-]{4,40}$/.test(seg)) {
            return null;
        }
        const canonical = `https://${host}/${seg}`;
        return {
            providerId: "bilibili",
            key: `short:${host}/${seg}`,
            url: canonical,
            target: { kind: "short", shortUrl: canonical },
        };
    }

    if (host !== "bilibili.com" && !host.endsWith(".bilibili.com")) {
        return null;
    }

    const pageNum = Number.parseInt(parsed.searchParams.get("p") ?? "", 10);
    const page = Number.isSafeInteger(pageNum) && pageNum > 0 ? pageNum : 1;

    const bvMatch = parsed.pathname.match(BVID_RE);
    if (bvMatch?.[1]) {
        const bvid = bvMatch[1];
        return {
            providerId: "bilibili",
            key: `bv:${bvid}:${page}`,
            url: `https://www.bilibili.com/video/${bvid}${page > 1 ? `?p=${page}` : ""}`,
            target: { kind: "video", bvid, page },
        };
    }

    const avMatch = parsed.pathname.match(AID_RE);
    if (avMatch?.[1]) {
        const aid = avMatch[1];
        return {
            providerId: "bilibili",
            key: `av:${aid}:${page}`,
            url: `https://www.bilibili.com/video/av${aid}${page > 1 ? `?p=${page}` : ""}`,
            target: { kind: "video", aid, page },
        };
    }

    return null;
}

export const bilibiliLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "bilibili",
    name: "Bilibili",
    description: "视频与 b23.tv 短链",
    defaultEnabled: true,
    loadingText: "正在读取 Bilibili 视频预览…",
    matchesUrl: url => parseBilibiliUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseBilibiliUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
