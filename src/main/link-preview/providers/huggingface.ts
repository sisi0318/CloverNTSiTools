import type {
    GenericLinkPreviewCardData,
    LinkPreviewFetchResult,
    LinkPreviewMetricItem,
    LinkPreviewProviderMeta,
} from "../../../shared";
import type { MainLinkPreviewProvider, MainLinkPreviewProviderContext } from "../types";

import { SHARED_PROXY_PARTITION } from "../types";
import {
    asArray,
    asInt,
    asRecord,
    asText,
    cleanText,
    compactCount,
    singleLineTitle,
} from "../utils";

type HfKind = "model" | "dataset" | "space" | "paper";

const REPO_ID_RE = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)?$/;
const PAPER_ID_RE = /^\d{4}\.\d{4,5}$/;
const HF_EXPAND_QUERY: Record<Exclude<HfKind, "paper">, string> = {
    model: "expand[]=author&expand[]=cardData&expand[]=createdAt&expand[]=downloads&expand[]=gated&expand[]=lastModified&expand[]=library_name&expand[]=likes&expand[]=pipeline_tag&expand[]=tags",
    dataset: "expand[]=author&expand[]=cardData&expand[]=createdAt&expand[]=description&expand[]=downloads&expand[]=gated&expand[]=lastModified&expand[]=likes&expand[]=tags",
    space: "expand[]=author&expand[]=cardData&expand[]=createdAt&expand[]=lastModified&expand[]=likes&expand[]=sdk&expand[]=tags",
};

