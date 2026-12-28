import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const NEW_ID_RE = /^(\d{4}\.\d{4,5}(?:v\d{1,3})?)(?:\.pdf)?$/i;
const OLD_ID_RE = /^([a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d{1,3})?)(?:\.pdf)?$/i;
const ARXIV_HOSTS = new Set(["arxiv.org", "www.arxiv.org", "ar5iv.labs.arxiv.org", "alphaxiv.org"]);

function parseArxivUrl(raw: string): ExtractedLinkItem | null {
    const lower = raw.toLowerCase();
    if (!lower.includes("arxiv.org") && !lower.includes("alphaxiv.org")) {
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
    if (!ARXIV_HOSTS.has(parsed.hostname.toLowerCase())) {
        return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    const section = parts[0]?.toLowerCase();
    if (section !== "abs" && section !== "pdf" && section !== "html" && section !== "overview") {
        return null;
    }
    const rest = parts.slice(1).join("/");
    const newMatch = NEW_ID_RE.exec(rest);
    const oldMatch = newMatch ? null : OLD_ID_RE.exec(rest);
    const id = newMatch?.[1] ?? oldMatch?.[1] ?? "";
    if (!id) {
        return null;
    }
    return {
        providerId: "arxiv",
        key: `paper:${id.toLowerCase()}`,
        url: `https://arxiv.org/abs/${id}`,
        target: { id },
    };
}

export const arxivLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "arxiv",
    name: "arXiv",
    description: "学术论文标题、作者与摘要",
    defaultEnabled: true,
    loadingText: "正在读取 arXiv 论文预览…",
    matchesUrl: url => parseArxivUrl(url) !== null,
    extract({ explicitUrls }) {
        if (explicitUrls.length === 0) {
            return [];
        }
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseArxivUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
