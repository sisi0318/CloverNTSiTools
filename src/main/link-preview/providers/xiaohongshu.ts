import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { hostMatches } from "../http";
import {
    asArray,
    asNumber,
    asRecord,
    asText,
    cleanText,
    compactCount,
    extractHtmlMeta,
    firstNonEmpty,
    formatDuration,
    getPath,
    normalizeMediaUrl,
    singleLineTitle,
    toIsoFromUnix,
} from "../utils";

const XHS_HOSTS = ["xiaohongshu.com", "xhslink.com"] as const;
const XHS_NOTE_PATH_RE = /\/(?:discovery\/item|explore|user\/profile\/[^/]+)\/([a-f0-9]{16,32})(?:\/|$)/i;
const INITIAL_STATE_RE = /window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;*\s*<\/script>/;
const GENERIC_XHS_TITLE_RE = /^[-—·\s]*小红书$/;

const XHS_MOBILE_UA
    = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

interface ResolvedXhsNoteRef {
    id: string;
    xsecToken: string;
    xsecSource: string;
    /** 展开短链或原链接得到的 discovery URL（保留原 query 参数提高成功率） */
    directDiscoveryUrl?: string;
}

function extractNoteRefFromUrl(rawUrl: string): ResolvedXhsNoteRef | null {
    try {
        const parsed = new URL(rawUrl);
        if (!hostMatches(parsed.href, ["xiaohongshu.com"])) {
            return null;
        }
        const match = parsed.pathname.match(XHS_NOTE_PATH_RE);
        if (!match?.[1]) {
            return null;
        }
        const id = match[1].toLowerCase();
        const isDiscovery = parsed.pathname.toLowerCase().startsWith("/discovery/item/");
        return {
            id,
            xsecToken: parsed.searchParams.get("xsec_token")?.trim() ?? "",
            xsecSource: parsed.searchParams.get("xsec_source")?.trim() ?? "",
            directDiscoveryUrl: isDiscovery ? parsed.href : undefined,
        };
    }
    catch {
        return null;
    }
}

