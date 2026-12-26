import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { LocalMarketEmojiPack, LocalMarketEmojiSticker } from "../../shared";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";

const STYLE_ID = "clovernt-sitools-local-emoji-popover-styles";

const TOOLBAR_ICON_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M4.2 6.8H15.8L15.0 16.4C14.94 17.08 14.37 17.6 13.68 17.6H6.32C5.63 17.6 5.06 17.08 5.0 16.4L4.2 6.8Z" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><path d="M7.1 6.8V5.5C7.1 3.9 8.4 2.6 10 2.6C11.6 2.6 12.9 3.9 12.9 5.5V6.8" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><circle cx="7.9" cy="11.3" r="0.85" fill="currentColor"/><circle cx="12.1" cy="11.3" r="0.85" fill="currentColor"/><path d="M8.1 13.8C8.65 14.45 9.3 14.75 10 14.75C10.7 14.75 11.35 14.45 11.9 13.8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`;

const REMOVE_MINI_SVG = `<svg viewBox="0 0 12 12" width="10" height="10" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3 3L9 9M9 3L3 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

const POPOVER_CSS = `
.sitools-local-bar-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.sitools-local-bar-btn {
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

.sitools-local-bar-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-local-bar-btn {
    color: var(--icon_primary, rgba(255, 255, 255, 0.8));
}

body[q-theme="dark"] .sitools-local-bar-btn:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-local-bar-btn svg {
    width: 20px;
    height: 20px;
    display: block;
}

.sitools-local-popover[popover] {
    padding: 0;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    border-radius: 16px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 92%, transparent));
    background-clip: padding-box;
    -webkit-backdrop-filter: blur(28px) saturate(180%);
    backdrop-filter: blur(28px) saturate(180%);
    color: var(--text_primary, #000000);
    box-shadow:
        var(--shadow_bg_middle_secondary, 0 14px 36px rgba(0, 0, 0, 0.14)),
        0 2px 8px rgba(0, 0, 0, 0.05),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.88));
    width: min(488px, calc(100vw - 24px));
    height: min(378px, calc(100vh - 96px));
    overflow: hidden;
    box-sizing: border-box;
    font-family: inherit;
    transform-origin: bottom left;
}

@keyframes sitools-local-pop-in {
    from {
        opacity: 0;
        transform: translateY(6px) scale(0.97);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

.sitools-local-popover[popover]:is(:popover-open, .\\:popover-open) {
    display: flex;
    flex-direction: column;
    animation: sitools-local-pop-in 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.05);
}

@supports (position-area: block-start) {
    .sitools-local-popover[popover] {
        inset: auto;
        margin: 0 0 10px 0;
        position-area: block-start span-inline-end;
        position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
    }
}

body[q-theme="dark"] .sitools-local-popover[popover],
body.q-theme-tokens-dark .sitools-local-popover[popover] {
    background: color-mix(in srgb, var(--bg_top_light, #24262b) 92%, transparent);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.12);
    box-shadow:
        0 18px 44px rgba(0, 0, 0, 0.52),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
}

.sitools-local-popover__body {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 24%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 18px 20px 14px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

@supports not (scrollbar-color: auto) {
    .sitools-local-popover__body {
        scrollbar-width: auto;
    }

    .sitools-local-popover__body::-webkit-scrollbar {
        width: 5px;
    }

    .sitools-local-popover__body::-webkit-scrollbar-thumb {
        background: var(--sitools-scrollbar-thumb);
        border-radius: 999px;
    }

    .sitools-local-popover__body::-webkit-scrollbar-track {
        background: var(--sitools-scrollbar-track);
    }
}

.sitools-local-popover__grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 10px 12px;
}

.sitools-local-popover__tile {
    aspect-ratio: 1;
    border: none;
    background: transparent;
    border-radius: 8px;
    padding: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease, transform 0.1s ease, opacity 0.14s ease;
}

.sitools-local-popover__tile:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.045));
}

body[q-theme="dark"] .sitools-local-popover__tile:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.08));
}

.sitools-local-popover__tile:active:not(:disabled) {
    transform: scale(0.93);
}

.sitools-local-popover__tile.is-sending {
    opacity: 0.45;
    pointer-events: none;
}

.sitools-local-popover__tile img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
}

.sitools-local-popover__empty {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.45));
    text-align: center;
    padding: 16px;
    box-sizing: border-box;
}

body[q-theme="dark"] .sitools-local-popover__empty {
    color: var(--text_secondary, rgba(255, 255, 255, 0.48));
}

.sitools-local-popover__tabs {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 56px;
    padding: 0 16px;
    border-top: 1px solid rgba(0, 0, 0, 0.08);
    overflow-x: auto;
    flex-shrink: 0;
    box-sizing: border-box;
    scrollbar-width: none;
}

.sitools-local-popover__tabs::-webkit-scrollbar {
    display: none;
}

body[q-theme="dark"] .sitools-local-popover__tabs {
    border-top-color: rgba(255, 255, 255, 0.1);
}

.sitools-local-popover__tabs[hidden] {
    display: none;
}

.sitools-local-popover__tab-wrap {
    position: relative;
    flex-shrink: 0;
}

.sitools-local-popover__tab {
    width: 42px;
    height: 42px;
    padding: 6px;
    border: none;
    border-radius: 9px;
    background: transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease;
}

.sitools-local-popover__tab:hover {
    background: rgba(0, 0, 0, 0.045);
}

.sitools-local-popover__tab.is-active {
    background: rgba(0, 0, 0, 0.085);
}

body[q-theme="dark"] .sitools-local-popover__tab:hover {
    background: rgba(255, 255, 255, 0.07);
}

body[q-theme="dark"] .sitools-local-popover__tab.is-active {
    background: rgba(255, 255, 255, 0.13);
}

.sitools-local-popover__tab img {
    width: 30px;
    height: 30px;
    object-fit: contain;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
}

.sitools-local-popover__tab-del {
    position: absolute;
    top: -3px;
    right: -3px;
    width: 16px;
    height: 16px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_secondary, rgba(0, 0, 0, 0.6));
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease, background-color 0.12s ease, color 0.12s ease;
}

.sitools-local-popover__tab-wrap:hover .sitools-local-popover__tab-del,
.sitools-local-popover__tab-del:focus-visible {
    opacity: 1;
    pointer-events: auto;
}

.sitools-local-popover__tab-del:hover {
    background: var(--feedback_error, #e5483b);
    color: #ffffff;
}

body[q-theme="dark"] .sitools-local-popover__tab-del {
    background: #3a3a3a;
    color: rgba(255, 255, 255, 0.78);
}
`;

