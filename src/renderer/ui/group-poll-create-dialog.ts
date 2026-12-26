import type { CloverStyleHandle } from "clover:renderer";
import type {
    GroupPollAnonymousMode,
    GroupPollResultVisibility,
    GroupPollType,
    GroupPollVoteUpdatePolicy,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-group-poll-create-styles";
const MAX_OPTIONS = 15;

const ICON_POLL = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9.5" width="3.6" height="7" rx="1"/><rect x="8.2" y="3.5" width="3.6" height="13" rx="1"/><rect x="13.4" y="6.8" width="3.6" height="9.7" rx="1"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25"/></svg>`;
const ICON_PLUS = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 3.2V12.8M3.2 8H12.8"/></svg>`;
const ICON_TRASH = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5H12.5M6 4.5V3.3C6 2.9 6.3 2.5 6.8 2.5H9.2C9.7 2.5 10 2.9 10 3.3V4.5M5 4.5L5.5 12.6C5.5 13.1 5.9 13.5 6.4 13.5H9.6C10.1 13.5 10.5 13.1 10.5 12.6L11 4.5"/></svg>`;

const DEADLINE_PRESETS: { label: string; seconds: number }[] = [
    { label: "15分钟", seconds: 15 * 60 },
    { label: "1小时", seconds: 3600 },
    { label: "6小时", seconds: 6 * 3600 },
    { label: "24小时", seconds: 24 * 3600 },
    { label: "3天", seconds: 3 * 86_400 },
    { label: "7天", seconds: 7 * 86_400 },
];

const CREATE_POLL_CSS = `
dialog.sitools-poll-create-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    width: min(468px, calc(100vw - 32px));
    max-width: min(468px, calc(100vw - 32px));
    max-height: calc(100vh - 48px);
    overflow: hidden;
}

dialog.sitools-poll-create-dialog[open] {
    display: flex;
}

dialog.sitools-poll-create-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.36));
}

.sitools-poll-create-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: calc(100vh - 48px);
    border-radius: 12px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1a1b20);
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.08));
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.16), 0 2px 12px rgba(0, 0, 0, 0.08);
    overflow: hidden;
    font-family: inherit;
}

body[q-theme="dark"] .sitools-poll-create-shell,
body.q-theme-tokens-dark .sitools-poll-create-shell {
    background: var(--bg_top_light, #242428);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.1);
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.56);
}

.sitools-poll-create__topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid rgba(0, 0, 0, 0.07);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-poll-create__topbar,
body.q-theme-tokens-dark .sitools-poll-create__topbar {
    border-bottom-color: rgba(255, 255, 255, 0.09);
}

.sitools-poll-create__title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.sitools-poll-create__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 7px;
    background: rgba(0, 153, 255, 0.12);
    color: var(--brand_standard, #0099ff);
    flex-shrink: 0;
}

.sitools-poll-create__title {
    font-size: 14.5px;
    font-weight: 600;
}

.sitools-poll-create__group-tag {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_secondary, #6e737d);
    font-variant-numeric: tabular-nums;
}

body[q-theme="dark"] .sitools-poll-create__group-tag,
body.q-theme-tokens-dark .sitools-poll-create__group-tag {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.68);
}

.sitools-poll-create__top-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-poll-create__icon-btn {
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text_secondary, #6e737d);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

.sitools-poll-create__icon-btn:hover {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_primary, #111);
}

body[q-theme="dark"] .sitools-poll-create__icon-btn:hover,
body.q-theme-tokens-dark .sitools-poll-create__icon-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
}

.sitools-poll-create__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    scrollbar-width: thin;
}

.sitools-poll-create__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.sitools-poll-create__label {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text_secondary, #585d68);
    display: flex;
    align-items: center;
    justify-content: space-between;
}

body[q-theme="dark"] .sitools-poll-create__label,
body.q-theme-tokens-dark .sitools-poll-create__label {
    color: rgba(255, 255, 255, 0.72);
}

.sitools-poll-create__input,
.sitools-poll-create__textarea,
.sitools-poll-create__select {
    width: 100%;
    box-sizing: border-box;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.12);
    background: var(--bg_bottom_light, #f7f8fa);
    color: var(--text_primary, #1a1b20);
    padding: 8px 10px;
    font: inherit;
    font-size: 13px;
    outline: none;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}

.sitools-poll-create__input:focus,
.sitools-poll-create__textarea:focus,
.sitools-poll-create__select:focus {
    border-color: var(--brand_standard, #0099ff);
    background: var(--bg_top_light, #ffffff);
}

body[q-theme="dark"] .sitools-poll-create__input,
body[q-theme="dark"] .sitools-poll-create__textarea,
body[q-theme="dark"] .sitools-poll-create__select,
body.q-theme-tokens-dark .sitools-poll-create__input,
body.q-theme-tokens-dark .sitools-poll-create__textarea,
body.q-theme-tokens-dark .sitools-poll-create__select {
    border-color: rgba(255, 255, 255, 0.13);
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.92);
}

body[q-theme="dark"] .sitools-poll-create__select option,
body.q-theme-tokens-dark .sitools-poll-create__select option {
    background: #2b2b30;
    color: #f0f0f0;
}

.sitools-poll-create__textarea {
    resize: vertical;
    min-height: 54px;
    max-height: 110px;
}

.sitools-poll-create__opt-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
}

.sitools-poll-create__opt-row {
    display: flex;
    align-items: center;
    gap: 6px;
}

.sitools-poll-create__opt-idx {
    flex: 0 0 20px;
    font-size: 12px;
    color: var(--text_secondary, #868b94);
    text-align: center;
    font-variant-numeric: tabular-nums;
}

.sitools-poll-create__opt-del {
    flex: 0 0 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--text_secondary, #868b94);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

.sitools-poll-create__opt-del:hover:not(:disabled) {
    background: rgba(229, 72, 77, 0.1);
    color: #e5484d;
}

.sitools-poll-create__opt-del:disabled {
    opacity: 0.3;
    cursor: not-allowed;
}

.sitools-poll-create__add-opt {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 7px;
    border: 1px dashed rgba(0, 153, 255, 0.45);
    background: rgba(0, 153, 255, 0.06);
    color: var(--brand_standard, #0099ff);
    font-size: 12.5px;
    cursor: pointer;
}

.sitools-poll-create__add-opt:hover:not(:disabled) {
    background: rgba(0, 153, 255, 0.12);
}

.sitools-poll-create__add-opt:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.sitools-poll-create__card {
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.03);
    border: 1px solid rgba(0, 0, 0, 0.06);
    display: flex;
    flex-direction: column;
    gap: 10px;
}

body[q-theme="dark"] .sitools-poll-create__card,
body.q-theme-tokens-dark .sitools-poll-create__card {
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(255, 255, 255, 0.08);
}

.sitools-poll-create__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 13px;
}

.sitools-poll-create__seg {
    display: inline-flex;
    padding: 2px;
    border-radius: 7px;
    background: rgba(0, 0, 0, 0.06);
}

body[q-theme="dark"] .sitools-poll-create__seg,
body.q-theme-tokens-dark .sitools-poll-create__seg {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-poll-create__seg-btn {
    border: none;
    border-radius: 5px;
    padding: 4px 12px;
    font-size: 12px;
    background: transparent;
    color: var(--text_secondary, #6e737d);
    cursor: pointer;
}

.sitools-poll-create__seg-btn.is-active {
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #111);
    font-weight: 500;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

body[q-theme="dark"] .sitools-poll-create__seg-btn.is-active,
body.q-theme-tokens-dark .sitools-poll-create__seg-btn.is-active {
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
}

.sitools-poll-create__presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.sitools-poll-create__preset {
    border: 1px solid rgba(0, 0, 0, 0.1);
    border-radius: 6px;
    padding: 4px 9px;
    font-size: 12px;
    background: transparent;
    color: var(--text_secondary, #5a606b);
    cursor: pointer;
}

.sitools-poll-create__preset.is-active {
    border-color: var(--brand_standard, #0099ff);
    background: rgba(0, 153, 255, 0.12);
    color: var(--brand_standard, #0099ff);
    font-weight: 500;
}

body[q-theme="dark"] .sitools-poll-create__preset:not(.is-active),
body.q-theme-tokens-dark .sitools-poll-create__preset:not(.is-active) {
    border-color: rgba(255, 255, 255, 0.14);
    color: rgba(255, 255, 255, 0.72);
}

.sitools-poll-create__switch {
    position: relative;
    display: inline-flex;
    align-items: center;
    cursor: pointer;
}

.sitools-poll-create__switch input {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
}

.sitools-poll-create__switch-track {
    width: 36px;
    height: 20px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.2);
    transition: background-color 0.16s ease;
    position: relative;
}

body[q-theme="dark"] .sitools-poll-create__switch-track,
body.q-theme-tokens-dark .sitools-poll-create__switch-track {
    background: rgba(255, 255, 255, 0.22);
}

.sitools-poll-create__switch-track::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    transition: transform 0.16s ease;
}

.sitools-poll-create__switch input:checked + .sitools-poll-create__switch-track {
    background: var(--brand_standard, #0099ff);
}

.sitools-poll-create__switch input:checked + .sitools-poll-create__switch-track::after {
    transform: translateX(16px);
}

.sitools-poll-create__footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 16px 12px;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-poll-create__footer,
body.q-theme-tokens-dark .sitools-poll-create__footer {
    border-top-color: rgba(255, 255, 255, 0.09);
}

.sitools-poll-create__btn {
    border: none;
    border-radius: 8px;
    padding: 7px 16px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
}

.sitools-poll-create__btn--secondary {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_primary, #222);
}

body[q-theme="dark"] .sitools-poll-create__btn--secondary,
body.q-theme-tokens-dark .sitools-poll-create__btn--secondary {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.9);
}

.sitools-poll-create__btn--primary {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

.sitools-poll-create__btn--primary:disabled {
    opacity: 0.55;
    cursor: not-allowed;
}
`;

export class GroupPollCreateDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;

    private groupId = "";
    private titleText = "";
    private descText = "";
    private options: string[] = ["", ""];
    private pollType: GroupPollType = 1;
    private maxChoices = 2;
    private deadlineSeconds = 3600;
    private anonymous: GroupPollAnonymousMode = 1;
    private canUpdateVote: GroupPollVoteUpdatePolicy = 2;
    private visibility: GroupPollResultVisibility = 2;
    private submitting = false;

    private groupTagEl: HTMLElement | null = null;
    private bodyEl: HTMLElement | null = null;
    private submitBtn: HTMLButtonElement | null = null;
    private sessionSeq = 0;

    open(initialGroupId?: string): void {
        const peer = resolveCurrentChatPeer();
        const resolved = normalizeNumericId(initialGroupId)
            || (peer?.chatType === 2 ? normalizeNumericId(peer.peerUid) : "");
        if (!resolved) {
            ui.toast("请先打开一个群聊窗口再发起投票", "info");
            return;
        }
        this.sessionSeq += 1;
        this.groupId = resolved;
        this.resetForm();
        this.ensureMounted();
        if (this.groupTagEl) {
            this.groupTagEl.textContent = `群 ${this.groupId}`;
        }
        this.renderForm();
        this.dockHandle?.open();
    }

    close(): void {
        this.sessionSeq += 1;
        this.submitting = false;
        this.bodyEl?.replaceChildren();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.sessionSeq += 1;
        this.submitting = false;
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.groupTagEl = null;
        this.bodyEl = null;
        this.submitBtn = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private resetForm(): void {
        this.titleText = "";
        this.descText = "";
        this.options = ["", ""];
        this.pollType = 1;
        this.maxChoices = 2;
        this.deadlineSeconds = 3600;
        this.anonymous = 1;
        this.canUpdateVote = 2;
        this.visibility = 2;
        this.submitting = false;
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(CREATE_POLL_CSS, {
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
        this.dialogEl = null;

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-poll-create-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-poll-create-shell";

        const topbar = document.createElement("div");
        topbar.className = "sitools-poll-create__topbar";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-poll-create__title-wrap";
        const icon = document.createElement("span");
        icon.className = "sitools-poll-create__icon";
        icon.innerHTML = ICON_POLL;
        const title = document.createElement("span");
        title.className = "sitools-poll-create__title";
        title.textContent = "发起群投票";
        const groupTag = document.createElement("span");
        groupTag.className = "sitools-poll-create__group-tag";
        this.groupTagEl = groupTag;
        titleWrap.append(icon, title, groupTag);

        const topActions = document.createElement("div");
        topActions.className = "sitools-poll-create__top-actions";
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-poll-create__icon-btn";
        closeBtn.title = "关闭";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());
        topActions.append(closeBtn);
        topbar.append(titleWrap, topActions);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-poll-create__body";
        this.bodyEl = bodyEl;

        const footer = document.createElement("div");
        footer.className = "sitools-poll-create__footer";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "sitools-poll-create__btn sitools-poll-create__btn--secondary";
        cancelBtn.textContent = "取消";
        cancelBtn.addEventListener("click", () => this.close());

        const submitBtn = document.createElement("button");
        submitBtn.type = "button";
        submitBtn.className = "sitools-poll-create__btn sitools-poll-create__btn--primary";
        submitBtn.textContent = "发布投票";
        submitBtn.addEventListener("click", () => {
            void this.handleSubmit();
        });
        this.submitBtn = submitBtn;

        footer.append(cancelBtn, submitBtn);
        shell.append(topbar, bodyEl, footer);
        dialog.append(shell);
        dialog.addEventListener("close", () => {
            this.sessionSeq += 1;
            this.submitting = false;
            this.bodyEl?.replaceChildren();
            this.dockHandle?.notifyClosed();
        });
        document.body.append(dialog);
        this.dialogEl = dialog;

        this.dockHandle = createDockableWindow({
            id: "group-poll-create",
            title: "发起群投票",
            iconSvg: ICON_POLL,
            element: dialog,
            onClose: () => this.close(),
            sideWidth: "430px",
            cornerWidth: "410px",
            compact: true,
        });
        this.dockHandle.mountControls({
            container: topActions,
            before: closeBtn,
            dragHandle: topbar,
        });
    }

    private updateSubmitState(): void {
        if (!this.submitBtn) {
            return;
        }
        const validOpts = this.options.filter(o => o.trim().length > 0);
        const ready = !this.submitting && this.titleText.trim().length > 0 && validOpts.length >= 2;
        this.submitBtn.disabled = !ready;
        this.submitBtn.textContent = this.submitting ? "发布中…" : "发布投票";
    }

    private renderForm(): void {
        if (!this.bodyEl) {
            return;
        }
        const prevScroll = this.bodyEl.scrollTop;
        this.bodyEl.replaceChildren();

        // Title
        const titleField = document.createElement("div");
        titleField.className = "sitools-poll-create__field";
        const titleLabel = document.createElement("label");
        titleLabel.className = "sitools-poll-create__label";
        titleLabel.textContent = "投票主题";
        const titleInput = document.createElement("input");
        titleInput.type = "text";
        titleInput.className = "sitools-poll-create__input";
        titleInput.placeholder = "输入投票标题（必填）";
        titleInput.maxLength = 100;
        titleInput.value = this.titleText;
        titleInput.addEventListener("input", () => {
            this.titleText = titleInput.value;
            this.updateSubmitState();
        });
        titleField.append(titleLabel, titleInput);
        this.bodyEl.append(titleField);

        // Description
        const descField = document.createElement("div");
        descField.className = "sitools-poll-create__field";
        const descLabel = document.createElement("label");
        descLabel.className = "sitools-poll-create__label";
        descLabel.textContent = "补充说明（可选）";
        const descInput = document.createElement("textarea");
        descInput.className = "sitools-poll-create__textarea";
        descInput.placeholder = "可补充背景说明或投票规则…";
        descInput.maxLength = 300;
        descInput.value = this.descText;
        descInput.addEventListener("input", () => {
            this.descText = descInput.value;
        });
        descField.append(descLabel, descInput);
        this.bodyEl.append(descField);

        // Options
        const optField = document.createElement("div");
        optField.className = "sitools-poll-create__field";
        const optLabel = document.createElement("div");
        optLabel.className = "sitools-poll-create__label";
        const optTitle = document.createElement("span");
        optTitle.textContent = "选项列表";
        const optCount = document.createElement("span");
        optCount.textContent = `${this.options.length} / ${MAX_OPTIONS}`;
        optLabel.append(optTitle, optCount);

        const optList = document.createElement("div");
        optList.className = "sitools-poll-create__opt-list";

        this.options.forEach((val, idx) => {
            const row = document.createElement("div");
            row.className = "sitools-poll-create__opt-row";
            const num = document.createElement("span");
            num.className = "sitools-poll-create__opt-idx";
            num.textContent = String(idx + 1);

            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "sitools-poll-create__input";
            inp.placeholder = `选项 ${idx + 1}`;
            inp.maxLength = 80;
            inp.value = val;
            inp.addEventListener("input", () => {
                this.options[idx] = inp.value;
                this.updateSubmitState();
            });
            inp.addEventListener("keydown", ev => {
                if (ev.key === "Enter" && idx === this.options.length - 1 && this.options.length < MAX_OPTIONS) {
                    ev.preventDefault();
                    this.options.push("");
                    this.maxChoices = Math.min(this.maxChoices, this.options.length);
                    this.renderForm();
                    const inputs = this.bodyEl?.querySelectorAll<HTMLInputElement>(".sitools-poll-create__opt-row input");
                    inputs?.[inputs.length - 1]?.focus();
                }
            });

            const del = document.createElement("button");
            del.type = "button";
            del.className = "sitools-poll-create__opt-del";
            del.title = "删除该选项";
            del.disabled = this.options.length <= 2;
            del.innerHTML = ICON_TRASH;
            del.addEventListener("click", () => {
                if (this.options.length <= 2) {
                    return;
                }
                this.options.splice(idx, 1);
                this.maxChoices = Math.max(2, Math.min(this.maxChoices, this.options.length));
                this.renderForm();
            });

            row.append(num, inp, del);
            optList.append(row);
        });

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "sitools-poll-create__add-opt";
        addBtn.disabled = this.options.length >= MAX_OPTIONS;
        addBtn.innerHTML = `${ICON_PLUS}<span>添加选项</span>`;
        addBtn.addEventListener("click", () => {
            if (this.options.length >= MAX_OPTIONS) {
                return;
            }
            this.options.push("");
            if (this.pollType === 2 && this.maxChoices === this.options.length - 1) {
                this.maxChoices = this.options.length;
            }
            this.renderForm();
            const inputs = this.bodyEl?.querySelectorAll<HTMLInputElement>(".sitools-poll-create__opt-row input");
            inputs?.[inputs.length - 1]?.focus();
        });

        optField.append(optLabel, optList, addBtn);
        this.bodyEl.append(optField);

        // Settings card
        const card = document.createElement("div");
        card.className = "sitools-poll-create__card";

        // Single / Multiple
        const typeRow = document.createElement("div");
        typeRow.className = "sitools-poll-create__row";
        const typeLbl = document.createElement("span");
        typeLbl.textContent = "选择类型";
        const typeSeg = document.createElement("div");
        typeSeg.className = "sitools-poll-create__seg";
        for (const mode of [{ v: 1 as GroupPollType, label: "单选" }, { v: 2 as GroupPollType, label: "多选" }]) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = this.pollType === mode.v
                ? "sitools-poll-create__seg-btn is-active"
                : "sitools-poll-create__seg-btn";
            b.textContent = mode.label;
            b.addEventListener("click", () => {
                this.pollType = mode.v;
                if (mode.v === 2) {
                    this.maxChoices = Math.max(2, this.options.length);
                }
                this.renderForm();
            });
            typeSeg.append(b);
        }
        typeRow.append(typeLbl, typeSeg);
        card.append(typeRow);

        if (this.pollType === 2) {
            const maxRow = document.createElement("div");
            maxRow.className = "sitools-poll-create__row";
            const maxLbl = document.createElement("span");
            maxLbl.textContent = "最多可选";
            const maxSel = document.createElement("select");
            maxSel.className = "sitools-poll-create__select";
            maxSel.style.width = "120px";
            const limit = Math.max(2, this.options.length);
            this.maxChoices = Math.max(2, Math.min(limit, this.maxChoices));
            for (let n = 2; n <= limit; n += 1) {
                const opt = document.createElement("option");
                opt.value = String(n);
                opt.textContent = n === limit ? `不限 (${n} 项)` : `${n} 项`;
                opt.selected = n === this.maxChoices;
                maxSel.append(opt);
            }
            maxSel.addEventListener("change", () => {
                this.maxChoices = Number(maxSel.value) || limit;
            });
            maxRow.append(maxLbl, maxSel);
            card.append(maxRow);
        }

        // Deadline presets
        const ddlWrap = document.createElement("div");
        ddlWrap.className = "sitools-poll-create__field";
        const ddlLbl = document.createElement("span");
        ddlLbl.style.fontSize = "13px";
        ddlLbl.textContent = "截止时间";
        const presets = document.createElement("div");
        presets.className = "sitools-poll-create__presets";
        for (const p of DEADLINE_PRESETS) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = this.deadlineSeconds === p.seconds
                ? "sitools-poll-create__preset is-active"
                : "sitools-poll-create__preset";
            b.textContent = p.label;
            b.addEventListener("click", () => {
                this.deadlineSeconds = p.seconds;
                this.renderForm();
            });
            presets.append(b);
        }
        ddlWrap.append(ddlLbl, presets);
        card.append(ddlWrap);

        // Toggle helper
        const addToggleRow = (
            label: string,
            checked: boolean,
            onChange: (val: boolean) => void,
        ): void => {
            const row = document.createElement("div");
            row.className = "sitools-poll-create__row";
            const span = document.createElement("span");
            span.textContent = label;
            const sw = document.createElement("label");
            sw.className = "sitools-poll-create__switch";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.checked = checked;
            input.addEventListener("change", () => onChange(input.checked));
            const track = document.createElement("span");
            track.className = "sitools-poll-create__switch-track";
            sw.append(input, track);
            row.append(span, sw);
            card.append(row);
        };

        addToggleRow("匿名投票", this.anonymous === 2, val => {
            this.anonymous = val ? 2 : 1;
        });

        addToggleRow("允许撤销 / 改投", this.canUpdateVote === 2, val => {
            this.canUpdateVote = val ? 2 : 1;
        });

        // Visibility
        const visRow = document.createElement("div");
        visRow.className = "sitools-poll-create__row";
        const visLbl = document.createElement("span");
        visLbl.textContent = "结果可见性";
        const visSel = document.createElement("select");
        visSel.className = "sitools-poll-create__select";
        visSel.style.width = "144px";
        const visItems: { v: GroupPollResultVisibility; label: string }[] = [
            { v: 2, label: "投票后可见" },
            { v: 1, label: "始终可见" },
            { v: 3, label: "结束后可见" },
            { v: 4, label: "仅发起人可见" },
        ];
        for (const item of visItems) {
            const opt = document.createElement("option");
            opt.value = String(item.v);
            opt.textContent = item.label;
            opt.selected = item.v === this.visibility;
            visSel.append(opt);
        }
        visSel.addEventListener("change", () => {
            const v = Number(visSel.value);
            if (v === 1 || v === 2 || v === 3 || v === 4) {
                this.visibility = v;
            }
        });
        visRow.append(visLbl, visSel);
        card.append(visRow);

        this.bodyEl.append(card);
        this.bodyEl.scrollTop = prevScroll;
        this.updateSubmitState();
    }

    private async handleSubmit(): Promise<void> {
        if (this.submitting || !this.groupId) {
            return;
        }
        const title = this.titleText.trim();
        const options = this.options.map(o => o.trim()).filter(Boolean);
        if (!title) {
            ui.toast("请填写投票主题", "info");
            return;
        }
        if (options.length < 2) {
            ui.toast("请至少填写 2 个有效选项", "info");
            return;
        }

        const seq = this.sessionSeq;
        this.submitting = true;
        this.updateSubmitState();
        try {
            const deadline = Math.floor(Date.now() / 1000) + this.deadlineSeconds;
            const res = await siToolsApi.createGroupPoll({
                groupId: this.groupId,
                title,
                description: this.descText.trim(),
                options,
                pollType: this.pollType,
                maxChoices: this.pollType === 2
                    ? Math.max(2, Math.min(options.length, this.maxChoices))
                    : 1,
                deadline,
                visibility: this.visibility,
                anonymous: this.anonymous,
                canUpdateVote: this.canUpdateVote,
            });
            if (res.ok) {
                ui.toast("投票已发布到群聊", "success");
                if (seq === this.sessionSeq) {
                    this.close();
                }
            }
            else {
                ui.toast(res.error || "发起投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`createGroupPoll(${this.groupId}) threw: ${String(err)}`);
            ui.toast("发起投票失败", "error");
        }
        finally {
            if (seq === this.sessionSeq) {
                this.submitting = false;
                this.updateSubmitState();
            }
        }
    }
}
