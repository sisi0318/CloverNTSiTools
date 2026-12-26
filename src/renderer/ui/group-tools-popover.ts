import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type {
    GetGroupOverviewResult,
    GroupHonorMemberItem,
    GroupShutUpMemberItem,
} from "../../shared";
import type { GroupToolsSharedState } from "./group-header-overlay";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";

const STYLE_ID = "clovernt-sitools-group-tools-popover-styles";

const TOOLBAR_GROUP_SELECTOR
    = ".func-bar-native.func-bar-shortcuts:first-child, .chat-func-bar__left, .func-bar-native:first-child";

/** 群工具箱 Logo（与右上角群打卡日历图标区分） */
const GROUP_TOOLS_ICON_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.6" stroke="currentColor" stroke-width="1.45"/><rect x="11" y="3" width="6" height="6" rx="1.6" stroke="currentColor" stroke-width="1.45"/><rect x="3" y="11" width="6" height="6" rx="1.6" stroke="currentColor" stroke-width="1.45"/><circle cx="14" cy="14" r="3" stroke="currentColor" stroke-width="1.45"/></svg>`;

const TITLE_LOGO_SVG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.6" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="3" width="6" height="6" rx="1.5" stroke="currentColor" stroke-width="1.5"/><rect x="3" y="11" width="6" height="6" rx="1.6" stroke="currentColor" stroke-width="1.5"/><circle cx="14" cy="14" r="3" stroke="currentColor" stroke-width="1.5"/></svg>`;

const REFRESH_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3M13.2 2.8V5.6H10.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const DATA_CENTER_SVG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 16.5H16.5"/><path d="M5 12.8L8.2 9.4L11.4 11.4L15.4 6.2"/><circle cx="15.4" cy="6.2" r="1.2" fill="currentColor" stroke="none"/></svg>`;

const BLACKLIST_SVG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.6L16 5V9.6C16 13.4 13.4 16.4 10 17.5C6.6 16.4 4 13.4 4 9.6V5L10 2.6Z"/><path d="M7.5 10H12.5"/></svg>`;

const POLL_SVG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9.5" width="3.6" height="7" rx="1"/><rect x="8.2" y="3.5" width="3.6" height="13" rx="1"/><rect x="13.4" y="6.8" width="3.6" height="9.7" rx="1"/></svg>`;

export interface GroupToolsPopoverActions {
    isDataCenterEnabled: () => boolean;
    isUniversalBlacklistEnabled: () => boolean;
    isGroupPollEnabled: () => boolean;
    openDataCenter: (initialGroupId?: string) => void;
    openUniversalBlacklist: (currentGroupId?: string) => void;
    openCreatePoll: (currentGroupId?: string) => void;
}

type GroupToolsTab = "muted" | "honor";

