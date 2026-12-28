import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { SHARED_PROXY_PARTITION } from "../types";
import { cleanText, decodeHtmlEntities, singleLineTitle } from "../utils";

const ARXIV_ID_RE = /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d{1,3})?$/i;

function extractTagText(xml: string, tagName: string): string {
    const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
    const m = re.exec(xml);
    return m?.[1] ? decodeHtmlEntities(m[1]).trim() : "";
}

function extractAllTagTexts(xml: string, tagName: string): string[] {
    const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "gi");
    const out: string[] = [];
    for (const m of xml.matchAll(re)) {
        const val = m[1] ? decodeHtmlEntities(m[1]).trim() : "";
        if (val) {
            out.push(val);
        }
    }
    return out;
}

function extractAttrValue(xml: string, tagName: string, attrName: string): string {
    const re = new RegExp(`<${tagName}\\b[^>]*\\b${attrName}\\s*=\\s*["']([^"']+)["'][^>]*>`, "i");
    const m = re.exec(xml);
    return m?.[1] ? decodeHtmlEntities(m[1]).trim() : "";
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
            },
        );

        if (!res.ok || !res.data) {
            return { status: "error", message: "arXiv 论文元数据获取失败" };
        }

        const entryMatch = /<entry\b[^>]*>([\s\S]*?)<\/entry>/i.exec(res.data);
        if (!entryMatch?.[1]) {
            return { status: "not-found", message: "未找到对应的 arXiv 论文" };
        }
        const entryXml = entryMatch[1];
        const title = singleLineTitle(extractTagText(entryXml, "title"), 180);
        if (!title || title.toLowerCase() === "error") {
            return { status: "not-found", message: "未找到对应的 arXiv 论文" };
        }

        const summary = cleanText(extractTagText(entryXml, "summary").replace(/\s+/g, " "), 320);
        const published = extractTagText(entryXml, "published");
        const primaryCat = extractAttrValue(entryXml, "arxiv:primary_category", "term")
            || extractAttrValue(entryXml, "category", "term");
        const comment = singleLineTitle(extractTagText(entryXml, "arxiv:comment"), 100);
        const authors = extractAllTagTexts(entryXml, "name");
        const byline = authors.length > 3
            ? `${authors.slice(0, 3).join(", ")} 等 ${authors.length} 人`
            : authors.join(", ");

        const categories: string[] = [];
        for (const m of entryXml.matchAll(/<category\b[^>]*\bterm\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
            const term = m[1]?.trim();
            if (term && !categories.includes(term)) {
                categories.push(term);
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
