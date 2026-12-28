import type { CloverStyleHandle } from "clover:renderer";
import type {
    GroupDataCenterDailyPoint,
    GroupDataCenterGroupItem,
    GroupDataCenterMemberPeriod,
    GroupDataCenterMessagePeriod,
    GroupDataCenterMetric,
    GroupDataCenterPeriodId,
    GroupDataCenterRatioItem,
    GroupDataCenterStats,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-group-data-center-styles";
const DIALOG_TITLE_ID = "sitools-gdc-dialog-title";

const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><polyline points="16.5 3.8 16.5 7.4 12.9 7.4"/></svg>`;
const ICON_INFO = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 7.2V11"/><circle cx="8" cy="5.1" r="0.6" fill="currentColor" stroke="none"/></svg>`;
const ICON_CHART = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 16.5H16.5"/><path d="M5 13L8.2 9.4L11.4 11.4L15.4 6.2"/><circle cx="15.4" cy="6.2" r="1.2" fill="currentColor" stroke="none"/></svg>`;

type MemberMetricKey = "totalMember" | "newMember" | "leaveMember" | "activityRate";
type MessageMetricKey = "speakerCount" | "messageCount";

const GROUP_DATA_CENTER_CSS = `
dialog.sitools-gdc-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    width: min(780px, calc(100vw - 40px));
    max-width: min(780px, calc(100vw - 40px));
    height: min(860px, calc(100vh - 44px));
    max-height: calc(100vh - 44px);
    overflow: hidden;
}

dialog.sitools-gdc-dialog[open] {
    display: flex;
}

dialog.sitools-gdc-dialog:modal {
    overscroll-behavior: contain;
}

dialog.sitools-gdc-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.42));
    overflow: hidden;
    overscroll-behavior: contain;
}

.sitools-gdc-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    border-radius: 12px;
    background: var(--bg_bottom_standard, var(--bg_grey_standard, #f2f2f2));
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

body[q-theme="dark"] .sitools-gdc-shell,
body.q-theme-tokens-dark .sitools-gdc-shell {
    background: var(--bg_bottom_standard, #1b1b1b);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.1);
    box-shadow: 0 24px 58px rgba(0, 0, 0, 0.56);
}

.sitools-gdc-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 13px 14px 12px 18px;
    background: var(--bg_top_light, #ffffff);
    border-bottom: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.06));
    flex-shrink: 0;
    user-select: none;
}

body[q-theme="dark"] .sitools-gdc-topbar,
body.q-theme-tokens-dark .sitools-gdc-topbar {
    background: var(--bg_top_light, #242424);
    border-bottom-color: rgba(255, 255, 255, 0.08);
}

.sitools-gdc-topbar__left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.sitools-gdc-topbar__logo {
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

body[q-theme="dark"] .sitools-gdc-topbar__logo,
body.q-theme-tokens-dark .sitools-gdc-topbar__logo {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
    color: var(--brand_standard, #5eb5ff);
}

.sitools-gdc-topbar__title {
    margin: 0;
    font-size: 15.5px;
    font-weight: 600;
    line-height: 22px;
    color: var(--text_primary, #1c1a28);
}

body[q-theme="dark"] .sitools-gdc-topbar__title,
body.q-theme-tokens-dark .sitools-gdc-topbar__title {
    color: rgba(255, 255, 255, 0.94);
}

.sitools-gdc-topbar__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-gdc-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-gdc-icon-btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_primary, #111827);
}

.sitools-gdc-icon-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

body[q-theme="dark"] .sitools-gdc-icon-btn,
body.q-theme-tokens-dark .sitools-gdc-icon-btn {
    color: rgba(255, 255, 255, 0.72);
}

body[q-theme="dark"] .sitools-gdc-icon-btn:hover:not(:disabled),
body.q-theme-tokens-dark .sitools-gdc-icon-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.09);
    color: #ffffff;
}

.sitools-gdc-subbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 18px;
    background: var(--bg_bottom_standard, var(--bg_grey_standard, #f2f2f2));
    border-bottom: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.05));
    flex-shrink: 0;
    flex-wrap: wrap;
}

body[q-theme="dark"] .sitools-gdc-subbar,
body.q-theme-tokens-dark .sitools-gdc-subbar {
    background: var(--bg_bottom_standard, #1b1b1b);
    border-bottom-color: rgba(255, 255, 255, 0.06);
}

.sitools-gdc-scope-wrap {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 240px;
}

.sitools-gdc-select {
    max-width: 340px;
    min-width: 140px;
    padding: 5px 10px;
    border-radius: 7px;
    border: 1px solid var(--divider_dark, rgba(0, 0, 0, 0.1));
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1c1a28);
    font-size: 13px;
    font-weight: 600;
    line-height: 20px;
    font-family: inherit;
    cursor: pointer;
    outline: none;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}

.sitools-gdc-select:hover,
.sitools-gdc-select:focus-visible {
    border-color: var(--brand_standard, #0099ff);
}

.sitools-gdc-select--period {
    min-width: 82px;
    padding: 3px 8px;
    font-size: 12px;
    font-weight: 500;
}

@supports (appearance: base-select) {
    .sitools-gdc-select,
    .sitools-gdc-select::picker(select) {
        appearance: base-select;
    }

    .sitools-gdc-select::picker(select) {
        margin-top: 4px;
        padding: 4px;
        border-radius: 9px;
        border: var(--border_primary, 1px solid rgba(0, 0, 0, 0.08));
        background: var(--bg_top_light, #ffffff);
        color: var(--text_primary, #1c1a28);
        box-shadow: var(--shadow_bg_middle_secondary, 0 8px 20px rgba(0, 0, 0, 0.14));
    }

    .sitools-gdc-select option {
        padding: 6px 10px;
        border-radius: 6px;
        font-weight: 500;
        cursor: pointer;
    }

    .sitools-gdc-select option:hover {
        background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    }

    body[q-theme="dark"] .sitools-gdc-select::picker(select),
    body.q-theme-tokens-dark .sitools-gdc-select::picker(select) {
        background: #2b2b2b;
        color: #eef2f7;
        border-color: rgba(255, 255, 255, 0.14);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
    }
}

body[q-theme="dark"] .sitools-gdc-select,
body.q-theme-tokens-dark .sitools-gdc-select {
    background: #2b2b2b;
    color: rgba(255, 255, 255, 0.94);
    border-color: rgba(255, 255, 255, 0.12);
}

.sitools-gdc-date-tag {
    font-size: 12.5px;
    color: var(--text_secondary, #7c8594);
    white-space: nowrap;
}

body[q-theme="dark"] .sitools-gdc-date-tag,
body.q-theme-tokens-dark .sitools-gdc-date-tag {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-gdc-body {
    --sitools-scrollbar-thumb: rgba(100, 116, 139, 0.45);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

@supports not (scrollbar-color: auto) {
    .sitools-gdc-body {
        scrollbar-width: auto;
    }

    .sitools-gdc-body::-webkit-scrollbar {
        width: 8px;
        height: 8px;
    }

    .sitools-gdc-body::-webkit-scrollbar-thumb {
        background: var(--sitools-scrollbar-thumb);
        border-radius: 999px;
    }

    .sitools-gdc-body::-webkit-scrollbar-track {
        background: var(--sitools-scrollbar-track);
    }
}

.sitools-gdc-card {
    background: var(--bg_top_light, #ffffff);
    border-radius: 10px;
    padding: 15px 17px 17px;
    border: 1px solid var(--divider_standard, rgba(0, 0, 0, 0.05));
    display: flex;
    flex-direction: column;
    gap: 13px;
}

body[q-theme="dark"] .sitools-gdc-card,
body.q-theme-tokens-dark .sitools-gdc-card {
    background: var(--bg_top_light, #242424);
    border-color: rgba(255, 255, 255, 0.07);
}

.sitools-gdc-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.sitools-gdc-card__title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.sitools-gdc-card__title {
    margin: 0;
    font-size: 15.5px;
    font-weight: 700;
    color: var(--text_primary, #111827);
}

body[q-theme="dark"] .sitools-gdc-card__title,
body.q-theme-tokens-dark .sitools-gdc-card__title {
    color: rgba(255, 255, 255, 0.94);
}

.sitools-gdc-info-icon {
    display: inline-flex;
    align-items: center;
    color: var(--text_secondary, #9aa3b2);
    cursor: help;
}

.sitools-gdc-kpi-grid {
    display: grid;
    gap: 10px;
}

.sitools-gdc-kpi-grid--4 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.sitools-gdc-kpi-grid--2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 620px) {
    .sitools-gdc-kpi-grid--4 {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

.sitools-gdc-kpi {
    text-align: left;
    padding: 11px 13px;
    border-radius: 9px;
    border: 1.5px solid transparent;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.035));
    color: inherit;
    font-family: inherit;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}

.sitools-gdc-kpi:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 7%, var(--bg_top_light, #ffffff));
}

.sitools-gdc-kpi.is-active {
    border-color: var(--brand_standard, #0099ff);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 10%, var(--bg_top_light, #ffffff));
}

body[q-theme="dark"] .sitools-gdc-kpi,
body.q-theme-tokens-dark .sitools-gdc-kpi {
    background: rgba(255, 255, 255, 0.045);
}

body[q-theme="dark"] .sitools-gdc-kpi:hover,
body.q-theme-tokens-dark .sitools-gdc-kpi:hover {
    background: rgba(255, 255, 255, 0.08);
}

body[q-theme="dark"] .sitools-gdc-kpi.is-active,
body.q-theme-tokens-dark .sitools-gdc-kpi.is-active {
    border-color: var(--brand_standard, #33a3ff);
    background: color-mix(in srgb, var(--brand_standard, #33a3ff) 16%, transparent);
}

.sitools-gdc-kpi__label {
    font-size: 12.5px;
    color: var(--text_secondary, #667085);
}

body[q-theme="dark"] .sitools-gdc-kpi__label,
body.q-theme-tokens-dark .sitools-gdc-kpi__label {
    color: rgba(255, 255, 255, 0.62);
}

.sitools-gdc-kpi__value {
    font-size: 22px;
    font-weight: 700;
    line-height: 1.25;
    font-variant-numeric: tabular-nums;
    color: var(--text_primary, #0f172a);
}

body[q-theme="dark"] .sitools-gdc-kpi__value,
body.q-theme-tokens-dark .sitools-gdc-kpi__value {
    color: #f8fafc;
}

.sitools-gdc-kpi__delta {
    font-size: 12px;
    color: var(--text_secondary, #8c95a6);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-variant-numeric: tabular-nums;
}

.sitools-gdc-delta-num--up {
    color: var(--text_brand, var(--brand_standard, #1684ff));
    font-weight: 600;
}

.sitools-gdc-delta-num--down {
    color: var(--feedback_error, #e5534b);
    font-weight: 600;
}

.sitools-gdc-delta-num--flat {
    color: var(--text_secondary, #8c95a6);
}

body[q-theme="dark"] .sitools-gdc-delta-num--up,
body.q-theme-tokens-dark .sitools-gdc-delta-num--up {
    color: var(--brand_standard, #54adff);
}

body[q-theme="dark"] .sitools-gdc-delta-num--down,
body.q-theme-tokens-dark .sitools-gdc-delta-num--down {
    color: #f87171;
}

.sitools-gdc-chart-wrap {
    position: relative;
    width: 100%;
    padding-top: 4px;
    user-select: none;
}

.sitools-gdc-chart-svg {
    display: block;
    width: 100%;
    height: 196px;
    overflow: visible;
}

.sitools-gdc-chart-grid {
    stroke: rgba(0, 0, 0, 0.08);
    stroke-dasharray: 3 3;
    stroke-width: 1;
}

body[q-theme="dark"] .sitools-gdc-chart-grid,
body.q-theme-tokens-dark .sitools-gdc-chart-grid {
    stroke: rgba(255, 255, 255, 0.1);
}

.sitools-gdc-chart-axis-text {
    fill: #8d96a5;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
}

body[q-theme="dark"] .sitools-gdc-chart-axis-text,
body.q-theme-tokens-dark .sitools-gdc-chart-axis-text {
    fill: rgba(255, 255, 255, 0.52);
}

.sitools-gdc-chart-line {
    fill: none;
    stroke: var(--brand_standard, #2488ff);
    stroke-width: 2.25;
    stroke-linecap: round;
    stroke-linejoin: round;
}

.sitools-gdc-chart-hover-line {
    stroke: color-mix(in srgb, var(--brand_standard, #2488ff) 48%, transparent);
    stroke-width: 1;
    stroke-dasharray: 3 3;
}

.sitools-gdc-chart-hover-dot {
    fill: var(--bg_top_light, #ffffff);
    stroke: var(--brand_standard, #2488ff);
    stroke-width: 2.5;
}

.sitools-gdc-chart-tooltip {
    position: absolute;
    top: 4px;
    pointer-events: none;
    padding: 6px 10px;
    border-radius: 8px;
    background: rgba(17, 24, 39, 0.9);
    color: #ffffff;
    font-size: 12px;
    line-height: 1.45;
    white-space: nowrap;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
    transform: translateX(-50%);
    z-index: 4;
}

.sitools-gdc-chart-tooltip[hidden] {
    display: none;
}

.sitools-gdc-divider {
    height: 1px;
    background: rgba(0, 0, 0, 0.06);
    margin: 2px 0;
}

body[q-theme="dark"] .sitools-gdc-divider,
body.q-theme-tokens-dark .sitools-gdc-divider {
    background: rgba(255, 255, 255, 0.08);
}

.sitools-gdc-subsec-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
}

.sitools-gdc-subsec-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--text_primary, #111827);
}

body[q-theme="dark"] .sitools-gdc-subsec-title,
body.q-theme-tokens-dark .sitools-gdc-subsec-title {
    color: rgba(255, 255, 255, 0.92);
}

.sitools-gdc-subsec-note {
    font-size: 12px;
    color: var(--text_secondary, #8d96a5);
}

.sitools-gdc-stacked-bar {
    display: flex;
    width: 100%;
    height: 10px;
    border-radius: 999px;
    overflow: hidden;
    background: rgba(0, 0, 0, 0.06);
}

body[q-theme="dark"] .sitools-gdc-stacked-bar,
body.q-theme-tokens-dark .sitools-gdc-stacked-bar {
    background: rgba(255, 255, 255, 0.08);
}

.sitools-gdc-stacked-seg {
    height: 100%;
    transition: width 0.25s ease;
}

.sitools-gdc-level-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
}

.sitools-gdc-level-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 13px;
}

.sitools-gdc-level-left {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.sitools-gdc-dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    flex-shrink: 0;
}

.sitools-gdc-level-label {
    font-weight: 500;
    color: var(--text_primary, #111827);
}

body[q-theme="dark"] .sitools-gdc-level-label,
body.q-theme-tokens-dark .sitools-gdc-level-label {
    color: rgba(255, 255, 255, 0.9);
}

.sitools-gdc-level-desc {
    font-size: 12px;
    color: var(--text_secondary, #8d96a5);
}

.sitools-gdc-level-right {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}

.sitools-gdc-level-count {
    font-size: 12.5px;
    color: var(--text_secondary, #6b7280);
}

body[q-theme="dark"] .sitools-gdc-level-count,
body.q-theme-tokens-dark .sitools-gdc-level-count {
    color: rgba(255, 255, 255, 0.6);
}

.sitools-gdc-level-ratio {
    min-width: 52px;
    text-align: right;
    font-weight: 600;
}

.sitools-gdc-highlight-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
}

.sitools-gdc-highlight-tile {
    padding: 11px 13px;
    border-radius: 9px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.035));
    display: flex;
    flex-direction: column;
    gap: 3px;
}

body[q-theme="dark"] .sitools-gdc-highlight-tile,
body.q-theme-tokens-dark .sitools-gdc-highlight-tile {
    background: rgba(255, 255, 255, 0.045);
}

.sitools-gdc-highlight-tile__label {
    font-size: 12.5px;
    color: var(--text_secondary, #667085);
}

body[q-theme="dark"] .sitools-gdc-highlight-tile__label,
body.q-theme-tokens-dark .sitools-gdc-highlight-tile__label {
    color: rgba(255, 255, 255, 0.62);
}

.sitools-gdc-highlight-tile__val {
    font-size: 21px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.sitools-gdc-gender-legend {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 12.5px;
    color: var(--text_secondary, #667085);
    font-variant-numeric: tabular-nums;
}

body[q-theme="dark"] .sitools-gdc-gender-legend,
body.q-theme-tokens-dark .sitools-gdc-gender-legend {
    color: rgba(255, 255, 255, 0.68);
}

.sitools-gdc-gender-legend__item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.sitools-gdc-dist-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 18px;
}

.sitools-gdc-dist-col {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.sitools-gdc-bar-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.sitools-gdc-bar-item {
    display: flex;
    flex-direction: column;
    gap: 5px;
}

.sitools-gdc-bar-item__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 13px;
}

.sitools-gdc-bar-item__name {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-gdc-bar-item__meta {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
    font-size: 12.5px;
}

.sitools-gdc-bar-item__count {
    color: var(--text_secondary, #7c8594);
}

body[q-theme="dark"] .sitools-gdc-bar-item__count,
body.q-theme-tokens-dark .sitools-gdc-bar-item__count {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-gdc-bar-item__sep {
    width: 1px;
    height: 11px;
    background: rgba(0, 0, 0, 0.12);
}

body[q-theme="dark"] .sitools-gdc-bar-item__sep,
body.q-theme-tokens-dark .sitools-gdc-bar-item__sep {
    background: rgba(255, 255, 255, 0.15);
}

.sitools-gdc-bar-item__ratio {
    min-width: 48px;
    text-align: right;
    font-weight: 600;
}

.sitools-gdc-bar-track {
    width: 100%;
    height: 7px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.055);
    overflow: hidden;
}

body[q-theme="dark"] .sitools-gdc-bar-track,
body.q-theme-tokens-dark .sitools-gdc-bar-track {
    background: rgba(255, 255, 255, 0.08);
}

.sitools-gdc-bar-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--brand_standard, #2488ff);
}

.sitools-gdc-bar-fill--source {
    background: color-mix(in srgb, var(--brand_standard, #2488ff) 72%, var(--feedback_success, #15d173));
}

.sitools-gdc-state {
    padding: 46px 20px;
    text-align: center;
    font-size: 13.5px;
    color: var(--text_secondary, #6b7280);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
}

.sitools-gdc-state--error {
    color: var(--feedback_error, #e5483b);
}

.sitools-gdc-retry-btn {
    border: none;
    border-radius: 8px;
    padding: 6px 14px;
    font-size: 12.5px;
    font-weight: 500;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    cursor: pointer;
}
`;

function formatInteger(n: number): string {
    if (!Number.isFinite(n)) return "0";
    return Math.round(n).toLocaleString("zh-CN");
}

function formatCompactCount(n: number): string {
    if (!Number.isFinite(n)) return "0";
    if (Math.abs(n) >= 10000) {
        const w = (n / 10000).toFixed(1).replace(/\.0$/, "");
        return `${w}万`;
    }
    return String(Math.round(n));
}

function formatPercentVal(n: number): string {
    if (!Number.isFinite(n)) return "0%";
    return `${Number(n.toFixed(2))}%`;
}

function periodDayCount(period: GroupDataCenterPeriodId): number {
    if (period === 1) return 7;
    if (period === 2) return 14;
    return 30;
}

function sliceByPeriod(
    points: GroupDataCenterDailyPoint[],
    period: GroupDataCenterPeriodId,
): GroupDataCenterDailyPoint[] {
    const count = periodDayCount(period);
    if (points.length <= count) {
        return points;
    }
    return points.slice(points.length - count);
}

function computeNiceTicks(
    values: number[],
    isPercent: boolean,
): { min: number; max: number; ticks: number[] } {
    const valid = values.filter(v => Number.isFinite(v));
    if (valid.length === 0) {
        return { min: 0, max: 4, ticks: [0, 1, 2, 3, 4] };
    }
    let minVal = Math.min(...valid);
    let maxVal = Math.max(...valid);

    if (minVal === maxVal) {
        if (minVal === 0) {
            return { min: 0, max: 4, ticks: [0, 1, 2, 3, 4] };
        }
        if (isPercent) {
            const lo = Math.max(0, Math.floor(minVal - 2));
            const hi = Math.min(100, Math.ceil(maxVal + 2));
            const step = Math.max(0.5, (hi - lo) / 4);
            return {
                min: lo,
                max: hi,
                ticks: [0, 1, 2, 3, 4].map(i => Number((lo + step * i).toFixed(2))),
            };
        }
        const pad = Math.max(2, Math.ceil(Math.abs(minVal) * 0.05));
        const lo = Math.max(0, Math.floor(minVal - pad));
        const hi = Math.ceil(maxVal + pad);
        const step = Math.max(1, Math.ceil((hi - lo) / 4));
        const top = lo + step * 4;
        return {
            min: lo,
            max: top,
            ticks: [0, 1, 2, 3, 4].map(i => lo + step * i),
        };
    }

    const span = maxVal - minVal;
    const tightenBaseline = !isPercent && minVal > 0 && span / maxVal < 0.25;
    const rawMin = tightenBaseline ? Math.max(0, minVal - span * 0.2) : 0;
    const rawMax = maxVal + span * 0.12;
    const roughSpan = Math.max(rawMax - rawMin, isPercent ? 0.4 : 4);
    const roughStep = roughSpan / 4;

    const mag = 10 ** Math.floor(Math.log10(roughStep));
    const norm = roughStep / mag;
    let niceNorm = 1;
    if (norm <= 1) niceNorm = 1;
    else if (norm <= 2) niceNorm = 2;
    else if (norm <= 2.5) niceNorm = 2.5;
    else if (norm <= 5) niceNorm = 5;
    else niceNorm = 10;

    let step = niceNorm * mag;
    if (!isPercent && step < 1) {
        step = 1;
    }

    const axisMin = tightenBaseline
        ? Math.max(0, Math.floor(rawMin / step) * step)
        : 0;
    const stepsNeeded = Math.max(4, Math.ceil((rawMax - axisMin) / step));
    const axisMax = axisMin + step * stepsNeeded;

    const ticks: number[] = [];
    for (let i = 0; i <= stepsNeeded; i += 1) {
        ticks.push(Number((axisMin + step * i).toFixed(2)));
    }
    return { min: axisMin, max: axisMax, ticks };
}

function buildSmoothPath(
    coords: { x: number; y: number }[],
    minY: number,
    maxY: number,
): string {
    const n = coords.length;
    if (n === 0) {
        return "";
    }
    if (n === 1) {
        return `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
    }
    if (n === 2) {
        return `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)} L ${coords[1]!.x.toFixed(1)} ${coords[1]!.y.toFixed(1)}`;
    }

    // Fritsch-Carlson 单调三次样条：平滑过渡且在平台/尖峰处零过冲
    const dx: number[] = [];
    const dy: number[] = [];
    const slopes: number[] = [];
    for (let i = 0; i < n - 1; i += 1) {
        const xDiff = coords[i + 1]!.x - coords[i]!.x;
        const yDiff = coords[i + 1]!.y - coords[i]!.y;
        dx.push(xDiff);
        dy.push(yDiff);
        slopes.push(xDiff !== 0 ? yDiff / xDiff : 0);
    }

    const tangents: number[] = new Array<number>(n).fill(0);
    tangents[0] = slopes[0]!;
    tangents[n - 1] = slopes[n - 2]!;
    for (let i = 1; i < n - 1; i += 1) {
        const s0 = slopes[i - 1]!;
        const s1 = slopes[i]!;
        if (s0 * s1 <= 0) {
            tangents[i] = 0;
        }
        else {
            const w1 = dx[i - 1]! + 2 * dx[i]!;
            const w2 = 2 * dx[i - 1]! + dx[i]!;
            tangents[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
        }
    }

    const clampY = (y: number): number => Math.max(minY, Math.min(maxY, y));
    let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i += 1) {
        const p1 = coords[i]!;
        const p2 = coords[i + 1]!;
        const segX = dx[i]! / 3;
        const cp1x = p1.x + segX;
        const cp1y = clampY(p1.y + tangents[i]! * segX);
        const cp2x = p2.x - segX;
        const cp2y = clampY(p2.y - tangents[i + 1]! * segX);
        d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
}

function formatAxisTick(value: number, isPercent: boolean): string {
    if (isPercent) {
        return `${Number(value.toFixed(1))}%`;
    }
    if (Math.abs(value) >= 10000) {
        return `${Number((value / 10000).toFixed(1))}万`;
    }
    return String(Math.round(value));
}

function createDeltaNode(metric: GroupDataCenterMetric): HTMLElement {
    const wrap = document.createElement("span");
    wrap.className = "sitools-gdc-kpi__delta";
    const lbl = document.createElement("span");
    lbl.textContent = "环比";
    const num = document.createElement("span");
    num.className = metric.changeRateNum > 0
        ? "sitools-gdc-delta-num--up"
        : metric.changeRateNum < 0
            ? "sitools-gdc-delta-num--down"
            : "sitools-gdc-delta-num--flat";
    num.textContent = metric.changeRate;
    wrap.append(lbl, num);
    return wrap;
}

function createTrendChart(
    points: GroupDataCenterDailyPoint[],
    options: {
        metricLabel: string;
        isPercent?: boolean;
        gradientId: string;
    },
): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "sitools-gdc-chart-wrap";

    if (points.length === 0) {
        const empty = document.createElement("div");
        empty.className = "sitools-gdc-state";
        empty.style.padding = "26px 12px";
        empty.textContent = "暂无趋势数据";
        wrap.append(empty);
        return wrap;
    }

    const isPercent = Boolean(options.isPercent);
    const viewW = 680;
    const viewH = 196;
    const padL = 50;
    const padR = 16;
    const padT = 14;
    const padB = 28;
    const plotW = viewW - padL - padR;
    const plotH = viewH - padT - padB;

    const { min, max, ticks } = computeNiceTicks(
        points.map(p => p.value),
        isPercent,
    );
    const valSpan = Math.max(0.0001, max - min);

    const coords = points.map((pt, idx) => {
        const ratioX = points.length === 1 ? 0.5 : idx / (points.length - 1);
        const ratioY = (pt.value - min) / valSpan;
        return {
            x: padL + ratioX * plotW,
            y: padT + (1 - ratioY) * plotH,
            point: pt,
        };
    });

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${viewW} ${viewH}`);
    svg.setAttribute("class", "sitools-gdc-chart-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${options.metricLabel}趋势图`);

    const defs = document.createElementNS(svgNS, "defs");
    const grad = document.createElementNS(svgNS, "linearGradient");
    grad.setAttribute("id", options.gradientId);
    grad.setAttribute("x1", "0");
    grad.setAttribute("y1", "0");
    grad.setAttribute("x2", "0");
    grad.setAttribute("y2", "1");
    const stop1 = document.createElementNS(svgNS, "stop");
    stop1.setAttribute("offset", "0%");
    stop1.style.stopColor = "var(--brand_standard, #2488ff)";
    stop1.style.stopOpacity = "0.18";
    const stop2 = document.createElementNS(svgNS, "stop");
    stop2.setAttribute("offset", "100%");
    stop2.style.stopColor = "var(--brand_standard, #2488ff)";
    stop2.style.stopOpacity = "0";
    grad.append(stop1, stop2);
    defs.append(grad);
    svg.append(defs);

    // Horizontal grid lines & Y-axis labels
    for (const tickVal of ticks) {
        const y = padT + (1 - (tickVal - min) / valSpan) * plotH;
        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", String(padL));
        line.setAttribute("x2", String(viewW - padR));
        line.setAttribute("y1", y.toFixed(1));
        line.setAttribute("y2", y.toFixed(1));
        line.setAttribute("class", "sitools-gdc-chart-grid");
        svg.append(line);

        const text = document.createElementNS(svgNS, "text");
        text.setAttribute("x", String(padL - 8));
        text.setAttribute("y", (y + 3.5).toFixed(1));
        text.setAttribute("text-anchor", "end");
        text.setAttribute("class", "sitools-gdc-chart-axis-text");
        text.textContent = formatAxisTick(tickVal, isPercent);
        svg.append(text);
    }

    // Smooth curve + soft gradient area
    const linePath = buildSmoothPath(coords, padT, padT + plotH);
    if (coords.length >= 2) {
        const area = document.createElementNS(svgNS, "path");
        const first = coords[0]!;
        const last = coords[coords.length - 1]!;
        const baselineY = (padT + plotH).toFixed(1);
        area.setAttribute(
            "d",
            `${linePath} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`,
        );
        area.setAttribute("fill", `url(#${options.gradientId})`);
        svg.append(area);
    }

    const pathEl = document.createElementNS(svgNS, "path");
    pathEl.setAttribute("d", linePath);
    pathEl.setAttribute("class", "sitools-gdc-chart-line");
    svg.append(pathEl);

    // X-axis date labels
    const maxLabels = 7;
    const labelIndices = new Set<number>();
    if (points.length <= maxLabels) {
        for (let i = 0; i < points.length; i += 1) {
            labelIndices.add(i);
        }
    }
    else {
        labelIndices.add(0);
        labelIndices.add(points.length - 1);
        const step = (points.length - 1) / (maxLabels - 1);
        for (let k = 1; k < maxLabels - 1; k += 1) {
            labelIndices.add(Math.round(k * step));
        }
    }

    for (const idx of [...labelIndices].sort((a, b) => a - b)) {
        const c = coords[idx]!;
        const text = document.createElementNS(svgNS, "text");
        text.setAttribute("x", c.x.toFixed(1));
        text.setAttribute("y", String(viewH - 6));
        text.setAttribute(
            "text-anchor",
            idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle",
        );
        text.setAttribute("class", "sitools-gdc-chart-axis-text");
        text.textContent = c.point.dateLabel;
        svg.append(text);
    }

    // Hover indicator group
    const hoverLine = document.createElementNS(svgNS, "line");
    hoverLine.setAttribute("y1", String(padT));
    hoverLine.setAttribute("y2", String(padT + plotH));
    hoverLine.setAttribute("class", "sitools-gdc-chart-hover-line");
    hoverLine.style.display = "none";

    const hoverDot = document.createElementNS(svgNS, "circle");
    hoverDot.setAttribute("r", "4.5");
    hoverDot.setAttribute("class", "sitools-gdc-chart-hover-dot");
    hoverDot.style.display = "none";

    svg.append(hoverLine, hoverDot);

    const tooltip = document.createElement("div");
    tooltip.className = "sitools-gdc-chart-tooltip";
    tooltip.hidden = true;

    const hitRect = document.createElementNS(svgNS, "rect");
    hitRect.setAttribute("x", String(padL));
    hitRect.setAttribute("y", String(padT));
    hitRect.setAttribute("width", String(plotW));
    hitRect.setAttribute("height", String(plotH));
    hitRect.setAttribute("fill", "transparent");
    hitRect.style.cursor = "crosshair";
    svg.append(hitRect);

    const updateHover = (clientX: number): void => {
        const svgRect = svg.getBoundingClientRect();
        if (svgRect.width <= 0) {
            return;
        }
        const relX = ((clientX - svgRect.left) / svgRect.width) * viewW;
        let nearest = coords[0]!;
        let bestDist = Math.abs(relX - nearest.x);
        for (let i = 1; i < coords.length; i += 1) {
            const d = Math.abs(relX - coords[i]!.x);
            if (d < bestDist) {
                bestDist = d;
                nearest = coords[i]!;
            }
        }
        hoverLine.setAttribute("x1", nearest.x.toFixed(1));
        hoverLine.setAttribute("x2", nearest.x.toFixed(1));
        hoverLine.style.display = "";
        hoverDot.setAttribute("cx", nearest.x.toFixed(1));
        hoverDot.setAttribute("cy", nearest.y.toFixed(1));
        hoverDot.style.display = "";

        const formattedVal = isPercent
            ? formatPercentVal(nearest.point.value)
            : formatInteger(nearest.point.value);
        tooltip.textContent = `${nearest.point.dateLabel} · ${options.metricLabel} ${formattedVal}`;
        const pctLeft = Math.max(12, Math.min(88, (nearest.x / viewW) * 100));
        tooltip.style.left = `${pctLeft.toFixed(1)}%`;
        tooltip.hidden = false;
    };

    const hideHover = (): void => {
        hoverLine.style.display = "none";
        hoverDot.style.display = "none";
        tooltip.hidden = true;
    };

    hitRect.addEventListener("pointermove", ev => {
        updateHover(ev.clientX);
    });
    hitRect.addEventListener("pointerleave", hideHover);

    wrap.append(svg, tooltip);
    return wrap;
}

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