function buildCiImageUrl(fileId: string): string {
    const clean = fileId.trim().replace(/^\/+|\/+$/g, "").replace(/![^/?#]+$/, "");
    if (!clean || /^https?:\/\//i.test(clean)) {
        return "";
    }
    return `https://ci.xiaohongshu.com/${clean}?imageView2/2/w/480/format/jpg`;
}

function normalizeXhsCdnImageUrl(rawUrl: string): string {
    const normalized = normalizeMediaUrl(rawUrl);
    if (!normalized) {
        return "";
    }
    try {
        const parsed = new URL(normalized);
        const host = parsed.hostname.toLowerCase();
        if (host.includes("xhscdn.com")) {
            const segments = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
            if (segments.length >= 3) {
                const tail = segments.slice(2);
                const lastIdx = tail.length - 1;
                tail[lastIdx] = tail[lastIdx].replace(/![^/?#]+$/, "");
                if (tail[lastIdx]) {
                    return `https://ci.xiaohongshu.com/${tail.join("/")}?imageView2/2/w/480/format/jpg`;
                }
            }
        }
    }
    catch {}
    return normalized;
}

function parseInitialState(html: string): Record<string, unknown> | null {
    const match = html.match(INITIAL_STATE_RE);
    if (!match?.[1]) {
        return null;
    }
    const raw = match[1].trim().replace(/;+$/, "");
    const sanitized = raw.replace(/([:,[\s])undefined(?=\s*[,}\]])/g, "$1null");
    try {
        const parsed: unknown = JSON.parse(sanitized);
        return asRecord(parsed);
    }
    catch {
        try {
            const fallbackParsed: unknown = JSON.parse(raw.replace(/\bundefined\b/g, "null"));
            return asRecord(fallbackParsed);
        }
        catch {
            return null;
        }
    }
}

function extractNoteObject(state: Record<string, unknown> | null, id: string): Record<string, unknown> {
    if (!state) {
        return {};
    }
    // 1. 移动端 H5 `/discovery/item/{id}` 结构：`noteData.data.noteData`
    const h5Note = asRecord(getPath(state, "noteData", "data", "noteData"));
    if (
        Object.keys(h5Note).length > 0
        && (asText(h5Note.noteId) || asText(h5Note.title) || asText(h5Note.desc) || asArray(h5Note.imageList).length > 0)
    ) {
        return h5Note;
    }

    // 2. PC 端 `/explore/{id}` 结构：`note.noteDetailMap[id].note`
    const noteDetailMap = asRecord(getPath(state, "note", "noteDetailMap"));
    const direct = asRecord(getPath(noteDetailMap, id, "note"));
    if (Object.keys(direct).length > 0) {
        return direct;
    }
    for (const entry of Object.values(noteDetailMap)) {
        const candidate = asRecord(asRecord(entry).note);
        if (Object.keys(candidate).length > 0) {
            return candidate;
        }
    }
    return {};
}

function formatXhsMetricCount(raw: unknown): string {
    if (typeof raw === "number") {
        return raw > 0 ? compactCount(raw) : "";
    }
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === "0") {
            return "";
        }
        if (/^\d+$/.test(trimmed)) {
            const n = Number(trimmed);
            return n > 0 ? compactCount(n) : "";
        }
        return trimmed;
    }
    return "";
}

function extractVideoDurationSec(note: Record<string, unknown>): number {
    const video = asRecord(note.video);
    const stream = asRecord(getPath(video, "media", "stream"));
    for (const codec of ["h265", "h264", "av1"] as const) {
        const list = asArray(stream[codec]);
        for (const item of list) {
            const durationMs = asNumber(asRecord(item).duration);
            if (durationMs > 0) {
                return durationMs > 1000 ? durationMs / 1000 : durationMs;
            }
        }
    }
    const capaDuration = asNumber(getPath(video, "capa", "duration"));
    if (capaDuration > 0) {
        return capaDuration;
    }
    const directDuration = asNumber(video.duration);
    if (directDuration > 0) {
        return directDuration > 1000 ? directDuration / 1000 : directDuration;
    }
    return 0;
}

function buildDiscoveryUrl(id: string, xsecToken: string, xsecSource: string): string {
    const url = new URL(`https://www.xiaohongshu.com/discovery/item/${encodeURIComponent(id)}`);
    if (xsecToken) {
        url.searchParams.set("xsec_token", xsecToken);
    }
    if (xsecSource) {
        url.searchParams.set("xsec_source", xsecSource);
    }
    else if (xsecToken) {
        url.searchParams.set("xsec_source", "pc_feed");
    }
    return url.href;
}

function buildCanonicalOpenUrl(id: string, xsecToken: string, xsecSource: string): string {
    const url = new URL(`https://www.xiaohongshu.com/explore/${encodeURIComponent(id)}`);
    if (xsecToken) {
        url.searchParams.set("xsec_token", xsecToken);
        url.searchParams.set("xsec_source", xsecSource || "pc_feed");
    }
    return url.href;
}

export class XiaohongshuLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "xiaohongshu";
    readonly meta: LinkPreviewProviderMeta = {
        id: "xiaohongshu",
        name: "小红书",
        description: "小红书图文/视频笔记与 xhslink.com 短链预览",
        defaultEnabled: true,
        supportsProxy: false,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>, originalUrl: string): string | null {
        if (!hostMatches(originalUrl, XHS_HOSTS)) {
            return null;
        }
        const kind = asText(rawTarget.kind);
        if (kind === "note") {
            const id = asText(rawTarget.id).toLowerCase();
            if (/^[a-f0-9]{16,32}$/.test(id)) {
                return JSON.stringify(["note", id]);
            }
        }
        if (kind === "short") {
            const shortUrl = asText(rawTarget.shortUrl);
            if (shortUrl && hostMatches(shortUrl, ["xhslink.com"])) {
                return JSON.stringify(["short", shortUrl]);
            }
        }
        return null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
        originalUrl: string,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        if (!hostMatches(originalUrl, XHS_HOSTS)) {
            return { status: "skipped" };
        }

        let noteRef: ResolvedXhsNoteRef | null = null;
        const kind = asText(rawTarget.kind);
        if (kind === "note") {
            const id = asText(rawTarget.id).toLowerCase();
            if (/^[a-f0-9]{16,32}$/.test(id)) {
                const fromOrig = extractNoteRefFromUrl(originalUrl);
                noteRef = {
                    id,
                    xsecToken: asText(rawTarget.xsecToken).trim() || fromOrig?.xsecToken || "",
                    xsecSource: asText(rawTarget.xsecSource).trim() || fromOrig?.xsecSource || "",
                    directDiscoveryUrl: fromOrig?.directDiscoveryUrl,
                };
            }
        }
        else if (kind === "short") {
            const shortUrl = asText(rawTarget.shortUrl) || originalUrl;
            const expanded = await this.providerCtx.http.resolveRedirect(shortUrl, {
                headers: { "User-Agent": XHS_MOBILE_UA },
                allowedHosts: XHS_HOSTS,
                maxRedirects: 5,
                stopWhen: candidate => extractNoteRefFromUrl(candidate) !== null,
            });
            if (!expanded) {
                return { status: "error", message: "小红书短链展开失败" };
            }
            noteRef = extractNoteRefFromUrl(expanded);
        }

        if (!noteRef) {
            noteRef = extractNoteRefFromUrl(originalUrl);
        }
        if (!noteRef) {
            return { status: "error", message: "未能识别小红书笔记 ID" };
        }

        const { id, xsecToken, xsecSource, directDiscoveryUrl } = noteRef;
        const primaryUrl = directDiscoveryUrl || buildDiscoveryUrl(id, xsecToken, xsecSource || "pc_feed");
        const altSourceUrl = xsecToken && xsecSource && xsecSource !== "pc_feed"
            ? buildDiscoveryUrl(id, xsecToken, "pc_feed")
            : primaryUrl;

        // 使用移动端 Safari UA 请求 H5 `/discovery/item/{id}`：免 Cookie 返回完整 SSR `noteData`
        const attemptUrls = primaryUrl === altSourceUrl
            ? [primaryUrl, primaryUrl]
            : [primaryUrl, altSourceUrl];

        let note: Record<string, unknown> = {};
        let html = "";
        let hitBlocked404 = false;

        for (let attempt = 0; attempt < attemptUrls.length; attempt += 1) {
            if (attempt > 0) {
                await new Promise(resolve => setTimeout(resolve, 450));
            }
            const targetUrl = attemptUrls[attempt];
            const res = await this.providerCtx.http.requestText(targetUrl, {
                headers: {
                    "User-Agent": XHS_MOBILE_UA,
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "Accept-Language": "zh-CN,zh;q=0.9",
                },
                allowedRedirectOrigins: next => hostMatches(next.href, ["xiaohongshu.com"]),
                maxRedirects: 4,
                maxBytes: 2_500_000,
                retries: 0,
            });

            const finalUrl = res.finalUrl || targetUrl;
            if (res.status === 404 || /xiaohongshu\.com\/(?:404|login)/i.test(finalUrl)) {
                hitBlocked404 = true;
                continue;
            }
            if (!res.ok || !res.data) {
                continue;
            }

            html = res.data;
            const state = parseInitialState(html);
            note = extractNoteObject(state, id);
            if (Object.keys(note).length > 0) {
                hitBlocked404 = false;
                break;
            }
        }

        const canonicalUrl = buildCanonicalOpenUrl(id, xsecToken, xsecSource);

        if (Object.keys(note).length === 0) {
            if (html) {
                const ogTitle = cleanText(extractHtmlMeta(html, "og:title"), 120);
                const ogDesc = cleanText(
                    firstNonEmpty(extractHtmlMeta(html, "og:description"), extractHtmlMeta(html, "description")),
                    400,
                );
                const isGenericShell = !ogTitle
                    || GENERIC_XHS_TITLE_RE.test(ogTitle)
                    || ogDesc.includes("来小红书，和全世界最有趣的人做朋友");
                if (!isGenericShell) {
                    const ogImage = normalizeXhsCdnImageUrl(extractHtmlMeta(html, "og:image"));
                    return {
                        status: "ok",
                        data: {
                            providerId: "xiaohongshu",
                            providerLabel: "小红书",
                            kind: "post",
                            url: canonicalUrl,
                            title: singleLineTitle(ogTitle, 120),
                            sourceText: "小红书",
                            sourceIcon: "image",
                            description: ogDesc && ogDesc !== ogTitle ? ogDesc : undefined,
                            descriptionFormat: "plain",
                            thumbnailUrl: ogImage || undefined,
                        },
                    };
                }
            }
            return hitBlocked404
                ? { status: "not-found", message: "该小红书笔记已失效或缺少有效 xsec_token" }
                : { status: "error", message: "小红书笔记读取失败" };
        }

        const user = asRecord(note.user);
        const authorName = cleanText(
            firstNonEmpty(asText(user.nickName), asText(user.nickname)),
            60,
        );
        const avatarUrl = normalizeMediaUrl(asText(user.avatar));

        const rawTitle = asText(note.title).trim();
        const rawDesc = asText(note.desc).replace(/\[话题\]/g, "").trim();
        const fallbackTitle = authorName ? `${authorName} 的小红书笔记` : "小红书笔记";
        const title = singleLineTitle(firstNonEmpty(rawTitle, rawDesc), 120) || fallbackTitle;
        const description = cleanText(rawDesc, 400);

        const isVideo = asText(note.type).toLowerCase() === "video";
        const imageList = asArray(note.imageList);
        let thumbnailUrl = "";

        const coverFileId = asText(getPath(note, "cover", "fileId"));
        if (coverFileId) {
            thumbnailUrl = buildCiImageUrl(coverFileId);
        }
        if (!thumbnailUrl) {
            for (const rawImg of imageList) {
                const imgObj = asRecord(rawImg);
                const fileId = asText(imgObj.fileId);
                if (fileId) {
                    thumbnailUrl = buildCiImageUrl(fileId);
                    if (thumbnailUrl) {
                        break;
                    }
                }
                const infoList = asArray(imgObj.infoList);
                const candidate = firstNonEmpty(
                    asText(imgObj.urlDefault),
                    asText(imgObj.urlPre),
                    asText(imgObj.url),
                    asText(asRecord(infoList[0]).url),
                );
                if (candidate) {
                    thumbnailUrl = normalizeXhsCdnImageUrl(candidate);
                    if (thumbnailUrl) {
                        break;
                    }
                }
            }
        }
        if (!thumbnailUrl && html) {
            thumbnailUrl = normalizeXhsCdnImageUrl(extractHtmlMeta(html, "og:image"));
        }

        const durationSec = isVideo ? extractVideoDurationSec(note) : 0;
        const durationText = durationSec > 0 ? formatDuration(durationSec) : "";
        const badgeLabel = isVideo
            ? (durationText || "视频")
            : imageList.length > 1
                ? `图文 · ${imageList.length}P`
                : "图文";

        const interact = asRecord(note.interactInfo);
        const metrics: LinkPreviewMetricItem[] = [];
        const likeStr = formatXhsMetricCount(interact.likedCount ?? note.likes);
        const collectStr = formatXhsMetricCount(interact.collectedCount ?? note.collects);
        const commentStr = formatXhsMetricCount(interact.commentCount ?? note.comments);
        if (likeStr) {
            metrics.push({ icon: "like", value: likeStr, label: "点赞" });
        }
        if (collectStr) {
            metrics.push({ icon: "star", value: collectStr, label: "收藏" });
        }
        if (commentStr) {
            metrics.push({ icon: "comments", value: commentStr, label: "评论" });
        }

        return {
            status: "ok",
            data: {
                providerId: "xiaohongshu",
                providerLabel: "小红书",
                kind: isVideo ? "video" : "image",
                url: canonicalUrl,
                title,
                sourceText: "小红书",
                sourceIcon: isVideo ? "video" : "image",
                description: description && description !== title ? description : undefined,
                descriptionFormat: "plain",
                avatarUrl: avatarUrl || undefined,
                avatarShape: "circle",
                thumbnailUrl: thumbnailUrl || undefined,
                badge: { label: badgeLabel, tone: isVideo ? "accent" : "closed" },
                byline: authorName || undefined,
                timestamp: toIsoFromUnix(asNumber(note.time)),
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
