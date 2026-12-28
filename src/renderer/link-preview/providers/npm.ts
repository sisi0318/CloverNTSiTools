import type { ExtractedLinkItem, RendererLinkPreviewProvider } from "../types";

const NPM_HOSTS = new Set(["npmjs.com", "www.npmjs.com", "npmjs.org", "www.npmjs.org"]);
const PKG_NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;
const MAX_PKG_NAME_LEN = 214;

function parseNpmUrl(raw: string): ExtractedLinkItem | null {
    const lower = raw.toLowerCase();
    if (!lower.includes("npmjs.com") && !lower.includes("npmjs.org")) {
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
    if (!NPM_HOSTS.has(parsed.hostname.toLowerCase())) {
        return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() !== "package" || parts.length < 2) {
        return null;
    }
    let pkg = "";
    try {
        const seg1 = decodeURIComponent(parts[1]!);
        if (seg1.startsWith("@") && parts[2]) {
            pkg = `${seg1}/${decodeURIComponent(parts[2])}`;
        }
        else {
            pkg = seg1;
        }
    }
    catch {
        return null;
    }
    if (pkg.length > MAX_PKG_NAME_LEN || !PKG_NAME_RE.test(pkg)) {
        return null;
    }
    return {
        providerId: "npm",
        key: `pkg:${pkg}`,
        url: `https://www.npmjs.com/package/${pkg}`,
        target: { pkg },
    };
}

export const npmLinkPreviewProvider: RendererLinkPreviewProvider = {
    id: "npm",
    name: "npm",
    description: "软件包最新版本与周下载量",
    defaultEnabled: true,
    loadingText: "正在读取 npm 软件包预览…",
    matchesUrl: url => parseNpmUrl(url) !== null,
    extract({ explicitUrls }) {
        if (explicitUrls.length === 0) {
            return [];
        }
        const out: ExtractedLinkItem[] = [];
        const seen = new Set<string>();
        for (const url of explicitUrls) {
            const parsed = parseNpmUrl(url);
            if (parsed && !seen.has(parsed.key)) {
                seen.add(parsed.key);
                out.push(parsed);
            }
        }
        return out;
    },
};
