import type { CloverIpcCallContext } from "@clovernt/sdk";
import type { ShortVideoStatusEventPayload } from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import * as crypto from "node:crypto";
import * as fsSync from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { BRIDGE_RPC, BRIDGE_STREAM } from "../../shared";
import { inspectMp4Video, isShortVideoCandidatePath } from "./short-video-mp4";

const SUPPORTED_CHAT_TYPES = new Set([1, 2, 100]);
const BYPASS_TTL_MS = 4_000;
const THUMB_MAX_EDGE = 720;
const THUMB_CAPTURE_TIMEOUT_MS = 6_000;
const TRACKED_VIDEO_TTL_MS = 10 * 60_000;
const MAX_TRACKED_VIDEOS = 64;

interface SendMsgEnvelope {
    chatType: number;
    peerUid: string;
    msgElements: unknown[];
}

interface CapturedVideoProbe {
    ok: boolean;
    width: number;
    height: number;
    duration: number;
    dataUrl: string;
    reason?: string;
}

interface CapturedThumbnail {
    jpegBuf: Buffer;
    thumbMd5: string;
    width: number;
    height: number;
    duration: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asStr(value: unknown): string {
    if (typeof value === "string") {
        return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    return "";
}

function asInt(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function extractSendMsgEnvelope(args: unknown[]): SendMsgEnvelope | null {
    let rawPeer: unknown = null;
    let rawElements: unknown = null;

    if (args.length >= 1 && isRecord(args[0]) && Array.isArray(args[0].msgElements)) {
        rawPeer = args[0].peer;
        rawElements = args[0].msgElements;
    }
    else if (args.length >= 3 && isRecord(args[1]) && Array.isArray(args[2])) {
        rawPeer = args[1];
        rawElements = args[2];
    }
    else {
        for (const arg of args) {
            if (isRecord(arg) && Array.isArray(arg.msgElements) && isRecord(arg.peer)) {
                rawPeer = arg.peer;
                rawElements = arg.msgElements;
                break;
            }
            if (Array.isArray(arg) && arg.length === 1 && isRecord(arg[0]) && Array.isArray(arg[0].msgElements)) {
                rawPeer = arg[0].peer;
                rawElements = arg[0].msgElements;
                break;
            }
        }
    }

    if (!isRecord(rawPeer) || !Array.isArray(rawElements) || rawElements.length === 0) {
        return null;
    }

    const chatType = asInt(rawPeer.chatType);
    const peerUid = asStr(rawPeer.peerUid);
    if (!SUPPORTED_CHAT_TYPES.has(chatType) || !peerUid) {
        return null;
    }

    return {
        chatType,
        peerUid,
        msgElements: rawElements,
    };
}

function extractFileElementPath(el: unknown): string {
    if (!isRecord(el)) {
        return "";
    }
    const elementType = asInt(el.elementType);
    if (elementType !== 3 && elementType !== 23) {
        return "";
    }
    const fileEl = isRecord(el.fileElement) ? el.fileElement : null;
    if (!fileEl) {
        return "";
    }
    return asStr(fileEl.filePath);
}

function toAppImgUrl(filePath: string): string {
    const normalized = filePath.replace(/\\/g, "/");
    const encoded = normalized
        .split("/")
        .map((segment, idx) => (
            idx === 0 && /^[A-Za-z]:$/.test(segment)
                ? segment
                : encodeURIComponent(segment)
        ))
        .join("/");
    return `appimg://${encoded}`;
}

function computeFileMd5Stream(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash("md5");
        const stream = fsSync.createReadStream(filePath);
        stream.on("data", chunk => hash.update(chunk));
        stream.on("error", reject);
        stream.on("end", () => resolve(hash.digest("hex").toLowerCase()));
    });
}

function parseKernelStringPath(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }
    try {
        const parsed: unknown = JSON.parse(trimmed);
        if (typeof parsed === "string") {
            return parsed.trim();
        }
        if (isRecord(parsed)) {
            for (const key of ["path", "filePath", "result"]) {
                if (typeof parsed[key] === "string" && parsed[key].trim()) {
                    return parsed[key].trim();
                }
            }
        }
    }
    catch {
        if (path.isAbsolute(trimmed)) {
            return trimmed;
        }
    }
    return "";
}

