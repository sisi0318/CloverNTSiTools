import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { ForwardNodeDraft } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-forward-builder-styles";

const TOOLBAR_GROUP_SELECTOR
    = ".func-bar-native.func-bar-shortcuts:first-child, .chat-func-bar__left, .func-bar-native:first-child";

const FORWARD_TOOLBAR_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="2.8" y="3.5" width="11.2" height="8.4" rx="2.1" stroke="currentColor" stroke-width="1.4"/><path d="M6.4 11.9V14.3C6.4 15.4 7.3 16.3 8.4 16.3H15.2C16.3 16.3 17.2 15.4 17.2 14.3V9.6C17.2 8.5 16.3 7.6 15.2 7.6H14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M5.6 6.7H11.2M5.6 9.1H9.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`;

const CLOSE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;

const FORWARD_CSS = `
.sitools-forward-bar-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.sitools-forward-bar-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_primary, rgba(0, 0, 0, 0.78));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-forward-bar-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-forward-bar-btn {
    color: var(--icon_primary, rgba(255, 255, 255, 0.8));
}

body[q-theme="dark"] .sitools-forward-bar-btn:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-forward-bar-btn svg {
    width: 20px;
    height: 20px;
    display: block;
}

dialog.sitools-forward-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    max-width: min(560px, calc(100vw - 32px));
    width: 100%;
    max-height: calc(100vh - 48px);
    overflow: visible;
}

dialog.sitools-forward-dialog[open] {
    display: block;
}

dialog.sitools-forward-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.45));
    overscroll-behavior: contain;
}

.sitools-forward__card {
    position: relative;
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 48px);
    border-radius: 10px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.06));
    box-shadow: var(
        --shadow_bg_middle_primary,
        0 18px 44px rgba(0, 0, 0, 0.16),
        0 2px 12px rgba(0, 0, 0, 0.08)
    );
    overflow: hidden;
    box-sizing: border-box;
    font-family: inherit;
}

body[q-theme="dark"] .sitools-forward__card {
    background: var(--bg_top_light, #2b2b2b);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: var(--border_primary, rgba(255, 255, 255, 0.12));
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.52), 0 2px 14px rgba(0, 0, 0, 0.32);
}

.sitools-forward__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 24px 10px;
    flex-shrink: 0;
}

.sitools-forward__title-wrap {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
}

.sitools-forward__title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
}

.sitools-forward__peer {
    font-size: 12px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.45));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

body[q-theme="dark"] .sitools-forward__peer {
    color: var(--text_secondary, rgba(255, 255, 255, 0.48));
}

.sitools-forward__close {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_primary, rgba(0, 0, 0, 0.72));
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.14s ease;
}

.sitools-forward__close:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-forward__close {
    color: var(--icon_primary, rgba(255, 255, 255, 0.78));
}

body[q-theme="dark"] .sitools-forward__close:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-forward__close svg {
    width: 15px;
    height: 15px;
    display: block;
}

.sitools-forward__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 6px 24px 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.sitools-forward__node {
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--fill_light_primary, #f5f5f7);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.06));
    display: flex;
    flex-direction: column;
    gap: 8px;
}

body[q-theme="dark"] .sitools-forward__node {
    background: var(--fill_standard_secondary, rgba(255, 255, 255, 0.06));
    border-color: var(--border_dark, rgba(255, 255, 255, 0.1));
}

.sitools-forward__node-top {
    display: flex;
    align-items: center;
    gap: 8px;
}

.sitools-forward__idx {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text_secondary, rgba(0, 0, 0, 0.5));
    min-width: 22px;
}

body[q-theme="dark"] .sitools-forward__idx {
    color: rgba(255, 255, 255, 0.52);
}

.sitools-forward__input,
.sitools-forward__textarea {
    border: 1px solid rgba(0, 0, 0, 0.1);
    border-radius: 6px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    font-family: inherit;
    font-size: 12.5px;
    padding: 5px 8px;
    outline: none;
    box-sizing: border-box;
    transition: border-color 0.14s ease;
}

.sitools-forward__input:focus,
.sitools-forward__textarea:focus {
    border-color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-forward__input,
body[q-theme="dark"] .sitools-forward__textarea {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.14);
    color: rgba(255, 255, 255, 0.92);
}

.sitools-forward__input--uin {
    width: 124px;
    flex-shrink: 0;
}

.sitools-forward__input--name {
    flex: 1 1 auto;
    min-width: 0;
}

.sitools-forward__textarea {
    width: 100%;
    min-height: 52px;
    resize: vertical;
    line-height: 1.45;
}

.sitools-forward__mini-btn {
    border: none;
    border-radius: 5px;
    padding: 4px 7px;
    font-size: 11.5px;
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_secondary, rgba(0, 0, 0, 0.72));
    cursor: pointer;
    flex-shrink: 0;
}

.sitools-forward__mini-btn:hover:not(:disabled) {
    background: rgba(0, 0, 0, 0.11);
    color: var(--text_primary, #000000);
}

.sitools-forward__mini-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
}

.sitools-forward__mini-btn--danger:hover:not(:disabled) {
    background: rgba(229, 72, 59, 0.16);
    color: var(--feedback_error, #e5483b);
}

body[q-theme="dark"] .sitools-forward__mini-btn {
    background: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.76);
}

.sitools-forward__add-row {
    display: flex;
    align-items: center;
    gap: 8px;
}

.sitools-forward__details {
    border-radius: 9px;
    border: 1px solid rgba(0, 0, 0, 0.08);
    background: var(--fill_light_primary, #f5f5f7);
    overflow: hidden;
}

body[q-theme="dark"] .sitools-forward__details {
    border-color: rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.04);
}

.sitools-forward__summary {
    list-style: none;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    user-select: none;
}

.sitools-forward__summary::-webkit-details-marker {
    display: none;
}

.sitools-forward__summary::before {
    content: "";
    inline-size: 9px;
    block-size: 9px;
    border-inline-end: 1.5px solid currentColor;
    border-block-end: 1.5px solid currentColor;
    transform: translateY(-1px) rotate(-45deg) scale(0.65);
    transition: transform 0.2s ease;
}

.sitools-forward__details[open] > .sitools-forward__summary::before {
    transform: translateY(-2px) rotate(45deg) scale(0.65);
}

.sitools-forward__details::details-content {
    interpolate-size: allow-keywords;
    overflow: clip;
    contain: layout;
}

.sitools-forward__details:not([open])::details-content {
    block-size: 0;
}

.sitools-forward__meta-grid {
    padding: 0 12px 12px;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}

.sitools-forward__meta-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11.5px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.56));
}

body[q-theme="dark"] .sitools-forward__meta-field {
    color: rgba(255, 255, 255, 0.58);
}

.sitools-forward__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 24px 20px;
    flex-shrink: 0;
}

.sitools-forward__foot-actions {
    display: flex;
    align-items: center;
    gap: 10px;
}

:where(.sitools-forward__qbtn) {
    min-width: 78px;
    height: 32px;
    padding: 0 16px;
    border-radius: 8px;
    font-family: inherit;
    font-size: 13px;
    cursor: pointer;
    box-sizing: border-box;
}

.sitools-forward__qbtn {
    min-width: 78px;
}
`;

