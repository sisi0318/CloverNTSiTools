import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { inflateRawSync } from "node:zlib";

const FETCH_TIMEOUT_MS = 18_000;
const MAX_CACHE_BYTES = 300 * 1024 * 1024;
const PRUNE_TARGET_BYTES = 220 * 1024 * 1024;
const MAX_ASSET_BYTES = 32 * 1024 * 1024;

export interface UnzippedAssetMap {
    files: Map<string, Buffer>;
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

    const totalEntries = buf.readUInt16LE(eocd + 10);
    let pos = buf.readUInt32LE(eocd + 16);

    for (let i = 0; i < totalEntries && pos + 46 <= buf.length; i += 1) {
        if (buf.readUInt32LE(pos) !== 0x02014B50) {
            break;
        }
        const method = buf.readUInt16LE(pos + 10);
        const compSize = buf.readUInt32LE(pos + 20);
        const nameLen = buf.readUInt16LE(pos + 28);
        const extraLen = buf.readUInt16LE(pos + 30);
        const commentLen = buf.readUInt16LE(pos + 32);
        const localHeaderOffset = buf.readUInt32LE(pos + 42);
        const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
        pos += 46 + nameLen + extraLen + commentLen;

        if (!name || name.endsWith("/")) {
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
        const compressed = buf.subarray(dataStart, dataEnd);
        try {
            if (method === 0) {
                files.set(name, Buffer.from(compressed));
            }
            else if (method === 8) {
                files.set(name, inflateRawSync(compressed));
            }
        }
        catch {
            // Skip corrupted entry
        }
    }

    return files;
}

export class SuperQQShowAssetCache {
    private readonly cacheDir: string;
    private readonly inflight = new Map<string, Promise<Buffer | null>>();

    constructor(cacheDir: string) {
        this.cacheDir = cacheDir;
        try {
            fs.mkdirSync(this.cacheDir, { recursive: true });
        }
        catch {
            // Ignore directory creation failure until write
        }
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

    async fetchBinary(url: string, cacheKey = url): Promise<Buffer | null> {
        const fp = this.filePathFor(cacheKey);
        try {
            if (fs.existsSync(fp)) {
                const stat = fs.statSync(fp);
                if (stat.size > 0 && stat.size <= MAX_ASSET_BYTES) {
                    const now = new Date();
                    try {
                        fs.utimesSync(fp, now, now);
                    }
                    catch {}
                    return fs.readFileSync(fp);
                }
            }
        }
        catch {
            // Re-fetch on read failure
        }

        const existing = this.inflight.get(cacheKey);
        if (existing) {
            return existing;
        }

        const task = this.downloadAndStore(url, fp).finally(() => {
            this.inflight.delete(cacheKey);
        });
        this.inflight.set(cacheKey, task);
        return task;
    }

    private async downloadAndStore(url: string, fp: string): Promise<Buffer | null> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            const resp = await fetch(url, {
                signal: controller.signal,
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) QQNT/9.9.38",
                },
            });
            if (!resp.ok) {
                return null;
            }
            const ab = await resp.arrayBuffer();
            if (ab.byteLength === 0 || ab.byteLength > MAX_ASSET_BYTES) {
                return null;
            }
            const buf = Buffer.from(ab);
            try {
                fs.mkdirSync(this.cacheDir, { recursive: true });
                const tmp = `${fp}.tmp.${process.pid}.${Date.now()}`;
                fs.writeFileSync(tmp, buf);
                fs.renameSync(tmp, fp);
                this.pruneIfNeeded();
            }
            catch {
                // Disk cache write is best-effort
            }
            return buf;
        }
        catch {
            return null;
        }
        finally {
            clearTimeout(timer);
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
            for (const name of entries) {
                if (name.includes(".tmp."))
                    continue;
                const fp = path.join(this.cacheDir, name);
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