function buildThumbCaptureScript(appimgUrl: string, maxEdge: number, timeoutMs: number): string {
    return `(async () => {
        const src = ${JSON.stringify(appimgUrl)};
        const maxEdge = ${Math.trunc(maxEdge)};
        const timeoutMs = ${Math.trunc(timeoutMs)};
        return new Promise(resolve => {
            const video = document.createElement("video");
            video.muted = true;
            video.playsInline = true;
            video.preload = "auto";
            let settled = false;
            const finish = (res) => {
                if (settled) return;
                settled = true;
                clearTimeout(overallTimer);
                clearTimeout(seekTimer);
                try {
                    video.pause();
                    video.removeAttribute("src");
                    video.load();
                } catch {}
                resolve(res);
            };
            const captureFrame = () => {
                try {
                    const vw = video.videoWidth || 0;
                    const vh = video.videoHeight || 0;
                    if (vw <= 0 || vh <= 0) {
                        finish({ ok: false, width: 0, height: 0, duration: 0, dataUrl: "", reason: "zero-dimensions" });
                        return;
                    }
                    const scale = Math.min(1, maxEdge / Math.max(vw, vh));
                    const cw = Math.max(2, Math.round(vw * scale));
                    const ch = Math.max(2, Math.round(vh * scale));
                    const canvas = document.createElement("canvas");
                    canvas.width = cw;
                    canvas.height = ch;
                    const ctx2d = canvas.getContext("2d");
                    if (!ctx2d) {
                        finish({ ok: false, width: vw, height: vh, duration: video.duration || 0, dataUrl: "", reason: "no-2d-ctx" });
                        return;
                    }
                    ctx2d.drawImage(video, 0, 0, cw, ch);
                    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
                    if (!dataUrl || !dataUrl.startsWith("data:image/jpeg;base64,")) {
                        finish({ ok: false, width: vw, height: vh, duration: video.duration || 0, dataUrl: "", reason: "empty-jpeg" });
                        return;
                    }
                    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
                    finish({ ok: true, width: cw, height: ch, duration, dataUrl });
                } catch (err) {
                    finish({ ok: false, width: 0, height: 0, duration: 0, dataUrl: "", reason: String(err) });
                }
            };
            let seekTimer = null;
            const overallTimer = setTimeout(() => {
                if (video.readyState >= 2 && video.videoWidth > 0) {
                    captureFrame();
                } else {
                    finish({ ok: false, width: 0, height: 0, duration: 0, dataUrl: "", reason: "timeout" });
                }
            }, timeoutMs);
            video.addEventListener("loadeddata", () => {
                const dur = Number.isFinite(video.duration) ? video.duration : 0;
                const seekTarget = dur >= 0.6 ? Math.min(0.25, dur * 0.1) : 0;
                if (seekTarget > 0.04) {
                    seekTimer = setTimeout(() => captureFrame(), 1200);
                    video.addEventListener("seeked", () => {
                        clearTimeout(seekTimer);
                        captureFrame();
                    }, { once: true });
                    try {
                        video.currentTime = seekTarget;
                        return;
                    } catch {
                        clearTimeout(seekTimer);
                    }
                }
                captureFrame();
            }, { once: true });
            video.addEventListener("error", () => {
                finish({
                    ok: false,
                    width: 0,
                    height: 0,
                    duration: 0,
                    dataUrl: "",
                    reason: "media-error:" + (video.error ? video.error.code : "unknown"),
                });
            }, { once: true });
            video.src = src;
        });
    })()`;
}

