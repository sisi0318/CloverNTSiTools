import type { CloverStyleHandle } from "clover:renderer";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-custom-voice-styles";

const ICON_MIC = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="2" width="5" height="8" rx="2.5"/><path d="M3.2 7.8a4.8 4.8 0 0 0 9.6 0M8 12.6V14.5M5.8 14.5h4.4"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;

const CUSTOM_VOICE_CSS = `
dialog.sitools-cvoice-dialog {
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: transparent;
    color: var(--text_primary, #1f2329);
    width: min(420px, 92vw);
    overflow: visible;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
.sitools-cvoice-shell {
    display: flex;
    flex-direction: column;
    border-radius: 16px;
    overflow: hidden;
    background: var(--bg_bottom_light, #fff);
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.08));
}
.sitools-cvoice__topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
    background: var(--bg_top_light, rgba(255, 255, 255, 0.92));
}
.sitools-cvoice__title { font-size: 14px; font-weight: 600; }
.sitools-cvoice__top-actions { display: flex; align-items: center; gap: 6px; }
.sitools-cvoice__body {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.sitools-cvoice__drop {
    border: 1.5px dashed var(--border_standard, rgba(0, 0, 0, 0.18));
    border-radius: 12px;
    padding: 20px 14px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease;
    background: var(--fill_light_secondary, rgba(0, 0, 0, 0.02));
}
.sitools-cvoice__drop:hover,
.sitools-cvoice__drop.is-dragover {
    border-color: var(--brand_standard, #0099ff);
    background: rgba(0, 153, 255, 0.06);
}
.sitools-cvoice__drop-title {
    font-size: 13px;
    font-weight: 600;
    margin-bottom: 4px;
}
.sitools-cvoice__drop-sub {
    font-size: 11.5px;
    color: var(--text_secondary, #8c8c8c);
}
.sitools-cvoice__file-card {
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--fill_light_secondary, rgba(0, 0, 0, 0.03));
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.08));
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.sitools-cvoice__file-name {
    font-size: 12.5px;
    font-weight: 600;
    word-break: break-all;
}
.sitools-cvoice__audio {
    width: 100%;
    height: 32px;
}
.sitools-cvoice__trim-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--text_secondary, #666);
    flex-wrap: wrap;
}
.sitools-cvoice__num {
    width: 72px;
    height: 28px;
    padding: 0 8px;
    border-radius: 7px;
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.14));
    background: var(--bg_bottom_light, #fff);
    color: inherit;
    font-size: 12px;
}
.sitools-cvoice__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    border-top: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
}
.sitools-cvoice__peer {
    font-size: 11.5px;
    color: var(--text_secondary, #777);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-cvoice__send-btn {
    border: 0;
    border-radius: 8px;
    padding: 7px 16px;
    font-size: 12.5px;
    font-weight: 600;
    background: var(--brand_standard, #0099ff);
    color: #fff;
    cursor: pointer;
    flex-shrink: 0;
}
.sitools-cvoice__send-btn:disabled {
    opacity: 0.55;
    cursor: default;
}
.sitools-cvoice__icon-btn {
    border: 0;
    background: transparent;
    color: inherit;
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}
`;

function formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024)
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    if (bytes >= 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${bytes} B`;
}

export class CustomVoiceDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private bodyEl: HTMLElement | null = null;
    private peerLabelEl: HTMLElement | null = null;
    private sendBtnEl: HTMLButtonElement | null = null;

    private selectedPath = "";
    private selectedName = "";
    private selectedSize = 0;
    private trimStartSec = 0;
    private trimEndSec = 0;
    private sending = false;
    private disposed = false;
    private openSeq = 0;

    open(): void {
        if (this.disposed) {
            return;
        }
        this.openSeq += 1;
        this.ensureMounted();
        this.renderBody();
        this.dockHandle?.open();
    }

    private resetClosedState(): void {
        this.openSeq += 1;
        this.releasePreviewMedia();
        this.selectedPath = "";
        this.selectedName = "";
        this.selectedSize = 0;
        this.trimStartSec = 0;
        this.trimEndSec = 0;
        this.sending = false;
        this.bodyEl?.replaceChildren();
    }

    close(): void {
        this.resetClosedState();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.disposed = true;
        this.close();
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.bodyEl = null;
        this.peerLabelEl = null;
        this.sendBtnEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private releasePreviewMedia(): void {
        if (!this.bodyEl)
            return;
        for (const audio of this.bodyEl.querySelectorAll("audio")) {
            try {
                audio.pause();
                audio.removeAttribute("src");
                audio.load();
            }
            catch {}
        }
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(CUSTOM_VOICE_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
            });
        }
        if (this.dialogEl && this.dialogEl.isConnected) {
            return;
        }
        if (this.dockHandle) {
            this.dockHandle.destroy();
            this.dockHandle = null;
        }
        this.dialogEl?.remove();

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-cvoice-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-cvoice-shell";

        const topbar = document.createElement("div");
        topbar.className = "sitools-cvoice__topbar";
        const title = document.createElement("span");
        title.className = "sitools-cvoice__title";
        title.textContent = "发送自定义语音条";
        const topActions = document.createElement("div");
        topActions.className = "sitools-cvoice__top-actions";
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-cvoice__icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());
        topActions.append(closeBtn);
        topbar.append(title, topActions);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-cvoice__body";
        this.bodyEl = bodyEl;

        const footer = document.createElement("div");
        footer.className = "sitools-cvoice__footer";
        const peerLabel = document.createElement("span");
        peerLabel.className = "sitools-cvoice__peer";
        this.peerLabelEl = peerLabel;

        const sendBtn = document.createElement("button");
        sendBtn.type = "button";
        sendBtn.className = "sitools-cvoice__send-btn";
        sendBtn.textContent = "发送语音条";
        sendBtn.addEventListener("click", () => {
            void this.handleSend();
        });
        this.sendBtnEl = sendBtn;

        footer.append(peerLabel, sendBtn);
        shell.append(topbar, bodyEl, footer);
        dialog.append(shell);
        dialog.addEventListener("close", () => {
            this.resetClosedState();
            this.dockHandle?.notifyClosed();
        });

        document.body.append(dialog);
        this.dialogEl = dialog;
        this.dockHandle = createDockableWindow({
            id: "custom-voice",
            title: "自定义语音",
            iconSvg: ICON_MIC,
            element: dialog,
            sideWidth: "410px",
            cornerWidth: "390px",
            compact: true,
            onClose: () => this.close(),
            onMinimizedChange: minimized => {
                if (minimized) {
                    this.releasePreviewMedia();
                }
                else if (!this.disposed && this.dialogEl?.open) {
                    this.renderBody();
                }
            },
        });
        this.dockHandle.mountControls({
            container: topActions,
            closeButton: closeBtn,
            dragHandle: topbar,
        });
    }

    private renderBody(): void {
        if (!this.bodyEl)
            return;
        this.releasePreviewMedia();
        this.bodyEl.replaceChildren();

        const peer = resolveCurrentChatPeer();
        if (this.peerLabelEl) {
            if (!peer) {
                this.peerLabelEl.textContent = "请先打开任意群聊或私聊窗口";
            }
            else {
                this.peerLabelEl.textContent = peer.chatType === 2
                    ? `目标：群聊 ${peer.peerUid}`
                    : `目标：私聊 ${peer.peerUid}`;
            }
        }
        if (this.sendBtnEl) {
            this.sendBtnEl.disabled = this.sending || !this.selectedPath || !peer;
            this.sendBtnEl.textContent = this.sending ? "转码发送中…" : "发送语音条";
        }

        const drop = document.createElement("div");
        drop.className = "sitools-cvoice__drop";
        const dropTitle = document.createElement("div");
        dropTitle.className = "sitools-cvoice__drop-title";
        dropTitle.textContent = this.selectedPath
            ? "点击更换音频文件（或拖放新文件到此处）"
            : "点击选择本地音频，或将音频文件拖放到此处";
        const dropSub = document.createElement("div");
        dropSub.className = "sitools-cvoice__drop-sub";
        dropSub.textContent = "支持 MP3 / WAV / OGG / Opus / M4A / AAC / FLAC / WebM / SILK / AMR（≤24MB，自动转码为原生 QQ 语音）";
        drop.append(dropTitle, dropSub);

        drop.addEventListener("click", () => {
            if (this.sending)
                return;
            void this.pickFile();
        });
        drop.addEventListener("dragover", ev => {
            ev.preventDefault();
            drop.classList.add("is-dragover");
        });
        drop.addEventListener("dragleave", () => {
            drop.classList.remove("is-dragover");
        });
        drop.addEventListener("drop", ev => {
            ev.preventDefault();
            drop.classList.remove("is-dragover");
            if (this.sending)
                return;
            const file = ev.dataTransfer?.files?.[0] as (File & { path?: string }) | undefined;
            if (file?.path) {
                this.selectedPath = file.path;
                this.selectedName = file.name || file.path.split(/[\\/]/).pop() || "audio";
                this.selectedSize = file.size || 0;
                this.trimStartSec = 0;
                this.trimEndSec = 0;
                this.renderBody();
            }
            else {
                ui.toast("当前环境未暴露拖放路径，请直接点击选择文件", "info");
            }
        });
        this.bodyEl.append(drop);

        if (this.selectedPath) {
            const card = document.createElement("div");
            card.className = "sitools-cvoice__file-card";

            const nameEl = document.createElement("div");
            nameEl.className = "sitools-cvoice__file-name";
            nameEl.textContent = `${this.selectedName}${this.selectedSize > 0 ? ` · ${formatBytes(this.selectedSize)}` : ""}`;
            card.append(nameEl);

            // 非 SILK/AMR 文件提供内置试听预览
            if (!/\.(?:silk|slk|amr)$/i.test(this.selectedName)) {
                const audio = document.createElement("audio");
                audio.className = "sitools-cvoice__audio";
                audio.controls = true;
                audio.preload = "metadata";
                const normPath = this.selectedPath.replace(/\\/g, "/");
                audio.src = `appimg://${normPath.startsWith("/") ? normPath : `/${normPath}`}`;
                card.append(audio);
            }

            const trimRow = document.createElement("div");
            trimRow.className = "sitools-cvoice__trim-row";
            trimRow.append(document.createTextNode("截取区间（可选，秒）："));

            const startInput = document.createElement("input");
            startInput.type = "number";
            startInput.min = "0";
            startInput.step = "0.5";
            startInput.placeholder = "起始 0";
            startInput.className = "sitools-cvoice__num";
            startInput.value = this.trimStartSec > 0 ? String(this.trimStartSec) : "";
            startInput.addEventListener("input", () => {
                this.trimStartSec = Math.max(0, Number(startInput.value) || 0);
            });

            const endInput = document.createElement("input");
            endInput.type = "number";
            endInput.min = "0";
            endInput.step = "0.5";
            endInput.placeholder = "结束(空=末尾)";
            endInput.className = "sitools-cvoice__num";
            endInput.value = this.trimEndSec > 0 ? String(this.trimEndSec) : "";
            endInput.addEventListener("input", () => {
                this.trimEndSec = Math.max(0, Number(endInput.value) || 0);
            });

            trimRow.append(startInput, document.createTextNode("～"), endInput);
            card.append(trimRow);
            this.bodyEl.append(card);
        }
    }

    private syncSendButton(): void {
        if (!this.sendBtnEl) {
            return;
        }
        const peer = resolveCurrentChatPeer();
        this.sendBtnEl.disabled = this.sending || !this.selectedPath || !peer;
        this.sendBtnEl.textContent = this.sending ? "转码发送中…" : "发送语音条";
    }

    private async pickFile(): Promise<void> {
        const seq = this.openSeq;
        try {
            const res = await siToolsApi.pickAudioFile();
            if (this.disposed || seq !== this.openSeq || !this.dialogEl?.open) {
                return;
            }
            if (res.canceled)
                return;
            if (!res.ok || !res.filePath) {
                ui.toast(res.error || "选择音频文件失败", "error");
                return;
            }
            this.selectedPath = res.filePath;
            this.selectedName = res.fileName || res.filePath.split(/[\\/]/).pop() || "audio";
            this.selectedSize = res.fileSize || 0;
            this.trimStartSec = 0;
            this.trimEndSec = 0;
            this.renderBody();
        }
        catch (err) {
            if (!this.disposed && seq === this.openSeq) {
                ui.toast(`选择音频失败：${err instanceof Error ? err.message : String(err)}`, "error");
            }
        }
    }

    private async handleSend(): Promise<void> {
        if (this.disposed || this.sending || !this.selectedPath)
            return;
        const peer = resolveCurrentChatPeer();
        if (!peer) {
            ui.toast("请先打开一个群聊或私聊窗口", "info");
            return;
        }
        const seq = this.openSeq;
        this.sending = true;
        this.syncSendButton();
        try {
            const res = await siToolsApi.sendCustomVoice({
                chatType: peer.chatType,
                peerUid: peer.peerUid,
                guildId: peer.guildId,
                filePath: this.selectedPath,
                trimStartSec: this.trimStartSec > 0 ? this.trimStartSec : undefined,
                trimEndSec: this.trimEndSec > 0 ? this.trimEndSec : undefined,
            });
            if (this.disposed || seq !== this.openSeq) {
                return;
            }
            if (res.ok) {
                ui.toast(`已发送语音条（${res.durationSec ?? 1}秒）`, "success");
                this.close();
            }
            else {
                ui.toast(res.error || "发送语音条失败", "error");
            }
        }
        catch (err) {
            if (!this.disposed && seq === this.openSeq) {
                ui.toast(`发送语音条失败：${err instanceof Error ? err.message : String(err)}`, "error");
            }
        }
        finally {
            if (seq === this.openSeq) {
                this.sending = false;
                if (!this.disposed && this.dialogEl?.open) {
                    this.syncSendButton();
                }
            }
        }
    }
}