interface MountedForwardSlot {
    wrapper: HTMLElement;
    cleanup: () => void;
}

export class ToolbarForwardBuilderController {
    private enabled = false;
    private styleHandle: CloverStyleHandle | null = null;
    private stopObserve: Cleanup | null = null;
    private readonly slots = new Set<MountedForwardSlot>();
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private selfUin = "";
    private selfNickname = "";

    setEnabled(next: boolean): void {
        if (this.enabled === next) {
            return;
        }
        this.enabled = next;
        if (next) {
            this.start();
        }
        else {
            this.stop();
        }
    }

    dispose(): void {
        this.enabled = false;
        this.stop();
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.close();
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(FORWARD_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
            });
        }
    }

    private start(): void {
        this.ensureStyle();
        void siToolsApi
            .getStatus()
            .then(st => {
                this.selfUin = st.selfUin || "";
                this.selfNickname = st.selfNickname || "";
            })
            .catch(() => {});

        if (this.stopObserve) {
            return;
        }
        this.stopObserve = dom.observe(".chat-func-bar", barEl => {
            if (!this.enabled) {
                return;
            }
            const host
                = barEl.querySelector<HTMLElement>(TOOLBAR_GROUP_SELECTOR) ?? barEl;
            if (!host || host.querySelector(".sitools-forward-bar-icon")) {
                return;
            }
            const slot = this.mountSlot(host);
            this.slots.add(slot);
            return () => {
                slot.cleanup();
                this.slots.delete(slot);
            };
        });
    }

    private stop(): void {
        this.stopObserve?.();
        this.stopObserve = null;
        for (const slot of [...this.slots]) {
            slot.cleanup();
            this.slots.delete(slot);
        }
        this.dockHandle?.destroy();
        this.dockHandle = null;
        if (this.dialogEl) {
            if (this.dialogEl.open) {
                this.dialogEl.close();
            }
            this.dialogEl.remove();
            this.dialogEl = null;
        }
    }

    private mountSlot(host: HTMLElement): MountedForwardSlot {
        const wrapper = document.createElement("div");
        wrapper.className = "bar-icon sitools-forward-bar-icon";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "icon-item sitools-forward-bar-btn";
        button.title = "构造合并转发";
        button.setAttribute("aria-label", "构造合并转发");
        button.innerHTML = FORWARD_TOOLBAR_SVG;
        button.addEventListener("click", () => {
            this.openDialog();
        });

        wrapper.append(button);
        host.append(wrapper);

        return {
            wrapper,
            cleanup: () => {
                wrapper.remove();
            },
        };
    }

    private openDialog(): void {
        if (this.dialogEl?.open && this.dialogEl.isConnected && this.dockHandle) {
            this.dockHandle.restore();
            return;
        }

        const peer = resolveCurrentChatPeer();
        if (!peer) {
            ui.toast("未检测到当前聊天会话", "error");
            return;
        }

        this.ensureStyle();
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.close();
        this.dialogEl?.remove();

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-forward-dialog";
        dialog.setAttribute("closedby", "any");
        const titleId = "sitools-forward-dialog-title";
        dialog.setAttribute("aria-labelledby", titleId);

        const card = document.createElement("div");
        card.className = "sitools-forward__card";

        const head = document.createElement("div");
        head.className = "sitools-forward__head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-forward__title-wrap";
        const title = document.createElement("h2");
        title.id = titleId;
        title.className = "sitools-forward__title";
        title.textContent = "构造合并转发";
        const peerTag = document.createElement("span");
        peerTag.className = "sitools-forward__peer";
        peerTag.textContent = peer.chatType === 2
            ? `群聊 ${peer.peerUid}`
            : `会话 ${peer.peerUid}`;
        titleWrap.append(title, peerTag);

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-forward__close";
        closeBtn.setAttribute("aria-label", "关闭");
        closeBtn.innerHTML = CLOSE_ICON_SVG;
        closeBtn.addEventListener("click", () => dialog.close());
        head.append(titleWrap);

        const body = document.createElement("div");
        body.className = "sitools-forward__body";

        const nodesWrap = document.createElement("div");
        nodesWrap.style.display = "flex";
        nodesWrap.style.flexDirection = "column";
        nodesWrap.style.gap = "10px";

        const drafts: ForwardNodeDraft[] = [
            { senderUin: this.selfUin, senderName: this.selfNickname, content: "" },
            { senderUin: this.selfUin, senderName: this.selfNickname, content: "" },
        ];

        const addRow = document.createElement("div");
        addRow.className = "sitools-forward__add-row";
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "q-button q-button--secondary q-button--default sitools-forward__qbtn";
        const addSpan = document.createElement("span");
        addSpan.className = "q-button__slot-warp";
        addSpan.textContent = "+ 添加一条消息";
        addBtn.append(addSpan);
        addRow.append(addBtn);

        const details = document.createElement("details");
        details.className = "sitools-forward__details";
        const summary = document.createElement("summary");
        summary.className = "sitools-forward__summary";
        summary.textContent = "自定义转发卡片标题与摘要（可选）";
        const metaGrid = document.createElement("div");
        metaGrid.className = "sitools-forward__meta-grid";

        const makeMetaField = (label: string, placeholder: string): {
            wrap: HTMLLabelElement;
            input: HTMLInputElement;
        } => {
            const wrap = document.createElement("label");
            wrap.className = "sitools-forward__meta-field";
            const text = document.createElement("span");
            text.textContent = label;
            const input = document.createElement("input");
            input.type = "text";
            input.className = "sitools-forward__input";
            input.placeholder = placeholder;
            wrap.append(text, input);
            return { wrap, input };
        };

        const sourceField = makeMetaField("卡片标题 (source)", "如：群聊的聊天记录");
        const summaryField = makeMetaField("底部摘要 (summary)", "如：查看转发消息");
        const promptField = makeMetaField("外显预览 (prompt)", "如：[聊天记录]");
        metaGrid.append(sourceField.wrap, summaryField.wrap, promptField.wrap);
        details.append(summary, metaGrid);

        body.append(nodesWrap, addRow, details);

        const foot = document.createElement("div");
        foot.className = "sitools-forward__foot";

        const countHint = document.createElement("span");
        countHint.className = "sitools-forward__peer";

        const footActions = document.createElement("div");
        footActions.className = "sitools-forward__foot-actions";

        const sendBtn = document.createElement("button");
        sendBtn.type = "button";
        sendBtn.className = "q-button q-button--primary q-button--default sitools-forward__qbtn";
        const sendSpan = document.createElement("span");
        sendSpan.className = "q-button__slot-warp";
        sendSpan.textContent = "发送";
        sendBtn.append(sendSpan);

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "q-button q-button--secondary q-button--default sitools-forward__qbtn";
        const cancelSpan = document.createElement("span");
        cancelSpan.className = "q-button__slot-warp";
        cancelSpan.textContent = "取消";
        cancelBtn.append(cancelSpan);
        cancelBtn.addEventListener("click", () => dialog.close());

        footActions.append(sendBtn, cancelBtn);
        foot.append(countHint, footActions);

        card.append(closeBtn, head, body, foot);
        dialog.append(card);

        let sending = false;

        const syncSendState = (): void => {
            const validCount = drafts.filter(d => d.content.trim().length > 0).length;
            countHint.textContent = `已填 ${validCount} / ${drafts.length} 条`;
            sendSpan.textContent = sending ? "发送中…" : "发送";
            sendBtn.disabled = sending || validCount === 0;
        };

        const renderNodes = (): void => {
            const frag = document.createDocumentFragment();
            drafts.forEach((draft, idx) => {
                const box = document.createElement("div");
                box.className = "sitools-forward__node";

                const top = document.createElement("div");
                top.className = "sitools-forward__node-top";

                const idxEl = document.createElement("span");
                idxEl.className = "sitools-forward__idx";
                idxEl.textContent = `#${idx + 1}`;

                const uinInput = document.createElement("input");
                uinInput.type = "text";
                uinInput.inputMode = "numeric";
                uinInput.className = "sitools-forward__input sitools-forward__input--uin";
                uinInput.placeholder = "发送者 QQ 号";
                uinInput.value = draft.senderUin;
                uinInput.addEventListener("input", () => {
                    draft.senderUin = uinInput.value.replace(/\D/g, "");
                    uinInput.value = draft.senderUin;
                });

                const nameInput = document.createElement("input");
                nameInput.type = "text";
                nameInput.className = "sitools-forward__input sitools-forward__input--name";
                nameInput.placeholder = "发送者昵称";
                nameInput.value = draft.senderName;
                nameInput.addEventListener("input", () => {
                    draft.senderName = nameInput.value;
                });

                const selfBtn = document.createElement("button");
                selfBtn.type = "button";
                selfBtn.className = "sitools-forward__mini-btn";
                selfBtn.textContent = "填自己";
                selfBtn.addEventListener("click", () => {
                    draft.senderUin = this.selfUin;
                    draft.senderName = this.selfNickname;
                    uinInput.value = draft.senderUin;
                    nameInput.value = draft.senderName;
                });

                const upBtn = document.createElement("button");
                upBtn.type = "button";
                upBtn.className = "sitools-forward__mini-btn";
                upBtn.textContent = "↑";
                upBtn.title = "上移";
                upBtn.disabled = idx === 0;
                upBtn.addEventListener("click", () => {
                    if (idx > 0) {
                        [drafts[idx - 1], drafts[idx]] = [drafts[idx]!, drafts[idx - 1]!];
                        renderNodes();
                    }
                });

                const downBtn = document.createElement("button");
                downBtn.type = "button";
                downBtn.className = "sitools-forward__mini-btn";
                downBtn.textContent = "↓";
                downBtn.title = "下移";
                downBtn.disabled = idx === drafts.length - 1;
                downBtn.addEventListener("click", () => {
                    if (idx < drafts.length - 1) {
                        [drafts[idx], drafts[idx + 1]] = [drafts[idx + 1]!, drafts[idx]!];
                        renderNodes();
                    }
                });

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "sitools-forward__mini-btn sitools-forward__mini-btn--danger";
                delBtn.textContent = "删";
                delBtn.title = "删除该条";
                delBtn.disabled = drafts.length <= 1;
                delBtn.addEventListener("click", () => {
                    if (drafts.length > 1) {
                        drafts.splice(idx, 1);
                        renderNodes();
                    }
                });

                top.append(idxEl, uinInput, nameInput, selfBtn, upBtn, downBtn, delBtn);

                const contentArea = document.createElement("textarea");
                contentArea.className = "sitools-forward__textarea";
                contentArea.placeholder = "输入该条消息的文本内容…";
                contentArea.value = draft.content;
                contentArea.addEventListener("input", () => {
                    draft.content = contentArea.value;
                    syncSendState();
                });

                box.append(top, contentArea);
                frag.append(box);
            });
            nodesWrap.replaceChildren(frag);
            syncSendState();
        };

        addBtn.addEventListener("click", () => {
            const last = drafts[drafts.length - 1];
            drafts.push({
                senderUin: last?.senderUin ?? this.selfUin,
                senderName: last?.senderName ?? this.selfNickname,
                content: "",
            });
            renderNodes();
            body.scrollTop = body.scrollHeight;
        });

        sendBtn.addEventListener("click", () => {
            if (sending) {
                return;
            }
            const validNodes = drafts.filter(d => d.content.trim().length > 0);
            if (validNodes.length === 0) {
                return;
            }
            sending = true;
            syncSendState();
            void siToolsApi
                .sendForwardNodes({
                    chatType: peer.chatType,
                    peerUid: peer.peerUid,
                    guildId: peer.guildId,
                    nodes: validNodes,
                    source: sourceField.input.value.trim() || undefined,
                    summary: summaryField.input.value.trim() || undefined,
                    prompt: promptField.input.value.trim() || undefined,
                })
                .then(res => {
                    if (res.ok) {
                        ui.toast("已发送合并转发消息", "success");
                        dialog.close();
                    }
                    else {
                        ui.toast(res.error || "发送合并转发失败", "error");
                    }
                })
                .catch(err => {
                    rendererLog.error(`sendForwardNodes threw: ${String(err)}`);
                    ui.toast("发送合并转发失败", "error");
                })
                .finally(() => {
                    sending = false;
                    syncSendState();
                });
        });

        if (!("closedBy" in HTMLDialogElement.prototype)) {
            dialog.addEventListener("click", ev => {
                if (ev.target !== dialog) {
                    return;
                }
                const rect = dialog.getBoundingClientRect();
                const inside
                    = rect.top <= ev.clientY
                        && ev.clientY <= rect.top + rect.height
                        && rect.left <= ev.clientX
                        && ev.clientX <= rect.left + rect.width;
                if (!inside) {
                    dialog.close();
                }
            });
        }

        renderNodes();
        document.body.append(dialog);
        this.dialogEl = dialog;
        const dockHandle = createDockableWindow({
            id: "forward-builder",
            title: "构造合并转发",
            iconSvg: FORWARD_TOOLBAR_SVG,
            element: dialog,
            sideWidth: "500px",
            cornerWidth: "440px",
            onClose: () => dialog.close(),
        });
        dockHandle.mountControls({
            floatingIn: card,
            dragHandle: head,
            closeButton: closeBtn,
        });
        dialog.addEventListener("close", () => {
            dockHandle.destroy();
            if (this.dockHandle === dockHandle) {
                this.dockHandle = null;
            }
            dialog.remove();
            if (this.dialogEl === dialog) {
                this.dialogEl = null;
            }
        });
        this.dockHandle = dockHandle;
        dockHandle.open();
    }
}
