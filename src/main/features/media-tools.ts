import type {
    ExportVoiceAudioRequest,
    ExportVoiceAudioResult,
    GetFileDownloadUrlRequest,
    GetFileDownloadUrlResult,
    TranslateVoiceRequest,
    TranslateVoiceResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { BRIDGE_RPC, normalizeNumericId, normalizeUid } from "../../shared";
import { sanitizeSafeFileName } from "../utils/net-safety";
import { detectAudioExtensionFromFile } from "./voice-fix-audio";

function formatMediaError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "提取文件直链需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口";
    }
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "请求超时，请稍后重试";
    }
    return raw || fallback;
}

function buildVoiceDefaultName(
    rawName: string | undefined,
    sourcePath: string | undefined,
    msgId: string,
    detectedExt?: string,
): string {
    const extFromSrc = sourcePath ? path.extname(sourcePath).toLowerCase() : "";
    const effectiveExt = (detectedExt && /^\.[a-z0-9]{1,8}$/i.test(detectedExt))
        ? detectedExt.toLowerCase()
        : (/^\.[a-z0-9]{1,8}$/i.test(extFromSrc) ? extFromSrc : ".mp3");
    const baseRaw = rawName?.trim() || (sourcePath ? path.basename(sourcePath) : "");
    const fallback = `voice_${msgId.slice(-8) || Date.now()}${effectiveExt}`;
    if (baseRaw) {
        const sanitized = sanitizeSafeFileName(baseRaw, `voice_${msgId.slice(-8) || Date.now()}`);
        const rawExt = path.extname(sanitized).toLowerCase();
        if (effectiveExt && rawExt && rawExt !== effectiveExt) {
            return `${sanitized.slice(0, -rawExt.length)}${effectiveExt}`;
        }
        if (rawExt) {
            return sanitized;
        }
        return `${sanitized}${effectiveExt}`;
    }
    return fallback;
}

const TRUSTED_VOICE_EXTS = new Set([".mp3", ".amr", ".silk", ".slk", ".wav", ".ogg", ".m4a", ".aac", ".pcm"]);

function isAllowedRendererVoicePath(rawPath: string, dataDir: string): boolean {
    if (!rawPath || !path.isAbsolute(rawPath)) {
        return false;
    }
    const resolved = path.resolve(rawPath);
    const ext = path.extname(resolved).toLowerCase();
    if (!TRUSTED_VOICE_EXTS.has(ext)) {
        return false;
    }
    const lower = resolved.toLowerCase();
    const tmpLower = path.resolve(os.tmpdir()).toLowerCase();
    const dataLower = dataDir ? path.resolve(dataDir).toLowerCase() : "";
    if (
        lower.startsWith(`${tmpLower}${path.sep}`)
        || (dataLower && lower.startsWith(`${dataLower}${path.sep}`))
        || /[\\/](?:tencent files|nt_qq|qq|nt_data|ptt|audio)[\\/]/i.test(resolved)
    ) {
        try {
            return fs.statSync(resolved).isFile();
        }
        catch {
            return false;
        }
    }
    return false;
}

export class MediaToolsFeature implements MainFeature {
    readonly id = "media-tools";

    private env!: MainFeatureEnv;

