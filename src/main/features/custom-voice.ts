import type {
    PickAudioFileResult,
    SendCustomVoiceRequest,
    SendCustomVoiceResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { promisify } from "node:util";
import { seg } from "@clovernt/sdk";
import { encode as encodeSilk, getDuration as getSilkDuration, isSilk } from "silk-wasm";
import { BRIDGE_RPC } from "../../shared";
import { probeAudioFile } from "./voice-fix-audio";

const execFileAsync = promisify(execFile);

const MAX_INPUT_AUDIO_BYTES = 24 * 1024 * 1024;
const SILK_SAMPLE_RATE = 24_000;
const MAX_VOICE_SECONDS = 300;
const CHROMIUM_DECODE_TIMEOUT_MS = 20_000;
const TEMP_CLEANUP_DELAY_MS = 45_000;

interface ChromiumPcmDecodeResult {
    ok: boolean;
    pcmBase64?: string;
    durationMs?: number;
    reason?: string;
}

function buildChromiumPcm24kScript(
    base64Audio: string,
    trimStartSec: number,
    trimEndSec: number,
    timeoutMs: number,
): string {
    return `(async () => {
        const b64 = ${JSON.stringify(base64Audio)};
        const trimStart = ${Number.isFinite(trimStartSec) && trimStartSec > 0 ? trimStartSec : 0};
        const trimEnd = ${Number.isFinite(trimEndSec) && trimEndSec > 0 ? trimEndSec : 0};
        const timeoutMs = ${Math.trunc(timeoutMs)};
        const targetRate = ${SILK_SAMPLE_RATE};
        const maxSec = ${MAX_VOICE_SECONDS};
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
        const decodeCtx = new Ctor(1, 1, targetRate);
        let timerId = 0;
        const decodePromise = decodeCtx.decodeAudioData(src.buffer.slice(0));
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
            return { ok: false, reason: "empty-audio" };
        }

        const totalSec = decoded.duration || (decoded.length / (decoded.sampleRate || targetRate));
        const startSec = Math.min(Math.max(0, trimStart), Math.max(0, totalSec - 0.1));
        const endSec = trimEnd > startSec
            ? Math.min(trimEnd, totalSec, startSec + maxSec)
            : Math.min(totalSec, startSec + maxSec);
        const segDur = Math.max(0.1, endSec - startSec);
        const outFrames = Math.max(Math.ceil(targetRate * 0.1), Math.ceil(segDur * targetRate));

        const resampleCtx = new Ctor(1, outFrames, targetRate);
        const bufferSource = resampleCtx.createBufferSource();
        bufferSource.buffer = decoded;
        bufferSource.connect(resampleCtx.destination);
        bufferSource.start(0, startSec, segDur);
        const rendered = await resampleCtx.startRendering();
        const ch = rendered.getChannelData(0);

        const pcm = new Uint8Array(ch.length * 2);
        const view = new DataView(pcm.buffer);
        for (let i = 0; i < ch.length; i += 1) {
            const s = ch[i];
            const clamped = !Number.isFinite(s) ? 0 : s >= 1 ? 32767 : s <= -1 ? -32768 : (s < 0 ? Math.round(s * 32768) : Math.round(s * 32767));
            view.setInt16(i * 2, clamped, true);
        }

        let pcmBase64;
        if (typeof pcm.toBase64 === "function") {
            pcmBase64 = pcm.toBase64();
        } else {
            const parts = [];
            const chunkSize = 0x8000;
            for (let i = 0; i < pcm.length; i += chunkSize) {
                parts.push(String.fromCharCode.apply(null, pcm.subarray(i, i + chunkSize)));
            }
            pcmBase64 = btoa(parts.join(""));
        }

        return {
            ok: true,
            pcmBase64,
            durationMs: Math.round((ch.length / targetRate) * 1000),
        };
    })()`;
}

/**
 * #2 自定义音频直发语音条（私聊 + 群聊）：
 * - 支持 MP3 / WAV / OGG / Opus / M4A / AAC / FLAC / WebM / SILK / AMR 等格式
 * - 内置零依赖 Chromium OfflineAudioContext 24kHz 重采样 + silk-wasm 编码为标准 `\x02#!SILK_V3`
 * - AMR 等浏览器不支持解码的格式自动回退系统 `ffmpeg`
 * - 通过 `ctx.nt.msg.sendMessage(peer, seg.record(...))` 发送为原生 QQ 语音条
 */
export class CustomVoiceFeature implements MainFeature {
    readonly id = "custom-voice";

    private env!: MainFeatureEnv;
    private tmpDir = "";
    private ffmpegAvailable: boolean | null = null;
    private readonly cleanupTimers = new Set<ReturnType<typeof setTimeout>>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;
        this.tmpDir = path.join(ctx.dataDir, "custom-voice-tmp");
        void this.cleanTmpDir();

        ctx.bridge.handle(
            BRIDGE_RPC.PICK_AUDIO_FILE,
            async (): Promise<PickAudioFileResult> => this.pickAudioFile(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SEND_CUSTOM_VOICE,
            async (req: SendCustomVoiceRequest): Promise<SendCustomVoiceResult> =>
                this.sendCustomVoice(req),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        for (const t of this.cleanupTimers) {
            clearTimeout(t);
        }
        this.cleanupTimers.clear();
        void this.cleanTmpDir();
    }

    private async cleanTmpDir(): Promise<void> {
        if (!this.tmpDir) {
            return;
        }
        await fs.rm(this.tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }

    private scheduleDelete(filePath: string): void {
        const timer = setTimeout(() => {
            this.cleanupTimers.delete(timer);
            void fs.unlink(filePath).catch(() => undefined);
        }, TEMP_CLEANUP_DELAY_MS);
        timer.unref?.();
        this.cleanupTimers.add(timer);
    }

    private async pickAudioFile(): Promise<PickAudioFileResult> {
        const { ctx } = this.env;
        if (!ctx.env.hasUI) {
            return { ok: false, error: "当前无界面环境，无法打开文件选择器" };
        }
        try {
            const electron = ctx.electron;
            const res = await electron.dialog.showOpenDialog({
                title: "选择要发送为语音条的音频文件",
                properties: ["openFile"],
                filters: [
                    {
                        name: "音频文件",
                        extensions: ["mp3", "wav", "ogg", "opus", "m4a", "aac", "flac", "webm", "silk", "slk", "amr"],
                    },
                    { name: "所有文件", extensions: ["*"] },
                ],
            });
            if (res.canceled || !res.filePaths?.[0]) {
                return { ok: false, canceled: true };
            }
            const filePath = res.filePaths[0];
            const st = await fs.stat(filePath);
            if (!st.isFile()) {
                return { ok: false, error: "所选路径不是有效文件" };
            }
            if (st.size > MAX_INPUT_AUDIO_BYTES) {
                return { ok: false, error: "音频文件超过 24 MB 限制" };
            }
            return {
                ok: true,
                filePath,
                fileName: path.basename(filePath),
                fileSize: st.size,
            };
        }
        catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
    }

    private resolveDecodeWebContents(): Electron.WebContents | null {
        try {
            const all = this.env.ctx.electron.webContents.getAllWebContents();
            const ranked = all
                .filter(wc => !wc.isDestroyed())
                .sort((a, b) => {
                    const score = (url: string): number => {
                        if (url.includes("#/main"))
                            return 0;
                        if (url.includes("#/chat"))
                            return 1;
                        if (url.startsWith("app://"))
                            return 2;
                        return 3;
                    };
                    return score(a.getURL()) - score(b.getURL());
                });
            return ranked[0] ?? null;
        }
        catch {
            return null;
        }
    }

    private async decodeToPcm24kViaChromium(
        rawBytes: Buffer,
        trimStartSec: number,
        trimEndSec: number,
    ): Promise<{ pcm: Buffer; durationMs: number } | null> {
        const wc = this.resolveDecodeWebContents();
        if (!wc) {
            return null;
        }
        const script = buildChromiumPcm24kScript(
            rawBytes.toString("base64"),
            trimStartSec,
            trimEndSec,
            CHROMIUM_DECODE_TIMEOUT_MS,
        );
        let timer: ReturnType<typeof setTimeout> | null = null;
        try {
            const res = await Promise.race([
                wc.executeJavaScript(script, true) as Promise<ChromiumPcmDecodeResult>,
                new Promise<ChromiumPcmDecodeResult>(resolve => {
                    timer = setTimeout(
                        () => resolve({ ok: false, reason: "timeout" }),
                        CHROMIUM_DECODE_TIMEOUT_MS + 2_000,
                    );
                }),
            ]);
            if (!res?.ok || !res.pcmBase64) {
                return null;
            }
            const pcm = Buffer.from(res.pcmBase64, "base64");
            if (pcm.byteLength < 64) {
                return null;
            }
            return {
                pcm,
                durationMs: Math.max(100, res.durationMs || Math.round((pcm.byteLength / (SILK_SAMPLE_RATE * 2)) * 1000)),
            };
        }
        catch {
            return null;
        }
        finally {
            if (timer) {
                clearTimeout(timer);
            }
        }
    }

    private async checkFfmpegAvailable(): Promise<boolean> {
        if (this.ffmpegAvailable !== null) {
            return this.ffmpegAvailable;
        }
        try {
            await execFileAsync("ffmpeg", ["-version"], { timeout: 3_000, windowsHide: true });
            this.ffmpegAvailable = true;
        }
        catch {
            this.ffmpegAvailable = false;
        }
        return this.ffmpegAvailable;
    }

    private async decodeToPcm24kViaFfmpeg(
        srcPath: string,
        trimStartSec: number,
        trimEndSec: number,
    ): Promise<{ pcm: Buffer; durationMs: number } | null> {
        if (!(await this.checkFfmpegAvailable())) {
            return null;
        }
        await fs.mkdir(this.tmpDir, { recursive: true });
        const outPcm = path.join(this.tmpDir, `pcm_${process.pid}_${Date.now()}.pcm`);
        const args = ["-y", "-v", "error"];
        if (trimStartSec > 0) {
            args.push("-ss", String(trimStartSec));
        }
        args.push("-i", srcPath);
        if (trimEndSec > trimStartSec) {
            args.push("-t", String(Math.min(MAX_VOICE_SECONDS, trimEndSec - trimStartSec)));
        }
        else {
            args.push("-t", String(MAX_VOICE_SECONDS));
        }
        args.push("-ac", "1", "-ar", String(SILK_SAMPLE_RATE), "-f", "s16le", outPcm);
        try {
            await execFileAsync("ffmpeg", args, { timeout: 20_000, windowsHide: true });
            const pcm = await fs.readFile(outPcm);
            if (pcm.byteLength < 64) {
                return null;
            }
            return {
                pcm,
                durationMs: Math.round((pcm.byteLength / (SILK_SAMPLE_RATE * 2)) * 1000),
            };
        }
        catch {
            return null;
        }
        finally {
            void fs.unlink(outPcm).catch(() => undefined);
        }
    }

    private async sendCustomVoice(
        req: SendCustomVoiceRequest,
    ): Promise<SendCustomVoiceResult> {
        const { ctx } = this.env;
        const chatType = Number(req?.chatType) || 0;
        const peerUid = typeof req?.peerUid === "string" ? req.peerUid.trim() : "";
        const guildId = typeof req?.guildId === "string" ? req.guildId.trim() : "";
        const filePath = typeof req?.filePath === "string" ? req.filePath.trim() : "";
        const trimStartSec = Math.max(0, Number(req?.trimStartSec) || 0);
        const trimEndSec = Math.max(0, Number(req?.trimEndSec) || 0);
        const wantsTrim = trimStartSec > 0 || trimEndSec > 0;

        if (!peerUid || (chatType !== 1 && chatType !== 2 && chatType !== 100)) {
            return { ok: false, error: "无法识别当前聊天会话（仅支持群聊与私聊）" };
        }
        if (!filePath || !path.isAbsolute(filePath)) {
            return { ok: false, error: "请选择有效的本地音频文件" };
        }

        let rawBytes: Buffer;
        try {
            const st = await fs.stat(filePath);
            if (!st.isFile() || st.size < 8) {
                return { ok: false, error: "音频文件为空或不存在" };
            }
            if (st.size > MAX_INPUT_AUDIO_BYTES) {
                return { ok: false, error: "音频文件超过 24 MB 上限" };
            }
            rawBytes = await fs.readFile(filePath);
        }
        catch (err) {
            return { ok: false, error: `读取音频文件失败：${err instanceof Error ? err.message : String(err)}` };
        }

        await fs.mkdir(this.tmpDir, { recursive: true });
        const destSilkPath = path.join(this.tmpDir, `voice_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.silk`);

        let silkBuf: Uint8Array;
        let durationSec = 1;
        let encoder: SendCustomVoiceResult["encoder"] = "silk-wasm";

        const probed = await probeAudioFile(filePath).catch(() => null);

        if (!wantsTrim && (isSilk(rawBytes) || probed?.kind === "tencent-silk" || probed?.kind === "bare-silk")) {
            // 已经是 SILK V3：确保以标准 0x02 前缀开头直接透传
            if (rawBytes[0] === 0x02 && rawBytes.subarray(1, 10).toString("ascii") === "#!SILK_V3") {
                silkBuf = rawBytes;
            }
            else if (rawBytes.subarray(0, 9).toString("ascii") === "#!SILK_V3") {
                silkBuf = Buffer.concat([Buffer.from([0x02]), rawBytes]);
            }
            else if (rawBytes.subarray(1, 10).toString("ascii") === "#!SILK_V3") {
                silkBuf = Buffer.concat([Buffer.from([0x02]), rawBytes.subarray(1)]);
            }
            else {
                silkBuf = rawBytes;
            }
            const ms = getSilkDuration(silkBuf, 20);
            durationSec = Math.max(1, Math.round(ms / 1000));
            encoder = "passthrough-silk";
        }
        else {
            const preferFfmpeg = probed?.kind === "amr";
            let decoded: { pcm: Buffer; durationMs: number } | null = null;
            if (preferFfmpeg) {
                decoded = await this.decodeToPcm24kViaFfmpeg(filePath, trimStartSec, trimEndSec);
                if (decoded) {
                    encoder = "ffmpeg-silk";
                }
            }
            if (!decoded) {
                decoded = await this.decodeToPcm24kViaChromium(rawBytes, trimStartSec, trimEndSec);
            }
            if (!decoded && !preferFfmpeg) {
                decoded = await this.decodeToPcm24kViaFfmpeg(filePath, trimStartSec, trimEndSec);
                if (decoded) {
                    encoder = "ffmpeg-silk";
                }
            }
            if (!decoded) {
                return {
                    ok: false,
                    error: "无法解码该音频文件（如为 AMR 等特殊格式，请安装系统 ffmpeg 后重试）",
                };
            }

            try {
                const encoded = await encodeSilk(decoded.pcm, SILK_SAMPLE_RATE);
                if (!encoded?.data || encoded.data.byteLength < 12) {
                    return { ok: false, error: "SILK 语音编码失败" };
                }
                // 确保包含腾讯 0x02 前缀
                silkBuf = encoded.data[0] === 0x02
                    ? encoded.data
                    : Buffer.concat([Buffer.from([0x02]), Buffer.from(encoded.data)]);
                durationSec = Math.max(1, Math.round((encoded.duration || decoded.durationMs) / 1000));
            }
            catch (err) {
                return {
                    ok: false,
                    error: `SILK 编码失败：${err instanceof Error ? err.message : String(err)}`,
                };
            }
        }

        try {
            await fs.writeFile(destSilkPath, silkBuf);
            this.scheduleDelete(destSilkPath);

            // 私聊若传入的是纯数字 QQ 号而非 u_xxx，先解析 uid
            let resolvedPeerUid = peerUid;
            if (chatType === 1 && /^\d+$/.test(peerUid)) {
                try {
                    const uid = await ctx.nt.user.resolveUid(peerUid);
                    if (uid) {
                        resolvedPeerUid = uid;
                    }
                }
                catch {}
            }

            await ctx.nt.msg.sendMessage(
                { chatType, peerUid: resolvedPeerUid, guildId },
                seg.record(destSilkPath, durationSec),
            );
            ctx.logger.info(
                `Sent custom voice (${encoder}, ${durationSec}s, ${silkBuf.byteLength}B) to chatType=${chatType} peer=${resolvedPeerUid}`,
            );
            return {
                ok: true,
                durationSec,
                fileSize: silkBuf.byteLength,
                encoder,
            };
        }
        catch (err) {
            return {
                ok: false,
                error: `发送语音失败：${err instanceof Error ? err.message : String(err)}`,
            };
        }
    }
}
