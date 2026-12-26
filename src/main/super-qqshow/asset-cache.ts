import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { inflateRawSync } from "node:zlib";
import { assertPublicDnsHost, parseSafeExternalUrl } from "../utils/net-safety";

const FETCH_TIMEOUT_MS = 18_000;
const MAX_CACHE_BYTES = 300 * 1024 * 1024;
const PRUNE_TARGET_BYTES = 220 * 1024 * 1024;
const MAX_ASSET_BYTES = 32 * 1024 * 1024;
const MAX_REDIRECT_HOPS = 3;
const MAX_ZIP_ENTRIES = 256;
const MAX_SINGLE_UNZIP_BYTES = 24 * 1024 * 1024;
const MAX_TOTAL_UNZIP_BYTES = 64 * 1024 * 1024;
const STALE_TMP_AGE_MS = 5 * 60_000;

export interface UnzippedAssetMap {
    files: Map<string, Buffer>;
}

function isSafeZipEntryName(name: string): boolean {
    if (!name || name.length > 260 || name.startsWith("/") || name.includes("\\")) {
        return false;
    }
    if (/[\x00-\x1F\x7F]/.test(name)) {
        return false;
    }
    return !name.split("/").some(seg => seg === "..");
}

/**
 * 纯 Node 内置 ZIP 解压（支持 STORE=0 / DEFLATE=8，零第三方依赖）。
 */
export function unzipBuffer(buf: Buffer): Map<string, Buffer> {
    const files = new Map<string, Buffer>();
    if (!buf || buf.length < 22 || buf.readUInt32LE(0) !== 0x04034B50) {
        return files;
    }

    let eocd = -1;
    const minOff = Math.max(0, buf.length - 65_557);
    for (let i = buf.length - 22; i >= minOff; i -= 1) {
        if (buf.readUInt32LE(i) === 0x06054B50) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0) {
        return files;
    }

    const totalEntries = Math.min(buf.readUInt16LE(eocd + 10), MAX_ZIP_ENTRIES);
    let pos = buf.readUInt32LE(eocd + 16);
    let totalOutputBytes = 0;

    for (let i = 0; i < totalEntries && pos + 46 <= buf.length; i += 1) {
        if (buf.readUInt32LE(pos) !== 0x02014B50) {
            break;
        }
        const method = buf.readUInt16LE(pos + 10);
        const compSize = buf.readUInt32LE(pos + 20);
        const uncompSize = buf.readUInt32LE(pos + 24);
        const nameLen = buf.readUInt16LE(pos + 28);
        const extraLen = buf.readUInt16LE(pos + 30);
        const commentLen = buf.readUInt16LE(pos + 32);
        const localHeaderOffset = buf.readUInt32LE(pos + 42);
        const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
        pos += 46 + nameLen + extraLen + commentLen;

        if (!name || name.endsWith("/") || !isSafeZipEntryName(name)) {
            continue;
        }
        if (uncompSize > MAX_SINGLE_UNZIP_BYTES) {
            continue;
        }
        if (localHeaderOffset + 30 > buf.length) {
            continue;
        }
        if (buf.readUInt32LE(localHeaderOffset) !== 0x04034B50) {
            continue;
        }
        const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + compSize;
        if (dataEnd > buf.length) {
            continue;
        }
        const remainingBudget = MAX_TOTAL_UNZIP_BYTES - totalOutputBytes;
        if (remainingBudget <= 0) {
            break;
        }
        const compressed = buf.subarray(dataStart, dataEnd);
        try {
            if (method === 0) {
                if (compressed.length > Math.min(MAX_SINGLE_UNZIP_BYTES, remainingBudget)) {
                    continue;
                }
                const out = Buffer.from(compressed);
                totalOutputBytes += out.length;
                files.set(name, out);
            }
            else if (method === 8) {
                const maxOut = Math.min(MAX_SINGLE_UNZIP_BYTES, remainingBudget);
                const out = inflateRawSync(compressed, { maxOutputLength: maxOut });
                totalOutputBytes += out.length;
                files.set(name, out);
            }
        }
        catch {
            // Skip corrupted or oversized entry
        }
    }

    return files;
}

