import type { CloverIpcCallContext } from "@clovernt/sdk";
import type { MainFeature, MainFeatureEnv } from "./types";
import type { AudioProbeKind, AudioSdkFileType } from "./voice-fix-audio";

import { execFile } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { promisify } from "node:util";
import {
    AF_SILK_MAX_BYTES,
    probeAudioFile,
    repackWavToCleanPcm16,
    VOICE_FIX_MAX_BYTES,
} from "./voice-fix-audio";

const execFileAsync = promisify(execFile);

const CHROMIUM_DECODE_MAX_BYTES = 24 * 1024 * 1024;
const CHROMIUM_DECODE_TIMEOUT_MS = 15_000;
const FFMPEG_TIMEOUT_MS = 15_000;
const MAX_MEMORY_ENTRIES = 128;
const NEGATIVE_CACHE_TTL_MS = 30_000;
const DISK_CACHE_MAX_FILES = 64;
const DISK_CACHE_MAX_BYTES = 96 * 1024 * 1024;
const DISK_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60_000;

interface ResolvedVoiceEntry {
    status: "ready" | "passthrough" | "unsupported";
    size: number;
    mtimeMs: number;
    targetPath: string;
    fileType: AudioSdkFileType;
    kind: AudioProbeKind;
    cachedAt: number;
}

interface ChromiumDecodeResult {
    ok: boolean;
    wavBase64?: string;
    durationMs?: number;
    sampleRate?: number;
    channels?: number;
    reason?: string;
}

