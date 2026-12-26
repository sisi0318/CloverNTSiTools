import type { CloverStyleHandle } from "clover:renderer";
import type { SpecialTitleMemberContext } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { SPECIAL_TITLE_MAX_UTF8_BYTES, utf8ByteLength } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-special-title-dialog-styles";

const CLOSE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;
const TITLE_DOCK_ICON_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 11.2 3.6 5.2l3 2.5L8 4l1.4 3.7 3-2.5 1.4 6H2.2Z"/></svg>`;

const DIALOG_CSS = `
dialog.sitools-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    max-width: min(376px, calc(100vw - 32px));
    width: 100%;
    overflow: visible;
}

dialog.sitools-dialog[open] {
    display: block;
}

dialog.sitools-dialog:modal {
    overscroll-behavior: contain;
}

dialog.sitools-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.45));
    overflow: hidden;
    overscroll-behavior: contain;
}

.sitools-dialog__card {
    position: relative;
    padding: 0 24px 20px;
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

body[q-theme="dark"] .sitools-dialog__card,
body.q-theme-tokens-dark .sitools-dialog__card {
    background: var(--bg_top_light, #2b2b2b);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: var(--border_primary, rgba(255, 255, 255, 0.12));
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.52), 0 2px 14px rgba(0, 0, 0, 0.32);
}

.sitools-dialog__close {
    position: absolute;
    top: 12px;
    right: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_primary, rgba(0, 0, 0, 0.72));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-dialog__close:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-dialog__close,
body.q-theme-tokens-dark .sitools-dialog__close {
    color: var(--icon_primary, rgba(255, 255, 255, 0.78));
}

body[q-theme="dark"] .sitools-dialog__close:hover,
body.q-theme-tokens-dark .sitools-dialog__close:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-dialog__close svg {
    width: 15px;
    height: 15px;
    display: block;
}

.sitools-dialog__header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
}

.sitools-dialog__title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
    color: var(--text_primary, #000000);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-dialog__title,
body.q-theme-tokens-dark .sitools-dialog__title {
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
}

.sitools-dialog__target {
    font-size: 12px;
    line-height: 18px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.45));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

body[q-theme="dark"] .sitools-dialog__target,
body.q-theme-tokens-dark .sitools-dialog__target {
    color: var(--text_secondary, rgba(255, 255, 255, 0.48));
}

.sitools-dialog__editor {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 88px;
    border-radius: 6px;
    background: var(--fill_light_primary, #f5f5f7);
    border: 1px solid var(--border_dark, rgba(0, 0, 0, 0.1));
    box-sizing: border-box;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}

.sitools-dialog__editor:focus-within {
    border-color: var(--brand_standard, rgba(0, 0, 0, 0.28));
}

.sitools-dialog__editor.is-invalid {
    border-color: var(--feedback_error, #f74c30);
}

body[q-theme="dark"] .sitools-dialog__editor,
body.q-theme-tokens-dark .sitools-dialog__editor {
    background: var(--fill_standard_secondary, rgba(255, 255, 255, 0.06));
    border-color: var(--border_dark, rgba(255, 255, 255, 0.12));
}

.sitools-dialog__input {
    width: 100%;
    padding: 10px 12px 6px;
    border: none;
    background: transparent;
    color: var(--text_primary, #000000);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    outline: none;
    box-sizing: border-box;
}

.sitools-dialog__input::placeholder {
    color: var(--text_tertiary, rgba(0, 0, 0, 0.36));
}

.sitools-dialog__input::selection {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 26%, transparent);
    color: inherit;
}

body[q-theme="dark"] .sitools-dialog__input,
body.q-theme-tokens-dark .sitools-dialog__input {
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
}

body[q-theme="dark"] .sitools-dialog__input::placeholder,
body.q-theme-tokens-dark .sitools-dialog__input::placeholder {
    color: var(--text_tertiary, rgba(255, 255, 255, 0.36));
}

.sitools-dialog__editor-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 12px 8px;
    font-size: 12px;
    line-height: 16px;
    color: var(--text_tertiary, rgba(0, 0, 0, 0.42));
}

body[q-theme="dark"] .sitools-dialog__editor-foot,
body.q-theme-tokens-dark .sitools-dialog__editor-foot {
    color: var(--text_tertiary, rgba(255, 255, 255, 0.44));
}

.sitools-dialog__clear-link {
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text_secondary, rgba(0, 0, 0, 0.5));
    font-family: inherit;
    font-size: 12px;
    line-height: 16px;
    cursor: pointer;
    transition: color 0.14s ease;
}

.sitools-dialog__clear-link:hover:not(:disabled) {
    color: var(--text_primary, #000000);
}

.sitools-dialog__clear-link:disabled {
    opacity: 0.4;
    cursor: not-allowed;
}

.sitools-dialog__clear-link[hidden] {
    display: none;
}

body[q-theme="dark"] .sitools-dialog__clear-link,
body.q-theme-tokens-dark .sitools-dialog__clear-link {
    color: var(--text_secondary, rgba(255, 255, 255, 0.55));
}

body[q-theme="dark"] .sitools-dialog__clear-link:hover:not(:disabled),
body.q-theme-tokens-dark .sitools-dialog__clear-link:hover:not(:disabled) {
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
}

.sitools-dialog__counter {
    margin-left: auto;
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
}

.sitools-dialog__counter.is-over {
    color: var(--feedback_error, #f74c30);
    font-weight: 500;
}

.sitools-dialog__banner {
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1.5;
    display: none;
    flex-direction: column;
    gap: 6px;
}

.sitools-dialog__banner.is-visible {
    display: flex;
}

.sitools-dialog__banner--warn {
    background: rgba(245, 158, 11, 0.11);
    border: 1px solid rgba(245, 158, 11, 0.26);
    color: #9a5b00;
}

body[q-theme="dark"] .sitools-dialog__banner--warn,
body.q-theme-tokens-dark .sitools-dialog__banner--warn {
    background: rgba(245, 158, 11, 0.15);
    border-color: rgba(245, 158, 11, 0.3);
    color: #fcd34d;
}

.sitools-dialog__banner--error {
    background: rgba(247, 76, 48, 0.1);
    border: 1px solid rgba(247, 76, 48, 0.25);
    color: var(--feedback_error, #cf3422);
}

body[q-theme="dark"] .sitools-dialog__banner--error,
body.q-theme-tokens-dark .sitools-dialog__banner--error {
    background: rgba(247, 76, 48, 0.15);
    border-color: rgba(247, 76, 48, 0.32);
    color: #ff958a;
}

.sitools-dialog__banner-link {
    align-self: flex-start;
    padding: 2px 8px;
    border-radius: 4px;
    border: 1px solid currentColor;
    background: transparent;
    color: inherit;
    font-family: inherit;
    font-size: 11.5px;
    cursor: pointer;
}

.sitools-dialog__banner-link:hover {
    background: rgba(0, 0, 0, 0.05);
}

.sitools-dialog__actions {
    margin-top: 20px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
}

:where(.sitools-dialog__qbtn) {
    min-width: 78px;
    height: 32px;
    padding: 0 18px;
    border-radius: 8px;
    font-family: inherit;
    font-size: 13.5px;
    cursor: pointer;
    box-sizing: border-box;
}

.sitools-dialog__qbtn {
    min-width: 78px;
}
`;