const TOOLBAR_GROUP_SELECTOR
    = ".func-bar-native.func-bar-shortcuts:first-child, .chat-func-bar__left, .func-bar-native:first-child";

let nextPopoverSeq = 1;

interface MountedToolbarSlot {
    wrapper: HTMLElement;
    button: HTMLButtonElement;
    popover: HTMLElement;
    bodyEl: HTMLElement;
    tabsEl: HTMLElement;
    selectedPackId: number;
    cleanup: () => void;
}

function positionPopoverFallback(
    trigger: HTMLElement,
    popover: HTMLElement,
): void {
    if (CSS.supports("position-area: block-start")) {
        return;
    }
    const rect = trigger.getBoundingClientRect();
    const popW = Math.min(488, window.innerWidth - 24);
    const popH = Math.min(378, window.innerHeight - 96);

    let left = rect.left;
    if (left + popW > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - popW - 12);
    }
    let top = rect.top - popH - 10;
    if (top < 12) {
        top = Math.min(window.innerHeight - popH - 12, rect.bottom + 10);
    }

    popover.style.position = "fixed";
    popover.style.inset = "auto";
    popover.style.margin = "0";
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(Math.max(12, top))}px`;
}

function clearPopoverFallbackStyles(popover: HTMLElement): void {
    if (CSS.supports("position-area: block-start")) {
        return;
    }
    popover.style.position = "";
    popover.style.inset = "";
    popover.style.margin = "";
    popover.style.left = "";
    popover.style.top = "";
}

function createStickerButton(
    pack: LocalMarketEmojiPack,
    item: LocalMarketEmojiSticker,
    onSent: () => void,
): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sitools-local-popover__tile";
    btn.title = item.name || pack.name;
    btn.setAttribute("aria-label", item.name ? `发送 ${item.name}` : "发送表情");

    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.alt = item.name || "";
    img.src = item.url;

    let fbIdx = 0;
    img.addEventListener("error", () => {
        const next = item.fallbackUrls[fbIdx];
        fbIdx += 1;
        if (next) {
            img.src = next;
        }
    });

    btn.addEventListener("click", () => {
        if (btn.classList.contains("is-sending")) {
            return;
        }
        const peer = resolveCurrentChatPeer();
        if (!peer) {
            ui.toast("未检测到当前聊天会话", "error");
            return;
        }
        btn.classList.add("is-sending");
        btn.disabled = true;

        onSent();

        void siToolsApi
            .sendMarketEmoji({
                chatType: peer.chatType,
                peerUid: peer.peerUid,
                guildId: peer.guildId,
                itemId: pack.id,
                emojiId: item.id,
                key: item.key,
                faceName: item.name,
            })
            .then(res => {
                if (!res.ok) {
                    ui.toast(res.error || "发送商城表情失败", "error");
                }
            })
            .catch(err => {
                rendererLog.error(`sendMarketEmoji(${item.id}) threw: ${String(err)}`);
                ui.toast("发送商城表情失败", "error");
            })
            .finally(() => {
                btn.classList.remove("is-sending");
                btn.disabled = false;
            });
    });

    btn.append(img);
    return btn;
}

export class ToolbarLocalEmojiPopoverController {
    private enabled = false;
    private packs: LocalMarketEmojiPack[] = [];
    private styleHandle: CloverStyleHandle | null = null;
    private stopObserve: Cleanup | null = null;
    private readonly slots = new Set<MountedToolbarSlot>();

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

    setPacks(nextPacks: LocalMarketEmojiPack[]): void {
        this.packs = nextPacks;
        for (const slot of [...this.slots]) {
            if (!slot.wrapper.isConnected) {
                slot.cleanup();
                this.slots.delete(slot);
                continue;
            }
            if (this.isSlotPopoverOpen(slot)) {
                this.renderSlot(slot);
            }
        }
    }

    private isSlotPopoverOpen(slot: MountedToolbarSlot): boolean {
        try {
            if (slot.popover.matches(":popover-open")) {
                return true;
            }
        }
        catch {}
        return slot.popover.classList.contains(":popover-open");
    }

    private unloadSlotContent(slot: MountedToolbarSlot): void {
        for (const img of slot.popover.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        slot.bodyEl.replaceChildren();
        slot.tabsEl.replaceChildren();
        slot.tabsEl.hidden = true;
    }

    dispose(): void {
        this.enabled = false;
        this.stop();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(POPOVER_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
            });
        }
    }

    private start(): void {
        this.ensureStyle();
        if (this.stopObserve) {
            return;
        }
        this.stopObserve = dom.observe(".chat-func-bar", barEl => {
            if (!this.enabled) {
                return;
            }
            const host
                = barEl.querySelector<HTMLElement>(TOOLBAR_GROUP_SELECTOR) ?? barEl;
            if (!host || host.querySelector(".sitools-local-bar-icon")) {
                return;
            }
            const slot = this.mountSlot(host);
            this.slots.add(slot);
            // 仅在弹窗打开时懒渲染表情贴图，避免隐藏的 [popover] 在所有聊天窗口预解码数十张动图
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
    }

    private mountSlot(host: HTMLElement): MountedToolbarSlot {
        const popoverId = `sitools-local-emoji-popover-${nextPopoverSeq++}`;
        const hasNativePopover = Object.hasOwn(HTMLElement.prototype, "popover");

        const wrapper = document.createElement("div");
        wrapper.className = "bar-icon sitools-local-bar-icon";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "icon-item sitools-local-bar-btn";
        button.title = "本地商城表情";
        button.setAttribute("aria-label", "本地商城表情");
        if (hasNativePopover) {
            button.setAttribute("popovertarget", popoverId);
        }
        button.innerHTML = TOOLBAR_ICON_SVG;

        const popover = document.createElement("div");
        popover.id = popoverId;
        popover.className = "sitools-local-popover";
        popover.setAttribute("popover", "auto");

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-local-popover__body";

        const tabsEl = document.createElement("div");
        tabsEl.className = "sitools-local-popover__tabs";
        tabsEl.hidden = true;

        tabsEl.addEventListener(
            "wheel",
            ev => {
                if (ev.deltaY !== 0 && tabsEl.scrollWidth > tabsEl.clientWidth) {
                    ev.preventDefault();
                    tabsEl.scrollLeft += ev.deltaY;
                }
            },
            { passive: false },
        );

        popover.append(bodyEl, tabsEl);
        wrapper.append(button, popover);
        host.append(wrapper);

        const slot: MountedToolbarSlot = {
            wrapper,
            button,
            popover,
            bodyEl,
            tabsEl,
            selectedPackId: this.packs[0]?.id ?? 0,
            cleanup: () => {
                this.unloadSlotContent(slot);
                wrapper.remove();
            },
        };

        const closePopover = (): void => {
            if (hasNativePopover && typeof popover.hidePopover === "function") {
                try {
                    popover.hidePopover();
                }
                catch {}
            }
            else {
                popover.classList.remove(":popover-open");
                clearPopoverFallbackStyles(popover);
                this.unloadSlotContent(slot);
            }
        };

        if (hasNativePopover) {
            popover.addEventListener("toggle", ev => {
                const state = (ev as ToggleEvent).newState;
                if (state === "open") {
                    this.renderSlot(slot);
                    positionPopoverFallback(button, popover);
                }
                else {
                    clearPopoverFallbackStyles(popover);
                    this.unloadSlotContent(slot);
                }
            });
        }
        else {
            button.addEventListener("click", ev => {
                ev.stopPropagation();
                const opened = popover.classList.toggle(":popover-open");
                if (opened) {
                    this.renderSlot(slot);
                    positionPopoverFallback(button, popover);
                }
                else {
                    clearPopoverFallbackStyles(popover);
                    this.unloadSlotContent(slot);
                }
            });
            const onDocClick = (ev: MouseEvent): void => {
                if (
                    popover.classList.contains(":popover-open")
                    && ev.target instanceof Node
                    && !wrapper.contains(ev.target)
                ) {
                    closePopover();
                }
            };
            document.addEventListener("click", onDocClick, true);
            slot.cleanup = () => {
                document.removeEventListener("click", onDocClick, true);
                this.unloadSlotContent(slot);
                wrapper.remove();
            };
        }

        (popover as HTMLElement & { __closeSelf?: () => void }).__closeSelf = closePopover;

        return slot;
    }

    private renderSlot(slot: MountedToolbarSlot): void {
        for (const oldImg of slot.popover.querySelectorAll("img")) {
            oldImg.removeAttribute("src");
        }
        const packs = this.packs;
        if (packs.length === 0) {
            slot.selectedPackId = 0;
            slot.tabsEl.hidden = true;
            slot.tabsEl.replaceChildren();
            const empty = document.createElement("div");
            empty.className = "sitools-local-popover__empty";
            empty.textContent = "暂无本地表情包";
            slot.bodyEl.replaceChildren(empty);
            return;
        }

        let active = packs.find(p => p.id === slot.selectedPackId);
        if (!active) {
            active = packs[0]!;
            slot.selectedPackId = active.id;
        }

        const closeSelf
            = (slot.popover as HTMLElement & { __closeSelf?: () => void }).__closeSelf
                ?? (() => {});

        const grid = document.createElement("div");
        grid.className = "sitools-local-popover__grid";
        const frag = document.createDocumentFragment();
        for (const item of active.imgs) {
            frag.append(createStickerButton(active, item, closeSelf));
        }
        grid.append(frag);
        slot.bodyEl.replaceChildren(grid);

        slot.tabsEl.hidden = false;
        const tabFrag = document.createDocumentFragment();
        for (const pack of packs) {
            const tabWrap = document.createElement("div");
            tabWrap.className = "sitools-local-popover__tab-wrap";

            const tabBtn = document.createElement("button");
            tabBtn.type = "button";
            tabBtn.className = pack.id === active.id
                ? "sitools-local-popover__tab is-active"
                : "sitools-local-popover__tab";
            tabBtn.title = pack.name;
            tabBtn.setAttribute("aria-label", pack.name);

            const cover = document.createElement("img");
            cover.loading = "lazy";
            cover.decoding = "async";
            cover.referrerPolicy = "no-referrer";
            cover.alt = pack.name;
            cover.src = pack.coverUrl;
            tabBtn.append(cover);

            tabBtn.addEventListener("click", () => {
                slot.selectedPackId = pack.id;
                this.renderSlot(slot);
            });

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "sitools-local-popover__tab-del";
            delBtn.title = `移除「${pack.name}」`;
            delBtn.setAttribute("aria-label", `移除 ${pack.name}`);
            delBtn.innerHTML = REMOVE_MINI_SVG;
            delBtn.addEventListener("click", ev => {
                ev.stopPropagation();
                void siToolsApi
                    .removeLocalMarketEmoji({ itemId: pack.id })
                    .catch(err => {
                        rendererLog.error(`removeLocalMarketEmoji(${pack.id}) failed: ${String(err)}`);
                        ui.toast("移除本地表情包失败", "error");
                    });
            });

            tabWrap.append(tabBtn, delBtn);
            tabFrag.append(tabWrap);
        }
        slot.tabsEl.replaceChildren(tabFrag);
    }
}