interface PathArgLocation {
    filePath: string;
    container: unknown[];
    pathIndex: number;
    typeIndex: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizePathKey(filePath: string): string {
    return path.resolve(filePath).toLowerCase();
}

function extractPathArgLocation(args: unknown[]): PathArgLocation | null {
    if (!Array.isArray(args) || args.length === 0) {
        return null;
    }
    if (typeof args[0] === "string" && args[0].trim()) {
        return {
            filePath: args[0].trim(),
            container: args,
            pathIndex: 0,
            typeIndex: 1,
        };
    }
    if (Array.isArray(args[0]) && typeof args[0][0] === "string" && args[0][0].trim()) {
        return {
            filePath: args[0][0].trim(),
            container: args[0],
            pathIndex: 0,
            typeIndex: 1,
        };
    }
    return null;
}

function extractSupportCheckPath(args: unknown[]): string {
    const loc = extractPathArgLocation(args);
    if (loc) {
        return loc.filePath;
    }
    if (args.length > 0 && isRecord(args[0])) {
        const candidate = args[0].filePath ?? args[0].path;
        if (typeof candidate === "string" && candidate.trim()) {
            return candidate.trim();
        }
    }
    return "";
}

function looksLikeTextOrMarkup(head: Buffer): boolean {
    let offset = 0;
    while (offset < head.length && (head[offset] === 0x20 || head[offset] === 0x09 || head[offset] === 0x0A || head[offset] === 0x0D)) {
        offset += 1;
    }
    if (offset >= head.length) {
        return true;
    }
    const first = head[offset];
    // HTML / XML / JSON 错误响应
    if (first === 0x3C /* < */ || first === 0x7B /* { */ || first === 0x5B /* [ */) {
        return true;
    }
    // 纯可打印文本 / 脚本伪装成语音文件（前 32 字节全为常见 ASCII 文本字符）
    const checkLen = Math.min(head.length, 32);
    if (checkLen >= 12) {
        let printableCount = 0;
        for (let i = 0; i < checkLen; i += 1) {
            const b = head[i];
            if ((b >= 0x20 && b <= 0x7E) || b === 0x09 || b === 0x0A || b === 0x0D) {
                printableCount += 1;
            }
        }
        if (printableCount === checkLen) {
            return true;
        }
    }
    return false;
}

function buildChromiumDecodeScript(base64Audio: string, timeoutMs: number): string {
    return `(async () => {
        const b64 = ${JSON.stringify(base64Audio)};
        const timeoutMs = ${Math.trunc(timeoutMs)};
        const Ctor = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!Ctor) {
            return { ok: false, reason: "no-offline-audio-context" };
        }
        const binStr = atob(b64);
        const len = binStr.length;
        const src = new Uint8Array(len);
        for (let i = 0; i < len; i += 1) {
            src[i] = binStr.charCodeAt(i);
        }
        const targetRate = 44100;
        const ctx = new Ctor(1, 1, targetRate);
        const decodePromise = ctx.decodeAudioData(src.buffer.slice(0));
        let timerId = 0;
        const timeoutPromise = new Promise((_, reject) => {
            timerId = setTimeout(() => reject(new Error("decode-timeout")), timeoutMs);
        });
        let decoded;
        try {
            decoded = await Promise.race([decodePromise, timeoutPromise]);
        } catch (err) {
            return { ok: false, reason: err instanceof Error ? err.message : String(err) };
        } finally {
            clearTimeout(timerId);
        }
        if (!decoded || decoded.length <= 0 || decoded.numberOfChannels <= 0) {
            return { ok: false, reason: "empty-audio-buffer" };
        }
        const sampleRate = Math.round(decoded.sampleRate || targetRate);
        const maxFrames = sampleRate * 600; // 最长 10 分钟
        const srcFrames = Math.min(decoded.length, maxFrames);
        const minFrames = Math.ceil((sampleRate / 100) * 2); // 至少 20ms，防止 AudioFoundation 时长为 0
        const outFrames = Math.max(srcFrames, minFrames);
        const srcCh = decoded.numberOfChannels;
        // 超过 2 分钟自动混缩为单声道，减小缓存体积
        const outCh = (srcFrames > sampleRate * 120 || srcCh === 1) ? 1 : 2;
        const pcmBytes = outFrames * outCh * 2;
        const wav = new Uint8Array(44 + pcmBytes);
        const view = new DataView(wav.buffer);
        // RIFF/WAVE 44 字节标准 16-bit PCM 头
        wav.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
        view.setUint32(4, 36 + pcmBytes, true);
        wav.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
        wav.set([0x66, 0x6D, 0x74, 0x20], 12); // fmt 
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM
        view.setUint16(22, outCh, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * outCh * 2, true);
        view.setUint16(32, outCh * 2, true);
        view.setUint16(34, 16, true);
        wav.set([0x64, 0x61, 0x74, 0x61], 36); // data
        view.setUint32(40, pcmBytes, true);

        const clamp = (v) => {
            if (!Number.isFinite(v)) return 0;
            if (v >= 1) return 32767;
            if (v <= -1) return -32768;
            return v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
        };

        if (outCh === 1) {
            const chs = [];
            for (let c = 0; c < srcCh; c += 1) {
                chs.push(decoded.getChannelData(c));
            }
            const inv = 1 / srcCh;
            let off = 44;
            for (let i = 0; i < srcFrames; i += 1) {
                let sum = 0;
                for (let c = 0; c < srcCh; c += 1) {
                    sum += chs[c][i];
                }
                view.setInt16(off, clamp(sum * inv), true);
                off += 2;
            }
        } else if (srcCh === 2) {
            const left = decoded.getChannelData(0);
            const right = decoded.getChannelData(1);
            let off = 44;
            for (let i = 0; i < srcFrames; i += 1) {
                view.setInt16(off, clamp(left[i]), true);
                view.setInt16(off + 2, clamp(right[i]), true);
                off += 4;
            }
        } else {
            const chs = [];
            for (let c = 0; c < srcCh; c += 1) {
                chs.push(decoded.getChannelData(c));
            }
            let off = 44;
            for (let i = 0; i < srcFrames; i += 1) {
                let l = 0, r = 0, lc = 0, rc = 0;
                for (let c = 0; c < srcCh; c += 1) {
                    if (c % 2 === 0) { l += chs[c][i]; lc += 1; }
                    else { r += chs[c][i]; rc += 1; }
                }
                view.setInt16(off, clamp(lc ? l / lc : 0), true);
                view.setInt16(off + 2, clamp(rc ? r / rc : 0), true);
                off += 4;
            }
        }

        let wavBase64;
        if (typeof wav.toBase64 === "function") {
            wavBase64 = wav.toBase64();
        } else {
            const parts = [];
            const chunkSize = 0x8000;
            for (let i = 0; i < wav.length; i += chunkSize) {
                parts.push(String.fromCharCode.apply(null, wav.subarray(i, i + chunkSize)));
            }
            wavBase64 = btoa(parts.join(""));
        }

        return {
            ok: true,
            wavBase64,
            durationMs: Math.round((outFrames / sampleRate) * 1000),
            sampleRate,
            channels: outCh,
        };
    })()`;
}

/**
 * 非标准语音播放修复：
 * - NTQQ 的 `FileApi/isSupportedAudioFile` 仅放行 `\x02#!SILK_V3` 头，
 *   且 `PttService` 调用 `AudioSDKApi/init(filePath, 1)` 时硬编码 `fileType = 1 (SILK)`；
 *   但底层的 `AudioFoundation.dll` 原生完整支持 `fileType = 0 (WAV PCM / IEEE_FLOAT，支持 JUNK 块、进度、拖动、暂停、自动续播)`。
 * - 本模块在主进程拦截 `FileApi/isSupportedAudioFile` 与 `AudioSDKApi/init`：
 *   1. 标准 `\x02#!SILK_V3` (<2MB)：完全透传给原生逻辑；
 *   2. 标准 PCM/Float WAV（如带 28 字节 `JUNK` 头的 FFmpeg WAV）：零转码直接放行，并在 `AudioSDKApi/init` 切为 `fileType = 0`；
 *   3. 缺 `\x02` 前缀的裸 `#!SILK_V3`：直接放行并保持 `fileType = 1`；
 *   4. 异常布局 WAV（奇数块长 / 8/24/32-bit / RF64 / Extensible / 多声道）：纯 Node 毫秒级重打包为标准 44 字节 PCM16 WAV 缓存播放；
 *   5. MP3 / OGG / Opus / M4A / AAC / FLAC / WebM / AIFF / ADPCM WAV 等非标格式：
 *      优先使用 Chromium 内置 `OfflineAudioContext.decodeAudioData`（零外部依赖）转码为标准 PCM16 WAV 缓存，
 *      若遇 AMR 等 Chromium 不支持编码则尝试系统 `ffmpeg` 兜底。
 */
export class VoiceFixFeature implements MainFeature {
    readonly id = "voice-fix";