export interface SpecialTitleDialogTarget {
    groupId: string;
    targetUin?: string;
    targetUid?: string;
    displayName?: string;
}

let styleHandle: CloverStyleHandle | null = null;
let activeDialog: HTMLDialogElement | null = null;

function ensureStyles(): void {
    if (!styleHandle) {
        styleHandle = dom.injectStyle(DIALOG_CSS, {
            id: STYLE_ID,
            kinds: ["main", "chat", "guild", "record"],
        });
    }
}

function installLightDismissFallback(dialog: HTMLDialogElement): void {
    if ("closedBy" in HTMLDialogElement.prototype) {
        return;
    }
    const isOutside = (ev: PointerEvent): boolean => {
        const rect = dialog.getBoundingClientRect();
        return (
            ev.clientX < rect.left
            || ev.clientX > rect.right
            || ev.clientY < rect.top
            || ev.clientY > rect.bottom
        );
    };
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", ev => {
        pressedOutside = isOutside(ev);
    });
    dialog.addEventListener("pointerup", ev => {
        if (pressedOutside && isOutside(ev)) {
            dialog.close();
        }
        pressedOutside = false;
    });
}

let activeDockHandle: DockableWindowHandle | null = null;

function releaseActiveDialog(): void {
    if (activeDockHandle) {
        activeDockHandle.destroy();
        activeDockHandle = null;
    }
    if (activeDialog) {
        if (activeDialog.open) {
            activeDialog.close();
        }
        activeDialog.remove();
        activeDialog = null;
    }
}