/**
 * 发视频优先小视频：
 * - 拦截 `nodeIKernelMsgService/sendMsg` 中待发送的 MP4/M4V 视频文件（elementType 3 / 23）
 * - 纯 TS 流式校验 MP4 容器与 H.264/HEVC 编码，并借助当前聊天窗口 Chromium 解码首帧封面与时长
 * - 通过 NTKernel `getRichMediaFilePathForGuild` 获取规范的 `Video/Ori/{md5}.mp4` 与 `Video/Thumb/{md5}_0.png` 路径，
 *   将视频与封面写入对应缓存位置后原地替换为原生 `elementType: 5` (`videoElement`) 交由 QQNT 原生管线发送
 * - 任意前置校验或准备失败时保持原 `fileElement` 不动，无缝回退为文件视频
 */
export class ShortVideoFeature implements MainFeature {
    readonly id = "short-video";

    private env!: MainFeatureEnv;
    private stopIpc: (() => void) | null = null;
    private stopPush: (() => void) | null = null;
    private bypassUntil = 0;
    private probeDir = "";
    private readonly convertedVideos = new Map<string, number>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;
        this.probeDir = path.join(ctx.dataDir, "short-video-probe");
        void this.cleanupProbeDir();

        ctx.bridge.createStream(BRIDGE_STREAM.SHORT_VIDEO_STATUS, {
            exposure: "renderer",
            capacity: 32,
            maxBatchSize: 8,
            overflow: "dropOldest",
        });

        ctx.bridge.handle(
            BRIDGE_RPC.BYPASS_SHORT_VIDEO_ONCE,
            (): { ok: boolean } => {
                this.bypassUntil = Date.now() + BYPASS_TTL_MS;
                return { ok: true };
            },
            { exposure: "renderer" },
        );

        this.stopIpc = ctx.ipc.intercept(
            /(?:^|\/)sendMsg$/i,
            {
                onRequest: async (args, ipcCtx) => {
                    await this.handleSendMsg(args, ipcCtx);
                },
            },
            { priority: -10 },
        );