const GROUP_TOOLS_CSS = `
.sitools-grouptools-bar-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.sitools-grouptools-bar-btn {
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

.sitools-grouptools-bar-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-grouptools-bar-btn,
body.q-theme-tokens-dark .sitools-grouptools-bar-btn {
    color: var(--icon_primary, rgba(255, 255, 255, 0.8));
}

body[q-theme="dark"] .sitools-grouptools-bar-btn:hover,
body.q-theme-tokens-dark .sitools-grouptools-bar-btn:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-grouptools-bar-btn svg {
    width: 20px;
    height: 20px;
    display: block;
}

.sitools-grouptools-popover[popover] {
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
    width: min(368px, calc(100vw - 24px));
    max-height: min(460px, calc(100vh - 96px));
    overflow: hidden;
    box-sizing: border-box;
    font-family: inherit;
    transform-origin: bottom left;
}

@keyframes sitools-grouptools-pop-in {
    from {
        opacity: 0;
        transform: translateY(6px) scale(0.97);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

.sitools-grouptools-popover[popover]:is(:popover-open, .\\:popover-open) {
    display: flex;
    flex-direction: column;
    animation: sitools-grouptools-pop-in 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.05);
}

@supports not selector(:popover-open) {
    .sitools-grouptools-popover[popover]:not(.\\:popover-open) {
        display: none;
    }
}

@supports (position-area: block-start) {
    .sitools-grouptools-popover[popover] {
        inset: auto;
        margin: 0 0 10px 0;
        position-area: block-start span-inline-end;
        position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
    }
}

body[q-theme="dark"] .sitools-grouptools-popover[popover],
body.q-theme-tokens-dark .sitools-grouptools-popover[popover] {
    background: color-mix(in srgb, var(--bg_top_light, #24262b) 92%, transparent);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.12);
    box-shadow:
        0 18px 44px rgba(0, 0, 0, 0.52),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
}

.sitools-grouptools__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px 10px;
    border-bottom: 1px solid rgba(0, 0, 0, 0.07);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-grouptools__header,
body.q-theme-tokens-dark .sitools-grouptools__header {
    border-bottom-color: rgba(255, 255, 255, 0.09);
}

.sitools-grouptools__title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
}

.sitools-grouptools__title-logo {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--brand_standard, #0099ff);
    flex-shrink: 0;
}

.sitools-grouptools__head-right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.sitools-grouptools__tabs {
    display: inline-flex;
    padding: 2px;
    border-radius: 7px;
    background: rgba(0, 0, 0, 0.06);
}

body[q-theme="dark"] .sitools-grouptools__tabs,
body.q-theme-tokens-dark .sitools-grouptools__tabs {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-grouptools__tab {
    border: none;
    border-radius: 5px;
    padding: 3px 8px;
    font-size: 11.5px;
    line-height: 16px;
    background: transparent;
    color: var(--text_secondary, rgba(0, 0, 0, 0.62));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-grouptools__tab.is-active {
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    font-weight: 500;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

body[q-theme="dark"] .sitools-grouptools__tab,
body.q-theme-tokens-dark .sitools-grouptools__tab {
    color: rgba(255, 255, 255, 0.66);
}

body[q-theme="dark"] .sitools-grouptools__tab.is-active,
body.q-theme-tokens-dark .sitools-grouptools__tab.is-active {
    background: rgba(255, 255, 255, 0.16);
    color: rgba(255, 255, 255, 0.94);
}

.sitools-grouptools__refresh {
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text_secondary, rgba(0, 0, 0, 0.6));
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

.sitools-grouptools__refresh:hover {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_primary, #000000);
}

body[q-theme="dark"] .sitools-grouptools__refresh,
body.q-theme-tokens-dark .sitools-grouptools__refresh {
    color: rgba(255, 255, 255, 0.65);
}

body[q-theme="dark"] .sitools-grouptools__refresh:hover,
body.q-theme-tokens-dark .sitools-grouptools__refresh:hover {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.92);
}

.sitools-grouptools__body {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 24%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px 14px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

.sitools-grouptools__section {
    padding: 10px 12px;
    border-radius: 12px;
    -electron-corner-smoothing: 100%;
    background: rgba(255, 255, 255, 0.62);
    border: 1px solid rgba(0, 0, 0, 0.06);
    display: flex;
    flex-direction: column;
    gap: 8px;
}

body[q-theme="dark"] .sitools-grouptools__section,
body.q-theme-tokens-dark .sitools-grouptools__section {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.08);
}

.sitools-grouptools__sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.sitools-grouptools__sec-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text_primary, #000000);
}

body[q-theme="dark"] .sitools-grouptools__sec-title,
body.q-theme-tokens-dark .sitools-grouptools__sec-title {
    color: rgba(255, 255, 255, 0.92);
}

.sitools-grouptools__muted {
    font-size: 12px;
    line-height: 1.5;
    color: var(--text_secondary, rgba(0, 0, 0, 0.54));
}

body[q-theme="dark"] .sitools-grouptools__muted,
body.q-theme-tokens-dark .sitools-grouptools__muted {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-grouptools__muted.is-error {
    color: var(--feedback_error, #e5483b);
}

.sitools-grouptools__todo-text {
    font-size: 12.5px;
    line-height: 1.5;
    word-break: break-word;
}

.sitools-grouptools__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}

.sitools-grouptools__btn {
    border: none;
    border-radius: 7px;
    padding: 5px 12px;
    font-size: 12px;
    font-weight: 500;
    line-height: 18px;
    cursor: pointer;
    transition: opacity 0.14s ease, background-color 0.14s ease, filter 0.14s ease;
}

.sitools-grouptools__btn:disabled {
    opacity: 0.48;
    cursor: not-allowed;
}

.sitools-grouptools__btn--primary {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

.sitools-grouptools__btn--primary:hover:not(:disabled) {
    filter: brightness(1.06);
}

.sitools-grouptools__btn--secondary {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_primary, #000000);
}

.sitools-grouptools__btn--secondary:hover:not(:disabled) {
    background: rgba(0, 0, 0, 0.1);
}

body[q-theme="dark"] .sitools-grouptools__btn--secondary,
body.q-theme-tokens-dark .sitools-grouptools__btn--secondary {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.9);
}

.sitools-grouptools__btn--danger {
    background: rgba(229, 72, 59, 0.12);
    color: var(--feedback_error, #e5483b);
}

.sitools-grouptools__btn--danger:hover:not(:disabled) {
    background: rgba(229, 72, 59, 0.2);
}

.sitools-grouptools__btn--ok {
    background: rgba(22, 163, 74, 0.14);
    color: #15803d;
}

body[q-theme="dark"] .sitools-grouptools__btn--ok,
body.q-theme-tokens-dark .sitools-grouptools__btn--ok {
    background: rgba(22, 163, 74, 0.24);
    color: #86efac;
}

.sitools-grouptools__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-top: 1px solid rgba(0, 0, 0, 0.05);
}

.sitools-grouptools__row:first-of-type {
    border-top: none;
    padding-top: 0;
}

body[q-theme="dark"] .sitools-grouptools__row,
body.q-theme-tokens-dark .sitools-grouptools__row {
    border-top-color: rgba(255, 255, 255, 0.07);
}

.sitools-grouptools__row-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 auto;
}

.sitools-grouptools__row-name {
    font-size: 12.5px;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-grouptools__badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 13%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-grouptools__empty {
    padding: 20px 10px;
    text-align: center;
    font-size: 12.5px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.52));
}

body[q-theme="dark"] .sitools-grouptools__empty,
body.q-theme-tokens-dark .sitools-grouptools__empty {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-grouptools__quick-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.sitools-grouptools__quick-grid--single {
    grid-template-columns: 1fr;
}

.sitools-grouptools__quick-card {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 9px 11px;
    border-radius: 9px;
    border: 1px solid var(--divider_dark, rgba(0, 0, 0, 0.08));
    background: color-mix(in srgb, var(--bg_top_light, #ffffff) 74%, transparent);
    color: var(--text_primary, #000000);
    text-align: left;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease;
}

.sitools-grouptools__quick-card--wide {
    grid-column: 1 / -1;
}

.sitools-grouptools__quick-card:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 9%, var(--bg_top_light, #ffffff));
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 38%, transparent);
}

body[q-theme="dark"] .sitools-grouptools__quick-card,
body.q-theme-tokens-dark .sitools-grouptools__quick-card {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.92);
}

body[q-theme="dark"] .sitools-grouptools__quick-card:hover,
body.q-theme-tokens-dark .sitools-grouptools__quick-card:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 16%, rgba(255, 255, 255, 0.05));
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 42%, transparent);
}

.sitools-grouptools__quick-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    color: var(--text_brand, var(--brand_standard, #0099ff));
}

body[q-theme="dark"] .sitools-grouptools__quick-icon,
body.q-theme-tokens-dark .sitools-grouptools__quick-icon {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
    color: var(--brand_standard, #5eb5ff);
}

.sitools-grouptools__quick-icon--data,
.sitools-grouptools__quick-icon--blacklist {
    /* 统一跟随当前 NTQQ 主题色，避免与自定义多彩主题撞色 */
}

.sitools-grouptools__quick-meta {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}

.sitools-grouptools__quick-title {
    font-size: 12.5px;
    font-weight: 600;
    line-height: 17px;
}

.sitools-grouptools__quick-desc {
    font-size: 11px;
    line-height: 14px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.54));
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

body[q-theme="dark"] .sitools-grouptools__quick-desc,
body.q-theme-tokens-dark .sitools-grouptools__quick-desc {
    color: rgba(255, 255, 255, 0.56);
}
`;