export function disposeSpecialTitleDialogHost(): void {
    releaseActiveDialog();
    styleHandle?.();
    styleHandle = null;
}

export function openSpecialTitleDialog(target: SpecialTitleDialogTarget): void {
    ensureStyles();
    releaseActiveDialog();

    let closed = false;
    let loadingInitial = true;
    let submitting = false;
    let userEdited = false;
    let resolvedUin = target.targetUin || "";
    let resolvedUid = target.targetUid || "";
    let resolvedName = target.displayName || target.targetUin || "";

    const titleId = `sitools-title-${Date.now()}`;

    const dialog = document.createElement("dialog");
    dialog.className = "sitools-dialog";
    dialog.setAttribute("closedby", "any");
    dialog.setAttribute("aria-labelledby", titleId);
    installLightDismissFallback(dialog);

    const card = document.createElement("div");
    card.className = "sitools-dialog__card";

    // Top-right close icon button
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sitools-dialog__close";
    closeBtn.setAttribute("aria-label", "关闭");
    closeBtn.innerHTML = CLOSE_ICON_SVG;
    closeBtn.addEventListener("click", () => {
        dialog.close();
    });

    // Clean native-style header
    const header = document.createElement("div");
    header.className = "sitools-dialog__header";

    const heading = document.createElement("h1");
    heading.id = titleId;
    heading.className = "sitools-dialog__title";
    heading.textContent = "修改群头衔";

    const targetLabel = document.createElement("span");
    targetLabel.className = "sitools-dialog__target";
    targetLabel.textContent = resolvedName;
    targetLabel.title = resolvedUin
        ? `${resolvedName || resolvedUin} (${resolvedUin})`
        : resolvedName;

    header.append(heading, targetLabel);

    // Form & native-style soft input box
    const form = document.createElement("form");
    form.noValidate = true;

    const editor = document.createElement("div");
    editor.className = "sitools-dialog__editor";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "sitools-dialog__input";
    input.setAttribute("aria-label", "群头衔");
    input.placeholder = "请输入群头衔";
    input.autocomplete = "off";
    input.autofocus = true;

    const editorFoot = document.createElement("div");
    editorFoot.className = "sitools-dialog__editor-foot";

    const clearLink = document.createElement("button");
    clearLink.type = "button";
    clearLink.className = "sitools-dialog__clear-link";
    clearLink.textContent = "清空";
    clearLink.hidden = true;

    const counterEl = document.createElement("span");
    counterEl.className = "sitools-dialog__counter";
    counterEl.textContent = `0 / ${SPECIAL_TITLE_MAX_UTF8_BYTES}`;

    editorFoot.append(clearLink, counterEl);
    editor.append(input, editorFoot);

    // Warning / Error banners (only shown when needed)
    const warnBanner = document.createElement("div");
    warnBanner.className = "sitools-dialog__banner sitools-dialog__banner--warn";

    const errorBanner = document.createElement("div");
    errorBanner.className = "sitools-dialog__banner sitools-dialog__banner--error";

    // Footer actions: QQNT native order [ 确定 ] [ 取消 ] using native .q-button classes
    const actions = document.createElement("div");
    actions.className = "sitools-dialog__actions";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "q-button q-button--primary q-button--default sitools-dialog__qbtn";
    const saveSpan = document.createElement("span");
    saveSpan.className = "q-button__slot-warp";
    saveSpan.textContent = "确定";
    saveBtn.append(saveSpan);

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "q-button q-button--secondary q-button--default sitools-dialog__qbtn";
    const cancelSpan = document.createElement("span");
    cancelSpan.className = "q-button__slot-warp";
    cancelSpan.textContent = "取消";
    cancelBtn.append(cancelSpan);
    cancelBtn.addEventListener("click", () => {
        dialog.close();
    });

    actions.append(saveBtn, cancelBtn);

    form.append(editor, warnBanner, errorBanner, actions);
    card.append(closeBtn, header, form);
    dialog.append(card);

    const setError = (msg: string | null): void => {
        errorBanner.replaceChildren();
        if (!msg) {
            errorBanner.classList.remove("is-visible");
            return;
        }
        const text = document.createElement("span");
        text.textContent = msg;
        errorBanner.append(text);
        errorBanner.classList.add("is-visible");
    };

    const setWarning = (msg: string | null, showDevLink = false): void => {
        warnBanner.replaceChildren();
        if (!msg) {
            warnBanner.classList.remove("is-visible");
            return;
        }
        const text = document.createElement("span");
        text.textContent = msg;
        warnBanner.append(text);
        if (showDevLink) {
            const devBtn = document.createElement("button");
            devBtn.type = "button";
            devBtn.className = "sitools-dialog__banner-link";
            devBtn.textContent = "前往 CloverNT 设置解锁";
            devBtn.addEventListener("click", () => {
                const targetPage = ui.isDeveloperMode() ? "developer" : "overview";
                const opened = ui.openSettings(targetPage);
                if (!opened) {
                    ui.toast(
                        "请打开 QQ 设置 → 关于 QQ 连点 5 次 CloverCore 版本号，再在 CloverNT → 开发者选项中解锁 Packet 接口",
                        "info",
                        4500,
                    );
                }
            });
            warnBanner.append(devBtn);
        }
        warnBanner.classList.add("is-visible");
    };

    const syncInputValidation = (): boolean => {
        const sanitized = input.value.replace(/[\r\n]/g, "").trim();
        const bytes = utf8ByteLength(sanitized);
        const over = bytes > SPECIAL_TITLE_MAX_UTF8_BYTES;
        const hasText = input.value.length > 0;

        counterEl.textContent = `${bytes} / ${SPECIAL_TITLE_MAX_UTF8_BYTES}`;
        counterEl.classList.toggle("is-over", over);
        editor.classList.toggle("is-invalid", over);

        clearLink.hidden = !hasText;
        clearLink.disabled = submitting;

        saveBtn.disabled = submitting || over || (loadingInitial && !userEdited);
        saveBtn.setAttribute("aria-disabled", String(saveBtn.disabled));
        return !over;
    };

    input.addEventListener("input", () => {
        userEdited = true;
        setError(null);
        syncInputValidation();
    });

    clearLink.addEventListener("click", () => {
        userEdited = true;
        input.value = "";
        setError(null);
        syncInputValidation();
        input.focus();
    });

    // Clicking anywhere on the soft editor box focuses the input (matches QQNT textarea feel)
    editor.addEventListener("mousedown", ev => {
        if (ev.target === editor || ev.target === editorFoot) {
            ev.preventDefault();
            input.focus();
        }
    });

    const submitTitle = async (nextTitle: string): Promise<void> => {
        if (submitting || closed) {
            return;
        }
        const sanitized = nextTitle.replace(/[\r\n]/g, "").trim();
        if (utf8ByteLength(sanitized) > SPECIAL_TITLE_MAX_UTF8_BYTES) {
            setError(`头衔超出 ${SPECIAL_TITLE_MAX_UTF8_BYTES} 字节上限，请缩短后再确定`);
            return;
        }

        submitting = true;
        saveSpan.textContent = "处理中...";
        syncInputValidation();
        setError(null);

        try {
            const res = await siToolsApi.setMemberSpecialTitle({
                groupId: target.groupId,
                targetUin: resolvedUin || undefined,
                targetUid: resolvedUid || undefined,
                title: sanitized,
                durationSeconds: -1,
            });
            if (closed) {
                return;
            }
            if (!res.ok) {
                if (res.packetLocked) {
                    setWarning("需先在 CloverNT 开发者选项中解锁 Packet 接口。", true);
                }
                setError(res.error || "设置群头衔失败");
                return;
            }

            dialog.close("saved");
        }
        catch (err) {
            if (!closed) {
                rendererLog.error(`setMemberSpecialTitle threw: ${String(err)}`);
                setError(err instanceof Error ? err.message : String(err));
            }
        }
        finally {
            submitting = false;
            saveSpan.textContent = "确定";
            if (!closed) {
                syncInputValidation();
            }
        }
    };

    form.addEventListener("submit", ev => {
        ev.preventDefault();
        void submitTitle(input.value);
    });

    const dockHandle: DockableWindowHandle = createDockableWindow({
        id: "special-title",
        title: "修改群头衔",
        iconSvg: TITLE_DOCK_ICON_SVG,
        element: dialog,
        sideWidth: "380px",
        cornerWidth: "376px",
        compact: true,
        onClose: () => dialog.close(),
    });
    dockHandle.mountControls({
        floatingIn: card,
        dragHandle: header,
        closeButton: closeBtn,
        sheetBleedX: 24,
    });

    dialog.addEventListener("close", () => {
        closed = true;
        if (activeDockHandle === dockHandle) {
            activeDockHandle = null;
        }
        dockHandle.destroy();
        dialog.returnValue = "";
        dialog.remove();
        if (activeDialog === dialog) {
            activeDialog = null;
        }
    });

    document.body.append(dialog);
    activeDialog = dialog;
    activeDockHandle = dockHandle;
    dockHandle.open();
    syncInputValidation();

    // 异步拉取成员最新头衔、群主身份与 Packet 锁状态
    void siToolsApi
        .getMemberSpecialTitle({
            groupId: target.groupId,
            targetUin: target.targetUin,
            targetUid: target.targetUid,
        })
        .then((ctx: SpecialTitleMemberContext) => {
            if (closed) {
                return;
            }
            if (!ctx.ok) {
                setError(ctx.error || "无法获取该成员信息");
                return;
            }
            resolvedUin = ctx.targetUin || resolvedUin;
            resolvedUid = ctx.targetUid || resolvedUid;
            resolvedName = ctx.memberName || resolvedName;

            targetLabel.textContent = resolvedName;
            targetLabel.title = resolvedUin
                ? `${resolvedName} (${resolvedUin}) · ${ctx.groupName || ctx.groupId}`
                : resolvedName;

            if (!userEdited) {
                input.value = ctx.currentTitle || "";
                const end = input.value.length;
                input.setSelectionRange(end, end);
                syncInputValidation();
            }

            if (ctx.packetLocked) {
                setWarning("需先在 CloverNT 开发者选项中解锁 Packet 接口。", true);
            }
            else if (!ctx.isOwner) {
                setWarning("仅群主可修改群头衔。", false);
            }
            else {
                setWarning(null);
            }
        })
        .catch(err => {
            if (!closed) {
                rendererLog.warn(`getMemberSpecialTitle failed: ${String(err)}`);
                setError("无法获取该成员信息，请重试");
            }
        })
        .finally(() => {
            loadingInitial = false;
            if (!closed) {
                syncInputValidation();
            }
        });
}
