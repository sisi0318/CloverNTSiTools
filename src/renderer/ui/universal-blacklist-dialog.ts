import type { CloverStyleHandle } from "clover:renderer";
import type {
    GroupBlacklistScope,
    GroupMemberOptionItem,
    UniversalBlacklistEntry,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-universal-blacklist-styles";
const DIALOG_TITLE_ID = "sitools-ubl-dialog-title";

const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><polyline points="16.5 3.8 16.5 7.4 12.9 7.4"/></svg>`;
const ICON_SEARCH = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M10.7 10.7L13.8 13.8"/></svg>`;
const ICON_SHIELD = `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.6L16 5V9.6C16 13.4 13.4 16.4 10 17.5C6.6 16.4 4 13.4 4 9.6V5L10 2.6Z"/><path d="M7.5 10H12.5"/></svg>`;
const ICON_LOCK = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8.5 11V7.8a3.5 3.5 0 0 1 7 0V11"/></svg>`;
const ICON_PLUS = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><path d="M8 3.2V12.8M3.2 8H12.8"/></svg>`;

const PINYIN_BOUNDARIES: [string, string][] = [
    ["A", "阿"],
    ["B", "芭"],
    ["C", "擦"],
    ["D", "搭"],
    ["E", "蛾"],
    ["F", "发"],
    ["G", "噶"],
    ["H", "哈"],
    ["J", "击"],
    ["K", "喀"],
    ["L", "垃"],
    ["M", "妈"],
    ["N", "拿"],
    ["O", "哦"],
    ["P", "啪"],
    ["Q", "期"],
    ["R", "然"],
    ["S", "撒"],
    ["T", "塌"],
    ["W", "挖"],
    ["X", "昔"],
    ["Y", "压"],
    ["Z", "匝"],
];

const zhCollator = new Intl.Collator("zh-Hans-CN", { sensitivity: "base" });

function resolveGroupInitial(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) {
        return "#";
    }
    const ch = trimmed[0]!;
    if (/[a-z]/i.test(ch)) {
        return ch.toUpperCase();
    }
    if (/[\u4e00-\u9fff]/.test(ch)) {
        for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i -= 1) {
            const [letter, boundary] = PINYIN_BOUNDARIES[i]!;
            if (zhCollator.compare(ch, boundary) >= 0) {
                return letter;
            }
        }
    }
    return "#";
}

function formatAddedDate(unixSec: number): string {
    if (!Number.isFinite(unixSec) || unixSec <= 0) {
        return "";
    }
    const d = new Date(unixSec * 1000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function buildQqAvatarUrl(uin: string): string {
    return `https://q1.qlogo.cn/g?b=qq&nk=${encodeURIComponent(uin)}&s=100`;
}

function parseInputUins(raw: string): string[] {
    const parts = raw.split(/[\s,，;；]+/);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of parts) {
        const uin = normalizeNumericId(part);
        if (uin && uin.length >= 5 && !seen.has(uin)) {
            seen.add(uin);
            out.push(uin);
        }
    }
    return out;
}

async function copyText(text: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text);
        ui.toast(`已复制 ${text}`, "success");
    }
    catch {
        ui.toast("复制失败", "error");
    }
}