        // 监听 NTKernel 消息状态更新与富媒体上传完成推送，
        // 补齐 PC QQNT VideoElement 仅监听下载完成而不监听上传完成导致进度圈停在 99% 的状态缺口
        this.stopPush = ctx.ipc.onPush(
            /(?:^|\/)(?:onMsgInfoListUpdate|onAddSendMsg|onRichMediaUploadComplete)$/i,
            (payload, pushCtx) => {
                this.handleKernelPush(payload, pushCtx.command);
            },
        );
    }

    dispose(): void {
        this.stopIpc?.();
        this.stopIpc = null;
        this.stopPush?.();
        this.stopPush = null;
        this.convertedVideos.clear();
        this.bypassUntil = 0;
        try {
            this.env.ctx.bridge.closeStream(BRIDGE_STREAM.SHORT_VIDEO_STATUS);
        }
        catch {}
        void this.cleanupProbeDir();
    }

    private async cleanupProbeDir(): Promise<void> {
        if (!this.probeDir) {
            return;
        }
        await fs.rm(this.probeDir, { recursive: true, force: true }).catch(() => undefined);
    }

    private trackConvertedVideo(md5: string): void {
        const key = md5.trim().toLowerCase();
        if (!key) {
            return;
        }
        const now = Date.now();
        this.convertedVideos.set(key, now);
        if (this.convertedVideos.size > MAX_TRACKED_VIDEOS) {
            for (const [k, ts] of this.convertedVideos) {
                if (now - ts > TRACKED_VIDEO_TTL_MS || this.convertedVideos.size > MAX_TRACKED_VIDEOS) {
                    this.convertedVideos.delete(k);
                }
            }
        }
    }

    private isTrackedVideo(md5: string): boolean {
        const key = md5.trim().toLowerCase();
        if (!key) {
            return false;
        }
        const ts = this.convertedVideos.get(key);
        if (ts === undefined) {
            return false;
        }
        if (Date.now() - ts > TRACKED_VIDEO_TTL_MS) {
            this.convertedVideos.delete(key);
            return false;
        }
        return true;
    }

    private extractPushMsgRecords(payload: unknown, out: Record<string, unknown>[], depth = 0): void {
        if (depth > 4 || payload === null || payload === undefined) {
            return;
        }
        if (Array.isArray(payload)) {
            for (const item of payload) {
                this.extractPushMsgRecords(item, out, depth + 1);
            }
            return;
        }
        if (!isRecord(payload)) {
            return;
        }
        if (Array.isArray(payload.elements) && (typeof payload.msgId === "string" || typeof payload.msgId === "number")) {
            out.push(payload);
            return;
        }
        for (const key of ["msgList", "msgs", "msgRecord", "payload", "data"]) {
            if (key in payload) {
                this.extractPushMsgRecords(payload[key], out, depth + 1);
            }
        }
    }

    private handleKernelPush(payload: unknown, command: string): void {
        const enabled = this.isEnabled();
        if (!enabled && this.convertedVideos.size === 0) {
            return;
        }
        const lowerCmd = command.toLowerCase();
        if (lowerCmd.includes("onrichmediauploadcomplete")) {
            const items: Record<string, unknown>[] = [];
            const walkUpload = (node: unknown, depth = 0): void => {
                if (depth > 3 || node === null || node === undefined) {
                    return;
                }
                if (Array.isArray(node)) {
                    for (const entry of node) {
                        walkUpload(entry, depth + 1);
                    }
                    return;
                }
                if (!isRecord(node)) {
                    return;
                }
                if ("msgId" in node || "fileMd5" in node || "videoMd5" in node || "msgElementId" in node) {
                    items.push(node);
                    return;
                }
                for (const key of ["notifyInfo", "info", "data", "payload"]) {
                    if (key in node) {
                        walkUpload(node[key], depth + 1);
                    }
                }
            };
            walkUpload(payload);
            for (const info of items) {
                const msgId = asStr(info.msgId);
                const elementId = asStr(info.msgElementId || info.elementId);
                const md5 = asStr(info.videoMd5 || info.fileMd5 || info.md5HexStr).toLowerCase();
                if ((md5 && this.isTrackedVideo(md5)) || (msgId && asInt(info.fileType) === 2)) {
                    this.publishStatus({
                        msgId,
                        elementId,
                        videoMd5: md5,
                        sendStatus: 2,
                    });
                }
            }
            return;
        }

        const records: Record<string, unknown>[] = [];
        this.extractPushMsgRecords(payload, records);
        for (const rec of records) {
            const sendStatus = asInt(rec.sendStatus);
            // 仅关注最终态：2 = 已发送，0 = 发送失败
            if (sendStatus !== 2 && sendStatus !== 0) {
                continue;
            }
            const msgId = asStr(rec.msgId);
            const elements = Array.isArray(rec.elements) ? rec.elements : [];
            for (const rawEl of elements) {
                if (!isRecord(rawEl) || asInt(rawEl.elementType) !== 5 || !isRecord(rawEl.videoElement)) {
                    continue;
                }
                const videoEl = rawEl.videoElement;
                const videoMd5 = asStr(videoEl.videoMd5 || videoEl.originVideoMd5).toLowerCase();
                const isSelf = enabled && asInt(rec.sendType) === 1;
                if (!this.isTrackedVideo(videoMd5) && !isSelf) {
                    continue;
                }
                // 修正已发送小视频的传输状态字段，避免渲染进程残留 99% 上传态
                if (sendStatus === 2) {
                    if (asInt(videoEl.transferStatus) !== 4) {
                        videoEl.transferStatus = 4;
                    }
                    if (asInt(videoEl.progress) > 0 && asInt(videoEl.progress) < 100) {
                        videoEl.progress = 0;
                    }
                }
                this.publishStatus({
                    msgId,
                    elementId: asStr(rawEl.elementId),
                    videoMd5,
                    sendStatus,
                });
            }
        }
    }

    private publishStatus(event: ShortVideoStatusEventPayload): void {
        try {
            this.env.ctx.bridge.pushStream(BRIDGE_STREAM.SHORT_VIDEO_STATUS, event);
        }
        catch {}
    }

    private isEnabled(): boolean {
        const mt = this.env.config.peek().mediaTools;
        return mt.enabled && mt.preferShortVideo;
    }

    private getMaxSizeBytes(): number {
        const mb = this.env.config.peek().mediaTools.shortVideoMaxSizeMB;
        return Math.max(5, Math.min(500, Math.trunc(mb || 100))) * 1024 * 1024;
    }

    private consumeBypassIfActive(): boolean {
        if (this.bypassUntil > Date.now()) {
            this.bypassUntil = 0;
            return true;
        }
        return false;
    }

    private async resolveNtVideoPaths(
        videoMd5: string,
    ): Promise<{ ntVideoPath: string; ntThumbPath: string } | null> {
        const { ctx } = this.env;
        const fileName = `${videoMd5}.mp4`;
        // NTKernel 实测枚举：downloadType = 1 返回 Ori/{md5}.mp4，downloadType = 2 返回 Thumb/{md5}_0.png
        const oriPayload = {
            md5HexStr: videoMd5,
            fileName,
            elementType: 5,
            elementSubType: 0,
            thumbSize: 0,
            needCreate: true,
            downloadType: 1,
            file_type: 0,
        };
        const thumbPayload = {
            ...oriPayload,
            downloadType: 2,
        };

        let ntVideoPath = "";
        let ntThumbPath = "";

        const queryPath = async (
            method: "getRichMediaFilePathForMobileQQSend" | "getRichMediaFilePathForGuild",
            payload: Record<string, unknown>,
        ): Promise<string> => {
            try {
                const direct = await Promise.resolve(
                    ctx.nt.callWrapperService("getMsgService", method, [payload]),
                );
                if (typeof direct === "string" && path.isAbsolute(direct.trim())) {
                    return direct.trim();
                }
            }
            catch {}
            try {
                const raw = await ctx.nt.invokeKernel(
                    "MsgService",
                    method,
                    JSON.stringify([payload]),
                );
                const parsed = parseKernelStringPath(raw);
                if (parsed && path.isAbsolute(parsed)) {
                    return parsed;
                }
            }
            catch {}
            return "";
        };

        for (const method of ["getRichMediaFilePathForMobileQQSend", "getRichMediaFilePathForGuild"] as const) {
            if (!ntVideoPath) {
                const candidate = await queryPath(method, oriPayload);
                if (candidate && candidate.toLowerCase().endsWith(".mp4")) {
                    ntVideoPath = candidate;
                }
            }
            if (!ntThumbPath) {
                const candidate = await queryPath(method, thumbPayload);
                if (candidate && /\.(?:png|jpe?g)$/i.test(candidate)) {
                    ntThumbPath = candidate;
                }
            }
            if (ntVideoPath && ntThumbPath) {
                break;
            }
        }

        // 若 Ori 路径成功但 Thumb 查询为空，按 NTQQ Video/{YYYY-MM}/Thumb/{md5}_0.png 规范推导
        if (ntVideoPath && !ntThumbPath) {
            const monthDir = path.dirname(path.dirname(ntVideoPath));
            ntThumbPath = path.join(monthDir, "Thumb", `${videoMd5}_0.png`);
        }

        if (
            !ntVideoPath
            || !ntThumbPath
            || !ntVideoPath.toLowerCase().endsWith(".mp4")
            || !/\.(?:png|jpe?g)$/i.test(ntThumbPath)
        ) {
            return null;
        }

        return { ntVideoPath, ntThumbPath };
    }

    private async handleSendMsg(
        args: unknown[],
        ipcCtx: CloverIpcCallContext,
    ): Promise<void> {
        if (!this.isEnabled()) {
            return;
        }

        const envelope = extractSendMsgEnvelope(args);
        if (!envelope) {
            return;
        }

        const candidateIndices: number[] = [];
        for (let i = 0; i < envelope.msgElements.length; i += 1) {
            const filePath = extractFileElementPath(envelope.msgElements[i]);
            if (filePath && isShortVideoCandidatePath(filePath)) {
                candidateIndices.push(i);
            }
        }
        if (candidateIndices.length === 0) {
            return;
        }

        if (this.consumeBypassIfActive()) {
            this.env.ctx.logger.debug("ShortVideo: bypassed once by Shift+Send");
            return;
        }

        const maxSizeBytes = this.getMaxSizeBytes();

        for (const idx of candidateIndices) {
            const filePath = extractFileElementPath(envelope.msgElements[idx]);
            if (!filePath) {
                continue;
            }

            try {
                const inspected = await inspectMp4Video(filePath, maxSizeBytes);
                if (!inspected.eligible) {
                    this.env.ctx.logger.debug(
                        `ShortVideo skipped (${path.basename(filePath)}): ${inspected.reason}`,
                    );
                    continue;
                }

                const [videoMd5, thumb] = await Promise.all([
                    computeFileMd5Stream(filePath),
                    this.captureThumbnail(ipcCtx.webContentsId, filePath),
                ]);

                if (!videoMd5 || !thumb) {
                    this.env.ctx.logger.debug(
                        `ShortVideo prepare failed (${path.basename(filePath)}), keeping file element`,
                    );
                    continue;
                }

                const ntPaths = await this.resolveNtVideoPaths(videoMd5);
                if (!ntPaths) {
                    this.env.ctx.logger.warn(
                        `ShortVideo could not resolve NT rich-media path (${path.basename(filePath)}), keeping file element`,
                    );
                    continue;
                }

                const { ntVideoPath, ntThumbPath } = ntPaths;
                await Promise.all([
                    fs.mkdir(path.dirname(ntVideoPath), { recursive: true }),
                    fs.mkdir(path.dirname(ntThumbPath), { recursive: true }),
                ]);

                // 若 Ori 目标路径不是原文件本身且尚未就绪，则拷贝 MP4 至 NT 缓存目录
                const sameVideoPath = path.resolve(filePath).toLowerCase() === path.resolve(ntVideoPath).toLowerCase();
                if (!sameVideoPath) {
                    let alreadyPresent = false;
                    try {
                        const existing = await fs.stat(ntVideoPath);
                        alreadyPresent = existing.isFile() && existing.size === inspected.size;
                    }
                    catch {}
                    if (!alreadyPresent) {
                        await fs.copyFile(filePath, ntVideoPath);
                    }
                }

                // 始终确保 Thumb/{videoMd5}_0.png 真实写入磁盘（NTQQ 缩略图后缀虽为 .png，内部内容为标准 JPEG）
                await fs.writeFile(ntThumbPath, thumb.jpegBuf);

                const duration = Math.max(
                    1,
                    Math.round(thumb.duration || inspected.durationSec || 1),
                );
                const codecFormat = inspected.codec === "hvc1" || inspected.codec === "hev1" ? 1 : 0;

                // 原地替换为原生 elementType: 5 (videoElement)，直接走 QQNT 原生 sendMsg 管线
                envelope.msgElements[idx] = {
                    elementType: 5,
                    elementId: "",
                    videoElement: {
                        filePath: ntVideoPath,
                        fileName: path.basename(ntVideoPath),
                        videoMd5,
                        thumbMd5: thumb.thumbMd5,
                        fileTime: duration,
                        thumbSize: thumb.jpegBuf.byteLength,
                        fileFormat: 2,
                        fileSize: String(inspected.size),
                        thumbWidth: thumb.width,
                        thumbHeight: thumb.height,
                        busiType: 0,
                        subBusiType: 0,
                        thumbPath: new Map([[0, ntThumbPath]]),
                        sourceVideoCodecFormat: codecFormat,
                    },
                };
                this.trackConvertedVideo(videoMd5);

                this.env.ctx.logger.debug(
                    `ShortVideo converted (${path.basename(filePath)} -> ${path.basename(ntVideoPath)}, ${duration}s, ${thumb.width}x${thumb.height})`,
                );
            }
            catch (err) {
                this.env.ctx.logger.warn(
                    `ShortVideo conversion error (${path.basename(filePath)}), falling back to file: ${err instanceof Error ? err.message : String(err)}`,
                );
            }
        }
    }

    private resolveProbeWebContents(preferredId: number) {
        const { electron, windows } = this.env.ctx;
        if (preferredId > 0) {
            const direct = electron.webContents.fromId(preferredId);
            if (direct && !direct.isDestroyed()) {
                return direct;
            }
        }
        const chatWins = windows.list({ kind: ["main", "chat"] });
        for (const win of chatWins) {
            const wc = win.browserWindow?.webContents;
            if (wc && !wc.isDestroyed()) {
                return wc;
            }
        }
        return null;
    }

    private async prepareProbePath(
        filePath: string,
    ): Promise<{ probePath: string; cleanup: () => Promise<void> }> {
        if (!/[#?%]/.test(filePath)) {
            return { probePath: filePath, cleanup: async () => {} };
        }
        await fs.mkdir(this.probeDir, { recursive: true });
        const ext = path.extname(filePath).toLowerCase() || ".mp4";
        const hash = crypto
            .createHash("md5")
            .update(filePath)
            .digest("hex")
            .slice(0, 12);
        const aliasPath = path.join(this.probeDir, `probe_${hash}_${Date.now()}${ext}`);
        try {
            await fs.link(filePath, aliasPath);
        }
        catch {
            try {
                await fs.symlink(filePath, aliasPath);
            }
            catch {
                await fs.copyFile(filePath, aliasPath);
            }
        }
        return {
            probePath: aliasPath,
            cleanup: async () => {
                await fs.unlink(aliasPath).catch(() => undefined);
            },
        };
    }

    private async captureThumbnail(
        webContentsId: number,
        filePath: string,
    ): Promise<CapturedThumbnail | null> {
        const wc = this.resolveProbeWebContents(webContentsId);
        if (!wc) {
            return null;
        }

        let probeTarget: { probePath: string; cleanup: () => Promise<void> };
        try {
            probeTarget = await this.prepareProbePath(filePath);
        }
        catch {
            return null;
        }

        let raw: unknown;
        let mainTimer: ReturnType<typeof setTimeout> | null = null;
        try {
            const script = buildThumbCaptureScript(
                toAppImgUrl(probeTarget.probePath),
                THUMB_MAX_EDGE,
                THUMB_CAPTURE_TIMEOUT_MS,
            );
            raw = await Promise.race([
                wc.executeJavaScript(script, true),
                new Promise<null>(resolve => {
                    mainTimer = setTimeout(() => resolve(null), THUMB_CAPTURE_TIMEOUT_MS + 2_000);
                }),
            ]);
        }
        catch (err) {
            this.env.ctx.logger.debug(
                `ShortVideo executeJavaScript probe failed: ${err instanceof Error ? err.message : String(err)}`,
            );
            return null;
        }
        finally {
            if (mainTimer !== null) {
                clearTimeout(mainTimer);
            }
            await probeTarget.cleanup();
        }

        if (!isRecord(raw) || raw.ok !== true || typeof raw.dataUrl !== "string") {
            return null;
        }
        const probe = raw as unknown as CapturedVideoProbe;
        const prefix = "data:image/jpeg;base64,";
        if (!probe.dataUrl.startsWith(prefix)) {
            return null;
        }

        const jpegBuf = Buffer.from(probe.dataUrl.slice(prefix.length), "base64");
        if (jpegBuf.byteLength < 64) {
            return null;
        }

        const thumbMd5 = crypto.createHash("md5").update(jpegBuf).digest("hex").toLowerCase();
        return {
            jpegBuf,
            thumbMd5,
            width: Math.trunc(probe.width || 0),
            height: Math.trunc(probe.height || 0),
            duration: Number.isFinite(probe.duration) ? probe.duration : 0,
        };
    }
}