let nextGroupToolsPopoverSeq = 1;

function formatRemainDuration(tsSec: number): string {
    const diff = tsSec - Math.floor(Date.now() / 1000);
    if (diff <= 0) return "即将解除";
    const d = Math.floor(diff / 86_400);
    const h = Math.floor((diff % 86_400) / 3_600);
    const m = Math.max(1, Math.ceil((diff % 3_600) / 60));
    if (d > 0) return `剩余 ${d}天${h}小时`;
    if (h > 0) return `剩余 ${h}小时${m}分`;
    return `剩余 ${m}分钟`;
}

function positionPopoverFallback(
    trigger: HTMLElement,
    popover: HTMLElement,
): void {
    if (CSS.supports("position-area: block-start")) {
        return;
    }
    const rect = trigger.getBoundingClientRect();
    const popW = Math.min(368, window.innerWidth - 24);
    const popH = Math.min(400, window.innerHeight - 96);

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

interface MountedGroupToolsSlot {
    wrapper: HTMLElement;
    cleanup: () => void;
}

export class ToolbarGroupToolsPopoverController {
    private enabled = false;
    private styleHandle: CloverStyleHandle | null = null;
    private stopObserve: Cleanup | null = null;
    private readonly slots = new Set<MountedGroupToolsSlot>();
    private readonly sharedState: GroupToolsSharedState;
    private readonly actions: GroupToolsPopoverActions;

    constructor(
        sharedState: GroupToolsSharedState,
        actions: GroupToolsPopoverActions,
    ) {
        this.sharedState = sharedState;
        this.actions = actions;
    }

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
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(GROUP_TOOLS_CSS, {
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
            if (!host || host.querySelector(".sitools-grouptools-bar-icon")) {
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
    }

    private mountSlot(host: HTMLElement): MountedGroupToolsSlot {
        const popoverId = `sitools-grouptools-popover-${nextGroupToolsPopoverSeq++}`;
        const hasNativePopover = Object.hasOwn(HTMLElement.prototype, "popover");

        const wrapper = document.createElement("div");
        wrapper.className = "bar-icon sitools-grouptools-bar-icon";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "icon-item sitools-grouptools-bar-btn";
        button.title = "群工具箱（发起投票 / 数据中心 / 黑名单管理 / 禁言 / 荣誉）";
        button.setAttribute("aria-label", "群工具箱");
        if (hasNativePopover) {
            button.setAttribute("popovertarget", popoverId);
        }
        button.innerHTML = GROUP_TOOLS_ICON_SVG;

        const popover = document.createElement("div");
        popover.id = popoverId;
        popover.className = "sitools-grouptools-popover";
        popover.setAttribute("popover", "auto");

        const header = document.createElement("div");
        header.className = "sitools-grouptools__header";
        const titleEl = document.createElement("span");
        titleEl.className = "sitools-grouptools__title";
        const logoEl = document.createElement("span");
        logoEl.className = "sitools-grouptools__title-logo";
        logoEl.innerHTML = TITLE_LOGO_SVG;
        const titleText = document.createElement("span");
        titleText.textContent = "群工具箱";
        titleEl.append(logoEl, titleText);

        const headRight = document.createElement("div");
        headRight.className = "sitools-grouptools__head-right";

        const tabsWrap = document.createElement("div");
        tabsWrap.className = "sitools-grouptools__tabs";

        const tabDefs: { id: GroupToolsTab; label: string }[] = [
            { id: "muted", label: "禁言" },
            { id: "honor", label: "荣誉" },
        ];
        const tabButtons = new Map<GroupToolsTab, HTMLButtonElement>();
        for (const def of tabDefs) {
            const tb = document.createElement("button");
            tb.type = "button";
            tb.className = def.id === "muted"
                ? "sitools-grouptools__tab is-active"
                : "sitools-grouptools__tab";
            tb.textContent = def.label;
            tabButtons.set(def.id, tb);
            tabsWrap.append(tb);
        }

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-grouptools__refresh";
        refreshBtn.title = "刷新群信息";
        refreshBtn.setAttribute("aria-label", "刷新群信息");
        refreshBtn.innerHTML = REFRESH_SVG;

        headRight.append(tabsWrap, refreshBtn);
        header.append(titleEl, headRight);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-grouptools__body";

        popover.append(header, bodyEl);
        wrapper.append(button, popover);
        host.append(wrapper);

        let activeTab: GroupToolsTab = "muted";
        let currentGroupId = "";
        let overviewState: GetGroupOverviewResult | null = null;
        let loading = false;
        const unmutingUins = new Set<string>();
        let syncAfterUnmuteTimer: ReturnType<typeof setTimeout> | null = null;
        let loadSeq = 0;

        const clearSyncAfterUnmuteTimer = (): void => {
            if (syncAfterUnmuteTimer) {
                clearTimeout(syncAfterUnmuteTimer);
                syncAfterUnmuteTimer = null;
            }
        };

        const isPopoverOpen = (): boolean =>
            hasNativePopover
                ? popover.matches(":popover-open")
                : popover.classList.contains(":popover-open");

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
            }
        };

        const renderHonorSection = (
            title: string,
            members: GroupHonorMemberItem[],
        ): HTMLElement | null => {
            if (members.length === 0) {
                return null;
            }
            const sec = document.createElement("div");
            sec.className = "sitools-grouptools__section";
            const head = document.createElement("div");
            head.className = "sitools-grouptools__sec-head";
            const t = document.createElement("span");
            t.className = "sitools-grouptools__sec-title";
            t.textContent = title;
            head.append(t);
            sec.append(head);

            for (const m of members.slice(0, 8)) {
                const row = document.createElement("div");
                row.className = "sitools-grouptools__row";
                const meta = document.createElement("div");
                meta.className = "sitools-grouptools__row-meta";
                const name = document.createElement("span");
                name.className = "sitools-grouptools__row-name";
                name.textContent = `${m.nickname} (${m.uin})`;
                meta.append(name);
                if (m.description || m.dayCount > 0) {
                    const desc = document.createElement("span");
                    desc.className = "sitools-grouptools__muted";
                    desc.textContent = [
                        m.description,
                        m.dayCount > 0 ? `连续 ${m.dayCount} 天` : "",
                    ]
                        .filter(Boolean)
                        .join(" · ");
                    meta.append(desc);
                }
                row.append(meta);
                sec.append(row);
            }
            return sec;
        };

        const renderBody = (): void => {
            const prevScroll = bodyEl.scrollTop;
            for (const [id, btn] of tabButtons.entries()) {
                btn.classList.toggle("is-active", id === activeTab);
            }
            const mutedBtn = tabButtons.get("muted");
            if (mutedBtn) {
                const count = overviewState?.shutUpMembers?.length ?? 0;
                mutedBtn.textContent = count > 0 ? `禁言(${count})` : "禁言";
            }

            bodyEl.replaceChildren();

            const showDataCenter = this.actions.isDataCenterEnabled();
            const showBlacklist = this.actions.isUniversalBlacklistEnabled();
            const showPoll = this.actions.isGroupPollEnabled() && Boolean(currentGroupId);
            const quickCardsCount = Number(showDataCenter) + Number(showBlacklist) + Number(showPoll);
            if (quickCardsCount > 0) {
                const quickGrid = document.createElement("div");
                quickGrid.className = quickCardsCount === 1
                    ? "sitools-grouptools__quick-grid sitools-grouptools__quick-grid--single"
                    : "sitools-grouptools__quick-grid";

                if (showDataCenter) {
                    const card = document.createElement("button");
                    card.type = "button";
                    card.className = "sitools-grouptools__quick-card";
                    const icon = document.createElement("span");
                    icon.className = "sitools-grouptools__quick-icon sitools-grouptools__quick-icon--data";
                    icon.innerHTML = DATA_CENTER_SVG;
                    const meta = document.createElement("span");
                    meta.className = "sitools-grouptools__quick-meta";
                    const t = document.createElement("span");
                    t.className = "sitools-grouptools__quick-title";
                    t.textContent = "数据中心";
                    const d = document.createElement("span");
                    d.className = "sitools-grouptools__quick-desc";
                    d.textContent = "成员/消息/画像";
                    meta.append(t, d);
                    card.append(icon, meta);
                    card.addEventListener("click", () => {
                        closePopover();
                        this.actions.openDataCenter(currentGroupId || undefined);
                    });
                    quickGrid.append(card);
                }

                if (showBlacklist) {
                    const card = document.createElement("button");
                    card.type = "button";
                    card.className = "sitools-grouptools__quick-card";
                    const icon = document.createElement("span");
                    icon.className = "sitools-grouptools__quick-icon sitools-grouptools__quick-icon--blacklist";
                    icon.innerHTML = BLACKLIST_SVG;
                    const meta = document.createElement("span");
                    meta.className = "sitools-grouptools__quick-meta";
                    const t = document.createElement("span");
                    t.className = "sitools-grouptools__quick-title";
                    t.textContent = "黑名单管理";
                    const d = document.createElement("span");
                    d.className = "sitools-grouptools__quick-desc";
                    d.textContent = "本群 / 通用黑名单";
                    meta.append(t, d);
                    card.append(icon, meta);
                    card.addEventListener("click", () => {
                        closePopover();
                        this.actions.openUniversalBlacklist(currentGroupId || undefined);
                    });
                    quickGrid.append(card);
                }

                if (showPoll) {
                    const card = document.createElement("button");
                    card.type = "button";
                    card.className = quickCardsCount === 3
                        ? "sitools-grouptools__quick-card sitools-grouptools__quick-card--wide"
                        : "sitools-grouptools__quick-card";
                    const icon = document.createElement("span");
                    icon.className = "sitools-grouptools__quick-icon";
                    icon.innerHTML = POLL_SVG;
                    const meta = document.createElement("span");
                    meta.className = "sitools-grouptools__quick-meta";
                    const t = document.createElement("span");
                    t.className = "sitools-grouptools__quick-title";
                    t.textContent = "发起群投票";
                    const d = document.createElement("span");
                    d.className = "sitools-grouptools__quick-desc";
                    d.textContent = "单选 / 多选 / 匿名 / 实时统计";
                    meta.append(t, d);
                    card.append(icon, meta);
                    card.addEventListener("click", () => {
                        closePopover();
                        this.actions.openCreatePoll(currentGroupId || undefined);
                    });
                    quickGrid.append(card);
                }

                bodyEl.append(quickGrid);
            }

            if (!currentGroupId) {
                const empty = document.createElement("div");
                empty.className = "sitools-grouptools__empty";
                empty.textContent = "禁言名单与群荣誉仅支持群聊";
                bodyEl.append(empty);
                return;
            }

            if (this.sharedState.isTodoDismissed(currentGroupId)) {
                const restoreSec = document.createElement("div");
                restoreSec.className = "sitools-grouptools__section";
                const restoreRow = document.createElement("div");
                restoreRow.className = "sitools-grouptools__sec-head";
                const lbl = document.createElement("span");
                lbl.className = "sitools-grouptools__muted";
                lbl.textContent = "已暂时收起当前群待办横幅";
                const restoreBtn = document.createElement("button");
                restoreBtn.type = "button";
                restoreBtn.className = "sitools-grouptools__btn sitools-grouptools__btn--secondary";
                restoreBtn.textContent = "恢复顶部显示";
                restoreBtn.addEventListener("click", () => {
                    this.sharedState.reopenTodoBanner(currentGroupId);
                    renderBody();
                });
                restoreRow.append(lbl, restoreBtn);
                restoreSec.append(restoreRow);
                bodyEl.append(restoreSec);
            }

            if (activeTab === "muted") {
                if (loading && !overviewState) {
                    const msg = document.createElement("div");
                    msg.className = "sitools-grouptools__empty";
                    msg.textContent = "正在拉取禁言名单…";
                    bodyEl.append(msg);
                    return;
                }
                const list = overviewState?.shutUpMembers ?? [];
                if (list.length === 0) {
                    const empty = document.createElement("div");
                    empty.className = "sitools-grouptools__empty";
                    empty.textContent = "当前群暂无被禁言成员";
                    bodyEl.append(empty);
                    return;
                }

                const sec = document.createElement("div");
                sec.className = "sitools-grouptools__section";
                const canUnmute = Boolean(overviewState?.isAdmin || overviewState?.isOwner);

                if (canUnmute && list.length >= 2) {
                    const secHead = document.createElement("div");
                    secHead.className = "sitools-grouptools__sec-head";
                    const title = document.createElement("span");
                    title.className = "sitools-grouptools__sec-title";
                    title.textContent = `禁言名单 (${list.length}人)`;
                    const unmuteAllBtn = document.createElement("button");
                    unmuteAllBtn.type = "button";
                    unmuteAllBtn.className = "sitools-grouptools__btn sitools-grouptools__btn--ok";
                    unmuteAllBtn.textContent = "全部解禁";
                    unmuteAllBtn.addEventListener("click", () => {
                        void runUnmuteBatch([...list]);
                    });
                    secHead.append(title, unmuteAllBtn);
                    sec.append(secHead);
                }

                for (const m of list) {
                    const row = document.createElement("div");
                    row.className = "sitools-grouptools__row";

                    const meta = document.createElement("div");
                    meta.className = "sitools-grouptools__row-meta";
                    const name = document.createElement("span");
                    name.className = "sitools-grouptools__row-name";
                    name.textContent = `${m.displayName} (${m.uin})`;
                    const remain = document.createElement("span");
                    remain.className = "sitools-grouptools__muted";
                    remain.textContent = formatRemainDuration(m.shutUpTimestamp);
                    meta.append(name, remain);
                    row.append(meta);

                    if (canUnmute) {
                        const btn = document.createElement("button");
                        btn.type = "button";
                        btn.className = "sitools-grouptools__btn sitools-grouptools__btn--ok";
                        btn.textContent = "解禁";
                        btn.disabled = unmutingUins.has(m.uin);
                        btn.addEventListener("click", () => {
                            void runUnmute(m);
                        });
                        row.append(btn);
                    }
                    sec.append(row);
                }
                bodyEl.append(sec);
                bodyEl.scrollTop = prevScroll;
                return;
            }

            // honor tab
            if (loading && !overviewState) {
                const msg = document.createElement("div");
                msg.className = "sitools-grouptools__empty";
                msg.textContent = "正在拉取群荣誉…";
                bodyEl.append(msg);
                return;
            }
            const honor = overviewState?.honor;
            if (!honor) {
                const empty = document.createElement("div");
                empty.className = "sitools-grouptools__empty";
                empty.textContent = "暂未获取到该群荣誉信息";
                bodyEl.append(empty);
                return;
            }

            const sections = [
                honor.currentTalkative
                    ? renderHonorSection("当前龙王", [honor.currentTalkative])
                    : null,
                renderHonorSection("群聊之火", honor.performerList),
                renderHonorSection("群聊炽焰", honor.legendList),
                renderHonorSection("冒尖小春笋", honor.strongNewbieList),
                renderHonorSection("快乐源泉", honor.emotionList),
                renderHonorSection("历史龙王", honor.talkativeList),
            ].filter((s): s is HTMLElement => Boolean(s));

            if (sections.length === 0) {
                const empty = document.createElement("div");
                empty.className = "sitools-grouptools__empty";
                empty.textContent = "该群暂无上榜荣誉成员";
                bodyEl.append(empty);
                return;
            }
            bodyEl.append(...sections);
            bodyEl.scrollTop = prevScroll;
        };

        let slotDisposed = false;

        const makeUnmuteKey = (gid: string, uin: string): string => `${gid}:${uin}`;

        const loadAll = async (options?: { silent?: boolean }): Promise<void> => {
            if (slotDisposed) {
                return;
            }
            const peer = resolveCurrentChatPeer();
            const nextGroupId = peer?.chatType === 2 ? peer.peerUid : "";
            if (nextGroupId !== currentGroupId) {
                clearSyncAfterUnmuteTimer();
                unmutingUins.clear();
                overviewState = null;
            }
            currentGroupId = nextGroupId;
            if (!currentGroupId) {
                overviewState = null;
                renderBody();
                return;
            }
            const token = ++loadSeq;
            if (!options?.silent) {
                loading = true;
                renderBody();
            }

            try {
                const overview = await siToolsApi.getGroupOverview({
                    groupId: currentGroupId,
                });
                if (slotDisposed || token !== loadSeq) {
                    return;
                }
                if (unmutingUins.size > 0 && overview?.shutUpMembers) {
                    overview.shutUpMembers = overview.shutUpMembers.filter(
                        m => !unmutingUins.has(makeUnmuteKey(overview.groupId, m.uin)),
                    );
                }
                overviewState = overview;
            }
            catch (err) {
                rendererLog.debug(`getGroupOverview(${currentGroupId}) failed: ${String(err)}`);
                if (slotDisposed || token !== loadSeq) {
                    return;
                }
                if (!options?.silent) {
                    overviewState = null;
                }
            }
            finally {
                if (!slotDisposed && token === loadSeq) {
                    loading = false;
                    renderBody();
                }
            }
        };

        const scheduleQuietSync = (): void => {
            if (slotDisposed) {
                return;
            }
            clearSyncAfterUnmuteTimer();
            syncAfterUnmuteTimer = setTimeout(() => {
                syncAfterUnmuteTimer = null;
                if (!slotDisposed && unmutingUins.size === 0 && currentGroupId && isPopoverOpen()) {
                    void loadAll({ silent: true });
                }
            }, 1_200);
        };

        const restoreMutedMember = (
            targetGroupId: string,
            member: GroupShutUpMemberItem,
        ): void => {
            if (slotDisposed || !overviewState || overviewState.groupId !== targetGroupId) {
                return;
            }
            if (overviewState.shutUpMembers.some(m => m.uin === member.uin)) {
                return;
            }
            overviewState.shutUpMembers = [...overviewState.shutUpMembers, member].sort(
                (a, b) => a.shutUpTimestamp - b.shutUpTimestamp,
            );
            renderBody();
        };

        const runUnmute = async (member: GroupShutUpMemberItem): Promise<void> => {
            if (slotDisposed || !overviewState || overviewState.groupId !== currentGroupId) {
                return;
            }
            const targetGroupId = currentGroupId;
            const key = makeUnmuteKey(targetGroupId, member.uin);
            if (!targetGroupId || unmutingUins.has(key)) {
                return;
            }
            // 乐观移出列表，允许连续快速点击其他成员而无需阻塞等待
            unmutingUins.add(key);
            overviewState.shutUpMembers = overviewState.shutUpMembers.filter(
                m => m.uin !== member.uin,
            );
            renderBody();

            try {
                const res = await siToolsApi.groupAdminMute({
                    groupId: targetGroupId,
                    targetUin: member.uin,
                    durationSeconds: 0,
                });
                if (slotDisposed) {
                    return;
                }
                if (!res.ok) {
                    restoreMutedMember(targetGroupId, member);
                    ui.toast(
                        `${member.displayName}：${res.error || "解除禁言失败"}`,
                        "error",
                    );
                }
            }
            catch (err) {
                rendererLog.error(`unmute(${member.uin}) threw: ${String(err)}`);
                if (!slotDisposed) {
                    restoreMutedMember(targetGroupId, member);
                    ui.toast(`${member.displayName}：解除禁言失败`, "error");
                }
            }
            finally {
                unmutingUins.delete(key);
                if (!slotDisposed && unmutingUins.size === 0) {
                    scheduleQuietSync();
                }
            }
        };

        const runUnmuteBatch = async (
            members: GroupShutUpMemberItem[],
        ): Promise<void> => {
            if (slotDisposed || !overviewState || overviewState.groupId !== currentGroupId) {
                return;
            }
            const targetGroupId = currentGroupId;
            const pending = members.filter(m => !unmutingUins.has(makeUnmuteKey(targetGroupId, m.uin)));
            if (!targetGroupId || pending.length === 0) {
                return;
            }

            const pendingSet = new Set(pending.map(m => m.uin));
            for (const m of pending) {
                unmutingUins.add(makeUnmuteKey(targetGroupId, m.uin));
            }
            overviewState.shutUpMembers = overviewState.shutUpMembers.filter(
                m => !pendingSet.has(m.uin),
            );
            renderBody();

            let okCount = 0;
            let failCount = 0;
            const concurrency = 4;
            let cursor = 0;

            const worker = async (): Promise<void> => {
                while (!slotDisposed && cursor < pending.length) {
                    const member = pending[cursor++]!;
                    const key = makeUnmuteKey(targetGroupId, member.uin);
                    try {
                        const res = await siToolsApi.groupAdminMute({
                            groupId: targetGroupId,
                            targetUin: member.uin,
                            durationSeconds: 0,
                        });
                        if (slotDisposed) {
                            return;
                        }
                        if (res.ok) {
                            okCount += 1;
                        }
                        else {
                            failCount += 1;
                            restoreMutedMember(targetGroupId, member);
                        }
                    }
                    catch (err) {
                        rendererLog.error(`batch unmute(${member.uin}) threw: ${String(err)}`);
                        failCount += 1;
                        if (!slotDisposed) {
                            restoreMutedMember(targetGroupId, member);
                        }
                    }
                    finally {
                        unmutingUins.delete(key);
                    }
                }
            };

            await Promise.all(
                Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()),
            );

            if (slotDisposed) {
                return;
            }
            if (failCount === 0) {
                ui.toast(`已解除 ${okCount} 位成员的禁言`, "success");
            }
            else if (okCount > 0) {
                ui.toast(`已解禁 ${okCount} 位，${failCount} 位失败已恢复列表`, "info");
            }
            else {
                ui.toast("全部解禁失败，请检查管理员权限", "error");
            }

            if (unmutingUins.size === 0) {
                scheduleQuietSync();
            }
        };

        for (const [id, btn] of tabButtons.entries()) {
            btn.addEventListener("click", () => {
                activeTab = id;
                renderBody();
            });
        }

        refreshBtn.addEventListener("click", () => {
            void loadAll();
        });

        const clearClosedPopover = (): void => {
            clearPopoverFallbackStyles(popover);
            bodyEl.replaceChildren();
        };

        let fallbackDocCleanup: (() => void) | null = null;
        if (hasNativePopover) {
            popover.addEventListener("toggle", ev => {
                const state = (ev as ToggleEvent).newState;
                if (state === "open") {
                    positionPopoverFallback(button, popover);
                    void loadAll();
                }
                else {
                    clearClosedPopover();
                }
            });
        }
        else {
            button.addEventListener("click", ev => {
                ev.stopPropagation();
                const opened = popover.classList.toggle(":popover-open");
                if (opened) {
                    positionPopoverFallback(button, popover);
                    void loadAll();
                }
                else {
                    clearClosedPopover();
                }
            });
            const onDocClick = (ev: MouseEvent): void => {
                if (
                    popover.classList.contains(":popover-open")
                    && ev.target instanceof Node
                    && !wrapper.contains(ev.target)
                ) {
                    closePopover();
                    clearClosedPopover();
                }
            };
            document.addEventListener("click", onDocClick, true);
            fallbackDocCleanup = () => {
                document.removeEventListener("click", onDocClick, true);
            };
        }

        const unsubShared = this.sharedState.onChange(() => {
            if (!currentGroupId) {
                return;
            }
            const isOpen = hasNativePopover
                ? popover.matches(":popover-open")
                : popover.classList.contains(":popover-open");
            if (isOpen) {
                renderBody();
            }
        });

        return {
            wrapper,
            cleanup: () => {
                slotDisposed = true;
                loadSeq += 1;
                clearSyncAfterUnmuteTimer();
                unmutingUins.clear();
                unsubShared();
                fallbackDocCleanup?.();
                wrapper.remove();
            },
        };
    }
}