const UNIVERSAL_BLACKLIST_CSS = `
dialog.sitools-ubl-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    width: min(536px, calc(100vw - 36px));
    max-width: min(536px, calc(100vw - 36px));
    height: min(680px, calc(100vh - 52px));
    max-height: calc(100vh - 52px);
    overflow: hidden;
}

dialog.sitools-ubl-dialog[open] {
    display: flex;
}

dialog.sitools-ubl-dialog:modal {
    overscroll-behavior: contain;
}

dialog.sitools-ubl-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.42));
    overflow: hidden;
    overscroll-behavior: contain;
}

.sitools-ubl-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    border-radius: 12px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1c1a28);
    border: var(--border_primary, 1px solid rgba(0, 0, 0, 0.08));
    box-shadow: var(
        --shadow_bg_middle_primary,
        0 18px 44px rgba(0, 0, 0, 0.16),
        0 2px 12px rgba(0, 0, 0, 0.08)
    );
    overflow: hidden;
    font-family: inherit;
    user-select: text;
}

body[q-theme="dark"] .sitools-ubl-shell,
body.q-theme-tokens-dark .sitools-ubl-shell {
    background: var(--bg_top_light, #242424);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.1);
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.56);
}

.sitools-ubl-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 13px 14px 12px 18px;
    background: var(--bg_top_light, #ffffff);
    border-bottom: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.06));
    flex-shrink: 0;
    user-select: none;
}

body[q-theme="dark"] .sitools-ubl-topbar,
body.q-theme-tokens-dark .sitools-ubl-topbar {
    background: var(--bg_top_light, #242424);
    border-bottom-color: rgba(255, 255, 255, 0.08);
}

.sitools-ubl-topbar__left {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.sitools-ubl-topbar__logo {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    color: var(--text_brand, var(--brand_standard, #0099ff));
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-ubl-topbar__logo,
body.q-theme-tokens-dark .sitools-ubl-topbar__logo {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
    color: var(--brand_standard, #5eb5ff);
}

.sitools-ubl-topbar__title {
    margin: 0;
    font-size: 15.5px;
    font-weight: 600;
    line-height: 22px;
    color: var(--text_primary, #1c1a28);
}

body[q-theme="dark"] .sitools-ubl-topbar__title,
body.q-theme-tokens-dark .sitools-ubl-topbar__title {
    color: rgba(255, 255, 255, 0.94);
}

.sitools-ubl-topbar__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-ubl-tabs-bar {
    display: flex;
    align-items: center;
    padding: 10px 16px 0;
    background: var(--bg_top_light, #ffffff);
    flex-shrink: 0;
    user-select: none;
}

.sitools-ubl-tabs-bar[hidden] {
    display: none;
}

body[q-theme="dark"] .sitools-ubl-tabs-bar,
body.q-theme-tokens-dark .sitools-ubl-tabs-bar {
    background: var(--bg_top_light, #242424);
}

.sitools-ubl-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 3px;
    width: 100%;
    padding: 3px;
    border-radius: 8px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.045));
}

body[q-theme="dark"] .sitools-ubl-tabs,
body.q-theme-tokens-dark .sitools-ubl-tabs {
    background: rgba(255, 255, 255, 0.06);
}

.sitools-ubl-tab {
    border: none;
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 18px;
    font-family: inherit;
    background: transparent;
    color: var(--text_secondary, #797586);
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}

.sitools-ubl-tab:hover:not(.is-active) {
    color: var(--text_primary, #1c1a28);
}

.sitools-ubl-tab.is-active {
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1c1a28);
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.07);
}

body[q-theme="dark"] .sitools-ubl-tab,
body.q-theme-tokens-dark .sitools-ubl-tab {
    color: rgba(255, 255, 255, 0.62);
}

body[q-theme="dark"] .sitools-ubl-tab.is-active,
body.q-theme-tokens-dark .sitools-ubl-tab.is-active {
    background: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.94);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
}

.sitools-ubl-manage-btn {
    border: none;
    border-radius: 6px;
    padding: 4px 9px;
    font-size: 12.5px;
    font-weight: 500;
    background: transparent;
    color: var(--text_secondary, #666);
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-ubl-manage-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    color: var(--text_primary, #1c1a28);
}

.sitools-ubl-manage-btn.is-active {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
    color: var(--text_brand, var(--brand_standard, #0099ff));
}

body[q-theme="dark"] .sitools-ubl-manage-btn,
body.q-theme-tokens-dark .sitools-ubl-manage-btn {
    color: rgba(255, 255, 255, 0.72);
}

body[q-theme="dark"] .sitools-ubl-manage-btn:hover,
body.q-theme-tokens-dark .sitools-ubl-manage-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
}

.sitools-ubl-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_secondary, var(--text_secondary, #6b7280));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-ubl-icon-btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    color: var(--icon_primary, var(--text_primary, #111827));
}

.sitools-ubl-icon-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

body[q-theme="dark"] .sitools-ubl-icon-btn,
body.q-theme-tokens-dark .sitools-ubl-icon-btn {
    color: rgba(255, 255, 255, 0.68);
}

body[q-theme="dark"] .sitools-ubl-icon-btn:hover:not(:disabled),
body.q-theme-tokens-dark .sitools-ubl-icon-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.09);
    color: #ffffff;
}

.sitools-ubl-controls {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 16px 10px;
    background: var(--bg_top_light, #ffffff);
    border-bottom: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.06));
    flex-shrink: 0;
}

.sitools-ubl-controls[hidden] {
    display: none;
}

body[q-theme="dark"] .sitools-ubl-controls,
body.q-theme-tokens-dark .sitools-ubl-controls {
    background: var(--bg_top_light, #242424);
    border-bottom-color: rgba(255, 255, 255, 0.08);
}

.sitools-ubl-toolbar-row {
    display: flex;
    align-items: center;
    gap: 8px;
}

.sitools-ubl-search-box {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 10px;
    height: 32px;
    border-radius: 7px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.045));
    border: 1px solid transparent;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}

.sitools-ubl-search-box:focus-within {
    border-color: var(--brand_standard, #0099ff);
    background: var(--bg_top_light, #ffffff);
}

body[q-theme="dark"] .sitools-ubl-search-box,
body.q-theme-tokens-dark .sitools-ubl-search-box {
    background: rgba(255, 255, 255, 0.06);
}

body[q-theme="dark"] .sitools-ubl-search-box:focus-within,
body.q-theme-tokens-dark .sitools-ubl-search-box:focus-within {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-ubl-search-icon {
    display: inline-flex;
    color: var(--text_tertiary, #938ea0);
    flex-shrink: 0;
}

.sitools-ubl-input {
    flex: 1 1 auto;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--text_primary, #1c1a28);
    font-size: 12.5px;
    line-height: 18px;
    font-family: inherit;
    outline: none;
}

body[q-theme="dark"] .sitools-ubl-input,
body.q-theme-tokens-dark .sitools-ubl-input {
    color: rgba(255, 255, 255, 0.92);
}

.sitools-ubl-add-drawer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 9px 10px;
    border-radius: 8px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.035));
    border: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.05));
}

.sitools-ubl-add-drawer[hidden] {
    display: none;
}

body[q-theme="dark"] .sitools-ubl-add-drawer,
body.q-theme-tokens-dark .sitools-ubl-add-drawer {
    background: rgba(255, 255, 255, 0.045);
    border-color: rgba(255, 255, 255, 0.07);
}

.sitools-ubl-add-row {
    display: flex;
    align-items: center;
    gap: 6px;
}

.sitools-ubl-add-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 30px;
    padding: 0 9px;
    border-radius: 6px;
    border: 1px solid var(--divider_dark, rgba(0, 0, 0, 0.1));
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1c1a28);
    font-size: 12.5px;
    font-family: inherit;
    outline: none;
}

.sitools-ubl-add-input:focus {
    border-color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-ubl-add-input,
body.q-theme-tokens-dark .sitools-ubl-add-input {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.94);
}

.sitools-ubl-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 30px;
    padding: 0 11px;
    border: none;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 500;
    font-family: inherit;
    cursor: pointer;
    flex-shrink: 0;
    transition: opacity 0.14s ease, filter 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.sitools-ubl-btn[hidden] {
    display: none;
}

.sitools-ubl-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.sitools-ubl-btn--primary {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

.sitools-ubl-btn--primary:hover:not(:disabled) {
    filter: brightness(0.95);
}

.sitools-ubl-btn--ghost {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    color: var(--text_brand, var(--brand_standard, #0099ff));
}

.sitools-ubl-btn--ghost:hover:not(:disabled) {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 20%, transparent);
}

body[q-theme="dark"] .sitools-ubl-btn--ghost,
body.q-theme-tokens-dark .sitools-ubl-btn--ghost {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
    color: var(--brand_standard, #6cb8ff);
}

.sitools-ubl-btn--secondary {
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.055));
    color: var(--text_primary, #1c1a28);
}

.sitools-ubl-btn--secondary:hover:not(:disabled) {
    background: var(--overlay_active, rgba(0, 0, 0, 0.09));
}

body[q-theme="dark"] .sitools-ubl-btn--secondary,
body.q-theme-tokens-dark .sitools-ubl-btn--secondary {
    background: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.88);
}

.sitools-ubl-btn--danger {
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.045));
    color: var(--text_secondary, #797586);
}

.sitools-ubl-btn--danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--feedback_error, #f74c30) 13%, transparent);
    color: var(--feedback_error, #f74c30);
}

body[q-theme="dark"] .sitools-ubl-btn--danger,
body.q-theme-tokens-dark .sitools-ubl-btn--danger {
    background: rgba(255, 255, 255, 0.07);
    color: rgba(255, 255, 255, 0.72);
}

.sitools-ubl-btn--danger-solid {
    background: var(--feedback_error, #f74c30);
    color: #ffffff;
}

.sitools-ubl-btn--sm {
    height: 26px;
    padding: 0 9px;
    font-size: 12px;
}

.sitools-ubl-pending-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 11px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--brand_standard, #0099ff) 26%, transparent);
    font-size: 12.5px;
    line-height: 1.45;
    flex-wrap: wrap;
}

.sitools-ubl-pending-banner[hidden] {
    display: none;
}

.sitools-ubl-pending-banner__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}

.sitools-ubl-picker {
    border-top: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.06));
    padding-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.sitools-ubl-picker[hidden] {
    display: none;
}

body[q-theme="dark"] .sitools-ubl-picker,
body.q-theme-tokens-dark .sitools-ubl-picker {
    border-top-color: rgba(255, 255, 255, 0.08);
}

.sitools-ubl-picker__list {
    max-height: 168px;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 2px;
    scrollbar-width: thin;
}

.sitools-ubl-body {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 22%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--bg_top_light, #ffffff);
    padding: 10px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

@supports not (scrollbar-color: auto) {
    .sitools-ubl-body {
        scrollbar-width: auto;
    }

    .sitools-ubl-body::-webkit-scrollbar {
        width: 8px;
        height: 8px;
    }

    .sitools-ubl-body::-webkit-scrollbar-thumb {
        background: var(--sitools-scrollbar-thumb);
        border-radius: 999px;
    }

    .sitools-ubl-body::-webkit-scrollbar-track {
        background: var(--sitools-scrollbar-track);
    }
}

body[q-theme="dark"] .sitools-ubl-body,
body.q-theme-tokens-dark .sitools-ubl-body {
    background: var(--bg_top_light, #242424);
}

.sitools-ubl-list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 2px 4px;
}

.sitools-ubl-list-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text_secondary, #797586);
}

body[q-theme="dark"] .sitools-ubl-list-title,
body.q-theme-tokens-dark .sitools-ubl-list-title {
    color: rgba(255, 255, 255, 0.65);
}

.sitools-ubl-batch-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.04));
    font-size: 12.5px;
    flex-wrap: wrap;
}

body[q-theme="dark"] .sitools-ubl-batch-bar,
body.q-theme-tokens-dark .sitools-ubl-batch-bar {
    background: rgba(255, 255, 255, 0.06);
}

.sitools-ubl-batch-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.sitools-ubl-check-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    user-select: none;
}

.sitools-ubl-group-label {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text_tertiary, #938ea0);
    padding: 6px 4px 2px;
}

.sitools-ubl-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 8px;
    border-radius: 8px;
    transition: background-color 0.12s ease;
}

.sitools-ubl-row:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.04));
}

body[q-theme="dark"] .sitools-ubl-row:hover,
body.q-theme-tokens-dark .sitools-ubl-row:hover {
    background: rgba(255, 255, 255, 0.05);
}

.sitools-ubl-row-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}

.sitools-ubl-avatar {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.06));
}

.sitools-ubl-avatar--sm {
    width: 26px;
    height: 26px;
}

.sitools-ubl-meta {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
}

.sitools-ubl-name {
    font-size: 13px;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-ubl-sub {
    font-size: 11.5px;
    color: var(--text_secondary, #797586);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    width: fit-content;
}

.sitools-ubl-sub:hover {
    color: var(--text_brand, var(--brand_standard, #0099ff));
}

body[q-theme="dark"] .sitools-ubl-sub,
body.q-theme-tokens-dark .sitools-ubl-sub {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-ubl-badge {
    font-size: 11.5px;
    color: var(--text_secondary, #797586);
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.05));
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-ubl-badge,
body.q-theme-tokens-dark .sitools-ubl-badge {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.65);
}

.sitools-ubl-state {
    flex: 1 1 auto;
    padding: 44px 20px;
    text-align: center;
    font-size: 13px;
    color: var(--text_secondary, #797586);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
}

.sitools-ubl-state__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    border-radius: 999px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.045));
    color: var(--text_tertiary, #938ea0);
}

.sitools-ubl-state__sub {
    font-size: 12px;
    color: var(--text_tertiary, #938ea0);
    max-width: 300px;
    line-height: 1.5;
}

.sitools-ubl-state--error {
    color: var(--feedback_error, #f74c30);
}
`;

