import type { CloverContext } from "@clovernt/sdk";
import type { Session } from "electron";

import { Buffer } from "node:buffer";

export const DEFAULT_DESKTOP_UA
    = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_RETRY_DELAY_MS = 350;
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_MAX_RESPONSE_BYTES = 2_000_000;

export type RedirectValidator = (nextUrl: URL, currentUrl: URL) => boolean | Promise<boolean>;

export interface LinkPreviewHttpRequestOptions {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    proxyPartition?: string;
    proxyAddress?: string;
    timeoutMs?: number;
    retries?: number;
    retryDelayMs?: number;
    maxRedirects?: number;
    /** 默认仅允许同源重定向；如需跨子域/短链跳转可传入白名单或校验函数 */
    allowedRedirectOrigins?: string[] | RedirectValidator;
    maxBytes?: number;
    /** 响应超过 maxBytes 时截断并保留已读取前缀（适合大体积 HTML 仅提取头部/前段元信息） */
    truncateOnMaxBytes?: boolean;
    shouldAbort?: () => boolean;
}

export interface LinkPreviewResolveRedirectOptions {
    headers?: Record<string, string>;
    proxyPartition?: string;
    proxyAddress?: string;
    timeoutMs?: number;
    maxRedirects?: number;
    /** 一旦当前 URL 或重定向 Location 满足条件立即停止，不再拉取落地页正文 */
    stopWhen?: (candidateUrl: string) => boolean;
    /** 允许跳转经过的目标域名列表（子域自动放行） */
    allowedHosts?: readonly string[];
}

export interface LinkPreviewHttpResponse<T> {
    status: number;
    ok: boolean;
    headers: Headers | null;
    data: T | null;
    finalUrl: string;
}

interface PartitionSessionState {
    session: Session;
    appliedProxyAddress: string | null;
    queue: Promise<void>;
}

interface RawHopResponse {
    status: number;
    headers: Headers;
    redirectUrl: string | null;
    bodyBuffer: Buffer | null;
}

export function hostMatches(rawUrl: string, domains: readonly string[]): boolean {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return false;
        }
        const host = parsed.hostname.toLowerCase();
        return domains.some(domain => {
            const clean = domain.toLowerCase();
            return host === clean || host.endsWith(`.${clean}`);
        });
    }
    catch {
        return false;
    }
}

/**
 * 校验并规范化代理地址：
 * - 空字符串表示沿用系统/默认网络
 * - 支持 `host:port` 或 `http(s)|socks4|socks5://host:port`
 * - 格式无效时返回 `null`
 */