    private env!: MainFeatureEnv;
    private cacheDir = "";
    private stopSupportIpc: (() => void) | null = null;
    private stopInitIpc: (() => void) | null = null;
    private readonly resolvedCache = new Map<string, ResolvedVoiceEntry>();
    private readonly inFlight = new Map<string, Promise<ResolvedVoiceEntry>>();
    private ffmpegAvailable: boolean | null = null;
    private pruning = false;
    private disposed = false;

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;
        this.cacheDir = path.join(ctx.dataDir, "ptt-audio-cache");
        void this.pruneDiskCache();

        this.stopSupportIpc = ctx.ipc.intercept(
            /(?:^|\/)(?:FileApi|Fs)\/isSupportedAudioFile$/i,
            {
                onRequest: async (args, ipcCtx) => {
                    await this.handleIsSupportedAudioFile(args, ipcCtx);
                },
            },
            { priority: -10 },
        );

        this.stopInitIpc = ctx.ipc.intercept(
            /(?:^|\/)(?:AudioSDKApi|AudioSDK)\/init$/i,
            {
                onRequest: async (args, ipcCtx) => {
                    await this.handleAudioSdkInit(args, ipcCtx);
                },
            },
            { priority: -10 },
        );
    }

    dispose(): void {
        this.disposed = true;
        this.stopSupportIpc?.();
        this.stopSupportIpc = null;
        this.stopInitIpc?.();
        this.stopInitIpc = null;
        this.resolvedCache.clear();
        this.inFlight.clear();
    }

