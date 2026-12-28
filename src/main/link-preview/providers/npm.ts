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

const PKG_NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;

export class NpmLinkPreviewProvider implements MainLinkPreviewProvider {
    readonly id = "npm";
    readonly meta: LinkPreviewProviderMeta = {
        id: "npm",
        name: "npm",
        description: "npm 软件包链接预览（最新版本、周下载量、协议与关键词）",
        defaultEnabled: true,
        supportsProxy: true,
    };

    private providerCtx!: MainLinkPreviewProviderContext;

    init(ctx: MainLinkPreviewProviderContext): void {
        this.providerCtx = ctx;
    }

    resolveCacheKey(rawTarget: Record<string, unknown>): string | null {
        const pkg = typeof rawTarget.pkg === "string" && PKG_NAME_RE.test(rawTarget.pkg)
            ? rawTarget.pkg
            : "";
        return pkg ? JSON.stringify(["pkg", pkg]) : null;
    }

    async fetchPreview(
        rawTarget: Record<string, unknown>,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        const pkg = typeof rawTarget.pkg === "string" && PKG_NAME_RE.test(rawTarget.pkg)
            ? rawTarget.pkg
            : "";
        if (!pkg) {
            return { status: "skipped" };
        }

        const encodedPkg = encodeURIComponent(pkg).replace(/%40/g, "@");
        const canonicalUrl = `https://www.npmjs.com/package/${pkg}`;
        const proxyAddress = this.providerCtx.getSharedProxyAddress();

        const [metaRes, dlRes] = await Promise.all([
            this.providerCtx.http.requestJson<Record<string, unknown>>(
                `https://registry.npmjs.org/${encodedPkg}/latest`,
                {
                    proxyPartition: proxyAddress ? SHARED_PROXY_PARTITION : undefined,
                    proxyAddress: proxyAddress || undefined,
                    allowedRedirectOrigins: ["https://registry.npmjs.org"],
                },
            ),
            this.providerCtx.http.requestJson<Record<string, unknown>>(
                `https://api.npmjs.org/downloads/point/last-week/${encodedPkg}`,
                {
                    proxyPartition: proxyAddress ? SHARED_PROXY_PARTITION : undefined,
                    proxyAddress: proxyAddress || undefined,
                    allowedRedirectOrigins: ["https://api.npmjs.org"],
                    retries: 0,
                    timeoutMs: 6_000,
                },
            ),
        ]);

        if (metaRes.status === 404) {
            return { status: "not-found", message: `未找到 npm 包「${pkg}」` };
        }
        if (metaRes.status === 429) {
            return { status: "rate-limited", message: "npm Registry 当前限流，请稍后重试" };
        }
        if (!metaRes.ok || !metaRes.data) {
            return { status: "error", message: "npm 软件包信息获取失败" };
        }

        const d = metaRes.data;
        const name = singleLineTitle(asText(d.name), 120) || pkg;
        const version = asText(d.version);
        const description = cleanText(asText(d.description), 260);
        const license = typeof d.license === "string"
            ? d.license
            : asText(asRecord(d.license).type);
        const authorObj = asRecord(d.author);
        const author = typeof d.author === "string"
            ? cleanText(d.author, 60)
            : asText(authorObj.name)
                || asText(asRecord(asArray(d.maintainers)[0]).name);
        const keywords = asArray(d.keywords).map(k => asText(k)).filter(Boolean).slice(0, 3);
        const weeklyDownloads = dlRes.ok && dlRes.data ? asInt(dlRes.data.downloads, 0) : 0;

        const metrics: LinkPreviewMetricItem[] = [];
        if (weeklyDownloads > 0) {
            metrics.push({
                icon: "eye",
                label: "周下载量",
                value: `${compactCount(weeklyDownloads)}/周`,
                tone: "add",
            });
        }
        if (license) {
            metrics.push({ label: "许可证", value: license });
        }

        return {
            status: "ok",
            data: {
                providerId: "npm",
                providerLabel: "npm",
                kind: "package",
                url: canonicalUrl,
                title: name,
                sourceText: "npm",
                sourceIcon: "repo",
                description: description || undefined,
                badge: version ? { label: `v${version}`, tone: "open" } : { label: "Package", tone: "neutral" },
                byline: author || undefined,
                footerTags: keywords.length > 0 ? keywords : undefined,
                metrics: metrics.length > 0 ? metrics : undefined,
            },
        };
    }
}
