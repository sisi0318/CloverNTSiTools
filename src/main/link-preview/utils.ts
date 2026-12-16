export function asRecord(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

export function asArray(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

export function asText(value: unknown, fallback = ""): string {
    if (typeof value === "string") {
        return value;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    return fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string") {
        const parsed = Number(value.trim());
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return fallback;
}

export function asInt(value: unknown, fallback = 0): number {
    const num = asNumber(value, fallback);
    return Number.isFinite(num) ? Math.max(0, Math.trunc(num)) : fallback;
}

export function getPath(root: unknown, ...keys: string[]): unknown {
    let cur: unknown = root;
    for (const key of keys) {
        if (cur === null || typeof cur !== "object" || Array.isArray(cur)) {
            return undefined;
        }
        cur = (cur as Record<string, unknown>)[key];
        if (cur === undefined || cur === null) {
            return undefined;
        }
    }
    return cur;
}

export function firstObject(value: unknown): Record<string, unknown> | null {
    const arr = asArray(value);
    if (arr.length === 0) {
        return null;
    }
    const first = arr[0];
    return first !== null && typeof first === "object" && !Array.isArray(first)
        ? (first as Record<string, unknown>)
        : null;
}

export function firstNonEmpty(...values: Array<string | undefined | null>): string {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) {
            return value.trim();
        }
    }
    return "";
}

export function firstHttpUrl(value: unknown): string {
    for (const item of asArray(value)) {
        const url = normalizeMediaUrl(asText(item));
        if (url) {
            return url;
        }
    }
    return "";
}

export function lastHttpUrl(value: unknown): string {
    const arr = asArray(value);
    for (let i = arr.length - 1; i >= 0; i -= 1) {
        const url = normalizeMediaUrl(asText(arr[i]));
        if (url) {
            return url;
        }
    }
    return "";
}

export function compactCount(value: number): string {
    if (!Number.isFinite(value) || value < 0) {
        return "";
    }
    if (value >= 1e8) {
        return `${(value / 1e8).toFixed(1).replace(/\.0$/, "")}亿`;
    }
    if (value >= 1e4) {
        return `${(value / 1e4).toFixed(1).replace(/\.0$/, "")}万`;
    }
    return String(Math.trunc(value));
}

export function formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) {
        return "";
    }
    const total = Math.round(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number): string => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function toIsoFromUnix(timestamp: number): string | undefined {
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
        return undefined;
    }
    const ms = timestamp > 1e12 ? timestamp : timestamp * 1000;
    const date = new Date(ms);
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: "\"",
    apos: "'",
    nbsp: " ",
    mdash: "—",
    ndash: "–",
    hellip: "…",
    middot: "·",
    ldquo: "“",
    rdquo: "”",
    lsquo: "‘",
    rsquo: "’",
};

export function decodeHtmlEntities(input: string): string {
    if (!input || !input.includes("&")) {
        return input;
    }
    return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
        if (code.startsWith("#x") || code.startsWith("#X")) {
            const cp = Number.parseInt(code.slice(2), 16);
            return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff
                ? String.fromCodePoint(cp)
                : match;
        }
        if (code.startsWith("#")) {
            const cp = Number.parseInt(code.slice(1), 10);
            return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff
                ? String.fromCodePoint(cp)
                : match;
        }
        return NAMED_HTML_ENTITIES[code.toLowerCase()] ?? match;
    });
}

export function stripHtmlTags(html: string): string {
    if (!html) {
        return "";
    }
    const withoutScripts = html
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
        .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ");
    return cleanText(withoutScripts);
}

export function cleanText(value: string, maxLength = 500): string {
    if (!value) {
        return "";
    }
    const decoded = decodeHtmlEntities(value).replace(/\r\n?/g, "\n");
    const lines: string[] = [];
    for (const rawLine of decoded.split("\n")) {
        const line = rawLine.replace(/[\t\f\v ]+/g, " ").trim();
        if (!line && (lines.length === 0 || lines[lines.length - 1] === "")) {
            continue;
        }
        lines.push(line);
    }
    const joined = lines.join("\n").trim();
    if (maxLength > 0 && joined.length > maxLength) {
        return `${joined.slice(0, maxLength - 1).trimEnd()}…`;
    }
    return joined;
}

export function singleLineTitle(value: string, maxLength = 120): string {
    const cleaned = cleanText(value, maxLength * 2).replace(/\s+/g, " ").trim();
    if (!cleaned) {
        return "";
    }
    return maxLength > 0 && cleaned.length > maxLength
        ? `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
        : cleaned;
}

export function normalizeMediaUrl(value: string): string {
    if (!value) {
        return "";
    }
    let cleaned = decodeHtmlEntities(value).trim();
    if (cleaned.startsWith("//")) {
        cleaned = `https:${cleaned}`;
    }
    else if (cleaned.startsWith("http://")) {
        cleaned = `https://${cleaned.slice("http://".length)}`;
    }
    try {
        const parsed = new URL(cleaned);
        return parsed.protocol === "https:" ? parsed.href : "";
    }
    catch {
        return "";
    }
}

export function extractHtmlMeta(html: string, name: string): string {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
        new RegExp(
            `<meta\\b[^>]*\\b(?:property|name)\\s*=\\s*["']${escaped}["'][^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*>`,
            "i",
        ),
        new RegExp(
            `<meta\\b[^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*\\b(?:property|name)\\s*=\\s*["']${escaped}["'][^>]*>`,
            "i",
        ),
    ];
    for (const re of patterns) {
        const match = html.match(re);
        if (match?.[1]) {
            return cleanText(match[1]);
        }
    }
    return "";
}

export function extractHtmlImages(html: string): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
        const tag = match[0];
        const attrMatch = tag.match(/\b(?:data-src|data-original|src)\s*=\s*["']([^"']+)["']/i);
        const url = normalizeMediaUrl(attrMatch?.[1] ?? "");
        if (url && !seen.has(url)) {
            seen.add(url);
            out.push(url);
        }
    }
    return out;
}