    private isEnabled(): boolean {
        const mt = this.env.config.peek().mediaTools;
        return mt.enabled && mt.fixNonStandardVoice;
    }

    private async handleIsSupportedAudioFile(
        args: unknown[],
        ipcCtx: CloverIpcCallContext,
    ): Promise<void> {
        if (!this.isEnabled()) {
            return;
        }
        const filePath = extractSupportCheckPath(args);
        if (!filePath || !path.isAbsolute(filePath)) {
            return;
        }
        const resolved = await this.resolvePlayableVoice(filePath, ipcCtx.webContentsId);
        if (resolved.status === "ready") {
            ipcCtx.respond(true);
        }
    }

    private async handleAudioSdkInit(
        args: unknown[],
        ipcCtx: CloverIpcCallContext,
    ): Promise<void> {
        if (!this.isEnabled()) {
            return;
        }
        const loc = extractPathArgLocation(args);
        if (!loc || !path.isAbsolute(loc.filePath)) {
            return;
        }
        const resolved = await this.resolvePlayableVoice(loc.filePath, ipcCtx.webContentsId);
        if (resolved.status !== "ready") {
            return;
        }
        loc.container[loc.pathIndex] = resolved.targetPath;
        loc.container[loc.typeIndex] = resolved.fileType;
        this.env.ctx.logger.debug(
            `VoiceFix init rewrite (${resolved.kind}): ${path.basename(loc.filePath)} -> ${path.basename(resolved.targetPath)} (fileType=${resolved.fileType})`,
        );
    }

    private setMemoryCache(key: string, entry: ResolvedVoiceEntry): void {
        if (this.disposed) {
            return;
        }
        this.resolvedCache.delete(key);
        this.resolvedCache.set(key, entry);
        while (this.resolvedCache.size > MAX_MEMORY_ENTRIES) {
            const oldestKey = this.resolvedCache.keys().next().value;
            if (oldestKey === undefined) {
                break;
            }
            this.resolvedCache.delete(oldestKey);
        }
    }

    private async resolvePlayableVoice(
        filePath: string,
        preferredWebContentsId: number,
    ): Promise<ResolvedVoiceEntry> {
        let st;
        try {
            st = await fs.stat(filePath);
        }
        catch {
            return {
                status: "unsupported",
                size: 0,
                mtimeMs: 0,
                targetPath: filePath,
                fileType: 1,
                kind: "unknown",
                cachedAt: Date.now(),
            };
        }
        if (!st.isFile() || st.size < 4 || st.size > VOICE_FIX_MAX_BYTES) {
            return {
                status: "unsupported",
                size: st.size,
                mtimeMs: st.mtimeMs,
                targetPath: filePath,
                fileType: 1,
                kind: "unknown",
                cachedAt: Date.now(),
            };
        }

        const normKey = normalizePathKey(filePath);
        const cached = this.resolvedCache.get(normKey);
        if (cached && cached.size === st.size && cached.mtimeMs === st.mtimeMs) {
            if (cached.status === "passthrough") {
                return cached;
            }
            if (cached.status === "unsupported") {
                if (Date.now() - cached.cachedAt < NEGATIVE_CACHE_TTL_MS) {
                    return cached;
                }
            }
            else if (cached.status === "ready") {
                if (cached.targetPath === filePath) {
                    return cached;
                }
                try {
                    const cst = await fs.stat(cached.targetPath);
                    if (cst.isFile() && cst.size > 44) {
                        return cached;
                    }
                }
                catch {}
            }
        }

        const flightKey = `${normKey}:${st.size}:${Math.trunc(st.mtimeMs)}`;
        const existingFlight = this.inFlight.get(flightKey);
        if (existingFlight) {
            return existingFlight;
        }

        const job = this.preparePlayableVoice(filePath, st.size, st.mtimeMs, preferredWebContentsId)
            .then(entry => {
                this.setMemoryCache(normKey, entry);
                return entry;
            })
            .catch(err => {
                this.env.ctx.logger.warn(
                    `VoiceFix prepare failed (${path.basename(filePath)}): ${err instanceof Error ? err.message : String(err)}`,
                );
                const fallback: ResolvedVoiceEntry = {
                    status: "unsupported",
                    size: st.size,
                    mtimeMs: st.mtimeMs,
                    targetPath: filePath,
                    fileType: 1,
                    kind: "unknown",
                    cachedAt: Date.now(),
                };
                this.setMemoryCache(normKey, fallback);
                return fallback;
            })
            .finally(() => {
                this.inFlight.delete(flightKey);
            });

        this.inFlight.set(flightKey, job);
        return job;
    }