let gradientSeq = 1;

export class GroupDataCenterDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialog: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private scopeSelect: HTMLSelectElement | null = null;
    private dateTag: HTMLSpanElement | null = null;
    private refreshBtn: HTMLButtonElement | null = null;
    private bodyEl: HTMLDivElement | null = null;
    private memberCardEl: HTMLElement | null = null;
    private messageCardEl: HTMLElement | null = null;

    private groups: GroupDataCenterGroupItem[] = [];
    private allGroupsTotalCount = 0;
    private selectedGroupCode = "";
    private stats: GroupDataCenterStats | null = null;
    private loading = false;
    private errorText = "";

    private memberPeriod: GroupDataCenterPeriodId = 1;
    private memberMetric: MemberMetricKey = "totalMember";
    private messagePeriod: GroupDataCenterPeriodId = 1;
    private messageMetric: MessageMetricKey = "speakerCount";
    private loadSeq = 0;

    open(options?: { initialGroupId?: string }): void {
        this.ensureStyle();
        this.ensureDialog();
        const initialGroup = (options?.initialGroupId || "").trim();

        this.dockHandle?.open();
        void this.loadGroupsAndStats(initialGroup);
    }

    close(): void {
        this.loadSeq += 1;
        this.bodyEl?.replaceChildren();
        if (this.dialog?.open) {
            this.dialog.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.loadSeq += 1;
        this.dockHandle?.destroy();
        this.dockHandle = null;
        if (this.dialog?.open) {
            this.dialog.close();
        }
        this.bodyEl?.replaceChildren();
        this.dialog?.remove();
        this.dialog = null;
        this.scopeSelect = null;
        this.dateTag = null;
        this.refreshBtn = null;
        this.bodyEl = null;
        this.memberCardEl = null;
        this.messageCardEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
        this.groups = [];
        this.stats = null;
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(GROUP_DATA_CENTER_CSS, {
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
        dialog.className = "sitools-gdc-dialog";
        dialog.setAttribute("closedby", "any");
        dialog.setAttribute("aria-labelledby", DIALOG_TITLE_ID);

        const shell = document.createElement("div");
        shell.className = "sitools-gdc-shell";

        // Topbar
        const topbar = document.createElement("div");
        topbar.className = "sitools-gdc-topbar";

        const topLeft = document.createElement("div");
        topLeft.className = "sitools-gdc-topbar__left";
        const logo = document.createElement("span");
        logo.className = "sitools-gdc-topbar__logo";
        logo.innerHTML = ICON_CHART;
        const title = document.createElement("h1");
        title.id = DIALOG_TITLE_ID;
        title.className = "sitools-gdc-topbar__title";
        title.textContent = "数据中心";
        topLeft.append(logo, title);

        const topActions = document.createElement("div");
        topActions.className = "sitools-gdc-topbar__actions";

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-gdc-icon-btn";
        refreshBtn.title = "刷新数据";
        refreshBtn.setAttribute("aria-label", "刷新数据");
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", () => {
            void this.loadStats(this.selectedGroupCode);
        });

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-gdc-icon-btn";
        closeBtn.title = "关闭";
        closeBtn.setAttribute("aria-label", "关闭数据中心");
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => {
            dialog.close("close");
        });

        topActions.append(refreshBtn, closeBtn);
        topbar.append(topLeft, topActions);

        // Subbar (scope selector + stat date)
        const subbar = document.createElement("div");
        subbar.className = "sitools-gdc-subbar";

        const scopeWrap = document.createElement("div");
        scopeWrap.className = "sitools-gdc-scope-wrap";

        const scopeSelect = document.createElement("select");
        scopeSelect.className = "sitools-gdc-select";
        scopeSelect.name = "groupScope";
        scopeSelect.setAttribute("aria-label", "选择统计群聊范围");
        scopeSelect.addEventListener("change", () => {
            this.selectedGroupCode = scopeSelect.value;
            this.stats = null;
            void this.loadStats(this.selectedGroupCode);
        });
        scopeWrap.append(scopeSelect);

        const dateTag = document.createElement("span");
        dateTag.className = "sitools-gdc-date-tag";

        subbar.append(scopeWrap, dateTag);

        // Scrollable body
        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-gdc-body";

        shell.append(topbar, subbar, bodyEl);
        dialog.append(shell);
        attachLightDismissFallback(dialog);

        dialog.addEventListener("close", () => {
            this.dockHandle?.notifyClosed();
            dialog.returnValue = "";
            this.loadSeq += 1;
            this.stats = null;
            this.groups = [];
            this.memberCardEl = null;
            this.messageCardEl = null;
            scopeSelect.replaceChildren();
            bodyEl.replaceChildren();
        });

        document.body.append(dialog);
        this.dialog = dialog;
        this.dockHandle = createDockableWindow({
            id: "group-data-center",
            title: "数据中心",
            iconSvg: ICON_CHART,
            element: dialog,
            sideWidth: "560px",
            cornerWidth: "480px",
            onClose: () => dialog.close("close"),
        });
        this.dockHandle.mountControls({
            container: topActions,
            before: closeBtn,
            dragHandle: topbar,
            sheetSurface: "topbar",
        });
        this.scopeSelect = scopeSelect;
        this.dateTag = dateTag;
        this.refreshBtn = refreshBtn;
        this.bodyEl = bodyEl;
        return dialog;
    }

    private renderScopeOptions(): void {
        const select = this.scopeSelect;
        if (!select) {
            return;
        }
        select.replaceChildren();

        const totalGroups = Math.max(this.allGroupsTotalCount, this.groups.length);
        const allOpt = document.createElement("option");
        allOpt.value = "";
        allOpt.textContent = totalGroups > 0
            ? `我创建的全部群聊 (${totalGroups})`
            : "我创建的全部群聊";
        select.append(allOpt);

        for (const g of this.groups) {
            const opt = document.createElement("option");
            opt.value = g.groupCode;
            opt.textContent = g.memberCount > 0
                ? `${g.groupName} (${g.memberCount}人)`
                : g.groupName;
            select.append(opt);
        }

        const hasSelected = this.selectedGroupCode
            && this.groups.some(g => g.groupCode === this.selectedGroupCode);
        if (!hasSelected) {
            this.selectedGroupCode = "";
        }
        select.value = this.selectedGroupCode;
    }

    private async loadGroupsAndStats(initialGroupId: string): Promise<void> {
        const seq = ++this.loadSeq;
        this.loading = true;
        this.errorText = "";
        this.stats = null;
        if (this.refreshBtn) {
            this.refreshBtn.disabled = true;
        }
        this.renderScopeOptions();
        this.renderBody();

        try {
            const groupsRes = await siToolsApi.getGroupDataCenterGroups();
            if (seq !== this.loadSeq) {
                return;
            }
            if (groupsRes.ok) {
                this.groups = groupsRes.groups;
            }
            else if (groupsRes.packetLocked) {
                this.loading = false;
                if (this.refreshBtn) {
                    this.refreshBtn.disabled = false;
                }
                this.errorText = groupsRes.error || "Packet 接口未解锁";
                this.renderBody();
                return;
            }

            if (initialGroupId && this.groups.some(g => g.groupCode === initialGroupId)) {
                this.selectedGroupCode = initialGroupId;
            }
            else {
                this.selectedGroupCode = "";
            }
            this.renderScopeOptions();
        }
        catch (err) {
            rendererLog.debug(`getGroupDataCenterGroups failed: ${String(err)}`);
        }

        if (seq !== this.loadSeq) {
            return;
        }
        await this.loadStats(this.selectedGroupCode, seq);
    }

    private async loadStats(groupCode: string, inheritedSeq?: number): Promise<void> {
        const seq = inheritedSeq ?? ++this.loadSeq;
        this.loading = true;
        this.errorText = "";
        if (this.refreshBtn) {
            this.refreshBtn.disabled = true;
        }
        this.renderBody();

        try {
            const res = await siToolsApi.getGroupDataCenterStats({
                groupCodes: groupCode ? [groupCode] : [],
            });
            if (seq !== this.loadSeq) {
                return;
            }
            if (res.ok && res.stats) {
                this.stats = res.stats;
                this.errorText = "";
                if (!groupCode && res.stats.groupCount > 0) {
                    this.allGroupsTotalCount = res.stats.groupCount;
                    this.renderScopeOptions();
                }
            }
            else {
                this.stats = null;
                this.errorText = res.error || "拉取群数据失败";
            }
        }
        catch (err) {
            if (seq !== this.loadSeq) {
                return;
            }
            rendererLog.error(`getGroupDataCenterStats threw: ${String(err)}`);
            this.stats = null;
            this.errorText = "拉取群数据失败，请稍后重试";
        }
        finally {
            if (seq === this.loadSeq) {
                this.loading = false;
                if (this.refreshBtn) {
                    this.refreshBtn.disabled = false;
                }
                this.renderBody();
            }
        }
    }

    private renderBody(): void {
        const body = this.bodyEl;
        if (!body) {
            return;
        }

        if (this.dateTag) {
            this.dateTag.textContent = this.stats?.statDateLabel
                ? `截止至 ${this.stats.statDateLabel}`
                : "";
        }

        this.memberCardEl = null;
        this.messageCardEl = null;
        body.replaceChildren();

        if (this.loading && !this.stats) {
            const loadingEl = document.createElement("div");
            loadingEl.className = "sitools-gdc-state";
            loadingEl.textContent = "正在拉取群数据中心统计…";
            body.append(loadingEl);
            return;
        }

        if (this.errorText && !this.stats) {
            const errEl = document.createElement("div");
            errEl.className = "sitools-gdc-state sitools-gdc-state--error";
            const msg = document.createElement("div");
            msg.textContent = this.errorText;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-gdc-retry-btn";
            retry.textContent = "重新加载";
            retry.addEventListener("click", () => {
                void this.loadGroupsAndStats(this.selectedGroupCode);
            });
            errEl.append(msg, retry);
            body.append(errEl);
            return;
        }

        const stats = this.stats;
        if (!stats) {
            const empty = document.createElement("div");
            empty.className = "sitools-gdc-state";
            empty.textContent = "当前账号暂无可查看的群数据（需为群主）";
            body.append(empty);
            return;
        }

        const memberCard = this.renderMemberCard(stats);
        const messageCard = this.renderMessageCard(stats);
        const profileCard = this.renderProfileCard(stats);
        this.memberCardEl = memberCard;
        this.messageCardEl = messageCard;
        body.append(memberCard, messageCard, profileCard);
    }

    private updateMemberCardInPlace(): void {
        if (!this.stats || !this.bodyEl) {
            return;
        }
        const prevScroll = this.bodyEl.scrollTop;
        const nextCard = this.renderMemberCard(this.stats);
        if (this.memberCardEl && this.memberCardEl.isConnected) {
            this.memberCardEl.replaceWith(nextCard);
            this.memberCardEl = nextCard;
        }
        else {
            this.renderBody();
        }
        this.bodyEl.scrollTop = prevScroll;
    }

    private updateMessageCardInPlace(): void {
        if (!this.stats || !this.bodyEl) {
            return;
        }
        const prevScroll = this.bodyEl.scrollTop;
        const nextCard = this.renderMessageCard(this.stats);
        if (this.messageCardEl && this.messageCardEl.isConnected) {
            this.messageCardEl.replaceWith(nextCard);
            this.messageCardEl = nextCard;
        }
        else {
            this.renderBody();
        }
        this.bodyEl.scrollTop = prevScroll;
    }

    private renderMemberCard(stats: GroupDataCenterStats): HTMLElement {
        const card = document.createElement("section");
        card.className = "sitools-gdc-card";

        const head = document.createElement("div");
        head.className = "sitools-gdc-card__head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-gdc-card__title-wrap";
        const h2 = document.createElement("h2");
        h2.className = "sitools-gdc-card__title";
        h2.textContent = "成员数据";
        const info = document.createElement("span");
        info.className = "sitools-gdc-info-icon";
        info.title = "点击任意指标卡片可切换下方趋势曲线，数据统计截止至昨日";
        info.innerHTML = ICON_INFO;
        titleWrap.append(h2, info);

        const periodSel = document.createElement("select");
        periodSel.className = "sitools-gdc-select sitools-gdc-select--period";
        periodSel.name = "memberPeriod";
        periodSel.setAttribute("aria-label", "成员数据统计周期");
        for (const p of stats.memberPeriods) {
            const opt = document.createElement("option");
            opt.value = String(p.period);
            opt.textContent = p.label;
            periodSel.append(opt);
        }
        const activePeriodObj: GroupDataCenterMemberPeriod
            = stats.memberPeriods.find(p => p.period === this.memberPeriod)
                ?? stats.memberPeriods[0]
                ?? {
                    period: 1,
                    label: "近7日",
                    totalMember: { value: 0, changeRate: "0%", changeRateNum: 0 },
                    newMember: { value: 0, changeRate: "0%", changeRateNum: 0 },
                    leaveMember: { value: 0, changeRate: "0%", changeRateNum: 0 },
                    activityRate: { value: 0, changeRate: "0%", changeRateNum: 0 },
                };
        this.memberPeriod = activePeriodObj.period;
        periodSel.value = String(this.memberPeriod);
        periodSel.addEventListener("change", () => {
            const next = Number(periodSel.value);
            if (next === 1 || next === 2 || next === 3) {
                this.memberPeriod = next;
                this.updateMemberCardInPlace();
            }
        });

        head.append(titleWrap, periodSel);
        card.append(head);

        const kpiDefs: {
            key: MemberMetricKey;
            label: string;
            metric: GroupDataCenterMetric;
            displayVal: string;
            fullVal: string;
            series: GroupDataCenterDailyPoint[];
            isPercent?: boolean;
        }[] = [
            {
                key: "totalMember",
                label: "总成员",
                metric: activePeriodObj.totalMember,
                displayVal: String(Math.round(activePeriodObj.totalMember.value)),
                fullVal: formatInteger(activePeriodObj.totalMember.value),
                series: stats.dailyTotalMember,
            },
            {
                key: "newMember",
                label: "新增成员",
                metric: activePeriodObj.newMember,
                displayVal: String(Math.round(activePeriodObj.newMember.value)),
                fullVal: formatInteger(activePeriodObj.newMember.value),
                series: stats.dailyNewMember,
            },
            {
                key: "leaveMember",
                label: "退群成员",
                metric: activePeriodObj.leaveMember,
                displayVal: String(Math.round(activePeriodObj.leaveMember.value)),
                fullVal: formatInteger(activePeriodObj.leaveMember.value),
                series: stats.dailyLeaveMember,
            },
            {
                key: "activityRate",
                label: "活跃率",
                metric: activePeriodObj.activityRate,
                displayVal: formatPercentVal(activePeriodObj.activityRate.value),
                fullVal: formatPercentVal(activePeriodObj.activityRate.value),
                series: stats.dailyActivityRate,
                isPercent: true,
            },
        ];

        const grid = document.createElement("div");
        grid.className = "sitools-gdc-kpi-grid sitools-gdc-kpi-grid--4";
        for (const def of kpiDefs) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = def.key === this.memberMetric
                ? "sitools-gdc-kpi is-active"
                : "sitools-gdc-kpi";
            btn.title = `${def.label}：${def.fullVal}`;
            btn.setAttribute("aria-pressed", String(def.key === this.memberMetric));

            const lbl = document.createElement("span");
            lbl.className = "sitools-gdc-kpi__label";
            lbl.textContent = def.label;
            const val = document.createElement("span");
            val.className = "sitools-gdc-kpi__value";
            val.textContent = def.displayVal;

            btn.append(lbl, val, createDeltaNode(def.metric));
            btn.addEventListener("click", () => {
                if (this.memberMetric !== def.key) {
                    this.memberMetric = def.key;
                    this.updateMemberCardInPlace();
                }
            });
            grid.append(btn);
        }
        card.append(grid);

        const activeDef = kpiDefs.find(d => d.key === this.memberMetric) ?? kpiDefs[0]!;
        const chart = createTrendChart(
            sliceByPeriod(activeDef.series, this.memberPeriod),
            {
                metricLabel: activeDef.label,
                isPercent: activeDef.isPercent,
                gradientId: `sitools-gdc-grad-${gradientSeq++}`,
            },
        );
        card.append(chart);
        return card;
    }

    private renderMessageCard(stats: GroupDataCenterStats): HTMLElement {
        const card = document.createElement("section");
        card.className = "sitools-gdc-card";

        const head = document.createElement("div");
        head.className = "sitools-gdc-card__head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-gdc-card__title-wrap";
        const h2 = document.createElement("h2");
        h2.className = "sitools-gdc-card__title";
        h2.textContent = "消息数据";
        const info = document.createElement("span");
        info.className = "sitools-gdc-info-icon";
        info.title = "统计周期内的群发言人数、总消息条数及成员发言活跃分层";
        info.innerHTML = ICON_INFO;
        titleWrap.append(h2, info);

        const periodSel = document.createElement("select");
        periodSel.className = "sitools-gdc-select sitools-gdc-select--period";
        periodSel.name = "messagePeriod";
        periodSel.setAttribute("aria-label", "消息数据统计周期");
        for (const p of stats.messagePeriods) {
            const opt = document.createElement("option");
            opt.value = String(p.period);
            opt.textContent = p.label;
            periodSel.append(opt);
        }
        const activePeriodObj: GroupDataCenterMessagePeriod
            = stats.messagePeriods.find(p => p.period === this.messagePeriod)
                ?? stats.messagePeriods[0]
                ?? {
                    period: 1,
                    label: "近7日",
                    speakerCount: { value: 0, changeRate: "0%", changeRateNum: 0 },
                    messageCount: { value: 0, changeRate: "0%", changeRateNum: 0 },
                };
        this.messagePeriod = activePeriodObj.period;
        periodSel.value = String(this.messagePeriod);
        periodSel.addEventListener("change", () => {
            const next = Number(periodSel.value);
            if (next === 1 || next === 2 || next === 3) {
                this.messagePeriod = next;
                this.updateMessageCardInPlace();
            }
        });

        head.append(titleWrap, periodSel);
        card.append(head);

        const kpiDefs: {
            key: MessageMetricKey;
            label: string;
            metric: GroupDataCenterMetric;
            displayVal: string;
            fullVal: string;
            series: GroupDataCenterDailyPoint[];
        }[] = [
            {
                key: "speakerCount",
                label: "发言人数",
                metric: activePeriodObj.speakerCount,
                displayVal: formatCompactCount(activePeriodObj.speakerCount.value),
                fullVal: formatInteger(activePeriodObj.speakerCount.value),
                series: stats.dailySpeaker,
            },
            {
                key: "messageCount",
                label: "消息条数",
                metric: activePeriodObj.messageCount,
                displayVal: formatCompactCount(activePeriodObj.messageCount.value),
                fullVal: formatInteger(activePeriodObj.messageCount.value),
                series: stats.dailyMessage,
            },
        ];

        const grid = document.createElement("div");
        grid.className = "sitools-gdc-kpi-grid sitools-gdc-kpi-grid--2";
        for (const def of kpiDefs) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = def.key === this.messageMetric
                ? "sitools-gdc-kpi is-active"
                : "sitools-gdc-kpi";
            btn.title = `${def.label}：${def.fullVal}`;
            btn.setAttribute("aria-pressed", String(def.key === this.messageMetric));

            const lbl = document.createElement("span");
            lbl.className = "sitools-gdc-kpi__label";
            lbl.textContent = def.label;
            const val = document.createElement("span");
            val.className = "sitools-gdc-kpi__value";
            val.textContent = def.displayVal;

            btn.append(lbl, val, createDeltaNode(def.metric));
            btn.addEventListener("click", () => {
                if (this.messageMetric !== def.key) {
                    this.messageMetric = def.key;
                    this.updateMessageCardInPlace();
                }
            });
            grid.append(btn);
        }
        card.append(grid);

        const activeDef = kpiDefs.find(d => d.key === this.messageMetric) ?? kpiDefs[0]!;
        const chart = createTrendChart(
            sliceByPeriod(activeDef.series, this.messagePeriod),
            {
                metricLabel: activeDef.label,
                gradientId: `sitools-gdc-grad-${gradientSeq++}`,
            },
        );
        card.append(chart);

        // 活跃分层
        if (stats.activityLevels.length > 0) {
            const divider = document.createElement("div");
            divider.className = "sitools-gdc-divider";
            card.append(divider);

            const subHead = document.createElement("div");
            subHead.className = "sitools-gdc-subsec-head";
            const subTitle = document.createElement("span");
            subTitle.className = "sitools-gdc-subsec-title";
            subTitle.textContent = "活跃分层";
            const subNote = document.createElement("span");
            subNote.className = "sitools-gdc-subsec-note";
            subNote.textContent = "按最近一次发言时间";
            subHead.append(subTitle, subNote);
            card.append(subHead);

            const levelColors = [
                "var(--brand_standard, #2488ff)",
                "color-mix(in srgb, var(--brand_standard, #2488ff) 44%, transparent)",
                "color-mix(in srgb, var(--brand_standard, #2488ff) 15%, transparent)",
            ];
            const bar = document.createElement("div");
            bar.className = "sitools-gdc-stacked-bar";
            stats.activityLevels.forEach((lvl, idx) => {
                const seg = document.createElement("div");
                seg.className = "sitools-gdc-stacked-seg";
                seg.style.width = `${Math.max(0, lvl.ratioNum)}%`;
                seg.style.background = levelColors[idx] ?? "#cbd5e1";
                seg.title = `${lvl.label}：${lvl.memberCount}人 (${lvl.ratio})`;
                bar.append(seg);
            });
            card.append(bar);

            const list = document.createElement("div");
            list.className = "sitools-gdc-level-list";
            stats.activityLevels.forEach((lvl, idx) => {
                const row = document.createElement("div");
                row.className = "sitools-gdc-level-row";

                const left = document.createElement("div");
                left.className = "sitools-gdc-level-left";
                const dot = document.createElement("span");
                dot.className = "sitools-gdc-dot";
                dot.style.background = levelColors[idx] ?? "#cbd5e1";
                const lbl = document.createElement("span");
                lbl.className = "sitools-gdc-level-label";
                lbl.textContent = lvl.label;
                left.append(dot, lbl);
                if (lvl.subLabel) {
                    const desc = document.createElement("span");
                    desc.className = "sitools-gdc-level-desc";
                    desc.textContent = lvl.subLabel;
                    left.append(desc);
                }

                const right = document.createElement("div");
                right.className = "sitools-gdc-level-right";
                const cnt = document.createElement("span");
                cnt.className = "sitools-gdc-level-count";
                cnt.textContent = `${lvl.memberCount}人`;
                const ratio = document.createElement("span");
                ratio.className = "sitools-gdc-level-ratio";
                ratio.textContent = lvl.ratio;
                right.append(cnt, ratio);

                row.append(left, right);
                list.append(row);
            });
            card.append(list);
        }

        return card;
    }

    private renderProfileCard(stats: GroupDataCenterStats): HTMLElement {
        const card = document.createElement("section");
        card.className = "sitools-gdc-card";

        const head = document.createElement("div");
        head.className = "sitools-gdc-card__head";
        const h2 = document.createElement("h2");
        h2.className = "sitools-gdc-card__title";
        h2.textContent = "画像数据";
        head.append(h2);
        card.append(head);

        // Top highlights
        const topGender = [...stats.genderRatios].sort((a, b) => b.ratioNum - a.ratioNum)[0];
        const topLocation = stats.loginLocations[0];
        const topSource = stats.joinSources[0];

        const highlights = document.createElement("div");
        highlights.className = "sitools-gdc-highlight-grid";
        const highlightItems: { label: string; value: string }[] = [];
        if (topGender) {
            highlightItems.push({ label: topGender.label, value: topGender.ratio });
        }
        if (topLocation) {
            highlightItems.push({ label: topLocation.label, value: topLocation.ratio });
        }
        if (topSource) {
            highlightItems.push({ label: `主要来源 · ${topSource.label}`, value: topSource.ratio });
        }
        for (const h of highlightItems) {
            const tile = document.createElement("div");
            tile.className = "sitools-gdc-highlight-tile";
            const lbl = document.createElement("span");
            lbl.className = "sitools-gdc-highlight-tile__label";
            lbl.textContent = h.label;
            const val = document.createElement("span");
            val.className = "sitools-gdc-highlight-tile__val";
            val.textContent = h.value;
            tile.append(lbl, val);
            highlights.append(tile);
        }
        if (highlightItems.length > 0) {
            card.append(highlights);
        }

        // Gender distribution
        if (stats.genderRatios.length > 0) {
            const genderColors: Record<string, string> = {
                male: "var(--brand_standard, #2488ff)",
                female: "#eb5d96",
                unknown: "color-mix(in srgb, var(--text_tertiary, #938ea0) 42%, transparent)",
            };

            const subTitle = document.createElement("div");
            subTitle.className = "sitools-gdc-subsec-title";
            subTitle.textContent = "性别分布";
            card.append(subTitle);

            const bar = document.createElement("div");
            bar.className = "sitools-gdc-stacked-bar";
            for (const g of stats.genderRatios) {
                const seg = document.createElement("div");
                seg.className = "sitools-gdc-stacked-seg";
                seg.style.width = `${Math.max(0, g.ratioNum)}%`;
                seg.style.background = genderColors[g.key] ?? "#cbd5e1";
                seg.title = `${g.label}：${g.count}人 (${g.ratio})`;
                bar.append(seg);
            }
            card.append(bar);

            const legend = document.createElement("div");
            legend.className = "sitools-gdc-gender-legend";
            for (const g of stats.genderRatios) {
                const item = document.createElement("span");
                item.className = "sitools-gdc-gender-legend__item";
                const dot = document.createElement("span");
                dot.className = "sitools-gdc-dot";
                dot.style.background = genderColors[g.key] ?? "#cbd5e1";
                const txt = document.createElement("span");
                txt.textContent = `${g.label} ${g.ratio}`;
                txt.title = `${g.count}人`;
                item.append(dot, txt);
                legend.append(item);
            }
            card.append(legend);
        }

        // Login locations & Join sources
        if (stats.loginLocations.length > 0 || stats.joinSources.length > 0) {
            const distGrid = document.createElement("div");
            distGrid.className = "sitools-gdc-dist-grid";

            if (stats.loginLocations.length > 0) {
                distGrid.append(
                    this.renderBarDistribution("常用登录地", stats.loginLocations, false),
                );
            }
            if (stats.joinSources.length > 0) {
                distGrid.append(
                    this.renderBarDistribution("入群来源", stats.joinSources, true),
                );
            }
            card.append(distGrid);
        }

        return card;
    }

    private renderBarDistribution(
        title: string,
        items: GroupDataCenterRatioItem[],
        isSourceTone: boolean,
    ): HTMLElement {
        const col = document.createElement("div");
        col.className = "sitools-gdc-dist-col";

        const head = document.createElement("div");
        head.className = "sitools-gdc-subsec-title";
        head.textContent = title;
        col.append(head);

        const list = document.createElement("div");
        list.className = "sitools-gdc-bar-list";
        for (const item of items) {
            const row = document.createElement("div");
            row.className = "sitools-gdc-bar-item";

            const rowHead = document.createElement("div");
            rowHead.className = "sitools-gdc-bar-item__head";
            const name = document.createElement("span");
            name.className = "sitools-gdc-bar-item__name";
            name.textContent = item.label;
            name.title = item.label;

            const meta = document.createElement("div");
            meta.className = "sitools-gdc-bar-item__meta";
            const cnt = document.createElement("span");
            cnt.className = "sitools-gdc-bar-item__count";
            cnt.textContent = `${item.count}人`;
            const sep = document.createElement("span");
            sep.className = "sitools-gdc-bar-item__sep";
            const ratio = document.createElement("span");
            ratio.className = "sitools-gdc-bar-item__ratio";
            ratio.textContent = item.ratio;
            meta.append(cnt, sep, ratio);

            rowHead.append(name, meta);

            const track = document.createElement("div");
            track.className = "sitools-gdc-bar-track";
            const fill = document.createElement("div");
            fill.className = isSourceTone
                ? "sitools-gdc-bar-fill sitools-gdc-bar-fill--source"
                : "sitools-gdc-bar-fill";
            fill.style.width = `${Math.max(2, Math.min(100, item.ratioNum))}%`;
            track.append(fill);

            row.append(rowHead, track);
            list.append(row);
        }

        col.append(list);
        return col;
    }
}