export class SuperQQShowAssetCache {
    private readonly cacheDir: string;
    private readonly inflight = new Map<string, Promise<Buffer | null>>();
    private readonly activeControllers = new Set<AbortController>();
    private disposed = false;

    constructor(cacheDir: string) {
        this.cacheDir = cacheDir;
        try {
            fs.mkdirSync(this.cacheDir, { recursive: true });
        }
        catch {
            // Ignore directory creation failure until write
        }
    }

    dispose(): void {
        this.disposed = true;
        for (const controller of [...this.activeControllers]) {
            try {
                controller.abort();
            }
            catch {}
        }
        this.activeControllers.clear();
        this.inflight.clear();
    }

    private filePathFor(cacheKey: string): string {
        const hash = createHash("sha1").update(cacheKey).digest("hex");
        const safeExt = cacheKey.endsWith(".fasset")
            ? ".fasset"
            : cacheKey.endsWith(".sasset")
                ? ".sasset"
                : cacheKey.endsWith(".png")
                    ? ".png"
                    : cacheKey.endsWith(".jpg") || cacheKey.endsWith(".jpeg")
                        ? ".jpg"
                        : ".bin";
        return path.join(this.cacheDir, `${hash}${safeExt}`);
    }

    async fetchBinary(
        url: string,
        cacheKey = url,
        validateUrl?: (parsed: URL) => boolean,
    ): Promise<Buffer | null> {
        if (this.disposed) {
            return null;
        }
        const fp = this.filePathFor(cacheKey);
        try {
            const stat = await fs.promises.stat(fp);
            if (stat.isFile() && stat.size > 0 && stat.size <= MAX_ASSET_BYTES) {
                const nowMs = Date.now();
                // 仅在 mtime 超过 1 小时时刷新访问时间，避免高频同步 utimes 阻塞主线程
                if (nowMs - stat.mtimeMs > 3_600_000) {
                    const now = new Date(nowMs);
                    void fs.promises.utimes(fp, now, now).catch(() => undefined);
                }
                return await fs.promises.readFile(fp);
            }
        }
        catch {
            // Re-fetch on read failure
        }

        if (this.disposed) {
            return null;
        }
        const existing = this.inflight.get(cacheKey);
        if (existing) {
            return existing;
        }

        const task = this.downloadAndStore(url, fp, validateUrl).finally(() => {
            if (this.inflight.get(cacheKey) === task) {
                this.inflight.delete(cacheKey);
            }
        });
        this.inflight.set(cacheKey, task);
        return task;
    }

    private async downloadAndStore(
        initialUrl: string,
        fp: string,
        validateUrl?: (parsed: URL) => boolean,
    ): Promise<Buffer | null> {
        if (this.disposed) {
            return null;
        }
        const controller = new AbortController();
        this.activeControllers.add(controller);
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        let currentUrl = initialUrl;
        try {
            for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
                if (this.disposed) {
                    return null;
                }
                const parsed = parseSafeExternalUrl(currentUrl, { httpsOnly: true });
                if (!parsed || (validateUrl && !validateUrl(parsed))) {
                    return null;
                }
                await assertPublicDnsHost(parsed.hostname);

                const resp = await fetch(parsed.href, {
                    signal: controller.signal,
                    redirect: "manual",
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) QQNT/9.9.38",
                    },
                });

                if ([301, 302, 303, 307, 308].includes(resp.status)) {
                    const location = resp.headers.get("location");
                    try {
                        await resp.body?.cancel();
                    }
                    catch {}
                    if (!location || hop >= MAX_REDIRECT_HOPS) {
                        return null;
                    }
                    try {
                        currentUrl = new URL(location, parsed).href;
                    }
                    catch {
                        return null;
                    }
                    continue;
                }

                if (!resp.ok) {
                    // 显式取消未消费的 undici 响应流，避免 4xx/5xx 探测时滞留底层 socket 与流缓冲
                    try {
                        await resp.body?.cancel();
                    }
                    catch {}
                    return null;
                }

