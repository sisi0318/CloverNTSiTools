import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const HF_HOSTS = new Set(["huggingface.co", "www.huggingface.co", "hf.co", "hf-mirror.com"]);
const SEG_RE = /^[A-Za-z0-9._-]{1,120}$/;
const PAPER_ID_RE = /^\d{4}\.\d{4,5}$/;
const RESERVED_FIRST_SEGMENTS = new Set([
    "models",
    "datasets",
    "spaces",
    "papers",
    "docs",
    "blog",
    "posts",
    "pricing",
    "enterprise",
    "login",
    "join",
    "settings",
    "organizations",
    "collections",
    "tasks",
    "chat",
    "learn",
    "course",
]);

function parseHuggingFaceUrl(raw: string): ExtractedLinkItem | null {
    const lower = raw.toLowerCase();
    if (!lower.includes("huggingface.co") && !lower.includes("hf.co") && !lower.includes("hf-mirror.com")) {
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
    if (!HF_HOSTS.has(parsed.hostname.toLowerCase())) {
        return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length === 0) {
        return null;
    }

    const first = parts[0]!;
    const firstLower = first.toLowerCase();

    if (firstLower === "papers" && parts[1] && PAPER_ID_RE.test(parts[1])) {
        const id = parts[1];
        return {
            providerId: "huggingface",
            key: `paper:${id}`,
            url: `https://huggingface.co/papers/${id}`,
            target: { kind: "paper", id },
        };
    }

    if ((firstLower === "datasets" || firstLower === "spaces") && parts.length >= 2) {
        const kind = firstLower === "datasets" ? "dataset" : "space";
        const owner = parts[1]!;
        const repo = parts[2];
        if (!SEG_RE.test(owner) || owner === "." || owner === "..") {
            return null;
        }
        const id = repo && SEG_RE.test(repo) && repo !== "tree" && repo !== "blob" && repo !== "resolve"
            ? `${owner}/${repo}`
            : owner;
        if (kind === "space" && !id.includes("/")) {
            return null;
        }
        return {
            providerId: "huggingface",
            key: `${kind}:${id.toLowerCase()}`,
            url: `https://huggingface.co/${firstLower}/${id}`,
            target: { kind, id },
        };
    }

    // 模型链接：https://huggingface.co/<owner>/<model>
    if (parts.length >= 2 && !RESERVED_FIRST_SEGMENTS.has(firstLower)) {
        const owner = first;
        const repo = parts[1]!;
        if (
            SEG_RE.test(owner)
            && SEG_RE.test(repo)
            && owner !== "."
            && owner !== ".."
            && repo !== "."
            && repo !== ".."
        ) {
            const id = `${owner}/${repo}`;
            return {
                providerId: "huggingface",
                key: `model:${id.toLowerCase()}`,
                url: `https://huggingface.co/${id}`,
                target: { kind: "model", id },
            };
        }
    }

    return null;
}

export const huggingFaceLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "huggingface",
    name: "Hugging Face",
    description: "模型、数据集、Space 与 Paper",
    defaultEnabled: true,
    loadingText: "正在读取 Hugging Face 预览…",
    matchesUrl: url => parseHuggingFaceUrl(url) !== null,
    extract({ explicitUrls }) {
        if (explicitUrls.length === 0) {
            return [];
        }
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseHuggingFaceUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