    init(env: MainFeatureEnv): void {
        this.env = env;

        env.ctx.bridge.handle(
            BRIDGE_RPC.GET_FILE_DOWNLOAD_URL,
            async (req: GetFileDownloadUrlRequest): Promise<GetFileDownloadUrlResult> =>
                this.getFileDownloadUrl(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.TRANSLATE_VOICE_TO_TEXT,
            async (req: TranslateVoiceRequest): Promise<TranslateVoiceResult> =>
                this.translateVoiceToText(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.EXPORT_VOICE_AUDIO,
            async (req: ExportVoiceAudioRequest): Promise<ExportVoiceAudioResult> =>
                this.exportVoiceAudio(req),
            { exposure: "renderer" },
        );
    }

    private async getFileDownloadUrl(
        req: GetFileDownloadUrlRequest,
    ): Promise<GetFileDownloadUrlResult> {
        const { ctx } = this.env;
        const chatType = Math.trunc(Number(req?.chatType));
        const peerUid = typeof req?.peerUid === "string" ? req.peerUid.trim() : "";
        const fileUuid = typeof req?.fileUuid === "string" ? req.fileUuid.trim() : "";
        const fileId = typeof req?.fileId === "string" ? req.fileId.trim() : "";
        const fileName = typeof req?.fileName === "string" ? req.fileName.trim() : "";
        const fileHash = typeof req?.fileHash === "string" ? req.fileHash.trim() : "";
        const busId = typeof req?.busId === "number" && Number.isFinite(req.busId) && req.busId > 0
            ? Math.trunc(req.busId)
            : undefined;

        if (!peerUid) {
            return { ok: false, error: "无法确定当前会话" };
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                error: "提取文件直链需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }

        if (chatType === 2) {
            const groupId = normalizeNumericId(peerUid);
            const targetFileId = fileUuid || fileId;
            if (!groupId || !targetFileId) {
                return { ok: false, error: "缺少群号或群文件标识 (fileUuid)" };
            }

            const busCandidates: (number | undefined)[] = busId
                ? [busId, 102, undefined]
                : [102, undefined];
            let lastErr: unknown = null;
            for (const candBus of busCandidates) {
                try {
                    const url = await ctx.nt.file.getGroupFileUrl(
                        groupId,
                        targetFileId,
                        candBus,
                    );
                    if (typeof url === "string" && url.trim().startsWith("http")) {
                        return {
                            ok: true,
                            url: url.trim(),
                            fileName,
                        };
                    }
                }
                catch (err) {
                    lastErr = err;
                }
            }
            const msg = formatMediaError(lastErr, "获取群文件直链失败");
            ctx.logger.warn(`getGroupFileUrl(${groupId}, ${targetFileId}) failed: ${msg}`);
            return {
                ok: false,
                packetLocked: ctx.packet.packetLocked(),
                error: msg,
            };
        }

        // 私聊 / 临时会话文件直链
        const targetUuid = fileUuid || fileId;
        if (!targetUuid) {
            return { ok: false, error: "缺少私聊文件标识 (fileUuid)" };
        }

        let userUin = normalizeNumericId(peerUid);
        const uid = normalizeUid(peerUid);
        if (!userUin && uid) {
            try {
                userUin = normalizeNumericId(ctx.nt.user.getCachedUin(uid));
            }
            catch {}
            if (!userUin) {
                try {
                    userUin = normalizeNumericId(await ctx.nt.user.resolveUin(uid));
                }
                catch {}
            }
        }
        if (!userUin) {
            return { ok: false, error: "无法解析私聊对方的 QQ 号" };
        }

        try {
            const url = await ctx.nt.file.getPrivateFileUrl(
                userUin,
                targetUuid,
                fileHash || undefined,
            );
            if (typeof url === "string" && url.trim().startsWith("http")) {
                return {
                    ok: true,
                    url: url.trim(),
                    fileName,
                };
            }
            return { ok: false, error: "服务端未返回有效下载链接" };
        }
        catch (err) {
            const msg = formatMediaError(err, "获取私聊文件直链失败");
            ctx.logger.warn(`getPrivateFileUrl(${userUin}, ${targetUuid}) failed: ${msg}`);
            return {
                ok: false,
                packetLocked: ctx.packet.packetLocked(),
                error: msg,
            };
        }
    }

    private async translateVoiceToText(
        req: TranslateVoiceRequest,
    ): Promise<TranslateVoiceResult> {
        const { ctx } = this.env;
        const chatType = Math.trunc(Number(req?.chatType));
        const peerUid = typeof req?.peerUid === "string" ? req.peerUid.trim() : "";
        const msgId = typeof req?.msgId === "string" ? req.msgId.trim() : "";

        if (!peerUid || !msgId || !Number.isFinite(chatType) || chatType <= 0) {
            return { ok: false, error: "缺少语音消息标识" };
        }

        try {
            const text = await ctx.nt.msg.translateVoiceToText(
                {
                    chatType,
                    peerUid,
                    guildId: req?.guildId || "",
                },
                msgId,
            );
            const cleaned = typeof text === "string" ? text.trim() : "";
            if (!cleaned) {
                return { ok: false, error: "未识别到语音文字内容" };
            }
            return { ok: true, text: cleaned };
        }
        catch (err) {
            const msg = formatMediaError(err, "语音转文字失败");
            ctx.logger.warn(`translateVoiceToText(${msgId}) failed: ${msg}`);
            return { ok: false, error: msg };
        }
    }

    private async exportVoiceAudio(
        req: ExportVoiceAudioRequest,
    ): Promise<ExportVoiceAudioResult> {
        const { ctx } = this.env;
        const chatType = Math.trunc(Number(req?.chatType));
        const peerUid = typeof req?.peerUid === "string" ? req.peerUid.trim() : "";
        const msgId = typeof req?.msgId === "string" ? req.msgId.trim() : "";
        let elementId = typeof req?.elementId === "string" ? req.elementId.trim() : "";
        let fileUuid = typeof req?.fileUuid === "string" ? req.fileUuid.trim() : "";
        let fileName = typeof req?.fileName === "string" ? req.fileName.trim() : "";
        let localSource = typeof req?.filePath === "string" ? req.filePath.trim() : "";
        let remoteUrl = "";

        if (localSource && !isAllowedRendererVoicePath(localSource, ctx.dataDir)) {
            localSource = "";
        }

        // 0. 若渲染层只拿到 msgId，先由主进程补查完整语音要素元数据
        if (!fileUuid && !localSource && peerUid && msgId && chatType > 0) {
            try {
                const rec = await ctx.nt.msg.getMessage(
                    { chatType, peerUid, guildId: req?.guildId || "" },
                    msgId,
                );
                const segs = Array.isArray(rec?.segments) ? rec.segments : [];
                const pttSeg = segs.find(s => {
                    const t = (s.type || "").toLowerCase();
                    return t === "record" || t === "ptt" || t === "voice";
                });
                if (pttSeg) {
                    if (!fileUuid && (pttSeg.id || pttSeg.extra?.fileUuid)) {
                        fileUuid = (pttSeg.id || pttSeg.extra?.fileUuid || "").trim();
                    }
                    if (!localSource && pttSeg.file && fs.existsSync(pttSeg.file)) {
                        localSource = pttSeg.file;
                    }
                    if (!fileName && pttSeg.name) {
                        fileName = pttSeg.name.trim();
                    }
                    if (!elementId && pttSeg.extra?.elementId) {
                        elementId = pttSeg.extra.elementId.trim();
                    }
                    if (!remoteUrl && pttSeg.url && pttSeg.url.startsWith("http")) {
                        remoteUrl = pttSeg.url;
                    }
                }
            }
            catch {}
        }

        // 1. 优先尝试 getRecordInfo 获取转码 mp3 / 原始路径或 URL
        if (fileUuid) {
            for (const fmt of ["mp3", ""]) {
                try {
                    const info = await ctx.nt.file.getRecordInfo(
                        fileUuid,
                        fmt || undefined,
                    );
                    if (info?.path && fs.existsSync(info.path)) {
                        localSource = info.path;
                        break;
                    }
                    if (!remoteUrl && info?.url && info.url.startsWith("http")) {
                        remoteUrl = info.url;
                    }
                }
                catch {}
            }
        }

        // 2. 若仍无本地文件，通过 RichMedia 下载该语音消息媒体
        if (!localSource && peerUid && msgId && chatType > 0) {
            try {
                const downloaded = await ctx.nt.richMedia.downloadMessageMedia(
                    {
                        chatType,
                        peerUid,
                        guildId: req?.guildId || "",
                    },
                    msgId,
                    elementId || undefined,
                    1,
                    0,
                );
                if (downloaded && fs.existsSync(downloaded)) {
                    localSource = downloaded;
                }
            }
            catch (err) {
                ctx.logger.debug(`downloadMessageMedia(voice ${msgId}) failed: ${String(err)}`);
            }
        }

        if (!localSource && !remoteUrl) {
            return {
                ok: false,
                error: "无法获取该语音的本地缓存或下载地址（请先在聊天里点播一次后再保存）",
            };
        }

        const detectedExt = localSource ? await detectAudioExtensionFromFile(localSource) : "";
        const defaultName = buildVoiceDefaultName(
            fileName || req?.fileName,
            localSource,
            msgId,
            detectedExt,
        );
        let savePath = "";

        if (ctx.env.hasUI) {
            try {
                const electronMod = await import("electron");
                const result = await electronMod.dialog.showSaveDialog({
                    title: "保存语音音频",
                    defaultPath: path.join(os.homedir(), "Downloads", defaultName),
                    filters: [
                        { name: "音频文件", extensions: ["wav", "mp3", "amr", "silk", "ogg", "m4a", "flac", "aac", "webm"] },
                        { name: "所有文件", extensions: ["*"] },
                    ],
                });
                if (result.canceled || !result.filePath) {
                    return { ok: false, cancelled: true };
                }
                savePath = result.filePath;
            }
            catch (err) {
                ctx.logger.debug(`Electron saveDialog fallback: ${String(err)}`);
            }
        }

        if (!savePath) {
            const dlDir = path.join(os.homedir(), "Downloads");
            fs.mkdirSync(dlDir, { recursive: true });
            savePath = path.join(dlDir, defaultName);
        }

        try {
            if (localSource) {
                const st = await fs.promises.stat(localSource);
                if (!st.isFile()) {
                    return { ok: false, error: "语音源文件无效" };
                }
                await fs.promises.copyFile(localSource, savePath);
                return {
                    ok: true,
                    savedPath: savePath,
                    url: remoteUrl || undefined,
                };
            }
            const saved = await ctx.nt.file.downloadUrl(remoteUrl, savePath);
            return {
                ok: true,
                savedPath: saved || savePath,
                url: remoteUrl,
            };
        }
        catch (err) {
            const msg = formatMediaError(err, "保存语音文件失败");
            ctx.logger.warn(`exportVoiceAudio(${msgId}) failed: ${msg}`);
            return {
                ok: false,
                url: remoteUrl || undefined,
                error: msg,
            };
        }
    }
}