                const contentLength = Number(resp.headers.get("content-length") ?? 0);
                if (Number.isFinite(contentLength) && contentLength > MAX_ASSET_BYTES) {
                    try {
                        await resp.body?.cancel();
                    }
                    catch {}
                    return null;
                }

                const reader = resp.body?.getReader();
                if (!reader) {
                    return null;
                }
                const chunks: Buffer[] = [];
                let totalBytes = 0;
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        break;
                    }
                    if (!value || value.byteLength === 0) {
                        continue;
                    }
                    totalBytes += value.byteLength;
                    if (totalBytes > MAX_ASSET_BYTES) {
                        try {
                            await reader.cancel();
                        }
                        catch {}
                        return null;
                    }
                    chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
                }
                if (totalBytes === 0 || this.disposed) {
                    return null;
                }

                const buf = Buffer.concat(chunks, totalBytes);
                let tmp = "";
                try {
                    await fs.promises.mkdir(this.cacheDir, { recursive: true });
                    tmp = `${fp}.tmp.${process.pid}.${Date.now()}`;
                    await fs.promises.writeFile(tmp, buf);
                    await fs.promises.rename(tmp, fp);
                    tmp = "";
                    this.pruneIfNeeded();
                }
                catch {
                    if (tmp) {
                        void fs.promises.rm(tmp, { force: true }).catch(() => undefined);
                    }
                }
                return buf;
            }
            return null;
        }
        catch {
            return null;
        }
        finally {
            clearTimeout(timer);
            this.activeControllers.delete(controller);
        }
    }

    getStats(): { fileCount: number; totalBytes: number } {
        try {
            if (!fs.existsSync(this.cacheDir)) {
                return { fileCount: 0, totalBytes: 0 };
            }
            const entries = fs.readdirSync(this.cacheDir);
            let fileCount = 0;
            let totalBytes = 0;
            for (const name of entries) {
                if (name.includes(".tmp."))
                    continue;
                try {
                    const st = fs.statSync(path.join(this.cacheDir, name));
                    if (st.isFile()) {
                        fileCount += 1;
                        totalBytes += st.size;
                    }
                }
                catch {}
            }
            return { fileCount, totalBytes };
        }
        catch {
            return { fileCount: 0, totalBytes: 0 };
        }
    }

    clear(): { fileCount: number; totalBytes: number } {
        try {
            if (fs.existsSync(this.cacheDir)) {
                for (const name of fs.readdirSync(this.cacheDir)) {
                    try {
                        fs.rmSync(path.join(this.cacheDir, name), { force: true });
                    }
                    catch {}
                }
            }
        }
        catch {}
        return { fileCount: 0, totalBytes: 0 };
    }

    private pruneIfNeeded(): void {
        try {
            const entries = fs.readdirSync(this.cacheDir);
            const items: Array<{ fp: string; size: number; mtimeMs: number }> = [];
            let total = 0;
            const nowMs = Date.now();
            for (const name of entries) {
                const fp = path.join(this.cacheDir, name);
                if (name.includes(".tmp.")) {
                    try {
                        const st = fs.statSync(fp);
                        if (st.isFile() && nowMs - st.mtimeMs > STALE_TMP_AGE_MS) {
                            fs.rmSync(fp, { force: true });
                        }
                    }
                    catch {}
                    continue;
                }
                try {
                    const st = fs.statSync(fp);
                    if (st.isFile()) {
                        total += st.size;
                        items.push({ fp, size: st.size, mtimeMs: st.mtimeMs });
                    }
                }
                catch {}
            }
            if (total <= MAX_CACHE_BYTES) {
                return;
            }
            items.sort((a, b) => a.mtimeMs - b.mtimeMs);
            for (const item of items) {
                if (total <= PRUNE_TARGET_BYTES) {
                    break;
                }
                try {
                    fs.rmSync(item.fp, { force: true });
                    total -= item.size;
                }
                catch {}
            }
        }
        catch {}
    }
}
