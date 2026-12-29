import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type {
    SiToolsConfig,
    SynthIdConfig,
    SynthIdDetectMessageRequest,
} from "../../shared";
import type { RendererFeature } from "./types";

import { chat } from "clover:renderer";
import { DEFAULT_CONFIG, SYNTHID_SUPPORTED_EXTENSIONS } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "../ui/current-peer";
import {
    acquireMessageContextTargetTracker,
    getRawContextTarget,
    isActualMessageBubbleTarget,
    resolveFullMessageRecord,
} from "../ui/message-target";

const SYNTHID_MENU_ID = "clovernt-sitools:synthid-detect";

const SPARKLE_SCAN_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 1.8L9.4 5.4L13 6.8L9.4 8.2L8 11.8L6.6 8.2L3 6.8L6.6 5.4L8 1.8Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M12.5 10.6L13.1 12.1L14.6 12.7L13.1 13.3L12.5 14.8L11.9 13.3L10.4 12.7L11.9 12.1L12.5 10.6Z" fill="currentColor"/></svg>`;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function asStr(value: unknown): string {
    if (typeof value === "string") {
        return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    if (typeof value === "bigint") {
        return value.toString();
    }
    return "";
}

function asInt(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function extractThumbPicPath(pe: Record<string, unknown>): string {
    const thumb = pe.thumbPath;
    if (thumb instanceof Map) {
        for (const key of [720, "720", 0, "0", 198, "198"]) {
            const p = asStr(thumb.get(key));
            if (p) {
                return p;
            }
        }
        for (const v of thumb.values()) {
            const p = asStr(v);
            if (p) {
                return p;
            }
        }
    }
    else if (isRecord(thumb)) {
        for (const key of ["720", "0", "198", ...Object.keys(thumb)]) {
            const p = asStr(thumb[key]);
            if (p) {
                return p;
            }
        }
    }
    return "";
}

function extractLocalPicPath(pe: Record<string, unknown>): string {
    const direct = asStr(pe.sourcePath);
    if (direct) {
        return direct;
    }
    return extractThumbPicPath(pe);
}

function getFileExtension(name: string): string {
    const dot = name.lastIndexOf(".");
    return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

function decodeFileSrcPath(src: string): string {
    if (!src) {
        return "";
    }
    if (src.startsWith("appimg://") || src.startsWith("file://")) {
        try {
            const url = new URL(src);
            const raw = decodeURIComponent(url.pathname);
            return /^\/[A-Za-z]:\//.test(raw) ? raw.slice(1) : raw;
        }
        catch {
            return "";
        }
    }
    return "";
}

const ARK_PREVIEW_IMAGE_KEYS = new Set([
    "preview",
    "pic",
    "cover",
    "coverurl",
    "cover_url",
    "imgurl",
    "img_url",
    "image",
    "imageurl",
    "image_url",
    "thumb",
    "thumbnail",
    "poster",
]);

function normalizeArkImageUrl(raw: unknown): string {
    const s = asStr(raw);
    if (!s || /\s/.test(s)) {
        return "";
    }
    if (/^https?:\/\//i.test(s)) {
        return s;
    }
    if (s.startsWith("//") && s.length > 4) {
        return `https:${s}`;
    }
    if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d+)?\//i.test(s)) {
        return `https://${s}`;
    }
    return "";
}

function findArkPreviewInfo(
    node: unknown,
    depth = 0,
): { imageUrl: string; title: string } | null {
    if (depth > 4 || !isRecord(node)) {
        return null;
    }
    const title = asStr(node.desc) || asStr(node.title);
    for (const [key, value] of Object.entries(node)) {
        if (ARK_PREVIEW_IMAGE_KEYS.has(key.toLowerCase())) {
            const url = normalizeArkImageUrl(value);
            if (url) {
                return { imageUrl: url, title };
            }
        }
    }
    for (const value of Object.values(node)) {
        if (isRecord(value)) {
            const hit = findArkPreviewInfo(value, depth + 1);
            if (hit) {
                return {
                    imageUrl: hit.imageUrl,
                    title: hit.title || title,
                };
            }
        }
    }
    return null;
}