export class HuggingFaceLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "huggingface";
    readonly meta: LinkPreviewProviderMeta = {
        id: "huggingface",
        name: "Hugging Face",
        description: "Hugging Face 模型、数据集、Space 与 Paper 链接预览（下载量、点赞与框架标签）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const kind = this.normalizeKind(rawTarget.kind);
        const id = this.normalizeId(kind, rawTarget.id);
        return kind && id ? JSON.stringify([kind, id.toLowerCase()]) : null;
    }

    private normalizeKind(raw: unknown): HfKind | null {
        if (raw === "model" || raw === "dataset" || raw === "space" || raw === "paper") {
            return raw;
        }
        return null;
    }

    private normalizeId(kind: HfKind | null, raw: unknown): string {
        if (typeof raw !== "string") {
            return "";
        }
        const trimmed = raw.trim();
        if (kind === "paper") {
            return PAPER_ID_RE.test(trimmed) ? trimmed : "";
        }
        return REPO_ID_RE.test(trimmed) && !trimmed.includes("..") ? trimmed : "";
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const kind = this.normalizeKind(rawTarget.kind);
        const id = this.normalizeId(kind, rawTarget.id);
        if (!kind || !id) {
            return { status: "skipped" };
        }

        const apiSection = kind === "model"
            ? "models"
            : kind === "dataset"
                ? "datasets"
                : kind === "space"
                    ? "spaces"
                    : "papers";
        const canonicalUrl = kind === "model"
            ? `https://huggingface.co/${id}`
            : `https://huggingface.co/${apiSection}/${id}`;
        const proxyAddress = this.providerCtx.getSharedProxyAddress();

        const encodedPath = id.split("/").map(seg => encodeURIComponent(seg)).join("/");
        const baseApiUrl = `https://huggingface.co/api/${apiSection}/${encodedPath}`;
        const reqOpts = {
            proxyPartition: proxyAddress ? SHARED_PROXY_PARTITION : undefined,
            proxyAddress: proxyAddress || undefined,
            allowedRedirectOrigins: ["https://huggingface.co"],
        };
        // 使用 expand[] 过滤掉数 MB 的 siblings 文件清单，若字段集变更返回 400 则安全回退
        const expandedUrl = kind === "paper" ? baseApiUrl : `${baseApiUrl}?${HF_EXPAND_QUERY[kind]}`;
        let res = await this.providerCtx.http.requestJson<Record<string, unknown>>(expandedUrl, reqOpts);
        if (kind !== "paper" && res.status === 400) {
            res = await this.providerCtx.http.requestJson<Record<string, unknown>>(baseApiUrl, reqOpts);
        }

        if (res.status === 404 || res.status === 401 || res.status === 403) {
            return { status: "not-found", message: "该 Hugging Face 资源不存在或为私有仓库" };
        }
        if (res.status === 429) {
            return { status: "rate-limited", message: "Hugging Face API 限流，请稍后重试" };
        }
        if (!res.ok || !res.data) {
            return {
                status: "error",
                message: proxyAddress
                    ? "Hugging Face 预览获取失败，请检查代理"
                    : "Hugging Face 预览获取失败（如直连受限，可在设置页配置通用代理）",
            };
        }

        const d = res.data;
        if (kind === "paper") {
            const title = singleLineTitle(asText(d.title), 160) || `Paper ${id}`;
            const summary = cleanText(asText(d.summary), 300);
            const upvotes = asInt(d.upvotes, 0);
            const authors = asArray(d.authors)
                .map(a => asText(asRecord(a).name))
                .filter(Boolean);
            const byline = authors.length > 3
                ? `${authors.slice(0, 3).join(", ")} 等 ${authors.length} 人`
                : authors.join(", ");
            const metrics: LinkPreviewMetricItem[] = [];
            if (upvotes > 0) {
                metrics.push({ icon: "like", label: "点赞", value: compactCount(upvotes), tone: "add" });
            }

            return {
                status: "ok",
                data: {
                    providerId: "huggingface",
                    providerLabel: "Hugging Face",
                    kind: "paper",
                    url: canonicalUrl,
                    title,
                    sourceText: `Hugging Face · Paper ${id}`,
                    sourceIcon: "article",
                    description: summary || undefined,
                    badge: { label: "Daily Paper", tone: "accent" },
                    byline: byline || undefined,
                    timestamp: asText(d.publishedAt) || undefined,
                    metrics: metrics.length > 0 ? metrics : undefined,
                },
            };
        }

        const repoId = asText(d.id) || id;
        const cardData = asRecord(d.cardData);
        const cardTitle = singleLineTitle(asText(cardData.title), 120);
        const emoji = asText(cardData.emoji);
        const title = kind === "space" && cardTitle
            ? `${emoji ? `${emoji} ` : ""}${cardTitle}`
            : repoId;
        const subtitle = kind === "space" && cardTitle ? repoId : undefined;

        const downloads = asInt(d.downloads, 0);
        const likes = asInt(d.likes, 0);
        const pipelineTag = asText(d.pipeline_tag);
        const sdk = asText(d.sdk);
        const library = asText(d.library_name);
        const author = asText(d.author) || (repoId.includes("/") ? repoId.split("/")[0] : "");
        const tags = asArray(d.tags).map(t => asText(t)).filter(Boolean);
        const licenseTag = tags.find(t => t.startsWith("license:"))?.slice("license:".length) ?? "";

        const kindLabel = kind === "model" ? "Model" : kind === "dataset" ? "Dataset" : "Space";
        const badgeLabel = pipelineTag || sdk || kindLabel;

        const descParts: string[] = [];
        if (asText(d.description)) {
            descParts.push(cleanText(asText(d.description), 220));
        }
        else {
            const summaryTokens: string[] = [];
            if (library)
                summaryTokens.push(`框架: ${library}`);
            if (pipelineTag)
                summaryTokens.push(`任务: ${pipelineTag}`);
            if (sdk)
                summaryTokens.push(`SDK: ${sdk}`);
            if (licenseTag)
                summaryTokens.push(`协议: ${licenseTag}`);
            if (d.gated)
                summaryTokens.push("需申请访问权限");
            if (summaryTokens.length > 0) {
                descParts.push(summaryTokens.join(" · "));
            }
        }

        const metrics: LinkPreviewMetricItem[] = [];
        if (downloads > 0) {
            metrics.push({ icon: "eye", label: "30天下载", value: compactCount(downloads) });
        }
        if (likes > 0) {
            metrics.push({ icon: "like", label: "点赞", value: compactCount(likes), tone: "add" });
        }

        const footerTags = [library, licenseTag].filter(Boolean);

        return {
            status: "ok",
            data: {
                providerId: "huggingface",
                providerLabel: "Hugging Face",
                kind,
                url: canonicalUrl,
                title,
                subtitle,
                sourceText: `Hugging Face · ${kindLabel}`,
                sourceIcon: "repo",
                description: descParts.join("\n") || undefined,
                badge: {
                    label: badgeLabel,
                    tone: kind === "space" ? "open" : "accent",
                },
                byline: author || undefined,
                timestamp: asText(d.lastModified) || asText(d.createdAt) || undefined,
                footerTags: footerTags.length > 0 ? footerTags : undefined,
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