    private async preparePlayableVoice(
        filePath: string,
        size: number,
        mtimeMs: number,
        preferredWebContentsId: number,
    ): Promise<ResolvedVoiceEntry> {
        const now = Date.now();
        const probe = await probeAudioFile(filePath);
        if (!probe) {
            return { status: "unsupported", size, mtimeMs, targetPath: filePath, fileType: 1, kind: "unknown", cachedAt: now };
        }

        // 1. 标准腾讯 SILK 且在 AudioFoundation.dll 2MB 限制内：完全透传给原生
        if (probe.kind === "tencent-silk" && size < AF_SILK_MAX_BYTES) {
            return {
                status: "passthrough",
                size,
                mtimeMs,
                targetPath: filePath,
                fileType: 1,
                kind: probe.kind,
                cachedAt: now,
            };
        }

        // 2. 裸 #!SILK_V3（缺前缀 0x02）且 < 2MB：AudioFoundation.dll 会自动扫描 #!SILK_V3，直接放行
        if (probe.kind === "bare-silk" && size < AF_SILK_MAX_BYTES) {
            this.env.ctx.logger.info(`VoiceFix: allowing bare SILK_V3 directly (${path.basename(filePath)})`);
            return {
                status: "ready",
                size,
                mtimeMs,
                targetPath: filePath,
                fileType: 1,
                kind: probe.kind,
                cachedAt: now,
            };
        }

        // 3. 原生 AudioFoundation.dll 可直接播放的标准 WAV（含 28B JUNK 等偶数块头）：零转码直接播放
        if (probe.kind === "wav-direct") {
            this.env.ctx.logger.info(
                `VoiceFix: direct native WAV playback (${path.basename(filePath)}, ${probe.wav?.sampleRate}Hz ${probe.wav?.channels}ch ${probe.wav?.bitsPerSample}bit)`,
            );
            return {
                status: "ready",
                size,
                mtimeMs,
                targetPath: filePath,
                fileType: 0,
                kind: probe.kind,
                cachedAt: now,
            };
        }

        // 4. 明确非音频（图片/文档/压缩包等）直接拒绝
        if (probe.kind === "non-audio") {
            return { status: "unsupported", size, mtimeMs, targetPath: filePath, fileType: 1, kind: probe.kind, cachedAt: now };
        }

        // 5. 对于未知头，仅排除明显文本/HTML/JSON 后才尝试兜底解码
        if (probe.kind === "unknown") {
            const head = await this.readSmallHead(filePath, 64);
            if (!head || looksLikeTextOrMarkup(head)) {
                return { status: "unsupported", size, mtimeMs, targetPath: filePath, fileType: 1, kind: "unknown", cachedAt: now };
            }
        }

        // 5. 先查磁盘 WAV 缓存
        const cacheKey = crypto
            .createHash("sha256")
            .update(`${normalizePathKey(filePath)}|${size}|${Math.trunc(mtimeMs)}`)
            .digest("hex")
            .slice(0, 24);
        const cachedWavPath = path.join(this.cacheDir, `${cacheKey}.wav`);
        try {
            const cst = await fs.stat(cachedWavPath);
            if (cst.isFile() && cst.size > 44) {
                return {
                    status: "ready",
                    size,
                    mtimeMs,
                    targetPath: cachedWavPath,
                    fileType: 0,
                    kind: probe.kind,
                    cachedAt: now,
                };
            }
        }
        catch {}

        // 6. 纯 Node 快速重打包非标 PCM/Float WAV
        if (probe.kind === "wav-repack" && probe.wav) {
            try {
                const wavBuf = await repackWavToCleanPcm16(filePath, probe.wav);
                if (wavBuf.byteLength > 44) {
                    await this.writeWavCacheAtomically(cachedWavPath, wavBuf);
                    this.env.ctx.logger.info(
                        `VoiceFix: repacked WAV in Node (${path.basename(filePath)} -> ${path.basename(cachedWavPath)}, ${wavBuf.byteLength}B)`,
                    );
                    return {
                        status: "ready",
                        size,
                        mtimeMs,
                        targetPath: cachedWavPath,
                        fileType: 0,
                        kind: probe.kind,
                        cachedAt: now,
                    };
                }
            }
            catch (err) {
                this.env.ctx.logger.debug(`VoiceFix pure-Node WAV repack failed, falling back to transcoder: ${String(err)}`);
            }
        }

        // 7. 跨格式转码为标准 44 字节 16-bit PCM WAV
        const transcoded = await this.transcodeToCleanWav(
            filePath,
            size,
            probe.kind,
            probe.trimLeadingBytes ?? 0,
            cachedWavPath,
            preferredWebContentsId,
        );
        if (transcoded) {
            return {
                status: "ready",
                size,
                mtimeMs,
                targetPath: cachedWavPath,
                fileType: 0,
                kind: probe.kind,
                cachedAt: now,
            };
        }

        return {
            status: "unsupported",
            size,
            mtimeMs,
            targetPath: filePath,
            fileType: 1,
            kind: probe.kind,
            cachedAt: now,
        };
    }