function attachLightDismissFallback(dialog: HTMLDialogElement): void {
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
        if (pressedOutside && isOutside(ev) && dialog.open) {
            dialog.close();
        }
        pressedOutside = false;
    });
}

function releaseImages(root: HTMLElement | null): void {
    if (!root) {
        return;
    }
    for (const img of root.querySelectorAll("img")) {
        img.removeAttribute("src");
    }
}

export interface OpenUniversalBlacklistOptions {
    currentGroupId?: string;
    initialScope?: GroupBlacklistScope;
    pendingAddTarget?: {
        uin: string;
        displayName?: string;
    };
}

interface ScopeListState {
    entries: UniversalBlacklistEntry[];
    loading: boolean;
    loaded: boolean;
    noPermission: boolean;
    errorText: string;
}

function createEmptyScopeState(): ScopeListState {
    return {
        entries: [],
        loading: false,
        loaded: false,
        noPermission: false,
        errorText: "",
    };
}

export class UniversalBlacklistDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialog: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private titleEl: HTMLHeadingElement | null = null;
    private tabsBar: HTMLDivElement | null = null;
    private groupTabBtn: HTMLButtonElement | null = null;
    private universalTabBtn: HTMLButtonElement | null = null;
    private controlsWrap: HTMLDivElement | null = null;
    private manageBtn: HTMLButtonElement | null = null;
    private refreshBtn: HTMLButtonElement | null = null;
    private searchInput: HTMLInputElement | null = null;
    private addDrawerToggleBtn: HTMLButtonElement | null = null;
    private addDrawer: HTMLDivElement | null = null;
    private addInput: HTMLInputElement | null = null;
    private addSubmitBtn: HTMLButtonElement | null = null;
    private pickToggleBtn: HTMLButtonElement | null = null;
    private pendingWrap: HTMLDivElement | null = null;
    private pickerWrap: HTMLDivElement | null = null;
    private bodyEl: HTMLDivElement | null = null;

    private activeScope: GroupBlacklistScope = "universal";
    private userTouchedTab = false;
    private readonly stateByScope: Record<GroupBlacklistScope, ScopeListState> = {
        group: createEmptyScopeState(),
        universal: createEmptyScopeState(),
    };

    private mutating = false;
    private searchQuery = "";
    private addDrawerOpen = false;
    private manageMode = false;
    private readonly selectedUins = new Set<string>();
    private confirmRemoveUin = "";
    private confirmRemoveTimer: ReturnType<typeof setTimeout> | null = null;
    private confirmBatchRemove = false;

    private currentGroupId = "";
    private pickerOpen = false;
    private pickerLoading = false;
    private pickerGroupName = "";
    private pickerMembers: GroupMemberOptionItem[] = [];
    private pickerQuery = "";
    private pendingAddTarget: { uin: string; displayName?: string } | null = null;
    private loadSeq = 0;
    private pickerLoadSeq = 0;
    private sessionSeq = 0;

    open(options?: OpenUniversalBlacklistOptions): void {
        this.ensureStyle();
        const dialog = this.ensureDialog();

        this.currentGroupId = normalizeNumericId(options?.currentGroupId);
        this.activeScope = options?.initialScope
            ?? (this.currentGroupId ? "group" : "universal");
        if (!this.currentGroupId) {
            this.activeScope = "universal";
        }
        this.userTouchedTab = Boolean(options?.initialScope);
        this.stateByScope.group = createEmptyScopeState();
        this.stateByScope.universal = createEmptyScopeState();

        this.pendingAddTarget = options?.pendingAddTarget?.uin
            ? {
                uin: normalizeNumericId(options.pendingAddTarget.uin),
                displayName: options.pendingAddTarget.displayName,
            }
            : null;
        this.manageMode = false;
        this.addDrawerOpen = false;
        this.selectedUins.clear();
        this.clearConfirmRemove();
        this.confirmBatchRemove = false;
        this.pickerOpen = false;
        this.pickerLoading = false;
        this.pickerGroupName = "";
        this.pickerMembers = [];
        this.pickerQuery = "";
        this.pickerLoadSeq += 1;
        this.sessionSeq += 1;
        this.mutating = false;
        this.searchQuery = "";
        if (this.searchInput) {
            this.searchInput.value = "";
        }
        if (this.addInput) {
            this.addInput.value = "";
        }
        if (this.addDrawer) {
            this.addDrawer.hidden = true;
        }
        if (this.pickToggleBtn) {
            this.pickToggleBtn.hidden = !this.currentGroupId;
            this.pickToggleBtn.textContent = "从当前群选";
        }
        if (this.pickerWrap) {
            this.pickerWrap.hidden = true;
            releaseImages(this.pickerWrap);
            this.pickerWrap.replaceChildren();
        }

        this.dockHandle?.open();
        this.syncHeaderAndTabs();
        this.renderPendingBanner();
        void this.loadAllScopes();
    }

    close(): void {
        this.loadSeq += 1;
        this.pickerLoadSeq += 1;
        this.sessionSeq += 1;
        this.mutating = false;
        this.clearConfirmRemove();
        releaseImages(this.dialog);
        this.bodyEl?.replaceChildren();
        this.pickerWrap?.replaceChildren();
        this.pendingWrap?.replaceChildren();
        if (this.dialog?.open) {
            this.dialog.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.loadSeq += 1;
        this.pickerLoadSeq += 1;
        this.sessionSeq += 1;
        this.mutating = false;
        this.clearConfirmRemove();
        this.dockHandle?.destroy();
        this.dockHandle = null;
        if (this.dialog?.open) {
            this.dialog.close();
        }
        releaseImages(this.dialog);
        this.bodyEl?.replaceChildren();
        this.pickerWrap?.replaceChildren();
        this.pendingWrap?.replaceChildren();
        this.dialog?.remove();
        this.dialog = null;
        this.titleEl = null;
        this.tabsBar = null;
        this.groupTabBtn = null;
        this.universalTabBtn = null;
        this.controlsWrap = null;
        this.manageBtn = null;
        this.refreshBtn = null;
        this.searchInput = null;
        this.addDrawerToggleBtn = null;
        this.addDrawer = null;
        this.addInput = null;
        this.addSubmitBtn = null;
        this.pickToggleBtn = null;
        this.pendingWrap = null;
        this.pickerWrap = null;
        this.bodyEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
        this.stateByScope.group = createEmptyScopeState();
        this.stateByScope.universal = createEmptyScopeState();
        this.pickerMembers = [];
    }

    private clearConfirmRemove(): void {
        if (this.confirmRemoveTimer) {
            clearTimeout(this.confirmRemoveTimer);
            this.confirmRemoveTimer = null;
        }
        this.confirmRemoveUin = "";
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(UNIVERSAL_BLACKLIST_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record"],
            });
        }
    }

    private ensureDialog(): HTMLDialogElement {
        if (this.dialog && this.dialog.isConnected) {
            return this.dialog;
        }
        this.dockHandle?.destroy();
        this.dockHandle = null;

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-ubl-dialog";
        dialog.setAttribute("closedby", "any");
        dialog.setAttribute("aria-labelledby", DIALOG_TITLE_ID);

        const shell = document.createElement("div");
        shell.className = "sitools-ubl-shell";

        // Topbar
        const topbar = document.createElement("div");
        topbar.className = "sitools-ubl-topbar";

        const topLeft = document.createElement("div");
        topLeft.className = "sitools-ubl-topbar__left";
        const logo = document.createElement("span");
        logo.className = "sitools-ubl-topbar__logo";
        logo.innerHTML = ICON_SHIELD;
        const title = document.createElement("h1");
        title.id = DIALOG_TITLE_ID;
        title.className = "sitools-ubl-topbar__title";
        title.textContent = "黑名单管理";
        topLeft.append(logo, title);

        const topActions = document.createElement("div");
        topActions.className = "sitools-ubl-topbar__actions";

        const manageBtn = document.createElement("button");
        manageBtn.type = "button";
        manageBtn.className = "sitools-ubl-manage-btn";
        manageBtn.textContent = "管理";
        manageBtn.addEventListener("click", () => {
            this.manageMode = !this.manageMode;
            this.selectedUins.clear();
            this.confirmBatchRemove = false;
            this.clearConfirmRemove();
            this.renderList();
        });

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-ubl-icon-btn";
        refreshBtn.title = "刷新黑名单";
        refreshBtn.setAttribute("aria-label", "刷新黑名单");
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", () => {
            void this.loadAllScopes();
        });

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-ubl-icon-btn";
        closeBtn.title = "关闭";
        closeBtn.setAttribute("aria-label", "关闭黑名单管理");
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => {
            dialog.close("close");
        });

        topActions.append(manageBtn, refreshBtn, closeBtn);
        topbar.append(topLeft, topActions);

        // Tabs bar
        const tabsBar = document.createElement("div");
        tabsBar.className = "sitools-ubl-tabs-bar";
        const tabs = document.createElement("div");
        tabs.className = "sitools-ubl-tabs";
        tabs.setAttribute("role", "tablist");

        const groupTabBtn = document.createElement("button");
        groupTabBtn.type = "button";
        groupTabBtn.className = "sitools-ubl-tab";
        groupTabBtn.setAttribute("role", "tab");
        groupTabBtn.textContent = "本群黑名单";
        groupTabBtn.addEventListener("click", () => {
            this.switchScope("group");
        });

        const universalTabBtn = document.createElement("button");
        universalTabBtn.type = "button";
        universalTabBtn.className = "sitools-ubl-tab";
        universalTabBtn.setAttribute("role", "tab");
        universalTabBtn.textContent = "通用黑名单";
        universalTabBtn.addEventListener("click", () => {
            this.switchScope("universal");
        });

        tabs.append(groupTabBtn, universalTabBtn);
        tabsBar.append(tabs);

        // Controls (search + collapsible add drawer)
        const controls = document.createElement("div");
        controls.className = "sitools-ubl-controls";

        const pendingWrap = document.createElement("div");
        pendingWrap.hidden = true;

        const toolbarRow = document.createElement("div");
        toolbarRow.className = "sitools-ubl-toolbar-row";

        const searchBox = document.createElement("div");
        searchBox.className = "sitools-ubl-search-box";
        const searchIcon = document.createElement("span");
        searchIcon.className = "sitools-ubl-search-icon";
        searchIcon.innerHTML = ICON_SEARCH;
        const searchInput = document.createElement("input");
        searchInput.type = "search";
        searchInput.className = "sitools-ubl-input";
        searchInput.placeholder = "搜索昵称或 QQ 号";
        searchInput.setAttribute("aria-label", "搜索黑名单成员");
        searchInput.addEventListener("input", () => {
            this.searchQuery = searchInput.value.trim().toLowerCase();
            this.renderList();
        });
        searchBox.append(searchIcon, searchInput);

        const addDrawerToggleBtn = document.createElement("button");
        addDrawerToggleBtn.type = "button";
        addDrawerToggleBtn.className = "sitools-ubl-btn sitools-ubl-btn--ghost";
        addDrawerToggleBtn.innerHTML = `${ICON_PLUS}<span>添加成员</span>`;
        addDrawerToggleBtn.addEventListener("click", () => {
            this.addDrawerOpen = !this.addDrawerOpen;
            if (this.addDrawer) {
                this.addDrawer.hidden = !this.addDrawerOpen;
            }
            if (this.addDrawerOpen) {
                this.addInput?.focus();
            }
            else if (this.pickerOpen) {
                this.pickerOpen = false;
                if (this.pickerWrap) {
                    this.pickerWrap.hidden = true;
                    releaseImages(this.pickerWrap);
                    this.pickerWrap.replaceChildren();
                }
                if (this.pickToggleBtn) {
                    this.pickToggleBtn.textContent = "从当前群选";
                }
            }
        });

        toolbarRow.append(searchBox, addDrawerToggleBtn);

        const addDrawer = document.createElement("div");
        addDrawer.className = "sitools-ubl-add-drawer";
        addDrawer.hidden = true;

        const addRow = document.createElement("div");
        addRow.className = "sitools-ubl-add-row";

        const addInput = document.createElement("input");
        addInput.type = "text";
        addInput.className = "sitools-ubl-add-input";
        addInput.placeholder = "输入 QQ 号（可逗号分隔多个）";
        addInput.setAttribute("aria-label", "输入要加入黑名单的 QQ 号");
        addInput.addEventListener("keydown", ev => {
            if (ev.key === "Enter") {
                ev.preventDefault();
                void this.handleAddFromInput();
            }
        });

        const addSubmitBtn = document.createElement("button");
        addSubmitBtn.type = "button";
        addSubmitBtn.className = "sitools-ubl-btn sitools-ubl-btn--primary";
        addSubmitBtn.textContent = "确认添加";
        addSubmitBtn.addEventListener("click", () => {
            void this.handleAddFromInput();
        });

        const pickToggleBtn = document.createElement("button");
        pickToggleBtn.type = "button";
        pickToggleBtn.className = "sitools-ubl-btn sitools-ubl-btn--secondary";
        pickToggleBtn.textContent = "从当前群选";
        pickToggleBtn.hidden = true;
        pickToggleBtn.addEventListener("click", () => {
            void this.toggleGroupPicker();
        });

        addRow.append(addInput, addSubmitBtn, pickToggleBtn);

        const pickerWrap = document.createElement("div");
        pickerWrap.className = "sitools-ubl-picker";
        pickerWrap.hidden = true;

        addDrawer.append(addRow, pickerWrap);
        controls.append(pendingWrap, toolbarRow, addDrawer);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-ubl-body";

        shell.append(topbar, tabsBar, controls, bodyEl);
        dialog.append(shell);
        attachLightDismissFallback(dialog);

        dialog.addEventListener("close", () => {
            this.dockHandle?.notifyClosed();
            dialog.returnValue = "";
            this.loadSeq += 1;
            this.pickerLoadSeq += 1;
            this.sessionSeq += 1;
            this.mutating = false;
            this.clearConfirmRemove();
            this.pendingAddTarget = null;
            this.pickerMembers = [];
            this.selectedUins.clear();
            this.stateByScope.group = createEmptyScopeState();
            this.stateByScope.universal = createEmptyScopeState();
            releaseImages(dialog);
            bodyEl.replaceChildren();
            pickerWrap.replaceChildren();
            pendingWrap.replaceChildren();
        });

        document.body.append(dialog);
        this.dialog = dialog;
        this.dockHandle = createDockableWindow({
            id: "universal-blacklist",
            title: "黑名单管理",
            iconSvg: ICON_SHIELD,
            element: dialog,
            sideWidth: "480px",
            cornerWidth: "440px",
            onClose: () => dialog.close("close"),
        });
        this.dockHandle.mountControls({
            container: topActions,
            before: closeBtn,
            dragHandle: topbar,
        });
        this.titleEl = title;
        this.tabsBar = tabsBar;
        this.groupTabBtn = groupTabBtn;
        this.universalTabBtn = universalTabBtn;
        this.controlsWrap = controls;
        this.manageBtn = manageBtn;
        this.refreshBtn = refreshBtn;
        this.searchInput = searchInput;
        this.addDrawerToggleBtn = addDrawerToggleBtn;
        this.addDrawer = addDrawer;
        this.addInput = addInput;
        this.addSubmitBtn = addSubmitBtn;
        this.pickToggleBtn = pickToggleBtn;
        this.pendingWrap = pendingWrap;
        this.pickerWrap = pickerWrap;
        this.bodyEl = bodyEl;
        return dialog;
    }

    private switchScope(scope: GroupBlacklistScope): void {
        if (scope === "group" && !this.currentGroupId) {
            return;
        }
        this.userTouchedTab = true;
        if (this.activeScope === scope) {
            return;
        }
        this.activeScope = scope;
        this.manageMode = false;
        this.selectedUins.clear();
        this.clearConfirmRemove();
        this.confirmBatchRemove = false;
        this.syncHeaderAndTabs();
        this.renderList();
        if (this.pickerOpen) {
            this.renderPicker();
        }
    }

    private syncHeaderAndTabs(): void {
        const hasGroup = Boolean(this.currentGroupId);
        if (this.titleEl) {
            this.titleEl.textContent = hasGroup ? "黑名单管理" : "通用黑名单";
        }
        if (this.tabsBar) {
            this.tabsBar.hidden = !hasGroup;
        }
        if (this.groupTabBtn) {
            const gState = this.stateByScope.group;
            this.groupTabBtn.textContent = gState.loaded
                ? `本群黑名单 (${gState.entries.length})`
                : "本群黑名单";
            this.groupTabBtn.classList.toggle("is-active", this.activeScope === "group");
            this.groupTabBtn.setAttribute("aria-selected", String(this.activeScope === "group"));
        }
        if (this.universalTabBtn) {
            const uState = this.stateByScope.universal;
            this.universalTabBtn.textContent = uState.loaded
                ? `通用黑名单 (${uState.entries.length})`
                : "通用黑名单";
            this.universalTabBtn.classList.toggle("is-active", this.activeScope === "universal");
            this.universalTabBtn.setAttribute("aria-selected", String(this.activeScope === "universal"));
        }
        if (this.addInput) {
            this.addInput.placeholder = this.activeScope === "group"
                ? "输入 QQ 号加入本群黑名单（可逗号分隔）"
                : "输入 QQ 号加入通用黑名单（可逗号分隔）";
        }
        if (this.controlsWrap) {
            const activeSt = this.stateByScope[this.activeScope];
            const hideControls = activeSt.noPermission && !this.pendingAddTarget;
            this.controlsWrap.hidden = hideControls;
        }
    }

    private syncBusyControls(): void {
        const anyLoading
            = this.stateByScope.group.loading || this.stateByScope.universal.loading;
        const disabled = anyLoading || this.mutating;
        if (this.refreshBtn) {
            this.refreshBtn.disabled = disabled;
        }
        if (this.addSubmitBtn) {
            this.addSubmitBtn.disabled = disabled;
        }
    }

    private async loadAllScopes(): Promise<void> {
        const seq = ++this.loadSeq;
        const scopes: GroupBlacklistScope[] = this.currentGroupId
            ? ["group", "universal"]
            : ["universal"];

        for (const s of scopes) {
            this.stateByScope[s].loading = true;
            this.stateByScope[s].errorText = "";
            this.stateByScope[s].noPermission = false;
        }
        this.syncHeaderAndTabs();
        this.syncBusyControls();
        this.renderList();

        await Promise.all(
            scopes.map(async scope => {
                try {
                    const res = await siToolsApi.getUniversalBlacklist({
                        scope,
                        groupId: scope === "group" ? this.currentGroupId : undefined,
                    });
                    if (seq !== this.loadSeq) {
                        return;
                    }
                    const st = this.stateByScope[scope];
                    if (res.ok) {
                        st.entries = res.entries;
                        st.loaded = true;
                        st.noPermission = false;
                        st.errorText = "";
                    }
                    else {
                        st.noPermission = Boolean(res.noPermission);
                        st.errorText = res.error || "拉取黑名单失败";
                    }
                }
                catch (err) {
                    if (seq !== this.loadSeq) {
                        return;
                    }
                    rendererLog.error(`getBlacklist(${scope}) threw: ${String(err)}`);
                    this.stateByScope[scope].errorText = "拉取黑名单失败，请稍后重试";
                }
                finally {
                    if (seq === this.loadSeq) {
                        this.stateByScope[scope].loading = false;
                    }
                }
            }),
        );

        if (seq !== this.loadSeq) {
            return;
        }

        // 无本群管理权限且用户未手动点本群标签时，自动切至通用黑名单
        if (
            !this.userTouchedTab
            && this.activeScope === "group"
            && !this.stateByScope.group.loaded
            && this.stateByScope.group.errorText
            && this.stateByScope.universal.loaded
        ) {
            this.activeScope = "universal";
        }

        this.syncHeaderAndTabs();
        this.syncBusyControls();
        this.renderPendingBanner();
        this.renderList();
        if (this.pickerOpen) {
            this.renderPicker();
        }
    }

    private renderPendingBanner(): void {
        const wrap = this.pendingWrap;
        if (!wrap) {
            return;
        }
        wrap.replaceChildren();
        const target = this.pendingAddTarget;
        if (!target || !target.uin) {
            wrap.hidden = true;
            return;
        }
        wrap.hidden = false;

        const inUniversal = this.stateByScope.universal.entries.some(e => e.uin === target.uin);
        const inGroup = this.stateByScope.group.entries.some(e => e.uin === target.uin);
        const canManageGroup = Boolean(this.currentGroupId && !this.stateByScope.group.noPermission);
        const banner = document.createElement("div");
        banner.className = "sitools-ubl-pending-banner";

        const labelName = target.displayName && target.displayName !== target.uin
            ? `${target.displayName} (${target.uin})`
            : target.uin;

        const text = document.createElement("span");
        text.textContent = inUniversal
            ? `${labelName} 已在通用黑名单中`
            : inGroup
                ? `${labelName} 已在本群黑名单中，可转为通用黑名单`
                : `将 ${labelName} 加入黑名单：`;

        const actions = document.createElement("div");
        actions.className = "sitools-ubl-pending-banner__actions";

        if (!inUniversal) {
            if (canManageGroup && !inGroup) {
                const addGroupBtn = document.createElement("button");
                addGroupBtn.type = "button";
                addGroupBtn.className = "sitools-ubl-btn sitools-ubl-btn--ghost sitools-ubl-btn--sm";
                addGroupBtn.textContent = this.mutating ? "处理中…" : "加入本群";
                addGroupBtn.disabled = this.mutating;
                addGroupBtn.addEventListener("click", () => {
                    const seq = this.sessionSeq;
                    void this.runAddUins([target.uin], "group").then(ok => {
                        if (ok && seq === this.sessionSeq) {
                            this.pendingAddTarget = null;
                            this.renderPendingBanner();
                            this.syncHeaderAndTabs();
                        }
                    });
                });
                actions.append(addGroupBtn);
            }

            const addUnivBtn = document.createElement("button");
            addUnivBtn.type = "button";
            addUnivBtn.className = "sitools-ubl-btn sitools-ubl-btn--primary sitools-ubl-btn--sm";
            addUnivBtn.textContent = this.mutating
                ? "处理中…"
                : inGroup
                    ? "转为通用"
                    : "加入通用";
            addUnivBtn.disabled = this.mutating;
            addUnivBtn.addEventListener("click", () => {
                const seq = this.sessionSeq;
                const promise = inGroup && this.currentGroupId
                    ? this.runPromoteUins([target.uin])
                    : this.runAddUins([target.uin], "universal");
                void promise.then(ok => {
                    if (ok && seq === this.sessionSeq) {
                        this.pendingAddTarget = null;
                        this.renderPendingBanner();
                        this.syncHeaderAndTabs();
                    }
                });
            });
            actions.append(addUnivBtn);
        }

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "sitools-ubl-btn sitools-ubl-btn--secondary sitools-ubl-btn--sm";
        cancelBtn.textContent = inUniversal ? "知道了" : "取消";
        cancelBtn.addEventListener("click", () => {
            this.pendingAddTarget = null;
            this.renderPendingBanner();
            this.syncHeaderAndTabs();
        });
        actions.append(cancelBtn);

        banner.append(text, actions);
        wrap.append(banner);
    }

    private async handleAddFromInput(): Promise<void> {
        if (!this.addInput || this.mutating) {
            return;
        }
        const uins = parseInputUins(this.addInput.value);
        if (uins.length === 0) {
            ui.toast("请输入有效的 QQ 号（至少 5 位数字）", "info");
            this.addInput.focus();
            return;
        }
        const ok = await this.runAddUins(uins, this.activeScope);
        if (ok && this.addInput) {
            this.addInput.value = "";
        }
    }

    private async runAddUins(
        uins: string[],
        scope: GroupBlacklistScope,
    ): Promise<boolean> {
        if (this.mutating || uins.length === 0) {
            return false;
        }
        const seq = this.sessionSeq;
        this.mutating = true;
        this.syncBusyControls();
        this.renderPendingBanner();
        try {
            const res = await siToolsApi.addUniversalBlacklist({
                uins,
                scope,
                groupId: scope === "group" ? this.currentGroupId : undefined,
            });
            if (res.ok || res.succeededUins.length > 0) {
                ui.toast(
                    res.message || "已加入黑名单",
                    res.failedUins.length > 0 ? "info" : "success",
                );
                if (seq === this.sessionSeq && this.dialog?.open) {
                    await this.loadAllScopes();
                }
                return true;
            }
            ui.toast(res.error || "加入黑名单失败", "error");
            return false;
        }
        catch (err) {
            rendererLog.error(`addBlacklist(${scope}) threw: ${String(err)}`);
            ui.toast("加入黑名单失败", "error");
            return false;
        }
        finally {
            if (seq === this.sessionSeq) {
                this.mutating = false;
                this.syncBusyControls();
                this.renderPendingBanner();
                if (this.pickerOpen) {
                    this.renderPicker();
                }
            }
        }
    }

    private async runRemoveUins(
        uins: string[],
        scope: GroupBlacklistScope,
    ): Promise<boolean> {
        if (this.mutating || uins.length === 0) {
            return false;
        }
        const seq = this.sessionSeq;
        this.mutating = true;
        this.clearConfirmRemove();
        this.confirmBatchRemove = false;
        this.syncBusyControls();
        this.renderList();
        try {
            const res = await siToolsApi.removeUniversalBlacklist({
                uins,
                scope,
                groupId: scope === "group" ? this.currentGroupId : undefined,
            });
            if (res.ok || res.succeededUins.length > 0) {
                if (seq === this.sessionSeq) {
                    for (const u of res.succeededUins) {
                        this.selectedUins.delete(u);
                    }
                }
                ui.toast(
                    res.message || "已移出黑名单",
                    res.failedUins.length > 0 ? "info" : "success",
                );
                if (seq === this.sessionSeq && this.dialog?.open) {
                    await this.loadAllScopes();
                }
                return true;
            }
            ui.toast(res.error || "移出黑名单失败", "error");
            return false;
        }
        catch (err) {
            rendererLog.error(`removeBlacklist(${scope}) threw: ${String(err)}`);
            ui.toast("移出黑名单失败", "error");
            return false;
        }
        finally {
            if (seq === this.sessionSeq) {
                this.mutating = false;
                this.syncBusyControls();
                this.renderList();
            }
        }
    }

    private async runPromoteUins(uins: string[]): Promise<boolean> {
        if (this.mutating || !this.currentGroupId || uins.length === 0) {
            return false;
        }
        const seq = this.sessionSeq;
        this.mutating = true;
        this.clearConfirmRemove();
        this.confirmBatchRemove = false;
        this.syncBusyControls();
        this.renderList();
        try {
            const res = await siToolsApi.promoteGroupBlacklistToUniversal({
                groupId: this.currentGroupId,
                uins,
            });
            if (res.ok || res.succeededUins.length > 0) {
                if (seq === this.sessionSeq) {
                    for (const u of res.succeededUins) {
                        this.selectedUins.delete(u);
                    }
                }
                ui.toast(
                    res.message || "已转为通用黑名单",
                    res.failedUins.length > 0 ? "info" : "success",
                );
                if (seq === this.sessionSeq && this.dialog?.open) {
                    await this.loadAllScopes();
                }
                return true;
            }
            ui.toast(res.error || "转为通用黑名单失败", "error");
            return false;
        }
        catch (err) {
            rendererLog.error(`promoteGroupBlacklistToUniversal threw: ${String(err)}`);
            ui.toast("转为通用黑名单失败", "error");
            return false;
        }
        finally {
            if (seq === this.sessionSeq) {
                this.mutating = false;
                this.syncBusyControls();
                this.renderList();
            }
        }
    }

    private async toggleGroupPicker(): Promise<void> {
        if (!this.currentGroupId || !this.pickerWrap || !this.pickToggleBtn) {
            return;
        }
        this.pickerOpen = !this.pickerOpen;
        this.pickerWrap.hidden = !this.pickerOpen;
        this.pickToggleBtn.textContent = this.pickerOpen ? "收起群成员" : "从当前群选";

        if (!this.pickerOpen) {
            this.pickerLoadSeq += 1;
            this.pickerLoading = false;
            releaseImages(this.pickerWrap);
            this.pickerWrap.replaceChildren();
            return;
        }

        if (this.pickerMembers.length > 0) {
            this.renderPicker();
            return;
        }

        const targetGroupId = this.currentGroupId;
        const seq = ++this.pickerLoadSeq;
        this.pickerLoading = true;
        this.renderPicker();
        try {
            const res = await siToolsApi.getGroupMemberOptions({
                groupId: targetGroupId,
            });
            if (seq !== this.pickerLoadSeq || targetGroupId !== this.currentGroupId) {
                return;
            }
            if (res.ok) {
                this.pickerGroupName = res.groupName;
                this.pickerMembers = res.members;
            }
            else {
                ui.toast(res.error || "拉取当前群成员失败", "error");
            }
        }
        catch (err) {
            if (seq !== this.pickerLoadSeq) {
                return;
            }
            rendererLog.debug(`getGroupMemberOptions failed: ${String(err)}`);
            ui.toast("拉取当前群成员失败", "error");
        }
        finally {
            if (seq === this.pickerLoadSeq) {
                this.pickerLoading = false;
                if (this.pickerOpen) {
                    this.renderPicker();
                }
            }
        }
    }

    private renderPicker(): void {
        const wrap = this.pickerWrap;
        if (!wrap || !this.pickerOpen) {
            return;
        }
        releaseImages(wrap);
        wrap.replaceChildren();

        const filterInput = document.createElement("input");
        filterInput.type = "search";
        filterInput.className = "sitools-ubl-add-input";
        filterInput.placeholder = this.pickerGroupName
            ? `筛选「${this.pickerGroupName}」群成员…`
            : "筛选当前群成员（昵称 / QQ号）…";
        filterInput.value = this.pickerQuery;

        const list = document.createElement("div");
        list.className = "sitools-ubl-picker__list";

        const renderRows = (): void => {
            releaseImages(list);
            list.replaceChildren();

            if (this.pickerLoading) {
                const st = document.createElement("div");
                st.className = "sitools-ubl-state";
                st.style.padding = "14px";
                st.textContent = "正在加载当前群成员…";
                list.append(st);
                return;
            }

            const q = this.pickerQuery.trim().toLowerCase();
            const universalSet = new Set(this.stateByScope.universal.entries.map(e => e.uin));
            const groupSet = new Set(this.stateByScope.group.entries.map(e => e.uin));
            const matched = this.pickerMembers
                .filter(m => !q || m.displayName.toLowerCase().includes(q) || m.uin.includes(q))
                .slice(0, 60);

            if (matched.length === 0) {
                const st = document.createElement("div");
                st.className = "sitools-ubl-state";
                st.style.padding = "14px";
                st.textContent = "没有匹配的群成员";
                list.append(st);
                return;
            }

            for (const m of matched) {
                const row = document.createElement("div");
                row.className = "sitools-ubl-row";

                const avatar = document.createElement("img");
                avatar.className = "sitools-ubl-avatar sitools-ubl-avatar--sm";
                avatar.src = buildQqAvatarUrl(m.uin);
                avatar.alt = m.displayName;
                avatar.loading = "lazy";

                const meta = document.createElement("div");
                meta.className = "sitools-ubl-meta";
                const name = document.createElement("span");
                name.className = "sitools-ubl-name";
                name.textContent = m.displayName;
                const sub = document.createElement("span");
                sub.className = "sitools-ubl-sub";
                sub.textContent = m.uin;
                meta.append(name, sub);

                row.append(avatar, meta);

                const alreadyInActive = this.activeScope === "universal"
                    ? universalSet.has(m.uin)
                    : groupSet.has(m.uin) || universalSet.has(m.uin);

                if (alreadyInActive) {
                    const badge = document.createElement("span");
                    badge.className = "sitools-ubl-badge";
                    badge.textContent = universalSet.has(m.uin) ? "已在通用" : "已在本群";
                    row.append(badge);
                }
                else {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "sitools-ubl-btn sitools-ubl-btn--ghost sitools-ubl-btn--sm";
                    btn.textContent = this.activeScope === "group" ? "加入本群" : "加入通用";
                    btn.disabled = this.mutating;
                    btn.addEventListener("click", () => {
                        void this.runAddUins([m.uin], this.activeScope);
                    });
                    row.append(btn);
                }
                list.append(row);
            }
        };

        filterInput.addEventListener("input", () => {
            this.pickerQuery = filterInput.value;
            renderRows();
        });

        wrap.append(filterInput, list);
        renderRows();
    }

    private renderList(): void {
        const body = this.bodyEl;
        if (!body) {
            return;
        }
        const scope = this.activeScope;
        const st = this.stateByScope[scope];
        const scopeLabel = scope === "group" ? "本群黑名单" : "通用黑名单";

        if (st.entries.length === 0 || st.noPermission) {
            this.manageMode = false;
            this.selectedUins.clear();
            this.confirmBatchRemove = false;
        }
        if (this.manageBtn) {
            this.manageBtn.textContent = this.manageMode ? "完成" : "管理";
            this.manageBtn.classList.toggle("is-active", this.manageMode);
            this.manageBtn.hidden = st.entries.length === 0 || st.noPermission;
        }

        const prevScroll = body.scrollTop;
        releaseImages(body);
        body.replaceChildren();

        if (st.loading && st.entries.length === 0) {
            const stateEl = document.createElement("div");
            stateEl.className = "sitools-ubl-state";
            stateEl.textContent = `正在拉取${scopeLabel}…`;
            body.append(stateEl);
            return;
        }

        if (st.noPermission && st.entries.length === 0) {
            const stateEl = document.createElement("div");
            stateEl.className = "sitools-ubl-state";

            const icon = document.createElement("span");
            icon.className = "sitools-ubl-state__icon";
            icon.innerHTML = ICON_LOCK;

            const title = document.createElement("div");
            title.style.fontWeight = "600";
            title.style.color = "var(--text_primary)";
            title.textContent = st.errorText || "仅群主或管理员可查看本群黑名单";

            const sub = document.createElement("div");
            sub.className = "sitools-ubl-state__sub";
            sub.textContent = scope === "group"
                ? "你在当前群聊为普通成员，无法拉取该群黑名单记录。"
                : "当前账号暂无权查看该黑名单列表。";

            stateEl.append(icon, title, sub);

            if (scope === "group") {
                const switchBtn = document.createElement("button");
                switchBtn.type = "button";
                switchBtn.className = "sitools-ubl-btn sitools-ubl-btn--ghost sitools-ubl-btn--sm";
                switchBtn.textContent = "查看通用黑名单";
                switchBtn.addEventListener("click", () => {
                    this.switchScope("universal");
                });
                stateEl.append(switchBtn);
            }

            body.append(stateEl);
            return;
        }

        if (st.errorText && st.entries.length === 0) {
            const stateEl = document.createElement("div");
            stateEl.className = "sitools-ubl-state sitools-ubl-state--error";
            const msg = document.createElement("div");
            msg.textContent = st.errorText;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-ubl-btn sitools-ubl-btn--secondary sitools-ubl-btn--sm";
            retry.textContent = "重新加载";
            retry.addEventListener("click", () => {
                void this.loadAllScopes();
            });
            stateEl.append(msg, retry);
            body.append(stateEl);
            return;
        }

        const q = this.searchQuery;
        const filtered = st.entries.filter(
            e => !q || e.nickname.toLowerCase().includes(q) || e.uin.includes(q),
        );

        const listHead = document.createElement("div");
        listHead.className = "sitools-ubl-list-head";
        const title = document.createElement("span");
        title.className = "sitools-ubl-list-title";
        title.textContent = q
            ? `搜索结果 (${filtered.length} / ${st.entries.length}人)`
            : `${scopeLabel}成员 (${st.entries.length}人)`;
        listHead.append(title);
        body.append(listHead);

        if (this.manageMode && filtered.length > 0) {
            const batchBar = document.createElement("div");
            batchBar.className = "sitools-ubl-batch-bar";

            const checkLabel = document.createElement("label");
            checkLabel.className = "sitools-ubl-check-label";
            const allChecked = filtered.every(e => this.selectedUins.has(e.uin));
            const allBox = document.createElement("input");
            allBox.type = "checkbox";
            allBox.checked = allChecked;
            allBox.addEventListener("change", () => {
                if (allBox.checked) {
                    for (const e of filtered) {
                        this.selectedUins.add(e.uin);
                    }
                }
                else {
                    for (const e of filtered) {
                        this.selectedUins.delete(e.uin);
                    }
                }
                this.confirmBatchRemove = false;
                this.renderList();
            });
            const allSpan = document.createElement("span");
            allSpan.textContent = allChecked ? "取消全选" : "全选";
            checkLabel.append(allBox, allSpan);

            const selectedCount = this.selectedUins.size;
            const batchActions = document.createElement("div");
            batchActions.className = "sitools-ubl-batch-actions";

            if (scope === "group") {
                const batchPromoteBtn = document.createElement("button");
                batchPromoteBtn.type = "button";
                batchPromoteBtn.className = "sitools-ubl-btn sitools-ubl-btn--ghost sitools-ubl-btn--sm";
                batchPromoteBtn.disabled = selectedCount === 0 || this.mutating;
                batchPromoteBtn.textContent = this.mutating
                    ? "处理中…"
                    : `转为通用 (${selectedCount})`;
                batchPromoteBtn.addEventListener("click", () => {
                    void this.runPromoteUins([...this.selectedUins]);
                });
                batchActions.append(batchPromoteBtn);
            }

            const batchDelBtn = document.createElement("button");
            batchDelBtn.type = "button";
            batchDelBtn.className = this.confirmBatchRemove
                ? "sitools-ubl-btn sitools-ubl-btn--danger-solid sitools-ubl-btn--sm"
                : "sitools-ubl-btn sitools-ubl-btn--danger sitools-ubl-btn--sm";
            batchDelBtn.disabled = selectedCount === 0 || this.mutating;
            batchDelBtn.textContent = this.mutating
                ? "移出中…"
                : this.confirmBatchRemove
                    ? `确认移出 (${selectedCount})`
                    : `移出所选 (${selectedCount})`;
            batchDelBtn.addEventListener("click", () => {
                if (!this.confirmBatchRemove) {
                    this.confirmBatchRemove = true;
                    this.renderList();
                    return;
                }
                void this.runRemoveUins([...this.selectedUins], scope);
            });
            batchActions.append(batchDelBtn);

            batchBar.append(checkLabel, batchActions);
            body.append(batchBar);
        }

        if (filtered.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-ubl-state";
            empty.textContent = q
                ? `未找到匹配的${scopeLabel}成员`
                : `当前${scopeLabel}为空`;
            body.append(empty);
            return;
        }

        const groups = new Map<string, UniversalBlacklistEntry[]>();
        for (const item of filtered) {
            const initial = resolveGroupInitial(item.nickname || item.uin);
            const bucket = groups.get(initial);
            if (bucket) {
                bucket.push(item);
            }
            else {
                groups.set(initial, [item]);
            }
        }

        const sortedKeys = [...groups.keys()].sort((a, b) => {
            if (a === "#") return 1;
            if (b === "#") return -1;
            return a.localeCompare(b);
        });

        for (const key of sortedKeys) {
            const items = groups.get(key)!;
            items.sort((a, b) => zhCollator.compare(a.nickname, b.nickname));

            const groupHead = document.createElement("div");
            groupHead.className = "sitools-ubl-group-label";
            groupHead.textContent = `${key} (${items.length}人)`;
            body.append(groupHead);

            for (const entry of items) {
                const row = document.createElement("div");
                row.className = "sitools-ubl-row";

                if (this.manageMode) {
                    const cb = document.createElement("input");
                    cb.type = "checkbox";
                    cb.checked = this.selectedUins.has(entry.uin);
                    cb.setAttribute("aria-label", `选择 ${entry.nickname}`);
                    cb.addEventListener("change", () => {
                        if (cb.checked) {
                            this.selectedUins.add(entry.uin);
                        }
                        else {
                            this.selectedUins.delete(entry.uin);
                        }
                        this.confirmBatchRemove = false;
                        this.renderList();
                    });
                    row.append(cb);
                }

                const avatar = document.createElement("img");
                avatar.className = "sitools-ubl-avatar";
                avatar.src = buildQqAvatarUrl(entry.uin);
                avatar.alt = entry.nickname;
                avatar.loading = "lazy";

                const meta = document.createElement("div");
                meta.className = "sitools-ubl-meta";
                const name = document.createElement("span");
                name.className = "sitools-ubl-name";
                name.textContent = entry.nickname;
                name.title = entry.nickname;

                const sub = document.createElement("span");
                sub.className = "sitools-ubl-sub";
                const dateStr = formatAddedDate(entry.addedAt);
                sub.textContent = dateStr
                    ? `QQ ${entry.uin} · ${dateStr} 加入`
                    : `QQ ${entry.uin}`;
                sub.title = "点击复制 QQ 号";
                sub.addEventListener("click", () => {
                    void copyText(entry.uin);
                });
                meta.append(name, sub);

                row.append(avatar, meta);

                if (!this.manageMode) {
                    const actionsWrap = document.createElement("div");
                    actionsWrap.className = "sitools-ubl-row-actions";

                    if (scope === "group") {
                        const promoteBtn = document.createElement("button");
                        promoteBtn.type = "button";
                        promoteBtn.className = "sitools-ubl-btn sitools-ubl-btn--ghost sitools-ubl-btn--sm";
                        promoteBtn.disabled = this.mutating;
                        promoteBtn.textContent = "转为通用";
                        promoteBtn.title = "转为通用黑名单并从本群黑名单移出";
                        promoteBtn.addEventListener("click", () => {
                            void this.runPromoteUins([entry.uin]);
                        });
                        actionsWrap.append(promoteBtn);
                    }

                    const isConfirming = this.confirmRemoveUin === entry.uin;
                    const removeBtn = document.createElement("button");
                    removeBtn.type = "button";
                    removeBtn.className = isConfirming
                        ? "sitools-ubl-btn sitools-ubl-btn--danger-solid sitools-ubl-btn--sm"
                        : "sitools-ubl-btn sitools-ubl-btn--danger sitools-ubl-btn--sm";
                    removeBtn.disabled = this.mutating;
                    removeBtn.textContent = isConfirming ? "确认移出" : "移出";
                    removeBtn.addEventListener("click", () => {
                        if (this.confirmRemoveUin !== entry.uin) {
                            this.clearConfirmRemove();
                            this.confirmRemoveUin = entry.uin;
                            this.confirmRemoveTimer = setTimeout(() => {
                                this.confirmRemoveUin = "";
                                this.confirmRemoveTimer = null;
                                this.renderList();
                            }, 3_500);
                            this.renderList();
                            return;
                        }
                        void this.runRemoveUins([entry.uin], scope);
                    });
                    actionsWrap.append(removeBtn);

                    row.append(actionsWrap);
                }

                body.append(row);
            }
        }
        body.scrollTop = prevScroll;
    }
}
