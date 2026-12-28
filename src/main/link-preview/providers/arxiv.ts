import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { SHARED_PROXY_PARTITION } from "../types";
import { cleanText, decodeHtmlEntities, singleLineTitle } from "../utils";

const ARXIV_ID_RE = /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d{1,3})?$/i;
const ENTRY_RE = /<entry\b[^>]*>([\s\S]*?)<\/entry>/i;
const TITLE_TAG_RE = /<title\b[^>]*>([\s\S]*?)<\/title>/i;
const SUMMARY_TAG_RE = /<summary\b[^>]*>([\s\S]*?)<\/summary>/i;
const PUBLISHED_TAG_RE = /<published\b[^>]*>([\s\S]*?)<\/published>/i;
const COMMENT_TAG_RE = /<arxiv:comment\b[^>]*>([\s\S]*?)<\/arxiv:comment>/i;
const PRIMARY_CAT_TERM_RE = /<arxiv:primary_category\b[^>]*\bterm\s*=\s*["']([^"']+)["'][^>]*>/i;
const CATEGORY_TERM_RE = /<category\b[^>]*\bterm\s*=\s*["']([^"']+)["'][^>]*>/i;
const CATEGORY_TERM_ALL_RE = /<category\b[^>]*\bterm\s*=\s*["']([^"']+)["'][^>]*>/gi;
const AUTHOR_NAME_ALL_RE = /<name\b[^>]*>([\s\S]*?)<\/name>/gi;

function matchFirstDecoded(xml: string, re: RegExp): string {
    const m = re.exec(xml);
    return m?.[1] ? decodeHtmlEntities(m[1]).trim() : "";
}

function extractAuthorsSummary(xml: string, maxDisplay = 3): { first: string[]; total: number } {
    const first: string[] = [];
    let total = 0;
    for (const m of xml.matchAll(AUTHOR_NAME_ALL_RE)) {
        const raw = m[1]?.trim();
        if (!raw) {
            continue;
        }
        total += 1;
        if (first.length < maxDisplay) {
            const decoded = decodeHtmlEntities(raw).trim();
            if (decoded) {
                first.push(decoded);
            }
        }
    }
    return { first, total };
}

export class ArxivLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "arxiv";
    readonly meta: LinkPreviewProviderMeta = {
        id: "arxiv",
        name: "arXiv",
        description: "arXiv 学术论文链接预览（标题、作者、分类、日期与摘要）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const id = typeof rawTarget.id === "string" && ARXIV_ID_RE.test(rawTarget.id)
            ? rawTarget.id
            : "";
        return id ? JSON.stringify(["paper", id.toLowerCase()]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const id = typeof rawTarget.id === "string" && ARXIV_ID_RE.test(rawTarget.id)
            ? rawTarget.id
            : "";
        if (!id) {
            return { status: "skipped" };
        }

        const canonicalUrl = `https://arxiv.org/abs/${id}`;
        const proxyAddress = this.providerCtx.getSharedProxyAddress();

        const res = await this.providerCtx.http.requestText(
            `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`,
            {
                headers: {
                    Accept: "application/atom+xml, application/xml, text/xml",
                },
                proxyPartition: proxyAddress ? SHARED_PROXY_PARTITION : undefined,
                proxyAddress: proxyAddress || undefined,
                allowedRedirectOrigins: ["https://export.arxiv.org", "https://arxiv.org"],
                maxBytes: 256 * 1024,
                truncateOnMaxBytes: true,
            },
        );

        if (!res.ok || !res.data) {
            return { status: "error", message: "arXiv 论文元数据获取失败" };
        }

        const entryMatch = ENTRY_RE.exec(res.data);
        if (!entryMatch?.[1]) {
            return { status: "not-found", message: "未找到对应的 arXiv 论文" };
        }
        const entryXml = entryMatch[1];
        const title = singleLineTitle(matchFirstDecoded(entryXml, TITLE_TAG_RE), 180);
        if (!title || title.toLowerCase() === "error") {
            return { status: "not-found", message: "未找到对应的 arXiv 论文" };
        }

        const summary = cleanText(matchFirstDecoded(entryXml, SUMMARY_TAG_RE).replace(/\s+/g, " "), 320);
        const published = matchFirstDecoded(entryXml, PUBLISHED_TAG_RE);
        const primaryCat = matchFirstDecoded(entryXml, PRIMARY_CAT_TERM_RE)
            || matchFirstDecoded(entryXml, CATEGORY_TERM_RE);
        const comment = singleLineTitle(matchFirstDecoded(entryXml, COMMENT_TAG_RE), 100);
        const { first: firstAuthors, total: totalAuthors } = extractAuthorsSummary(entryXml, 3);
        const byline = totalAuthors > 3
            ? `${firstAuthors.join(", ")} 等 ${totalAuthors} 人`
            : firstAuthors.join(", ");

        const categories: string[] = [];
        for (const m of entryXml.matchAll(CATEGORY_TERM_ALL_RE)) {
            const term = m[1]?.trim();
            if (term && !categories.includes(term)) {
                categories.push(term);
                if (categories.length >= 3) {
                    break;
                }
            }
        }

        return {
            status: "ok",
            data: {
                providerId: "arxiv",
                providerLabel: "arXiv",
                kind: "paper",
                url: canonicalUrl,
                title,
                subtitle: comment || undefined,
                sourceText: `arXiv · ${id}`,
                sourceIcon: "article",
                description: summary || undefined,
                badge: primaryCat
                    ? { label: primaryCat, tone: "accent" }
                    : { label: "Paper", tone: "neutral" },
                byline: byline || undefined,
                timestamp: published || undefined,
                footerTags: categories.length > 0 ? categories.slice(0, 3) : undefined,
            },
        };
    }
}
