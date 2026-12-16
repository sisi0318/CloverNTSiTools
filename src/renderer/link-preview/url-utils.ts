export const EXPLICIT_URL_RE = /https?:\/\/[^\s<>{}\[\]"']+/gi;
const TRAILING_PUNCT_RE = /[.,!?;:，。！？；：]+$/;

/**
 * 剥离 URL 末尾的标点以及不成对的右括号（兼容 Markdown/聊天文本包裹场景）
 */
export function trimUrlCandidate(raw: string): string {
    let result = raw.replace(TRAILING_PUNCT_RE, "");
    while (
        result.endsWith(")")
        && (result.match(/\(/g)?.length ?? 0) < (result.match(/\)/g)?.length ?? 0)
    ) {
        result = result.slice(0, -1);
    }
    return result;
}

/**
 * 从消息的超链接列表与纯文本中统一提取所有显式 http(s) URL（保序去重）
 */
export function extractExplicitUrls(text: string, hrefs: string[] = []): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (raw: string): void => {
        const cleaned = trimUrlCandidate(raw.trim());
        if (!cleaned || !/^https?:\/\//i.test(cleaned) || seen.has(cleaned)) {
            return;
        }
        seen.add(cleaned);
        out.push(cleaned);
    };

    for (const match of text.matchAll(EXPLICIT_URL_RE)) {
        push(match[0]);
    }
    for (const href of hrefs) {
        if (typeof href === "string") {
            push(href);
        }
    }
    return out;
}

/**
 * 校验外部媒体图片 URL（默认仅放行 https；可选限制域名后缀）
 */
export function isSafeHttpsMediaUrl(
    value: string | undefined,
    allowedHostSuffixes?: readonly string[],
): boolean {
    if (!value) {
        return false;
    }
    try {
        const url = new URL(value);
        if (url.protocol !== "https:") {
            return false;
        }
        if (!allowedHostSuffixes || allowedHostSuffixes.length === 0) {
            return true;
        }
        const host = url.hostname.toLowerCase();
        return allowedHostSuffixes.some(suffix => {
            const clean = suffix.toLowerCase();
            return host === clean || host.endsWith(`.${clean}`);
        });
    }
    catch {
        return false;
    }
}