    private async readSmallHead(filePath: string, bytes: number): Promise<Buffer | null> {
        let fh: fs.FileHandle | null = null;
        try {
            fh = await fs.open(filePath, "r");
            const buf = Buffer.alloc(bytes);
            const r = await fh.read(buf, 0, bytes, 0);
            return r.bytesRead > 0 ? buf.subarray(0, r.bytesRead) : null;
        }
        catch {
            return null;
        }
        finally {
            await fh?.close().catch(() => undefined);
        }
    }

    private resolveDecodeWebContents(preferredId: number) {
        const { electron, windows } = this.env.ctx;
        if (preferredId > 0) {
            const direct = electron.webContents.fromId(preferredId);
            if (direct && !direct.isDestroyed()) {
                return direct;
            }
        }
        const chatWins = windows.list({ kind: ["main", "chat", "record"] });
        for (const win of chatWins) {
            const wc = win.browserWindow?.webContents;
            if (wc && !wc.isDestroyed()) {
                return wc;
            }
        }
        return null;
    }

    private async transcodeToCleanWav(
        srcPath: string,
        fileSize: number,
        kind: AudioProbeKind,
        trimLeadingBytes: number,
        destWavPath: string,
        preferredWebContentsId: number,
    ): Promise<boolean> {
        // AMR-NB / AMR-WB Chromium 默认无解码器，优先走 ffmpeg；其余格式优先 Chromium 内置 WebAudio
        const preferFfmpegFirst = kind === "amr" || fileSize > CHROMIUM_DECODE_MAX_BYTES;

        if (preferFfmpegFirst) {
            if (await this.transcodeViaFfmpeg(srcPath, destWavPath)) {
                this.env.ctx.logger.info(`VoiceFix: transcoded via ffmpeg (${kind}, ${path.basename(srcPath)})`);
                return true;
            }
        }

        if (fileSize <= CHROMIUM_DECODE_MAX_BYTES) {
            const wavBuf = await this.decodeViaChromiumWebAudio(srcPath, trimLeadingBytes, preferredWebContentsId);
            if (wavBuf && wavBuf.byteLength > 44) {
                await this.writeWavCacheAtomically(destWavPath, wavBuf);
                this.env.ctx.logger.info(
                    `VoiceFix: transcoded via Chromium WebAudio (${kind}, ${path.basename(srcPath)} -> ${wavBuf.byteLength}B WAV)`,
                );
                return true;
            }
        }

        if (!preferFfmpegFirst) {
            if (await this.transcodeViaFfmpeg(srcPath, destWavPath)) {
                this.env.ctx.logger.info(`VoiceFix: transcoded via ffmpeg fallback (${kind}, ${path.basename(srcPath)})`);
                return true;
            }
        }

        return false;
    }

