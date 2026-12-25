import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { MediaToolsConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, ui } from "clover:renderer";
import { DEFAULT_CONFIG } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "../ui/current-peer";
import {
    acquireMessageContextTargetTracker,
    getRawContextTarget,
    isActualMessageBubbleTarget,
    resolveFullMessageRecord,
} from "../ui/message-target";
import {
    disposeVoiceTextDialogHost,
    openVoiceTextDialog,
} from "../ui/voice-text-dialog";

const FILE_URL_MENU_ID = "clovernt-sitools:copy-file-url";
const VOICE_TEXT_MENU_ID = "clovernt-sitools:voice-to-text";
const VOICE_EXPORT_MENU_ID = "clovernt-sitools:export-voice";

const LINK_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M6.5 9.5L9.5 6.5M5.8 11.4L4.4 12.8C3.52 13.68 2.08 13.68 1.2 12.8C0.32 11.92 0.32 10.48 1.2 9.6L3.4 7.4C4.28 6.52 5.72 6.52 6.6 7.4M10.2 4.6L11.6 3.2C12.48 2.32 13.92 2.32 14.8 3.2C15.68 4.08 15.68 5.52 14.8 6.4L12.6 8.6C11.72 9.48 10.28 9.48 9.4 8.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`;

const VOICE_TEXT_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M2.5 4H9.5M6 4V12.5M10.5 6.5H13.5M10.5 9.5H13.5M10.5 12.5H13.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;

const DOWNLOAD_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 2.4V10.4M8 10.4L5 7.4M8 10.4L11 7.4M2.8 13.2H13.2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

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

async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    }
    catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
        document.body.append(ta);
        ta.select();
        try {
            return document.execCommand("copy");
        }
        finally {
            ta.remove();
        }
    }
}

function findElementByType(
    message: Record<string, unknown>,
    elementType: number,
    propName: string,
): { elementId: string; data: Record<string, unknown> } | null {
    const elements = Array.isArray(message.elements) ? message.elements : [];
    for (const entry of elements) {
        if (!isRecord(entry)) {
            continue;
        }
        const nested = entry[propName];
        if (
            (asInt(entry.elementType) === elementType || isRecord(nested))
            && isRecord(nested)
        ) {
            return {
                elementId: asStr(entry.elementId),
                data: nested,
            };
        }
    }
    return null;
}

export class MediaToolsRendererFeature implements RendererFeature {
    readonly id = "media-tools-menu";

    private config: MediaToolsConfig = structuredClone(DEFAULT_CONFIG.mediaTools);
    private stopMsgMenu: Cleanup | null = null;
    private releaseContextTracker: (() => void) | null = null;
    private disposed = false;
    private translateSeq = 0;

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config.mediaTools;
        this.releaseContextTracker = acquireMessageContextTargetTracker();

        this.stopMsgMenu = chat.registerMenu(
            "message",
            ({ el, message }): CloverMenuItem[] | null => {
                if (!this.config.enabled) {
                    return null;
                }
                if (!isActualMessageBubbleTarget(el)) {
                    return null;
                }
                const targetMsg = resolveFullMessageRecord(el, message);
                if (!targetMsg) {
                    return null;
                }

                const fallbackPeer = resolveCurrentChatPeer();
                const chatType = asInt(targetMsg.chatType) || fallbackPeer?.chatType || 0;
                const peerUid = asStr(targetMsg.peerUid || targetMsg.peerUin) || fallbackPeer?.peerUid || "";
                const guildId = asStr(targetMsg.guildId) || fallbackPeer?.guildId || "";
                const msgId = asStr(targetMsg.msgId);
                if (!peerUid || chatType <= 0) {
                    return null;
                }

                const items: CloverMenuItem[] = [];

                if (this.config.contextMenuFileUrl) {
                    const fileHit = findElementByType(targetMsg, 3, "fileElement");
                    if (fileHit) {
                        const fe = fileHit.data;
                        const fileUuid = asStr(fe.fileUuid);
                        const fileId = asStr(fe.fileId || fe.fileSubId);
                        const fileName = asStr(fe.fileName);
                        const busId = asInt(fe.fileBizId || fe.busId);
                        const fileHash = asStr(fe.fileMd5 || fe.file10MMd5 || fe.fileSha);

                        if (fileUuid || fileId) {
                            items.push({
                                id: FILE_URL_MENU_ID,
                                label: "复制文件直链",
                                icon: LINK_ICON_SVG,
                                onClick: () => {
                                    void siToolsApi
                                        .getFileDownloadUrl({
                                            chatType,
                                            peerUid,
                                            fileUuid: fileUuid || undefined,
                                            fileId: fileId || undefined,
                                            fileName: fileName || undefined,
                                            busId: busId > 0 ? busId : undefined,
                                            fileHash: fileHash || undefined,
                                        })
                                        .then(async res => {
                                            if (res.ok && res.url) {
                                                const copied = await copyTextToClipboard(res.url);
                                                ui.toast(
                                                    copied ? "已复制文件直链" : "获取直链成功但复制失败",
                                                    copied ? "success" : "error",
                                                );
                                            }
                                            else {
                                                ui.toast(res.error || "获取文件直链失败", "error");
                                            }
                                        })
                                        .catch(err => {
                                            rendererLog.error(`getFileDownloadUrl threw: ${String(err)}`);
                                            ui.toast("获取文件直链失败", "error");
                                        });
                                },
                            });
                        }
                    }
                }

                if (this.config.contextMenuVoiceTools && msgId) {
                    const voiceHit = findElementByType(targetMsg, 4, "pttElement");
                    const isVoiceDom = Boolean(
                        getRawContextTarget(el)?.closest(
                            ".ptt-element, [class*=\"ptt-element\"], .audio-msg, [class*=\"audio-msg\"]",
                        ),
                    );
                    if (voiceHit || isVoiceDom) {
                        const ptt = voiceHit?.data;
                        const fileUuid = ptt ? asStr(ptt.fileUuid || ptt.fileId) : "";
                        const filePath = ptt ? asStr(ptt.filePath) : "";
                        const fileName = ptt ? asStr(ptt.fileName) : "";

                        items.push(
                            {
                                id: VOICE_TEXT_MENU_ID,
                                label: "语音转文字",
                                icon: VOICE_TEXT_ICON_SVG,
                                onClick: () => {
                                    const seq = ++this.translateSeq;
                                    openVoiceTextDialog({ loading: true });
                                    void siToolsApi
                                        .translateVoiceToText({
                                            chatType,
                                            peerUid,
                                            guildId: guildId || undefined,
                                            msgId,
                                        })
                                        .then(res => {
                                            if (this.disposed || seq !== this.translateSeq) {
                                                return;
                                            }
                                            if (res.ok && res.text) {
                                                openVoiceTextDialog({ text: res.text, onlyIfOpen: true });
                                            }
                                            else {
                                                openVoiceTextDialog({
                                                    error: res.error || "语音转文字失败",
                                                    onlyIfOpen: true,
                                                });
                                            }
                                        })
                                        .catch(err => {
                                            if (this.disposed || seq !== this.translateSeq) {
                                                return;
                                            }
                                            rendererLog.error(`translateVoiceToText threw: ${String(err)}`);
                                            openVoiceTextDialog({ error: "语音转文字失败", onlyIfOpen: true });
                                        });
                                },
                            },
                            {
                                id: VOICE_EXPORT_MENU_ID,
                                label: "保存语音音频",
                                icon: DOWNLOAD_ICON_SVG,
                                onClick: () => {
                                    void siToolsApi
                                        .exportVoiceAudio({
                                            chatType,
                                            peerUid,
                                            guildId: guildId || undefined,
                                            msgId,
                                            elementId: voiceHit?.elementId || undefined,
                                            fileUuid: fileUuid || undefined,
                                            filePath: filePath || undefined,
                                            fileName: fileName || undefined,
                                        })
                                        .then(res => {
                                            if (res.cancelled) {
                                                return;
                                            }
                                            if (res.ok && res.savedPath) {
                                                ui.toast(`已保存：${res.savedPath}`, "success");
                                            }
                                            else {
                                                ui.toast(res.error || "保存语音音频失败", "error");
                                            }
                                        })
                                        .catch(err => {
                                            rendererLog.error(`exportVoiceAudio threw: ${String(err)}`);
                                            ui.toast("保存语音音频失败", "error");
                                        });
                                },
                            },
                        );
                    }
                }

                return items.length > 0 ? items : null;
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.mediaTools;
    }

    dispose(): void {
        this.disposed = true;
        this.translateSeq += 1;
        this.stopMsgMenu?.();
        this.stopMsgMenu = null;
        this.releaseContextTracker?.();
        this.releaseContextTracker = null;
        disposeVoiceTextDialogHost();
    }
}
