import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const PHOTO_ID_RE = /^[A-Za-z0-9_]{1,64}$/;

function parseKuaishouUrl(raw: string): ExtractedLinkItem | null {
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
    const isKuaishou = host === "kuaishou.com"
        || host.endsWith(".kuaishou.com")
        || host === "gifshow.com"
        || host.endsWith(".gifshow.com")
        || host === "chenzhongtech.com"
        || host.endsWith(".chenzhongtech.com");
    if (!isKuaishou) {
        return null;
    }

    for (const key of ["photoId", "photo_id"]) {
        const val = (parsed.searchParams.get(key) ?? "").trim();
        if (PHOTO_ID_RE.test(val)) {
            return {
                providerId: "kuaishou",
                key: `photo:${val}`,
                url: `https://www.kuaishou.com/short-video/${encodeURIComponent(val)}`,
                target: { kind: "photo", photoId: val },
            };
        }
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    for (let i = 0; i + 1 < segments.length; i += 1) {
        const seg = segments[i]!.toLowerCase();
        if (seg === "short-video" || seg === "long-video" || seg === "photo") {
            const id = segments[i + 1]!;
            if (PHOTO_ID_RE.test(id)) {
                return {
                    providerId: "kuaishou",
                    key: `photo:${id}`,
                    url: `https://www.kuaishou.com/short-video/${encodeURIComponent(id)}`,
                    target: { kind: "photo", photoId: id },
                };
            }
        }
    }

    if (host === "v.kuaishou.com" || segments[0] === "f") {
        const path = parsed.pathname.replace(/^\/+|\/+$/g, "");
        if (!path || path.length < 3 || path.length > 80) {
            return null;
        }
        return {
            providerId: "kuaishou",
            key: `short:${host}/${path}`,
            url: parsed.href,
            target: { kind: "short", shortUrl: parsed.href },
        };
    }

    return null;
}

export const kuaishouLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "kuaishou",
    name: "快手",
    description: "短视频与短链",
    defaultEnabled: true,
    loadingText: "正在读取快手视频预览…",
    matchesUrl: url => parseKuaishouUrl(url) !== null,
    extract({ explicitUrls }) {
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseKuaishouUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