export function normalizeProxyAddress(value: unknown): string | null {
    if (typeof value !== "string") {
        return null;
    }
    const candidate = value.trim();
    if (!candidate) {
        return "";
    }
    if (candidate.length > 255 || /[\s@\\;,=]/.test(candidate)) {
        return null;
    }
    const scheme = candidate.match(/^([a-z][a-z\d+.-]*):\/\//i)?.[1]?.toLowerCase();
    if (scheme && !["http", "https", "socks4", "socks5"].includes(scheme)) {
        return null;
    }
    if (!scheme && /[/?#]/.test(candidate)) {
        return null;
    }
    try {
        const rawHostPort = scheme ? candidate.slice(scheme.length + 3) : candidate;
        if (!rawHostPort || /[/?#]/.test(rawHostPort)) {
            return null;
        }
        const url = new URL(`http://${rawHostPort}`);
        const port = Number(url.port);
        if (!url.hostname || !url.port || !Number.isInteger(port) || port < 1 || port > 65535) {
            return null;
        }
        if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
            return null;
        }
        return (scheme ? `${scheme}://` : "") + url.host;
    }
    catch {
        return null;
    }
}

async function isRedirectAllowed(
    nextUrl: URL,
    currentUrl: URL,
    rule?: string[] | RedirectValidator,
): Promise<boolean> {
    if (typeof rule === "function") {
        return Boolean(await rule(nextUrl, currentUrl));
    }
    if (Array.isArray(rule)) {
        return rule.includes(nextUrl.origin);
    }
    return nextUrl.origin === currentUrl.origin;
}

function toHeaders(raw: Record<string, string | string[]> | undefined): Headers {
    const out = new Headers();
    if (!raw) {
        return out;
    }
    for (const [key, val] of Object.entries(raw)) {
        if (Array.isArray(val)) {
            for (const item of val) {
                try {
                    out.append(key, item);
                }
                catch {}
            }
        }
        else if (typeof val === "string") {
            try {
                out.set(key, val);
            }
            catch {}
        }
    }
    return out;
}

/**
 * 供各链接预览平台共享的主进程 HTTP 客户端：
 * - 基于 `electron.net.request`（支持独立代理 Session，且在 `redirect: "manual"` 下完整保留 3xx Location，
 *   避免 `net.fetch` 在部分 Electron 版本返回 `opaqueredirect` 丢失目标 URL）
 * - 支持 GET / POST JSON / POST Form
 * - 支持短链按需截断解析 `resolveRedirect`（借鉴 video/core `resolveUntil`）
 * - 支持受控重定向、超时中断、流式响应体字节上限、瞬态错误重试
 */
export class LinkPreviewHttpClient {
    private readonly sessions = new Map<string, PartitionSessionState>();

    constructor(private readonly ctx: CloverContext) {}

    async configureProxySession(partition: string, address: string): Promise<Session | null> {
        let state = this.sessions.get(partition);
        if (!address && !state) {
            return null;
        }
        if (!state) {
            state = {
                session: this.ctx.electron.session.fromPartition(partition),
                appliedProxyAddress: null,
                queue: Promise.resolve(),
            };
            this.sessions.set(partition, state);
        }
        const targetState = state;
        const configuration = targetState.queue.then(async () => {
            if (targetState.appliedProxyAddress === address) {
                return;
            }
            await targetState.session.setProxy(
                address
                    ? { mode: "fixed_servers", proxyRules: address }
                    : { mode: "system" },
            );
            await targetState.session.closeAllConnections();
            targetState.appliedProxyAddress = address;
        });
        targetState.queue = configuration.then(
            () => undefined,
            () => undefined,
        );
        await configuration;
        return targetState.session;
    }

    async requestJson<T = Record<string, unknown>>(
        url: string,
        options: LinkPreviewHttpRequestOptions = {},
    ): Promise<LinkPreviewHttpResponse<T>> {
        const res = await this.requestWithRetries(url, "json", options);
        return res as LinkPreviewHttpResponse<T>;
    }

    async requestText(
        url: string,
        options: LinkPreviewHttpRequestOptions = {},
    ): Promise<LinkPreviewHttpResponse<string>> {
        const res = await this.requestWithRetries(url, "text", options);
        return res as LinkPreviewHttpResponse<string>;
    }

    async requestBuffer(
        url: string,
        options: LinkPreviewHttpRequestOptions = {},
    ): Promise<LinkPreviewHttpResponse<Buffer>> {
        const res = await this.requestWithRetries(url, "buffer", options);
        return res as LinkPreviewHttpResponse<Buffer>;
    }

    async postJson<T = Record<string, unknown>>(
        url: string,
        payload: unknown,
        options: Omit<LinkPreviewHttpRequestOptions, "method" | "body"> = {},
    ): Promise<LinkPreviewHttpResponse<T>> {
        return this.requestJson<T>(url, {
            ...options,
            method: "POST",
            body: JSON.stringify(payload),
            headers: {
                "Content-Type": "application/json",
                ...options.headers,
            },
        });
    }

    async postForm<T = Record<string, unknown>>(
        url: string,
        form: URLSearchParams | Record<string, string>,
        options: Omit<LinkPreviewHttpRequestOptions, "method" | "body"> = {},
    ): Promise<LinkPreviewHttpResponse<T>> {
        const params = form instanceof URLSearchParams ? form : new URLSearchParams(form);
        return this.requestJson<T>(url, {
            ...options,
            method: "POST",
            body: params.toString(),
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                ...options.headers,
            },
        });
    }

    /**
     * 跟随短链 301/302/303/307/308 重定向并在满足 `stopWhen(targetUrl)` 时立刻截断返回，
     * 避免多余拉取落地页 HTML 或命中易重置连接的移动域名。
     */
    async resolveRedirect(
        rawUrl: string,
        options: LinkPreviewResolveRedirectOptions = {},
    ): Promise<string | null> {
        if (options.stopWhen?.(rawUrl)) {
            return rawUrl;
        }
        let currentUrl: URL;
        try {
            currentUrl = new URL(rawUrl);
        }
        catch {
            return null;
        }
        if (currentUrl.protocol !== "https:" && currentUrl.protocol !== "http:") {
            return null;
        }

        const proxyAddress = options.proxyAddress?.trim() ?? "";
        const session = proxyAddress && options.proxyPartition
            ? await this.configureProxySession(options.proxyPartition, proxyAddress)
            : null;

        const maxRedirects = options.maxRedirects ?? 6;
        const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        const headers: Record<string, string> = {
            "User-Agent": DEFAULT_DESKTOP_UA,
            "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
            ...options.headers,
        };

        try {
            for (let hop = 0; hop <= maxRedirects; hop += 1) {
                const res = await this.performSingleHop(currentUrl.href, {
                    method: "GET",
                    headers,
                    session,
                    timeoutMs,
                    maxBytes: 0,
                });

                if (res.redirectUrl) {
                    const nextUrl = new URL(res.redirectUrl, currentUrl);
                    if (nextUrl.protocol !== "https:" && nextUrl.protocol !== "http:") {
                        return null;
                    }
                    // 先检查 stopWhen：已提取到目标 ID 时直接返回，不连接落地主机
                    if (options.stopWhen?.(nextUrl.href)) {
                        return nextUrl.href;
                    }
                    if (options.allowedHosts && !hostMatches(nextUrl.href, options.allowedHosts)) {
                        return null;
                    }
                    currentUrl = nextUrl;
                    continue;
                }

                if (res.status === 0 || res.status >= 500) {
                    return null;
                }
                return currentUrl.href;
            }
            return currentUrl.href;
        }
        catch (err) {
            this.ctx.logger.debug(
                `LinkPreview resolveRedirect failed (${currentUrl.href}): ${err instanceof Error ? err.message : String(err)}`,
            );
            return null;
        }
    }

    private readonly activeAborts = new Set<() => void>();
    private disposed = false;

    dispose(): void {
        this.disposed = true;
        for (const abortFn of [...this.activeAborts]) {
            try {
                abortFn();
            }
            catch {}
        }
        this.activeAborts.clear();
        for (const state of this.sessions.values()) {
            void state.session.closeAllConnections().catch(() => undefined);
            void state.session.clearCache().catch(() => undefined);
            void state.session.clearStorageData().catch(() => undefined);
        }
        this.sessions.clear();
    }

    private performSingleHop(
        url: string,
        opts: {
            method: "GET" | "POST";
            headers: Record<string, string>;
            body?: string;
            session: Session | null;
            timeoutMs: number;
            maxBytes: number;
            truncateOnMaxBytes?: boolean;
        },
    ): Promise<RawHopResponse> {
        if (this.disposed) {
            return Promise.resolve({
                status: 0,
                headers: new Headers(),
                redirectUrl: null,
                bodyBuffer: null,
            });
        }
        return new Promise(resolve => {
            let settled = false;
            const done = (result: RawHopResponse): void => {
                if (settled) {
                    return;
                }
                settled = true;
                clearTimeout(timer);
                this.activeAborts.delete(abortNow);
                resolve(result);
            };

            const req = this.ctx.electron.net.request({
                method: opts.method,
                url,
                redirect: "manual",
                cache: "no-store",
                ...(opts.session ? { session: opts.session } : {}),
            });

            const abortNow = (): void => {
                try {
                    req.abort();
                }
                catch {}
                done({
                    status: 0,
                    headers: new Headers(),
                    redirectUrl: null,
                    bodyBuffer: null,
                });
            };
            this.activeAborts.add(abortNow);

            for (const [key, value] of Object.entries(opts.headers)) {
                try {
                    req.setHeader(key, value);
                }
                catch {}
            }

            const timer = setTimeout(abortNow, opts.timeoutMs);

            req.on("redirect", (statusCode, _method, redirectUrl, responseHeaders) => {
                const headers = toHeaders(responseHeaders);
                const location = redirectUrl || headers.get("location") || null;
                try {
                    req.abort();
                }
                catch {}
                done({
                    status: statusCode,
                    headers,
                    redirectUrl: location,
                    bodyBuffer: null,
                });
            });

            req.on("response", response => {
                const headers = toHeaders(response.headers);
                const status = response.statusCode ?? 0;

                if ([301, 302, 303, 307, 308].includes(status)) {
                    const location = headers.get("location");
                    try {
                        req.abort();
                    }
                    catch {}
                    done({
                        status,
                        headers,
                        redirectUrl: location,
                        bodyBuffer: null,
                    });
                    return;
                }

                // 仅探查状态/重定向或非 2xx 响应时不读取正文
                if (opts.maxBytes <= 0 || status < 200 || status >= 300) {
                    try {
                        req.abort();
                    }
                    catch {}
                    done({
                        status,
                        headers,
                        redirectUrl: null,
                        bodyBuffer: null,
                    });
                    return;
                }

                const contentLength = Number(headers.get("content-length") ?? 0);
                if (!opts.truncateOnMaxBytes && contentLength > opts.maxBytes) {
                    try {
                        req.abort();
                    }
                    catch {}
                    done({
                        status,
                        headers,
                        redirectUrl: null,
                        bodyBuffer: null,
                    });
                    return;
                }

                const chunks: Buffer[] = [];
                let totalSize = 0;

                response.on("data", (chunk: Buffer) => {
                    if (settled) {
                        return;
                    }
                    if (opts.truncateOnMaxBytes && totalSize + chunk.byteLength >= opts.maxBytes) {
                        const remaining = opts.maxBytes - totalSize;
                        if (remaining > 0) {
                            chunks.push(chunk.subarray(0, remaining));
                            totalSize += remaining;
                        }
                        try {
                            req.abort();
                        }
                        catch {}
                        done({
                            status,
                            headers,
                            redirectUrl: null,
                            bodyBuffer: Buffer.concat(chunks, totalSize),
                        });
                        return;
                    }
                    totalSize += chunk.byteLength;
                    if (totalSize > opts.maxBytes) {
                        try {
                            req.abort();
                        }
                        catch {}
                        done({
                            status,
                            headers,
                            redirectUrl: null,
                            bodyBuffer: null,
                        });
                        return;
                    }
                    chunks.push(chunk);
                });

                response.on("end", () => {
                    done({
                        status,
                        headers,
                        redirectUrl: null,
                        bodyBuffer: Buffer.concat(chunks, totalSize),
                    });
                });

                response.on("aborted", () => {
                    done({
                        status: 0,
                        headers,
                        redirectUrl: null,
                        bodyBuffer: null,
                    });
                });

                response.on("error", () => {
                    done({
                        status: 0,
                        headers,
                        redirectUrl: null,
                        bodyBuffer: null,
                    });
                });
            });

            req.on("error", () => {
                done({
                    status: 0,
                    headers: new Headers(),
                    redirectUrl: null,
                    bodyBuffer: null,
                });
            });

            if (opts.method === "POST" && opts.body !== undefined) {
                req.write(opts.body);
            }
            req.end();
        });
    }

    private async requestWithRetries(
        url: string,
        mode: "json" | "text" | "buffer",
        options: LinkPreviewHttpRequestOptions,
    ): Promise<LinkPreviewHttpResponse<unknown>> {
        const retries = options.retries ?? 1;
        const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
        let lastResult: LinkPreviewHttpResponse<unknown> = {
            status: 0,
            ok: false,
            headers: null,
            data: null,
            finalUrl: url,
        };

        for (let attempt = 0; attempt <= retries; attempt += 1) {
            if (this.disposed || options.shouldAbort?.()) {
                return {
                    status: 0,
                    ok: false,
                    headers: null,
                    data: null,
                    finalUrl: url,
                };
            }
            if (attempt > 0) {
                await new Promise<void>(resolve => {
                    const cancelSleep = (): void => {
                        clearTimeout(sleepTimer);
                        this.activeAborts.delete(cancelSleep);
                        resolve();
                    };
                    const sleepTimer = setTimeout(cancelSleep, retryDelayMs);
                    this.activeAborts.add(cancelSleep);
                });
                if (this.disposed || options.shouldAbort?.()) {
                    return {
                        status: 0,
                        ok: false,
                        headers: null,
                        data: null,
                        finalUrl: url,
                    };
                }
            }
            lastResult = await this.requestOnce(url, mode, options);
            const isTransient = lastResult.status === 0
                || lastResult.status === 502
                || lastResult.status === 503
                || lastResult.status === 504;
            if (!isTransient) {
                return lastResult;
            }
        }
        return lastResult;
    }

    private async requestOnce(
        url: string,
        mode: "json" | "text" | "buffer",
        options: LinkPreviewHttpRequestOptions,
    ): Promise<LinkPreviewHttpResponse<unknown>> {
        let currentUrl: URL;
        try {
            currentUrl = new URL(url);
        }
        catch {
            return { status: 400, ok: false, headers: null, data: null, finalUrl: url };
        }
        if (currentUrl.protocol !== "https:" && currentUrl.protocol !== "http:") {
            return { status: 400, ok: false, headers: null, data: null, finalUrl: url };
        }

        try {
            const proxyAddress = options.proxyAddress?.trim() ?? "";
            const session = proxyAddress && options.proxyPartition
                ? await this.configureProxySession(options.proxyPartition, proxyAddress)
                : null;

            const method = options.method ?? "GET";
            const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
            const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
            const maxBytes = options.maxBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
            const headers: Record<string, string> = {
                "User-Agent": DEFAULT_DESKTOP_UA,
                ...options.headers,
            };

            let hopRes: RawHopResponse | null = null;

            for (let hop = 0; hop <= maxRedirects; hop += 1) {
                hopRes = await this.performSingleHop(currentUrl.href, {
                    method,
                    headers,
                    body: options.body,
                    session,
                    timeoutMs,
                    maxBytes,
                    truncateOnMaxBytes: options.truncateOnMaxBytes,
                });

                if (method === "GET" && hopRes.redirectUrl) {
                    if (hop === maxRedirects) {
                        return {
                            status: hopRes.status,
                            ok: false,
                            headers: hopRes.headers,
                            data: null,
                            finalUrl: currentUrl.href,
                        };
                    }
                    const nextUrl = new URL(hopRes.redirectUrl, currentUrl);
                    const allowed = (nextUrl.protocol === "https:" || nextUrl.protocol === "http:")
                        && await isRedirectAllowed(nextUrl, currentUrl, options.allowedRedirectOrigins);
                    if (!allowed) {
                        return {
                            status: hopRes.status,
                            ok: false,
                            headers: hopRes.headers,
                            data: null,
                            finalUrl: currentUrl.href,
                        };
                    }
                    if (nextUrl.origin !== currentUrl.origin) {
                        for (const k of Object.keys(headers)) {
                            const lk = k.toLowerCase();
                            if (lk === "authorization" || lk === "cookie") {
                                delete headers[k];
                            }
                        }
                    }
                    currentUrl = nextUrl;
                    continue;
                }
                break;
            }

            if (!hopRes) {
                return {
                    status: 0,
                    ok: false,
                    headers: null,
                    data: null,
                    finalUrl: currentUrl.href,
                };
            }

            const ok = hopRes.status >= 200 && hopRes.status < 300;
            if (!ok || hopRes.bodyBuffer === null) {
                return {
                    status: hopRes.status,
                    ok,
                    headers: hopRes.headers,
                    data: null,
                    finalUrl: currentUrl.href,
                };
            }

            if (mode === "buffer") {
                return {
                    status: hopRes.status,
                    ok: true,
                    headers: hopRes.headers,
                    data: hopRes.bodyBuffer,
                    finalUrl: currentUrl.href,
                };
            }

            const bodyText = hopRes.bodyBuffer.toString("utf8");
            if (mode === "text") {
                return {
                    status: hopRes.status,
                    ok: true,
                    headers: hopRes.headers,
                    data: bodyText,
                    finalUrl: currentUrl.href,
                };
            }

            try {
                const parsed: unknown = JSON.parse(bodyText);
                return {
                    status: hopRes.status,
                    ok: true,
                    headers: hopRes.headers,
                    data: parsed,
                    finalUrl: currentUrl.href,
                };
            }
            catch {
                return {
                    status: hopRes.status,
                    ok: true,
                    headers: hopRes.headers,
                    data: null,
                    finalUrl: currentUrl.href,
                };
            }
        }
        catch (err) {
            this.ctx.logger.debug(
                `LinkPreview HTTP request failed (${currentUrl.href}): ${err instanceof Error ? err.message : String(err)}`,
            );
            return {
                status: 0,
                ok: false,
                headers: null,
                data: null,
                finalUrl: currentUrl.href,
            };
        }
    }
}