interface MediaCandidate {
    req: Omit<SynthIdDetectMessageRequest, "chatType" | "peerUid" | "guildId" | "msgId">;
    label: string;
}

function resolveMediaCandidate(
    el: HTMLElement,
    targetMsg: Record<string, unknown>,
): MediaCandidate | null {
    const elements = Array.isArray(targetMsg.elements) ? targetMsg.elements : [];
    const rawTarget = getRawContextTarget(el);

    // 1. 优先精准匹配右键点中的那张图片（支持图文混排多图）
    const picEntries: Array<{ elementId: string; data: Record<string, unknown> }> = [];
    let videoEntry: { elementId: string; data: Record<string, unknown> } | null = null;
    let voiceEntry: { elementId: string; data: Record<string, unknown> } | null = null;
    let fileEntry: { elementId: string; data: Record<string, unknown> } | null = null;
    let arkEntry: { elementId: string; data: Record<string, unknown> } | null = null;

    for (const entry of elements) {
        if (!isRecord(entry)) {
            continue;
        }
        const elType = asInt(entry.elementType);
        const elementId = asStr(entry.elementId);
        if ((elType === 2 || isRecord(entry.picElement)) && isRecord(entry.picElement)) {
            picEntries.push({ elementId, data: entry.picElement });
        }
        else if ((elType === 5 || isRecord(entry.videoElement)) && isRecord(entry.videoElement)) {
            videoEntry ??= { elementId, data: entry.videoElement };
        }
        else if ((elType === 4 || isRecord(entry.pttElement)) && isRecord(entry.pttElement)) {
            voiceEntry ??= { elementId, data: entry.pttElement };
        }
        else if ((elType === 3 || isRecord(entry.fileElement)) && isRecord(entry.fileElement)) {
            fileEntry ??= { elementId, data: entry.fileElement };
        }
        else if ((elType === 10 || isRecord(entry.arkElement)) && isRecord(entry.arkElement)) {
            arkEntry ??= { elementId, data: entry.arkElement };
        }
    }

    if (picEntries.length > 0) {
        let chosen = picEntries[0]!;
        const clickedImg = rawTarget?.closest("img")
            ?? rawTarget?.closest(".pic-element, .image-content")?.querySelector("img")
            ?? null;

        if (clickedImg && picEntries.length > 1) {
            const imgSrc = clickedImg.getAttribute("src") || "";
            const decodedPath = decodeFileSrcPath(imgSrc).toLowerCase();
            const matchedByPath = picEntries.find(item => {
                const md5 = asStr(item.data.md5HexStr).toLowerCase();
                const name = asStr(item.data.fileName).toLowerCase();
                const srcPath = extractLocalPicPath(item.data).toLowerCase();
                return (md5 && imgSrc.toLowerCase().includes(md5))
                    || (name && imgSrc.toLowerCase().includes(name))
                    || (decodedPath && srcPath && decodedPath.endsWith(srcPath.slice(-24)));
            });
            if (matchedByPath) {
                chosen = matchedByPath;
            }
            else {
                const allPicDom = [...el.querySelectorAll(".pic-element, .image-content")];
                const clickedWrap = rawTarget?.closest(".pic-element, .image-content");
                const idx = clickedWrap ? allPicDom.indexOf(clickedWrap) : -1;
                if (idx >= 0 && idx < picEntries.length) {
                    chosen = picEntries[idx]!;
                }
            }
        }

        const pe = chosen.data;
        // filePath 严格仅传原图 sourcePath，避免误把低清缩略图送去 SynthID 检测导致漏检或污染缓存
        const sourcePath = asStr(pe.sourcePath);
        const previewPath = extractThumbPicPath(pe)
            || decodeFileSrcPath(clickedImg?.getAttribute("src") || "");
        const fileName = asStr(pe.fileName) || "image.jpg";
        const imageUrl = asStr(pe.originImageUrl);
        const md5HexStr = asStr(pe.md5HexStr || pe.originImageMd5 || pe.fileMd5) || undefined;
        return {
            label: `图片 ${fileName}`,
            req: {
                mediaKind: "image",
                elementId: chosen.elementId || undefined,
                filePath: sourcePath || undefined,
                previewPath: previewPath && previewPath !== sourcePath ? previewPath : undefined,
                fileName,
                fileUuid: asStr(pe.fileUuid) || undefined,
                md5HexStr,
                fileHash: md5HexStr,
                imageUrl: imageUrl || undefined,
            },
        };
    }

    if (videoEntry) {
        const ve = videoEntry.data;
        const fileName = asStr(ve.fileName) || "video.mp4";
        const md5HexStr = asStr(ve.md5HexStr || ve.fileMd5) || undefined;
        return {
            label: `视频 ${fileName}`,
            req: {
                mediaKind: "video",
                elementId: videoEntry.elementId || undefined,
                filePath: asStr(ve.filePath) || undefined,
                fileName,
                fileUuid: asStr(ve.fileUuid) || undefined,
                md5HexStr,
                fileHash: md5HexStr,
            },
        };
    }

    if (voiceEntry) {
        const ptt = voiceEntry.data;
        const fileName = asStr(ptt.fileName) || "voice.mp3";
        const md5HexStr = asStr(ptt.md5HexStr || ptt.fileMd5) || undefined;
        return {
            label: "语音消息",
            req: {
                mediaKind: "voice",
                elementId: voiceEntry.elementId || undefined,
                filePath: asStr(ptt.filePath) || undefined,
                fileName,
                fileUuid: asStr(ptt.fileUuid || ptt.fileId) || undefined,
                md5HexStr,
                fileHash: md5HexStr,
            },
        };
    }

    if (fileEntry) {
        const fe = fileEntry.data;
        const fileName = asStr(fe.fileName);
        const ext = getFileExtension(fileName);
        if (ext && SYNTHID_SUPPORTED_EXTENSIONS.has(ext)) {
            const busId = asInt(fe.fileBizId || fe.busId);
            return {
                label: `文件 ${fileName}`,
                req: {
                    mediaKind: "file",
                    elementId: fileEntry.elementId || undefined,
                    filePath: asStr(fe.filePath) || undefined,
                    fileName,
                    fileUuid: asStr(fe.fileUuid) || undefined,
                    fileId: asStr(fe.fileId || fe.fileSubId) || undefined,
                    busId: busId > 0 ? busId : undefined,
                    md5HexStr: asStr(fe.md5HexStr || fe.fileMd5 || fe.file10MMd5) || undefined,
                    fileHash: asStr(fe.md5HexStr || fe.fileMd5 || fe.file10MMd5 || fe.fileSha) || undefined,
                },
            };
        }
    }

    if (arkEntry) {
        const bytesData = asStr(arkEntry.data.bytesData);
        if (bytesData) {
            try {
                const parsed = JSON.parse(bytesData);
                if (isRecord(parsed) && parsed.app !== "com.tencent.multimsg") {
                    const hit = findArkPreviewInfo(parsed.meta);
                    if (hit?.imageUrl) {
                        const safeBase = (hit.title || "ark-preview")
                            .replace(/[\\/:*?"<>|\r\n]+/g, "_")
                            .slice(0, 40) || "ark-preview";
                        return {
                            label: "卡片封面图",
                            req: {
                                mediaKind: "image",
                                elementId: arkEntry.elementId || undefined,
                                fileName: `${safeBase}.jpg`,
                                imageUrl: hit.imageUrl,
                            },
                        };
                    }
                }
            }
            catch {}
        }
    }

    return null;
}

export class SynthIdRendererFeature implements RendererFeature {
    readonly id = "synthid-detect";

    private config: SynthIdConfig = structuredClone(DEFAULT_CONFIG.synthId);
    private stopMsgMenu: Cleanup | null = null;
    private releaseContextTracker: (() => void) | null = null;
    private dialogMod: typeof import("../ui/synthid-dialog") | null = null;
    private disposed = false;

    private async loadDialogMod(): Promise<typeof import("../ui/synthid-dialog") | null> {
        if (this.disposed) {
            return null;
        }
        if (this.dialogMod) {
            return this.dialogMod;
        }
        try {
            const mod = await import("../ui/synthid-dialog");
            if (this.disposed) {
                return null;
            }
            this.dialogMod = mod;
            return mod;
        }
        catch {
            return null;
        }
    }

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config.synthId;
        this.releaseContextTracker = acquireMessageContextTargetTracker();

        this.stopMsgMenu = chat.registerMenu(
            "message",
            ({ el, message }): CloverMenuItem[] | null => {
                if (!this.config.enabled || !this.config.contextMenuDetect) {
                    return null;
                }
                if (!isActualMessageBubbleTarget(el)) {
                    return null;
                }
                const targetMsg = resolveFullMessageRecord(el, message);
                if (!targetMsg) {
                    return null;
                }

                const candidate = resolveMediaCandidate(el, targetMsg);
                if (!candidate) {
                    return null;
                }

                const fallbackPeer = resolveCurrentChatPeer();
                const chatType = asInt(targetMsg.chatType) || fallbackPeer?.chatType || 0;
                const peerUid = asStr(targetMsg.peerUid || targetMsg.peerUin) || fallbackPeer?.peerUid || "";
                const guildId = asStr(targetMsg.guildId) || fallbackPeer?.guildId || "";
                const msgId = asStr(targetMsg.msgId);

                return [
                    {
                        id: SYNTHID_MENU_ID,
                        label: "SynthID 检测",
                        icon: SPARKLE_SCAN_ICON_SVG,
                        onClick: () => {
                            const runDetect = (forceRefresh: boolean): void => {
                                if (this.disposed) {
                                    return;
                                }
                                void this.loadDialogMod().then(dlg => {
                                    if (!dlg || this.disposed) {
                                        return;
                                    }
                                    const dlgGen = dlg.openSynthIdDialog({
                                        loading: true,
                                        loadingLabel: forceRefresh
                                            ? `正在强制重新检测 ${candidate.label}…`
                                            : `正在检测 ${candidate.label}…`,
                                    });
                                    void siToolsApi
                                        .detectSynthIdMessage({
                                            ...candidate.req,
                                            chatType,
                                            peerUid,
                                            guildId: guildId || undefined,
                                            msgId: msgId || undefined,
                                            forceRefresh,
                                        })
                                        .then(res => {
                                            if (this.disposed || dlg.getSynthIdDialogGeneration() !== dlgGen) {
                                                return;
                                            }
                                            if (res.ok && res.data) {
                                                dlg.openSynthIdDialog({
                                                    data: res.data,
                                                    onForceRefresh: () => runDetect(true),
                                                });
                                            }
                                            else {
                                                dlg.openSynthIdDialog({
                                                    error: res.error || "SynthID 检测失败",
                                                    notConfigured: res.notConfigured,
                                                });
                                            }
                                        })
                                        .catch(err => {
                                            if (this.disposed || dlg.getSynthIdDialogGeneration() !== dlgGen) {
                                                return;
                                            }
                                            rendererLog.error(`detectSynthIdMessage threw: ${String(err)}`);
                                            dlg.openSynthIdDialog({ error: "SynthID 检测请求异常" });
                                        });
                                });
                            };
                            runDetect(false);
                        },
                    },
                ];
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.synthId;
        if (!next.synthId.enabled) {
            this.dialogMod?.closeSynthIdDialog();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.stopMsgMenu?.();
        this.stopMsgMenu = null;
        this.releaseContextTracker?.();
        this.releaseContextTracker = null;
        this.dialogMod?.disposeSynthIdDialogHost();
        this.dialogMod = null;
    }
}