    private async decodeViaChromiumWebAudio(
        srcPath: string,
        trimLeadingBytes: number,
        preferredWebContentsId: number,
    ): Promise<Buffer | null> {
        const wc = this.resolveDecodeWebContents(preferredWebContentsId);
        if (!wc) {
            return null;
        }
        let rawBytes: Buffer;
        try {
            rawBytes = await fs.readFile(srcPath);
        }
        catch {
            return null;
        }
        if (trimLeadingBytes > 0 && trimLeadingBytes < rawBytes.byteLength) {
            rawBytes = rawBytes.subarray(trimLeadingBytes);
        }
        if (rawBytes.byteLength === 0 || rawBytes.byteLength > CHROMIUM_DECODE_MAX_BYTES) {
            return null;
        }

        const script = buildChromiumDecodeScript(rawBytes.toString("base64"), CHROMIUM_DECODE_TIMEOUT_MS);
        let mainTimer: ReturnType<typeof setTimeout> | null = null;
        try {
            const res = await Promise.race([
                wc.executeJavaScript(script, true) as Promise<ChromiumDecodeResult>,
                new Promise<ChromiumDecodeResult>(resolve => {
                    mainTimer = setTimeout(
                        () => resolve({ ok: false, reason: "main-timeout" }),
                        CHROMIUM_DECODE_TIMEOUT_MS + 2_000,
                    );
                }),
            ]);
            if (!res || !res.ok || typeof res.wavBase64 !== "string" || !res.wavBase64) {
                this.env.ctx.logger.debug(
                    `VoiceFix Chromium decode failed (${path.basename(srcPath)}): ${res?.reason || "unknown"}`,
                );
                return null;
            }
            const wavBuf = Buffer.from(res.wavBase64, "base64");
            if (
                wavBuf.byteLength <= 44
                || wavBuf.toString("ascii", 0, 4) !== "RIFF"
                || wavBuf.toString("ascii", 8, 12) !== "WAVE"
            ) {
                return null;
            }
            return wavBuf;
        }
        catch (err) {
            this.env.ctx.logger.debug(`VoiceFix Chromium executeJavaScript error: ${String(err)}`);
            return null;
        }
        finally {
            if (mainTimer) {
                clearTimeout(mainTimer);
            }
        }
    }

    private async checkFfmpegAvailable(): Promise<boolean> {
        if (this.ffmpegAvailable !== null) {
            return this.ffmpegAvailable;
        }
        try {
            await execFileAsync("ffmpeg", ["-version"], {
                timeout: 3_000,
                windowsHide: true,
            });
            this.ffmpegAvailable = true;
        }
        catch {
            this.ffmpegAvailable = false;
        }
        return this.ffmpegAvailable;
    }

