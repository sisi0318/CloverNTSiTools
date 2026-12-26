import type { CloverStyleHandle } from "clover:renderer";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom } from "clover:renderer";
import {
    acquireCopyCommandHandler,
    COPY_CONTROL_CSS,
    createCopyControl,
} from "./copy-control";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-voice-text-dialog-styles";
const CLOSE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;
const VOICE_DOCK_ICON_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.2" width="4" height="7" rx="2"/><path d="M3.5 7.6a4.5 4.5 0 0 0 9 0M8 12.1V14"/></svg>`;

const DIALOG_CSS = `
${COPY_CONTROL_CSS}

dialog.sitools-voice-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    max-width: min(440px, calc(100vw - 32px));
    width: 100%;
    overflow: visible;
}

dialog.sitools-voice-dialog[open] {
    display: block;
}

dialog.sitools-voice-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.45));
    overscroll-behavior: contain;
}

.sitools-voice__card {
    position: relative;
    border-radius: 10px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.06));
    box-shadow: var(
        --shadow_bg_middle_primary,
        0 18px 44px rgba(0, 0, 0, 0.16),
        0 2px 12px rgba(0, 0, 0, 0.08)
    );
    padding: 0 24px 20px;
    overflow: hidden;
    box-sizing: border-box;
    font-family: inherit;
}

body[q-theme="dark"] .sitools-voice__card,
body.q-theme-tokens-dark .sitools-voice__card {
    background: var(--bg_top_light, #2b2b2b);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: var(--border_primary, rgba(255, 255, 255, 0.12));
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.52), 0 2px 14px rgba(0, 0, 0, 0.32);
}

.sitools-voice__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.sitools-voice__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
}

.sitools-voice__close {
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
}

.sitools-voice__close:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-voice__close,
body.q-theme-tokens-dark .sitools-voice__close {
    color: rgba(255, 255, 255, 0.78);
}

.sitools-voice__close svg {
    width: 15px;
    height: 15px;
}

.sitools-voice__content {
    margin-top: 12px;
    padding: 12px;
    border-radius: 8px;
    background: var(--fill_light_primary, #f5f5f7);
    font-size: 13.5px;
    line-height: 1.6;
    max-height: 260px;
    overflow-y: auto;
    white-space: pre-wrap;
    word-break: break-word;
    user-select: text;
}

body[q-theme="dark"] .sitools-voice__content,
body.q-theme-tokens-dark .sitools-voice__content {
    background: rgba(255, 255, 255, 0.06);
}

.sitools-voice__content.is-error {
    color: var(--feedback_error, #e5483b);
}

.sitools-voice__footer {
    margin-top: 12px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
}
`;

let styleHandle: CloverStyleHandle | null = null;
let releaseCopy: (() => void) | null = null;
let dialogEl: HTMLDialogElement | null = null;
let dockHandle: DockableWindowHandle | null = null;
let contentEl: HTMLDivElement | null = null;
let footerEl: HTMLDivElement | null = null;

function ensureMounted(): void {
    if (!styleHandle) {
        styleHandle = dom.injectStyle(DIALOG_CSS, {
            id: STYLE_ID,
            kinds: ["main", "chat", "guild", "record"],
        });
    }
    if (!releaseCopy) {
        releaseCopy = acquireCopyCommandHandler();
    }
    if (dialogEl && dialogEl.isConnected) {
        return;
    }
    if (dockHandle) {
        dockHandle.destroy();
        dockHandle = null;
    }
    dialogEl?.remove();
    dialogEl = null;

    const dialog = document.createElement("dialog");
    dialog.className = "sitools-voice-dialog";
    dialog.setAttribute("closedby", "any");
    const titleId = "sitools-voice-dialog-title";
    dialog.setAttribute("aria-labelledby", titleId);

    const card = document.createElement("div");
    card.className = "sitools-voice__card";

    const head = document.createElement("div");
    head.className = "sitools-voice__head";

    const title = document.createElement("h2");
    title.id = titleId;
    title.className = "sitools-voice__title";
    title.textContent = "语音转文字";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sitools-voice__close";
    closeBtn.setAttribute("aria-label", "关闭");
    closeBtn.innerHTML = CLOSE_ICON_SVG;
    closeBtn.addEventListener("click", () => dialog.close());

    head.append(title);

    const content = document.createElement("div");
    content.id = "sitools-voice-transcript-text";
    content.className = "sitools-voice__content";

    const footer = document.createElement("div");
    footer.className = "sitools-voice__footer";

    card.append(closeBtn, head, content, footer);
    dialog.append(card);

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

    document.body.append(dialog);
    dialogEl = dialog;
    contentEl = content;
    footerEl = footer;
    dockHandle = createDockableWindow({
        id: "voice-text",
        title: "语音转文字",
        iconSvg: VOICE_DOCK_ICON_SVG,
        element: dialog,
        sideWidth: "400px",
        cornerWidth: "380px",
        compact: true,
        onClose: () => dialog.close(),
    });
    dockHandle.mountControls({
        floatingIn: card,
        dragHandle: head,
        closeButton: closeBtn,
        sheetBleedX: 24,
    });
    dialog.addEventListener("close", () => {
        dockHandle?.notifyClosed();
        content.replaceChildren();
        footer.replaceChildren();
    });
}

export function isVoiceTextDialogActive(): boolean {
    return Boolean(dialogEl?.isConnected && (dialogEl.open || dockHandle?.isMinimized()));
}

export function openVoiceTextDialog(state: {
    loading?: boolean;
    text?: string;
    error?: string;
    onlyIfOpen?: boolean;
}): void {
    if (state.onlyIfOpen && !isVoiceTextDialogActive()) {
        return;
    }
    ensureMounted();
    const content = contentEl!;
    const footer = footerEl!;

    content.classList.toggle("is-error", Boolean(state.error));
    if (state.loading) {
        content.textContent = "正在识别语音文字…";
        footer.replaceChildren();
        dockHandle?.setBadge("识别中…", "loading");
        dockHandle?.open();
    }
    else if (state.error) {
        content.textContent = state.error;
        footer.replaceChildren();
        dockHandle?.setBadge("识别失败", "error");
        if (!dockHandle?.isMinimized()) {
            dockHandle?.open();
        }
    }
    else {
        content.textContent = state.text || "";
        footer.replaceChildren(
            createCopyControl(content.id, {
                ariaLabel: "复制识别文字",
                visibleText: "复制文字",
            }),
        );
        dockHandle?.setBadge("识别完成", "success");
        if (!dockHandle?.isMinimized()) {
            dockHandle?.open();
        }
    }
}

export function disposeVoiceTextDialogHost(): void {
    dockHandle?.destroy();
    dockHandle = null;
    dialogEl?.close();
    dialogEl?.remove();
    dialogEl = null;
    contentEl = null;
    footerEl = null;
    releaseCopy?.();
    releaseCopy = null;
    styleHandle?.();
    styleHandle = null;
}
