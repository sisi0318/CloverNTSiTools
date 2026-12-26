import type { CloverStyleHandle } from "clover:renderer";
import type {
    GetMarketEmojiDetailResult,
    MarketEmojiPackDetail,
    MarketEmojiStickerItem,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-market-emoji-dialog-styles";

const CLOSE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;
const EMOJI_DOCK_ICON_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M5.5 9.3c.6 1.1 1.5 1.7 2.5 1.7s1.9-.6 2.5-1.7"/><circle cx="6" cy="6.6" r="0.7" fill="currentColor" stroke="none"/><circle cx="10" cy="6.6" r="0.7" fill="currentColor" stroke="none"/></svg>`;

const DIALOG_CSS = `
dialog.sitools-emoji-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    max-width: min(448px, calc(100vw - 32px));
    width: 100%;
    max-height: min(600px, calc(100vh - 48px));
    overflow: visible;
}

dialog.sitools-emoji-dialog[open] {
    display: flex;
}

dialog.sitools-emoji-dialog:modal {
    overscroll-behavior: contain;
}

dialog.sitools-emoji-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.45));
    overflow: hidden;
    overscroll-behavior: contain;
}

.sitools-emoji-dialog__card {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: min(600px, calc(100vh - 48px));
    border-radius: 10px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.06));
    box-shadow: var(
        --shadow_bg_middle_primary,
        0 18px 44px rgba(0, 0, 0, 0.16),
        0 2px 12px rgba(0, 0, 0, 0.08)
    );
    box-sizing: border-box;
    font-family: inherit;
    overflow: hidden;
}

body[q-theme="dark"] .sitools-emoji-dialog__card {
    background: var(--bg_top_light, #2b2b2b);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: var(--border_primary, rgba(255, 255, 255, 0.12));
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.52), 0 2px 14px rgba(0, 0, 0, 0.32);
}

.sitools-emoji-dialog__topbar {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 15px 44px 12px;
    flex-shrink: 0;
}

.sitools-emoji-dialog__heading {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 22px;
    color: var(--text_primary, #000000);
}

body[q-theme="dark"] .sitools-emoji-dialog__heading {
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
}

.sitools-emoji-dialog__close {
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

.sitools-emoji-dialog__close:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-emoji-dialog__close {
    color: var(--icon_primary, rgba(255, 255, 255, 0.78));
}

body[q-theme="dark"] .sitools-emoji-dialog__close:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-emoji-dialog__close svg {
    width: 15px;
    height: 15px;
    display: block;
}

.sitools-emoji-dialog__body {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 28%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px 20px 20px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

@supports not (scrollbar-color: auto) {
    .sitools-emoji-dialog__body {
        scrollbar-width: auto;
    }

    .sitools-emoji-dialog__body::-webkit-scrollbar {
        width: 6px;
        height: 6px;
    }

    .sitools-emoji-dialog__body::-webkit-scrollbar-thumb {
        background: var(--sitools-scrollbar-thumb);
        border-radius: 999px;
    }

    .sitools-emoji-dialog__body::-webkit-scrollbar-track {
        background: var(--sitools-scrollbar-track);
    }
}

.sitools-emoji-dialog__hero {
    display: flex;
    align-items: stretch;
    gap: 16px;
}

.sitools-emoji-dialog__cover-wrap {
    width: 92px;
    height: 92px;
    flex-shrink: 0;
    border-radius: 10px;
    background: var(--fill_light_primary, #f4f5f7);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
}

body[q-theme="dark"] .sitools-emoji-dialog__cover-wrap {
    background: var(--fill_standard_secondary, rgba(255, 255, 255, 0.07));
}

.sitools-emoji-dialog__cover {
    width: 80px;
    height: 80px;
    object-fit: contain;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
}

.sitools-emoji-dialog__meta {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
}

.sitools-emoji-dialog__title-block {
    min-width: 0;
}

.sitools-emoji-dialog__name {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
    color: var(--text_primary, #000000);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

body[q-theme="dark"] .sitools-emoji-dialog__name {
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
}

.sitools-emoji-dialog__size {
    margin: 3px 0 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.48));
    font-variant-numeric: tabular-nums;
}

body[q-theme="dark"] .sitools-emoji-dialog__size {
    color: var(--text_secondary, rgba(255, 255, 255, 0.5));
}

.sitools-emoji-dialog__size[hidden] {
    display: none;
}

.sitools-emoji-dialog__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
}

:where(.sitools-emoji-dialog__action) {
    flex: 1 1 0;
    min-width: 0;
    height: 34px;
    padding: 0 12px;
    border-radius: 6px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    box-sizing: border-box;
    white-space: nowrap;
}

.sitools-emoji-dialog__action {
    flex: 1 1 0;
    min-width: 0;
    height: 34px;
    padding: 0 12px;
}

.sitools-emoji-dialog__action.is-owned-remove:hover:not(:disabled) {
    color: var(--feedback_error, #e5483b);
    border-color: rgba(247, 76, 48, 0.35);
}

.sitools-emoji-dialog__notice {
    margin-top: 12px;
    padding: 8px 10px;
    border-radius: 6px;
    font-size: 12.5px;
    line-height: 1.5;
    word-break: break-word;
}

.sitools-emoji-dialog__notice[hidden] {
    display: none;
}

.sitools-emoji-dialog__notice--error {
    background: rgba(247, 76, 48, 0.1);
    border: 1px solid rgba(247, 76, 48, 0.25);
    color: var(--feedback_error, #cf3422);
}

body[q-theme="dark"] .sitools-emoji-dialog__notice--error {
    background: rgba(247, 76, 48, 0.16);
    border-color: rgba(247, 76, 48, 0.34);
    color: #ff958a;
}

.sitools-emoji-dialog__notice--warn {
    background: rgba(245, 158, 11, 0.11);
    border: 1px solid rgba(245, 158, 11, 0.26);
    color: #9a5b00;
}

body[q-theme="dark"] .sitools-emoji-dialog__notice--warn {
    background: rgba(245, 158, 11, 0.16);
    border-color: rgba(245, 158, 11, 0.32);
    color: #fcd34d;
}

.sitools-emoji-dialog__notice--info {
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.08));
    color: var(--text_secondary, rgba(0, 0, 0, 0.65));
}

body[q-theme="dark"] .sitools-emoji-dialog__notice--info {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.72);
}

.sitools-emoji-dialog__mark {
    margin: 14px 0 0;
    font-size: 13px;
    line-height: 1.55;
    color: var(--text_secondary, rgba(0, 0, 0, 0.56));
    word-break: break-word;
}

body[q-theme="dark"] .sitools-emoji-dialog__mark {
    color: var(--text_secondary, rgba(255, 255, 255, 0.58));
}

.sitools-emoji-dialog__mark[hidden] {
    display: none;
}

.sitools-emoji-dialog__grid {
    margin-top: 14px;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.sitools-emoji-dialog__tile {
    aspect-ratio: 1;
    border: none;
    background: transparent;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    box-sizing: border-box;
    transition: background-color 0.14s ease, transform 0.1s ease, opacity 0.14s ease;
}

.sitools-emoji-dialog__tile.is-sendable {
    cursor: pointer;
}

.sitools-emoji-dialog__tile.is-sendable:active:not(:disabled) {
    transform: scale(0.94);
}

.sitools-emoji-dialog__tile.is-sending {
    opacity: 0.5;
    pointer-events: none;
}

.sitools-emoji-dialog__tile:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.045));
}

body[q-theme="dark"] .sitools-emoji-dialog__tile:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.07));
}

.sitools-emoji-dialog__tile img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
}

.sitools-emoji-dialog__skeleton {
    aspect-ratio: 1;
    border-radius: 8px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.05));
    animation: sitools-emoji-pulse 1.2s ease-in-out infinite;
}

body[q-theme="dark"] .sitools-emoji-dialog__skeleton {
    background: rgba(255, 255, 255, 0.07);
}

@keyframes sitools-emoji-pulse {
    0%, 100% { opacity: 0.45; }
    50% { opacity: 0.9; }
}

.sitools-emoji-dialog__error {
    margin-top: 16px;
    padding: 16px 12px;
    border-radius: 8px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.03));
    color: var(--text_secondary, rgba(0, 0, 0, 0.56));
    font-size: 13px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
}

body[q-theme="dark"] .sitools-emoji-dialog__error {
    background: rgba(255, 255, 255, 0.05);
    color: var(--text_secondary, rgba(255, 255, 255, 0.6));
}

.sitools-emoji-dialog__error[hidden] {
    display: none;
}
`;

export interface MarketEmojiDialogTarget {
    itemId: number;
    faceName?: string;
    allowClickToSend?: boolean;
    checkRendererOwned?: (itemId: number) => boolean;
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

function buildCoverUrl(itemId: number): string {
    const tail = Math.abs(itemId) % 10;
    return `https://gxh.vip.qq.com/club/item/parcel/img/parcel/${tail}/${itemId}/200x200.png?max_age=31536000`;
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

function createStickerTile(
    item: MarketEmojiStickerItem,
    onSend?: (item: MarketEmojiStickerItem, tile: HTMLButtonElement) => void,
): HTMLElement {
    const tile = document.createElement(onSend ? "button" : "div");
    tile.className = onSend
        ? "sitools-emoji-dialog__tile is-sendable"
        : "sitools-emoji-dialog__tile";
    if (tile instanceof HTMLButtonElement) {
        tile.type = "button";
        tile.setAttribute("aria-label", item.name ? `发送 ${item.name}` : "发送表情");
    }
    if (item.name) {
        tile.title = onSend ? `${item.name}（点击发送）` : item.name;
    }
    else if (onSend) {
        tile.title = "点击发送";
    }

    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.alt = item.name || "";
    img.src = item.url;

    let fallbackIdx = 0;
    img.addEventListener("error", () => {
        const next = item.fallbackUrls[fallbackIdx];
        fallbackIdx += 1;
        if (next) {
            img.src = next;
        }
    });

    if (onSend && tile instanceof HTMLButtonElement) {
        tile.addEventListener("click", () => {
            onSend(item, tile);
        });
    }

    tile.append(img);
    return tile;
}

let activeDockHandle: DockableWindowHandle | null = null;

function releaseActiveDialog(): void {
    if (activeDockHandle) {
        activeDockHandle.destroy();
        activeDockHandle = null;
    }
    if (activeDialog) {
        for (const img of activeDialog.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        if (activeDialog.open) {
            activeDialog.close();
        }
        activeDialog.remove();
        activeDialog = null;
    }
}

export function disposeMarketEmojiDialogHost(): void {
    releaseActiveDialog();
    styleHandle?.();
    styleHandle = null;
}

export function openMarketEmojiDetailDialog(target: MarketEmojiDialogTarget): void {
    ensureStyles();
    releaseActiveDialog();

    let closed = false;
    let loading = true;
    let adding = false;
    let downloadingLocal = false;
    let owned = false;
    let localDownloaded = false;
    let currentDetail: MarketEmojiPackDetail | null = null;

    const titleId = `sitools-emoji-title-${Date.now()}`;

    const dialog = document.createElement("dialog");
    dialog.className = "sitools-emoji-dialog";
    dialog.setAttribute("closedby", "any");
    dialog.setAttribute("aria-labelledby", titleId);
    installLightDismissFallback(dialog);

    const card = document.createElement("div");
    card.className = "sitools-emoji-dialog__card";

    // Top bar
    const topbar = document.createElement("div");
    topbar.className = "sitools-emoji-dialog__topbar";

    const heading = document.createElement("h1");
    heading.id = titleId;
    heading.className = "sitools-emoji-dialog__heading";
    heading.textContent = "表情详情";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sitools-emoji-dialog__close";
    closeBtn.setAttribute("aria-label", "关闭");
    closeBtn.autofocus = true;
    closeBtn.innerHTML = CLOSE_ICON_SVG;
    closeBtn.addEventListener("click", () => {
        dialog.close();
    });

    topbar.append(heading, closeBtn);

    // Scrollable body
    const body = document.createElement("div");
    body.className = "sitools-emoji-dialog__body";

    // Hero header: Cover + Title + Filesize + Action Button
    const hero = document.createElement("div");
    hero.className = "sitools-emoji-dialog__hero";

    const coverWrap = document.createElement("div");
    coverWrap.className = "sitools-emoji-dialog__cover-wrap";

    const coverImg = document.createElement("img");
    coverImg.className = "sitools-emoji-dialog__cover";
    coverImg.decoding = "async";
    coverImg.referrerPolicy = "no-referrer";
    coverImg.alt = target.faceName || "";
    coverImg.src = buildCoverUrl(target.itemId);
    coverWrap.append(coverImg);

    const meta = document.createElement("div");
    meta.className = "sitools-emoji-dialog__meta";

    const titleBlock = document.createElement("div");
    titleBlock.className = "sitools-emoji-dialog__title-block";

    const nameEl = document.createElement("div");
    nameEl.className = "sitools-emoji-dialog__name";
    nameEl.textContent = target.faceName || `商城表情 #${target.itemId}`;
    nameEl.title = nameEl.textContent;

    const sizeEl = document.createElement("div");
    sizeEl.className = "sitools-emoji-dialog__size";
    sizeEl.hidden = true;

    titleBlock.append(nameEl, sizeEl);

    const actionsRow = document.createElement("div");
    actionsRow.className = "sitools-emoji-dialog__actions";

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "q-button q-button--primary q-button--default sitools-emoji-dialog__action";
    const actionSpan = document.createElement("span");
    actionSpan.className = "q-button__slot-warp";
    actionBtn.append(actionSpan);

    const localBtn = document.createElement("button");
    localBtn.type = "button";
    localBtn.className = "q-button q-button--secondary q-button--default sitools-emoji-dialog__action";
    const localSpan = document.createElement("span");
    localSpan.className = "q-button__slot-warp";
    localBtn.append(localSpan);

    actionsRow.append(actionBtn, localBtn);
    meta.append(titleBlock, actionsRow);
    hero.append(coverWrap, meta);

    // Inline notice (visible inside top-layer dialog for bq_add responses like 物品已下架)
    const noticeEl = document.createElement("div");
    noticeEl.className = "sitools-emoji-dialog__notice";
    noticeEl.setAttribute("role", "status");
    noticeEl.hidden = true;

    const setNotice = (
        tone: "error" | "warn" | "info" | null,
        text?: string,
    ): void => {
        noticeEl.className = "sitools-emoji-dialog__notice";
        if (!tone || !text) {
            noticeEl.textContent = "";
            noticeEl.hidden = true;
            return;
        }
        noticeEl.classList.add(`sitools-emoji-dialog__notice--${tone}`);
        noticeEl.textContent = text;
        noticeEl.hidden = false;
    };

    // Description
    const markEl = document.createElement("p");
    markEl.className = "sitools-emoji-dialog__mark";
    markEl.hidden = true;

    // Grid
    const grid = document.createElement("div");
    grid.className = "sitools-emoji-dialog__grid";

    // Error state
    const errorBox = document.createElement("div");
    errorBox.className = "sitools-emoji-dialog__error";
    errorBox.hidden = true;

    body.append(hero, noticeEl, markEl, grid, errorBox);
    card.append(topbar, body);
    dialog.append(card);

    const syncActionButton = (): void => {
        if (loading) {
            actionBtn.disabled = true;
            actionBtn.className = "q-button q-button--primary q-button--default sitools-emoji-dialog__action";
            actionSpan.textContent = "加载中...";
        }
        else if (adding) {
            actionBtn.disabled = true;
            actionBtn.className = owned
                ? "q-button q-button--secondary q-button--default sitools-emoji-dialog__action is-owned-remove"
                : "q-button q-button--primary q-button--default sitools-emoji-dialog__action";
            actionSpan.textContent = owned ? "移除中..." : "添加中...";
        }
        else if (owned) {
            actionBtn.disabled = false;
            actionBtn.className = "q-button q-button--secondary q-button--default sitools-emoji-dialog__action is-owned-remove";
            actionSpan.textContent = "移除表情";
        }
        else {
            actionBtn.disabled = false;
            actionBtn.className = "q-button q-button--primary q-button--default sitools-emoji-dialog__action";
            actionSpan.textContent = "添加表情";
        }
        actionBtn.setAttribute("aria-disabled", String(actionBtn.disabled));

        if (loading) {
            localBtn.disabled = true;
            localSpan.textContent = "本地下载";
        }
        else if (downloadingLocal) {
            localBtn.disabled = true;
            localSpan.textContent = localDownloaded ? "移除中..." : "下载中...";
        }
        else if (localDownloaded) {
            localBtn.disabled = false;
            localSpan.textContent = "移除本地";
        }
        else {
            localBtn.disabled = false;
            localSpan.textContent = "本地下载";
        }
        localBtn.setAttribute("aria-disabled", String(localBtn.disabled));
    };

    const renderSkeleton = (): void => {
        errorBox.hidden = true;
        grid.replaceChildren();
        for (let i = 0; i < 8; i += 1) {
            const sk = document.createElement("div");
            sk.className = "sitools-emoji-dialog__skeleton";
            grid.append(sk);
        }
    };

    const handleStickerSend = (
        item: MarketEmojiStickerItem,
        tile: HTMLButtonElement,
    ): void => {
        if (closed || tile.classList.contains("is-sending")) {
            return;
        }
        const peer = resolveCurrentChatPeer();
        if (!peer) {
            setNotice("error", "未检测到当前聊天会话，无法发送表情");
            return;
        }

        tile.classList.add("is-sending");
        tile.disabled = true;
        setNotice(null);

        void siToolsApi
            .sendMarketEmoji({
                chatType: peer.chatType,
                peerUid: peer.peerUid,
                guildId: peer.guildId,
                itemId: target.itemId,
                emojiId: item.id,
                key: item.key,
                faceName: item.name,
            })
            .then(res => {
                if (closed) {
                    return;
                }
                if (!res.ok) {
                    const errMsg = res.error || "发送商城表情失败";
                    setNotice("error", errMsg);
                    ui.toast(errMsg, "error");
                }
            })
            .catch(err => {
                if (closed) {
                    return;
                }
                rendererLog.error(`sendMarketEmoji(${item.id}) threw: ${String(err)}`);
                const errMsg = err instanceof Error ? err.message : "发送商城表情失败";
                setNotice("error", errMsg);
                ui.toast(errMsg, "error");
            })
            .finally(() => {
                if (!closed) {
                    tile.classList.remove("is-sending");
                    tile.disabled = false;
                }
            });
    };

    let dockHandle: DockableWindowHandle | null = null;

    const applyDetail = (res: GetMarketEmojiDetailResult): void => {
        loading = false;

        const rendererOwned = !res.listChecked
            ? Boolean(target.checkRendererOwned?.(target.itemId))
            : false;
        owned = res.owned || rendererOwned;
        localDownloaded = Boolean(res.localDownloaded);

        const detail = res.detail ?? null;
        currentDetail = detail;

        if (detail) {
            nameEl.textContent = detail.name;
            nameEl.title = detail.name;
            if (detail.name) {
                dockHandle?.setTitle(detail.name);
            }
            if (detail.coverUrl && coverImg.src !== detail.coverUrl) {
                coverImg.src = detail.coverUrl;
            }
            if (detail.filesize) {
                sizeEl.textContent = detail.filesize;
                sizeEl.hidden = false;
            }
            else {
                sizeEl.hidden = true;
            }
            if (detail.mark) {
                markEl.textContent = detail.mark;
                markEl.hidden = false;
            }
            else {
                markEl.hidden = true;
            }
        }

        grid.replaceChildren();
        if (detail && detail.imgs.length > 0) {
            errorBox.hidden = true;
            const frag = document.createDocumentFragment();
            const sendCb = target.allowClickToSend ? handleStickerSend : undefined;
            for (const item of detail.imgs) {
                frag.append(createStickerTile(item, sendCb));
            }
            grid.append(frag);
        }
        else if (!res.ok) {
            errorBox.replaceChildren();
            const msg = document.createElement("span");
            msg.textContent = res.error || "无法加载表情列表";
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "q-button q-button--secondary q-button--small";
            const retrySpan = document.createElement("span");
            retrySpan.className = "q-button__slot-warp";
            retrySpan.textContent = "重试";
            retryBtn.append(retrySpan);
            retryBtn.addEventListener("click", () => {
                void loadDetail(true);
            });
            errorBox.append(msg, retryBtn);
            errorBox.hidden = false;
        }

        syncActionButton();
    };

    const loadDetail = async (forceRefreshList = false): Promise<void> => {
        loading = true;
        syncActionButton();
        renderSkeleton();

        try {
            const res = await siToolsApi.getMarketEmojiDetail({
                itemId: target.itemId,
                faceName: target.faceName,
                forceRefreshList,
            });
            if (closed) {
                return;
            }
            applyDetail(res);
        }
        catch (err) {
            if (closed) {
                return;
            }
            rendererLog.error(`getMarketEmojiDetail(${target.itemId}) threw: ${String(err)}`);
            applyDetail({
                ok: false,
                itemId: target.itemId,
                owned: false,
                localDownloaded: false,
                listChecked: false,
                error: err instanceof Error ? err.message : "加载表情详情失败",
            });
        }
    };

    actionBtn.addEventListener("click", () => {
        if (loading || adding || closed) {
            return;
        }
        adding = true;
        setNotice(null);
        syncActionButton();

        if (owned) {
            void siToolsApi
                .removeMarketEmoji({
                    itemId: target.itemId,
                })
                .then(res => {
                    if (closed) {
                        return;
                    }
                    if (res.ok) {
                        owned = false;
                        if (res.warning) {
                            setNotice("warn", res.warning);
                            ui.toast(res.warning, "info");
                        }
                    }
                    else {
                        const errMsg = res.error || "移除商城表情失败";
                        setNotice("error", errMsg);
                        ui.toast(errMsg, "error");
                    }
                })
                .catch(err => {
                    if (closed) {
                        return;
                    }
                    rendererLog.error(`removeMarketEmoji(${target.itemId}) threw: ${String(err)}`);
                    const errMsg = err instanceof Error ? err.message : "移除商城表情失败";
                    setNotice("error", errMsg);
                    ui.toast(errMsg, "error");
                })
                .finally(() => {
                    adding = false;
                    if (!closed) {
                        syncActionButton();
                    }
                });
            return;
        }

        void siToolsApi
            .addMarketEmoji({
                itemId: target.itemId,
                faceName: currentDetail?.name || target.faceName,
            })
            .then(res => {
                if (closed) {
                    return;
                }
                if (res.ok) {
                    owned = true;
                    if (res.warning) {
                        setNotice("warn", res.warning);
                        ui.toast(res.warning, "info");
                    }
                    else if (res.message) {
                        setNotice("info", res.message);
                    }
                }
                else {
                    const errMsg = res.error || "添加商城表情失败";
                    setNotice("error", errMsg);
                    ui.toast(errMsg, "error");
                }
            })
            .catch(err => {
                if (closed) {
                    return;
                }
                rendererLog.error(`addMarketEmoji(${target.itemId}) threw: ${String(err)}`);
                const errMsg = err instanceof Error ? err.message : "添加商城表情失败";
                setNotice("error", errMsg);
                ui.toast(errMsg, "error");
            })
            .finally(() => {
                adding = false;
                if (!closed) {
                    syncActionButton();
                }
            });
    });

    localBtn.addEventListener("click", () => {
        if (loading || downloadingLocal || closed) {
            return;
        }
        downloadingLocal = true;
        setNotice(null);
        syncActionButton();

        if (localDownloaded) {
            void siToolsApi
                .removeLocalMarketEmoji({ itemId: target.itemId })
                .then(res => {
                    if (closed) {
                        return;
                    }
                    if (res.ok) {
                        localDownloaded = false;
                    }
                })
                .catch(err => {
                    if (closed) {
                        return;
                    }
                    rendererLog.error(`removeLocalMarketEmoji(${target.itemId}) threw: ${String(err)}`);
                    setNotice("error", "移除本地表情包失败");
                })
                .finally(() => {
                    downloadingLocal = false;
                    if (!closed) {
                        syncActionButton();
                    }
                });
            return;
        }

        void siToolsApi
            .downloadLocalMarketEmoji({
                itemId: target.itemId,
                faceName: currentDetail?.name || target.faceName,
            })
            .then(res => {
                if (closed) {
                    return;
                }
                if (res.ok && res.pack) {
                    applyDetail({
                        ok: true,
                        itemId: target.itemId,
                        detail: res.pack,
                        owned,
                        localDownloaded: true,
                        localPack: res.pack,
                        listChecked: true,
                    });
                    if (
                        res.keyCount !== undefined
                        && res.totalCount !== undefined
                        && res.keyCount < res.totalCount
                    ) {
                        setNotice("warn", `已本地保存，获取到 ${res.keyCount}/${res.totalCount} 个表情密钥`);
                    }
                    else {
                        setNotice("info", `已保存到本地表情（${res.pack.imgs.length} 张）`);
                    }
                }
                else {
                    const errMsg = res.error || "本地下载失败";
                    setNotice("error", errMsg);
                    ui.toast(errMsg, "error");
                }
            })
            .catch(err => {
                if (closed) {
                    return;
                }
                rendererLog.error(`downloadLocalMarketEmoji(${target.itemId}) threw: ${String(err)}`);
                const errMsg = err instanceof Error ? err.message : "本地下载失败";
                setNotice("error", errMsg);
                ui.toast(errMsg, "error");
            })
            .finally(() => {
                downloadingLocal = false;
                if (!closed) {
                    syncActionButton();
                }
            });
    });

    dockHandle = createDockableWindow({
        id: "market-emoji",
        title: target.faceName || "表情详情",
        iconSvg: EMOJI_DOCK_ICON_SVG,
        element: dialog,
        sideWidth: "448px",
        cornerWidth: "420px",
        onClose: () => dialog.close(),
    });
    dockHandle.mountControls({
        floatingIn: card,
        dragHandle: topbar,
        closeButton: closeBtn,
    });

    dialog.addEventListener("close", () => {
        closed = true;
        if (activeDockHandle === dockHandle) {
            activeDockHandle = null;
        }
        dockHandle?.destroy();
        dockHandle = null;
        for (const img of dialog.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        dialog.returnValue = "";
        dialog.remove();
        if (activeDialog === dialog) {
            activeDialog = null;
        }
    });

    syncActionButton();
    renderSkeleton();
    document.body.append(dialog);
    activeDialog = dialog;
    activeDockHandle = dockHandle;
    dockHandle.open();

    void loadDetail(false);
}