    private async transcodeViaFfmpeg(srcPath: string, destWavPath: string): Promise<boolean> {
        if (!(await this.checkFfmpegAvailable())) {
            return false;
        }
        await fs.mkdir(this.cacheDir, { recursive: true });
        const tmpPath = `${destWavPath}.${process.pid}.${Date.now()}.tmp.wav`;
        try {
            await execFileAsync(
                "ffmpeg",
                [
                    "-y",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-i",
                    srcPath,
                    "-vn",
                    "-ac",
                    "2",
                    "-ar",
                    "44100",
                    "-c:a",
                    "pcm_s16le",
                    "-rf64",
                    "never",
                    "-fflags",
                    "+bitexact",
                    tmpPath,
                ],
                {
                    timeout: FFMPEG_TIMEOUT_MS,
                    windowsHide: true,
                },
            );
            const st = await fs.stat(tmpPath);
            if (!st.isFile() || st.size <= 44) {
                await fs.unlink(tmpPath).catch(() => undefined);
                return false;
            }
            try {
                await fs.rename(tmpPath, destWavPath);
            }
            catch {
                await fs.copyFile(tmpPath, destWavPath);
                await fs.unlink(tmpPath).catch(() => undefined);
            }
            void this.pruneDiskCache();
            return true;
        }
        catch (err) {
            await fs.unlink(tmpPath).catch(() => undefined);
            this.env.ctx.logger.debug(`VoiceFix ffmpeg failed (${path.basename(srcPath)}): ${String(err)}`);
            return false;
        }
    }

    private async writeWavCacheAtomically(destWavPath: string, wavBuf: Buffer): Promise<void> {
        await fs.mkdir(this.cacheDir, { recursive: true });
        const tmpPath = `${destWavPath}.${process.pid}.${Date.now()}.tmp`;
        await fs.writeFile(tmpPath, wavBuf);
        try {
            await fs.rename(tmpPath, destWavPath);
        }
        catch {
            // Windows 目标已存在被并发写入时兜底覆盖
            await fs.copyFile(tmpPath, destWavPath);
            await fs.unlink(tmpPath).catch(() => undefined);
        }
        void this.pruneDiskCache();
    }

    private async pruneDiskCache(): Promise<void> {
        if (this.pruning || !this.cacheDir) {
            return;
        }
        this.pruning = true;
        try {
            const entries = await fs.readdir(this.cacheDir, { withFileTypes: true }).catch(() => []);
            if (entries.length === 0) {
                return;
            }
            const now = Date.now();
            const wavFiles: { fullPath: string; size: number; mtimeMs: number }[] = [];
            for (const entry of entries) {
                if (!entry.isFile()) {
                    continue;
                }
                const fullPath = path.join(this.cacheDir, entry.name);
                let st;
                try {
                    st = await fs.stat(fullPath);
                }
                catch {
                    continue;
                }
                // 清理残留临时文件与超过 7 天的过期缓存
                if (entry.name.includes(".tmp") && now - st.mtimeMs > 60_000) {
                    await fs.unlink(fullPath).catch(() => undefined);
                    continue;
                }
                if (now - st.mtimeMs > DISK_CACHE_MAX_AGE_MS) {
                    await fs.unlink(fullPath).catch(() => undefined);
                    continue;
                }
                if (entry.name.endsWith(".wav")) {
                    wavFiles.push({ fullPath, size: st.size, mtimeMs: st.mtimeMs });
                }
            }
            wavFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
            let totalBytes = 0;
            for (let i = 0; i < wavFiles.length; i += 1) {
                const item = wavFiles[i];
                totalBytes += item.size;
                if (i >= DISK_CACHE_MAX_FILES || totalBytes > DISK_CACHE_MAX_BYTES) {
                    await fs.unlink(item.fullPath).catch(() => undefined);
                }
            }
        }
        catch {}
        finally {
            this.pruning = false;
        }
    }
}
