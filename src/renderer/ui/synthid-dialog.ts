import type { CloverStyleHandle } from "clover:renderer";
import type { SynthIdDetectionData, SynthIdTimeSegment } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { PLUGIN_NAME } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-synthid-dialog-styles";

const SPARKLE_TITLE_ICON_SVG = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5 11.8 7l4.7 1.8-4.7 1.8L10 15.3l-1.8-4.7L3.5 8.8 8.2 7 10 2.5Z"/><path d="M15.5 14l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8.8-1.8Z"/></svg>`;
const CLOSE_ICON_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;
const STATUS_DETECTED_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5 11.9 7l4.6 1.9-4.6 1.9L10 15.5l-1.9-4.7L3.5 8.9 8.1 7 10 2.5Z"/><path d="M15.6 13.8l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7.7-1.6Z"/></svg>`;
const STATUS_CLEAN_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5 16 5v4.6c0 3.7-2.5 6.8-6 7.9-3.5-1.1-6-4.2-6-7.9V5l6-2.5Z"/><path d="m7.3 10.1 1.9 1.9 3.7-3.8"/></svg>`;
const STATUS_WARN_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 6.5v4.2"/><circle cx="10" cy="13.7" r="0.6" fill="currentColor" stroke="none"/></svg>`;
const STATUS_ERROR_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="m7.5 7.5 5 5m0-5-5 5"/></svg>`;
const MODALITY_IMAGE_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2.5"/><circle cx="7.3" cy="8.2" r="1.2"/><path d="m4.5 14.5 3.6-3.6a1.1 1.1 0 0 1 1.6 0l1.9 1.9 1.6-1.6a1.1 1.1 0 0 1 1.6 0l1.7 1.7"/></svg>`;
const MODALITY_VIDEO_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="4.5" width="10.4" height="11" rx="2.2"/><path d="m13.2 8.5 3.6-2.2a.7.7 0 0 1 1 .6v6.2a.7.7 0 0 1-1 .6l-3.6-2.2"/></svg>`;
const MODALITY_AUDIO_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 9v2M7 6.5v7M10 4.5v11M13 7v6M16 9v2"/></svg>`;
const ICON_FOLDER_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.7l1.3 1.5h5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7Z"/></svg>`;
const ICON_REFRESH_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 1 1-1.3-3.4"/><path d="M13 2.8v2.4h-2.4"/></svg>`;
const ICON_COPY_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>`;
const ICON_EXPAND_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.8 2.5h3.7v3.7M13.5 2.5 9.2 6.8M6.2 13.5H2.5V9.8M2.5 13.5l4.3-4.3"/></svg>`;

const DIALOG_CSS = `
.sitools-synthid-host {
    width: 456px;
    max-width: calc(100vw - 32px);
    max-height: calc(100vh - 48px);
    display: flex;
    flex-direction: column;
    background: transparent;
}

.sitools-synthid-dialog {
    width: 100%;
    max-width: 100%;
    max-height: calc(100vh - 48px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 14px;
    border: 1px solid rgba(15, 23, 42, 0.09);
    background: var(--bg_top_light, var(--bg_bottom_standard, #ffffff));
    color: var(--text_primary, #1f2329);
    box-shadow:
        0 18px 46px rgba(15, 23, 42, 0.16),
        0 2px 8px rgba(15, 23, 42, 0.06);
    font-size: 13px;
    line-height: 1.45;
}

body[q-theme="dark"] .sitools-synthid-dialog,
body.q-theme-tokens-dark .sitools-synthid-dialog {
    border-color: rgba(255, 255, 255, 0.11);
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.48);
}

.sitools-synthid-dialog * {
    box-sizing: border-box;
}

.sitools-synthid-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 11px 14px;
    border-bottom: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 7%, transparent);
    user-select: none;
}

.sitools-synthid-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.sitools-synthid-title-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 7px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 13%, transparent);
    color: var(--brand_standard, #0099ff);
    flex-shrink: 0;
}

.sitools-synthid-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--text_primary, #1f2329);
}

.sitools-synthid-header-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
}

.sitools-synthid-close {
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-synthid-close:hover {
    background: var(--overlay_hover, rgba(128, 128, 128, 0.12));
    color: var(--text_primary, #1f2329);
}

.sitools-synthid-body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}

/* Loading */
.sitools-synthid-loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 36px 16px;
    color: var(--text_secondary, #6b7280);
    text-align: center;
    font-size: 12.5px;
}

.sitools-synthid-spinner {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2.5px solid color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
    border-top-color: var(--brand_standard, #0099ff);
    animation: sitools-synthid-spin 0.8s linear infinite;
}

@keyframes sitools-synthid-spin {
    to { transform: rotate(360deg); }
}

/* Hero verdict banner */
.sitools-synthid-hero {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 13px;
    border-radius: 12px;
    border: 1px solid transparent;
    --st-accent: #64748b;
}

.sitools-synthid-hero--detected {
    --st-accent: #e5484d;
    background: color-mix(in srgb, var(--st-accent) 8.5%, transparent);
    border-color: color-mix(in srgb, var(--st-accent) 22%, transparent);
}

.sitools-synthid-hero--not-detected {
    --st-accent: #16a34a;
    background: color-mix(in srgb, var(--st-accent) 8.5%, transparent);
    border-color: color-mix(in srgb, var(--st-accent) 22%, transparent);
}

.sitools-synthid-hero--uncertain {
    --st-accent: #d97706;
    background: color-mix(in srgb, var(--st-accent) 9%, transparent);
    border-color: color-mix(in srgb, var(--st-accent) 24%, transparent);
}

.sitools-synthid-hero--error {
    --st-accent: #ef4444;
    background: color-mix(in srgb, var(--st-accent) 8.5%, transparent);
    border-color: color-mix(in srgb, var(--st-accent) 22%, transparent);
}

body[q-theme="dark"] .sitools-synthid-hero--detected,
body.q-theme-tokens-dark .sitools-synthid-hero--detected { --st-accent: #f87171; }
body[q-theme="dark"] .sitools-synthid-hero--not-detected,
body.q-theme-tokens-dark .sitools-synthid-hero--not-detected { --st-accent: #4ade80; }
body[q-theme="dark"] .sitools-synthid-hero--uncertain,
body.q-theme-tokens-dark .sitools-synthid-hero--uncertain { --st-accent: #fbbf24; }
body[q-theme="dark"] .sitools-synthid-hero--error,
body.q-theme-tokens-dark .sitools-synthid-hero--error { --st-accent: #f87171; }

.sitools-synthid-hero-icon {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--st-accent) 14%, transparent);
    color: var(--st-accent);
}

.sitools-synthid-hero-main {
    flex: 1 1 auto;
    min-width: 0;
}

.sitools-synthid-hero-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.sitools-synthid-hero-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--text_primary, #1f2329);
    letter-spacing: -0.01em;
}

.sitools-synthid-hero-sub {
    margin-top: 2px;
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--text_secondary, #6b7280);
}

.sitools-synthid-pill {
    flex-shrink: 0;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: color-mix(in srgb, var(--st-accent) 15%, transparent);
    color: var(--st-accent);
    white-space: nowrap;
}

/* Unified Media & Details Card */
.sitools-synthid-card {
    border-radius: 11px;
    border: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 7%, transparent);
    background: color-mix(in srgb, var(--text_primary, #1f2329) 3%, transparent);
    overflow: hidden;
}

.sitools-synthid-media-row {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px;
}

.sitools-synthid-thumb-btn {
    position: relative;
    width: 54px;
    height: 54px;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 10%, transparent);
    border-radius: 8px;
    overflow: hidden;
    background: color-mix(in srgb, var(--text_primary, #1f2329) 6%, transparent);
    flex-shrink: 0;
    cursor: pointer;
}

.sitools-synthid-thumb-btn img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.2s ease;
}

.sitools-synthid-thumb-btn:hover img {
    transform: scale(1.06);
}

.sitools-synthid-thumb-zoom {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(15, 23, 42, 0.36);
    color: #ffffff;
    opacity: 0;
    transition: opacity 0.15s ease;
}

.sitools-synthid-thumb-btn:hover .sitools-synthid-thumb-zoom {
    opacity: 1;
}

.sitools-synthid-modality-tile {
    width: 42px;
    height: 42px;
    border-radius: 10px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-synthid-media-info {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
}

.sitools-synthid-media-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
}

.sitools-synthid-filename {
    font-size: 13px;
    font-weight: 600;
    color: var(--text_primary, #1f2329);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-synthid-spec {
    flex-shrink: 0;
    font-size: 11px;
    font-weight: 500;
    color: var(--text_secondary, #6b7280);
    white-space: nowrap;
}

.sitools-synthid-tags {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
}

.sitools-synthid-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 20px;
    padding: 0 7px;
    border-radius: 6px;
    border: none;
    background: color-mix(in srgb, var(--text_primary, #1f2329) 6%, transparent);
    color: var(--text_secondary, #6b7280);
    font-size: 11px;
    line-height: 1;
    white-space: nowrap;
}

.sitools-synthid-chip--mono {
    font-family: "Cascadia Mono", Consolas, ui-monospace, monospace;
    font-size: 10.5px;
}

.sitools-synthid-chip--btn {
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-synthid-chip--btn:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-synthid-chip--cache {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, transparent);
    color: var(--brand_standard, #0099ff);
}

/* Structured key-value details */
.sitools-synthid-kv-list {
    border-top: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 6%, transparent);
    padding: 4px 12px;
    display: flex;
    flex-direction: column;
}

.sitools-synthid-kv-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    font-size: 12px;
}

.sitools-synthid-kv-row + .sitools-synthid-kv-row {
    border-top: 1px dashed color-mix(in srgb, var(--text_primary, #1f2329) 7%, transparent);
}

.sitools-synthid-kv-label {
    color: var(--text_secondary, #6b7280);
    flex-shrink: 0;
}

.sitools-synthid-kv-val {
    color: var(--text_primary, #1f2329);
    font-weight: 500;
    text-align: right;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 7px;
}

.sitools-synthid-conf-bar {
    width: 52px;
    height: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text_primary, #1f2329) 10%, transparent);
    overflow: hidden;
    flex-shrink: 0;
}

.sitools-synthid-conf-fill {
    height: 100%;
    border-radius: inherit;
    background: #e5484d;
}

/* Preview / Heatmap stage */
.sitools-synthid-preview-pane {
    border-top: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 6%, transparent);
    padding: 10px 12px 11px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    background: color-mix(in srgb, var(--text_primary, #1f2329) 2.5%, transparent);
}

.sitools-synthid-preview-pane[hidden] {
    display: none;
}

.sitools-synthid-stage {
    position: relative;
    display: inline-block;
    max-width: 100%;
    max-height: 248px;
    overflow: hidden;
    border-radius: 8px;
    line-height: 0;
    border: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 8%, transparent);
}

.sitools-synthid-stage img {
    display: block;
    max-width: 100%;
    max-height: 248px;
    width: auto;
    height: auto;
    object-fit: contain;
}

.sitools-synthid-heatmap {
    position: absolute;
    inset: 0;
    display: grid;
    transition: opacity 0.16s ease;
}

.sitools-synthid-heatmap[hidden] {
    display: none;
}

.sitools-synthid-heatmap-cell {
    border: 1px solid rgba(255, 255, 255, 0.14);
}

.sitools-synthid-stage-bar {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
}

.sitools-synthid-legend {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 11px;
    color: var(--text_secondary, #6b7280);
}

.sitools-synthid-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
}

.sitools-synthid-legend-swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
}

.sitools-synthid-toggle-btn {
    padding: 2px 8px;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 14%, transparent);
    background: transparent;
    color: var(--text_secondary, #6b7280);
    font-size: 11px;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.sitools-synthid-toggle-btn[data-active="true"] {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 13%, transparent);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 38%, transparent);
    color: var(--brand_standard, #0099ff);
}

/* Segments */
.sitools-synthid-seg-card {
    border-radius: 10px;
    border: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 7%, transparent);
    background: color-mix(in srgb, var(--text_primary, #1f2329) 3%, transparent);
    padding: 9px 12px;
    display: flex;
    flex-direction: column;
    gap: 7px;
}

.sitools-synthid-seg-head {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text_secondary, #6b7280);
}

.sitools-synthid-segments {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.sitools-synthid-seg-chip {
    padding: 2px 8px;
    border-radius: 6px;
    background: color-mix(in srgb, #e5484d 12%, transparent);
    color: #cf222e;
    font-size: 11px;
    font-family: "Cascadia Mono", Consolas, ui-monospace, monospace;
}

body[q-theme="dark"] .sitools-synthid-seg-chip,
body.q-theme-tokens-dark .sitools-synthid-seg-chip {
    color: #fca5a5;
}

.sitools-synthid-note {
    font-size: 11px;
    color: var(--text_secondary, #6b7280);
    opacity: 0.78;
    line-height: 1.4;
    padding: 0 2px;
}

/* Footer */
.sitools-synthid-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    border-top: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 7%, transparent);
}

.sitools-synthid-footer-group {
    display: flex;
    align-items: center;
    gap: 6px;
}

.sitools-synthid-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    padding: 0 11px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--text_primary, #1f2329) 13%, transparent);
    background: transparent;
    color: var(--text_primary, #1f2329);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
    white-space: nowrap;
}

.sitools-synthid-btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(128, 128, 128, 0.1));
}

.sitools-synthid-btn--ghost {
    border-color: transparent;
    color: var(--text_secondary, #6b7280);
}

.sitools-synthid-btn--ghost:hover:not(:disabled) {
    color: var(--text_primary, #1f2329);
}

.sitools-synthid-btn--tint {
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 26%, transparent);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-synthid-btn--tint:hover:not(:disabled) {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
}

.sitools-synthid-btn--primary {
    border-color: transparent;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

.sitools-synthid-btn--primary:hover:not(:disabled) {
    filter: brightness(1.06);
}

.sitools-synthid-btn:disabled {
    opacity: 0.48;
    cursor: default;
}
`;

export interface OpenSynthIdDialogOptions {
    loading?: boolean;
    loadingLabel?: string;
    data?: SynthIdDetectionData;
    error?: string;
    notConfigured?: boolean;
    /** 强制跳过本地 MD5 缓存重新在线检测 */
    onForceRefresh?: () => void;
}

let styleHandle: CloverStyleHandle | null = null;
let hostEl: HTMLDivElement | null = null;
let dockHandle: DockableWindowHandle | null = null;
let currentData: SynthIdDetectionData | null = null;
let dialogGeneration = 0;

function formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    if (bytes >= 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${bytes} B`;
}

function formatSec(sec: number): string {
    const clamped = Math.max(0, sec);
    const m = Math.floor(clamped / 60);
    const s = (clamped % 60).toFixed(1).padStart(4, "0");
    return `${m}:${s}`;
}

function formatShortTime(ts: number): string {
    const d = new Date(ts);
    const now = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    if (
        d.getFullYear() === now.getFullYear()
        && d.getMonth() === now.getMonth()
        && d.getDate() === now.getDate()
    ) {
        return `${hh}:${mm}`;
    }
    return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

function formatDisplayFileName(fileName: string): string {
    const trimmed = fileName.trim();
    if (!trimmed) {
        return "未命名媒体";
    }
    const dotIdx = trimmed.lastIndexOf(".");
    const stem = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
    const ext = dotIdx > 0 ? trimmed.slice(dotIdx) : "";
    // QQ media files are usually 32-char uppercase MD5 hashes; show concise middle-ellipsized name
    if (/^[0-9a-f]{24,}$/i.test(stem)) {
        return `${stem.slice(0, 6)}…${stem.slice(-4)}${ext}`;
    }
    if (stem.length > 26) {
        return `${stem.slice(0, 18)}…${stem.slice(-5)}${ext}`;
    }
    return trimmed;
}

function formatMimeShort(mimeType: string, modality: SynthIdDetectionData["modality"]): string {
    const sub = mimeType.split("/")[1]?.split(";")[0]?.trim().toUpperCase();
    if (sub) {
        return sub === "JPEG" ? "JPG" : sub === "QUICKTIME" ? "MOV" : sub;
    }
    return formatModalityLabel(modality);
}

function formatPartnerLabel(data: SynthIdDetectionData): string {
    const partner = (data.partner || "").toLowerCase();
    if (!partner || partner === "google") {
        return "Google SynthID";
    }
    if (partner === "openai") {
        return "OpenAI (C2PA / 合作方)";
    }
    if (partner === "nvidia") {
        return "NVIDIA (合作方)";
    }
    if (partner === "kakao") {
        return "Kakao (合作方)";
    }
    return `${data.partner} (合作方)`;
}

function formatPartnerShort(data: SynthIdDetectionData): string {
    const partner = (data.partner || "").toLowerCase();
    if (!partner || partner === "google") {
        return "SynthID";
    }
    if (partner === "openai") {
        return "OpenAI · C2PA";
    }
    if (partner === "nvidia") {
        return "NVIDIA";
    }
    if (partner === "kakao") {
        return "Kakao";
    }
    return data.partner || "合作方";
}

function formatModalityLabel(modality: SynthIdDetectionData["modality"]): string {
    return modality === "image" ? "图片" : modality === "audio" ? "音频" : "视频";
}

function formatModalityIcon(modality: SynthIdDetectionData["modality"]): string {
    if (modality === "video") {
        return MODALITY_VIDEO_SVG;
    }
    if (modality === "audio") {
        return MODALITY_AUDIO_SVG;
    }
    return MODALITY_IMAGE_SVG;
}

function buildSummaryText(data: SynthIdDetectionData): string {
    const statusLabel = data.status === "detected"
        ? `检出 AI 水印（${formatPartnerLabel(data)}）`
        : data.status === "not_detected"
            ? "未检出 SynthID / C2PA 水印"
            : data.status === "uncertain"
                ? `无法判定（${data.abstentionMessage || data.abstentionReason || "信息不足"}）`
                : data.status === "quota_exceeded"
                    ? `配额超限（请等待 ${data.quotaError?.retryAfterSeconds ?? 0} 秒）`
                    : "未知状态";

    const lines = [
        `[SynthID 检测] ${statusLabel}`,
        `文件：${data.fileName} (${formatModalityLabel(data.modality)} · ${data.mimeType} · ${formatBytes(data.fileSize)})`,
    ];
    if (data.md5) {
        lines.push(`MD5：${data.md5}${data.fromCache ? "（命中本地缓存）" : ""}`);
    }
    if (data.confidence?.level || data.confidence?.scorePercent !== undefined) {
        const pct = data.confidence.scorePercent !== undefined
            ? `${data.confidence.scorePercent.toFixed(3)}%`
            : "";
        lines.push(`置信度：${[data.confidence.level, pct].filter(Boolean).join(" · ")}`);
    }
    if (data.c2pa?.status === "detected") {
        const parts = [data.c2pa.company, data.c2pa.system].filter(Boolean);
        const genAiLabel = data.c2pa.genAiStatus === "created"
            ? "AI 生成"
            : data.c2pa.genAiStatus === "altered"
                ? "AI 编辑"
                : data.c2pa.genAiStatus === "no"
                    ? "非 AI"
                    : "";
        if (genAiLabel) {
            parts.push(genAiLabel);
        }
        if (parts.length > 0) {
            lines.push(`C2PA 内容凭证：${parts.join(" · ")}`);
        }
    }
    if (data.videoSegments.length > 0) {
        lines.push(
            `视频轨检出时间段：${data.videoSegments.map(s => `${formatSec(s.startSec)}-${formatSec(s.endSec)}`).join(", ")}`,
        );
    }
    if (data.audioSegments.length > 0) {
        lines.push(
            `音轨检出时间段：${data.audioSegments.map(s => `${formatSec(s.startSec)}-${formatSec(s.endSec)}`).join(", ")}`,
        );
    }
    return lines.join("\n");
}

function heatmapCellColor(prob: number): string {
    if (prob > 0.8) {
        const alpha = 0.32 + Math.min(1, (prob - 0.8) / 0.2) * 0.36;
        return `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
    }
    if (prob >= 0.2) {
        return "rgba(245, 158, 11, 0.24)";
    }
    return "rgba(34, 197, 94, 0.08)";
}

function renderSegmentsBlock(
    title: string,
    segments: SynthIdTimeSegment[],
): HTMLElement {
    const block = document.createElement("div");
    block.className = "sitools-synthid-seg-card";
    const head = document.createElement("div");
    head.className = "sitools-synthid-seg-head";
    head.textContent = title;
    const list = document.createElement("div");
    list.className = "sitools-synthid-segments";
    for (const seg of segments) {
        const chip = document.createElement("span");
        chip.className = "sitools-synthid-seg-chip";
        chip.textContent = `${formatSec(seg.startSec)} – ${formatSec(seg.endSec)}`;
        list.append(chip);
    }
    block.append(head, list);
    return block;
}

function createHeroBanner(params: {
    mod: "detected" | "not-detected" | "uncertain" | "error";
    iconSvg: string;
    title: string;
    subtitle: string;
    pillText?: string;
}): HTMLDivElement {
    const hero = document.createElement("div");
    hero.className = `sitools-synthid-hero sitools-synthid-hero--${params.mod}`;

    const icon = document.createElement("div");
    icon.className = "sitools-synthid-hero-icon";
    icon.innerHTML = params.iconSvg;

    const main = document.createElement("div");
    main.className = "sitools-synthid-hero-main";

    const top = document.createElement("div");
    top.className = "sitools-synthid-hero-top";

    const titleEl = document.createElement("div");
    titleEl.className = "sitools-synthid-hero-title";
    titleEl.textContent = params.title;
    top.append(titleEl);

    if (params.pillText) {
        const pill = document.createElement("span");
        pill.className = "sitools-synthid-pill";
        pill.textContent = params.pillText;
        top.append(pill);
    }

    const subEl = document.createElement("div");
    subEl.className = "sitools-synthid-hero-sub";
    subEl.textContent = params.subtitle;

    main.append(top, subEl);
    hero.append(icon, main);
    return hero;
}

function ensureStyle(): void {
    if (!styleHandle) {
        styleHandle = dom.injectStyle(DIALOG_CSS, {
            id: STYLE_ID,
            kinds: ["main", "chat", "guild", "record", "setting"],
        });
    }
}

export function getSynthIdDialogGeneration(): number {
    return dialogGeneration;
}

export function closeSynthIdDialog(): void {
    dialogGeneration += 1;
    currentData = null;
    dockHandle?.destroy();
    dockHandle = null;
    if (hostEl) {
        for (const img of hostEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        hostEl.remove();
        hostEl = null;
    }
}

export function disposeSynthIdDialogHost(): void {
    closeSynthIdDialog();
    styleHandle?.();
    styleHandle = null;
}

export function openSynthIdDialog(options: OpenSynthIdDialogOptions): number {
    ensureStyle();
    const gen = ++dialogGeneration;
    currentData = options.data ?? null;

    const isNewlyOpened = !hostEl || !hostEl.isConnected;
    if (!hostEl || !hostEl.isConnected) {
        dockHandle?.destroy();
        dockHandle = null;
        hostEl?.remove();
        hostEl = document.createElement("div");
        hostEl.className = "sitools-synthid-host";
        document.body.append(hostEl);
        dockHandle = createDockableWindow({
            id: "synthid",
            title: "SynthID 检测",
            iconSvg: SPARKLE_TITLE_ICON_SVG,
            element: hostEl,
            sideWidth: "440px",
            cornerWidth: "420px",
            compact: true,
            onClose: closeSynthIdDialog,
            isOpen: () => Boolean(hostEl?.isConnected),
        });
    }

    const dialog = document.createElement("div");
    dialog.className = "sitools-synthid-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-label", "SynthID 检测");

    // Header
    const header = document.createElement("div");
    header.className = "sitools-synthid-header";
    const titleWrap = document.createElement("div");
    titleWrap.className = "sitools-synthid-title-wrap";
    const iconBox = document.createElement("span");
    iconBox.className = "sitools-synthid-title-icon";
    iconBox.innerHTML = SPARKLE_TITLE_ICON_SVG;
    const title = document.createElement("h3");
    title.className = "sitools-synthid-title";
    title.textContent = "SynthID 检测";
    titleWrap.append(iconBox, title);

    const headerActions = document.createElement("div");
    headerActions.className = "sitools-synthid-header-actions";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sitools-synthid-close";
    closeBtn.innerHTML = CLOSE_ICON_SVG;
    closeBtn.title = "关闭";
    closeBtn.setAttribute("aria-label", "关闭");
    closeBtn.addEventListener("click", closeSynthIdDialog);
    headerActions.append(closeBtn);
    header.append(titleWrap, headerActions);

    // Body
    const body = document.createElement("div");
    body.className = "sitools-synthid-body";

    if (options.loading) {
        const loadingBox = document.createElement("div");
        loadingBox.className = "sitools-synthid-loading";
        const spinner = document.createElement("div");
        spinner.className = "sitools-synthid-spinner";
        const text = document.createElement("div");
        text.textContent = options.loadingLabel || "正在上传媒体并检测水印…";
        loadingBox.append(spinner, text);
        body.append(loadingBox);
    }
    else if (options.notConfigured) {
        body.append(createHeroBanner({
            mod: "uncertain",
            iconSvg: STATUS_WARN_SVG,
            title: "尚未配置账号凭证",
            subtitle: "请在插件设置 →「SynthID AI 水印检测」中导入凭证 JSON 后使用。",
            pillText: "未配置",
        }));
    }
    else if (options.error || !options.data) {
        body.append(createHeroBanner({
            mod: "error",
            iconSvg: STATUS_ERROR_SVG,
            title: "检测失败",
            subtitle: options.error || "未知错误，请检查网络或代理后重试",
        }));
    }
    else {
        const data = options.data;

        // 1. Hero verdict banner
        let heroMod: "detected" | "not-detected" | "uncertain" | "error" = "uncertain";
        let heroIcon = STATUS_WARN_SVG;
        let headline = "结果不确定";
        let subline = data.abstentionMessage || "信息不足，无法做出可靠判定";
        let pillText = "不确定";

        if (data.status === "detected") {
            heroMod = "detected";
            heroIcon = STATUS_DETECTED_SVG;
            headline = "检出 AI 水印";
            subline = data.providerType === "partner"
                ? `检出来自 ${data.partner || "合作方"} 的内容凭证 / 水印信号`
                : "检出 Google DeepMind SynthID 不可见 AI 水印";
            pillText = data.confidence?.scorePercent !== undefined
                ? `${formatPartnerShort(data)} · ${data.confidence.scorePercent.toFixed(1)}%`
                : formatPartnerShort(data);
        }
        else if (data.status === "not_detected") {
            heroMod = "not-detected";
            heroIcon = STATUS_CLEAN_SVG;
            headline = "未检出 AI 水印";
            subline = "未发现 Google SynthID 或已知合作方水印信号";
            pillText = "未检出";
        }
        else if (data.status === "quota_exceeded") {
            heroMod = "error";
            heroIcon = STATUS_ERROR_SVG;
            headline = "触发频率限制";
            subline = data.quotaError?.retryAfterSeconds
                ? `请等待约 ${data.quotaError.retryAfterSeconds} 秒后再试`
                : "当前账号触发短期上限，请稍后重试";
            pillText = "配额超限";
        }

        body.append(createHeroBanner({
            mod: heroMod,
            iconSvg: heroIcon,
            title: headline,
            subtitle: subline,
            pillText,
        }));

        // 2. Unified Media + Details Card
        const card = document.createElement("div");
        card.className = "sitools-synthid-card";

        const hasPreview = data.modality === "image" && Boolean(data.previewDataUrl);
        const hasHeatmap = hasPreview && Boolean(data.heatmap && data.heatmap.probabilities.length > 0);
        const collapsiblePreview = hasPreview && !hasHeatmap;
        let previewPane: HTMLDivElement | null = null;
        let previewToggleChip: HTMLButtonElement | null = null;
        let previewExpanded = false;

        const togglePreview = (): void => {
            if (!previewPane) {
                return;
            }
            previewExpanded = !previewExpanded;
            previewPane.hidden = !previewExpanded;
            if (previewToggleChip) {
                previewToggleChip.textContent = previewExpanded ? "收起预览" : "预览大图";
            }
        };

        const mediaRow = document.createElement("div");
        mediaRow.className = "sitools-synthid-media-row";

        if (collapsiblePreview && data.previewDataUrl) {
            const thumbBtn = document.createElement("button");
            thumbBtn.type = "button";
            thumbBtn.className = "sitools-synthid-thumb-btn";
            thumbBtn.title = "点击展开 / 收起图片预览";
            const thumbImg = document.createElement("img");
            thumbImg.src = data.previewDataUrl;
            thumbImg.alt = data.fileName;
            const zoomMask = document.createElement("span");
            zoomMask.className = "sitools-synthid-thumb-zoom";
            zoomMask.innerHTML = ICON_EXPAND_SVG;
            thumbBtn.append(thumbImg, zoomMask);
            thumbBtn.addEventListener("click", togglePreview);
            mediaRow.append(thumbBtn);
        }
        else {
            const tile = document.createElement("div");
            tile.className = "sitools-synthid-modality-tile";
            tile.innerHTML = formatModalityIcon(data.modality);
            mediaRow.append(tile);
        }

        const mediaInfo = document.createElement("div");
        mediaInfo.className = "sitools-synthid-media-info";

        const mediaHead = document.createElement("div");
        mediaHead.className = "sitools-synthid-media-head";

        const nameEl = document.createElement("span");
        nameEl.className = "sitools-synthid-filename";
        nameEl.textContent = formatDisplayFileName(data.fileName);
        nameEl.title = data.fileName;

        const specEl = document.createElement("span");
        specEl.className = "sitools-synthid-spec";
        specEl.textContent = `${formatMimeShort(data.mimeType, data.modality)} · ${formatBytes(data.fileSize)}`;
        specEl.title = `${formatModalityLabel(data.modality)} · ${data.mimeType} · ${formatBytes(data.fileSize)}`;

        mediaHead.append(nameEl, specEl);

        const tagsRow = document.createElement("div");
        tagsRow.className = "sitools-synthid-tags";

        if (data.md5) {
            const md5Btn = document.createElement("button");
            md5Btn.type = "button";
            md5Btn.className = "sitools-synthid-chip sitools-synthid-chip--mono sitools-synthid-chip--btn";
            md5Btn.textContent = `MD5 ${data.md5.slice(0, 8)}`;
            md5Btn.title = `点击复制完整 MD5：${data.md5}`;
            md5Btn.addEventListener("click", () => {
                if (!data.md5) {
                    return;
                }
                void navigator.clipboard.writeText(data.md5)
                    .then(() => ui.toast("已复制资源 MD5", "success"))
                    .catch(() => ui.toast("复制失败", "error"));
            });
            tagsRow.append(md5Btn);
        }

        if (data.fromCache) {
            const cacheChip = document.createElement("span");
            cacheChip.className = "sitools-synthid-chip sitools-synthid-chip--cache";
            cacheChip.textContent = data.cachedAt
                ? `缓存命中 · ${formatShortTime(data.cachedAt)}`
                : "缓存命中";
            if (data.cachedAt) {
                cacheChip.title = `本地缓存时间：${new Date(data.cachedAt).toLocaleString()}`;
            }
            tagsRow.append(cacheChip);
        }
        else if (data.cachedAt) {
            const cachedChip = document.createElement("span");
            cachedChip.className = "sitools-synthid-chip";
            cachedChip.textContent = "已缓存";
            cachedChip.title = `缓存时间：${new Date(data.cachedAt).toLocaleString()}`;
            tagsRow.append(cachedChip);
        }

        if (collapsiblePreview) {
            previewToggleChip = document.createElement("button");
            previewToggleChip.type = "button";
            previewToggleChip.className = "sitools-synthid-chip sitools-synthid-chip--btn";
            previewToggleChip.textContent = "预览大图";
            previewToggleChip.addEventListener("click", togglePreview);
            tagsRow.append(previewToggleChip);
        }

        mediaInfo.append(mediaHead, tagsRow);
        mediaRow.append(mediaInfo);
        card.append(mediaRow);

        // Structured key-value details (only when relevant info exists; zero empty holes)
        const kvRows: Array<{ label: string; value: string; progressPercent?: number }> = [];
        if (data.detected) {
            kvRows.push({ label: "水印归属", value: formatPartnerLabel(data) });
        }
        if (data.confidence?.level || data.confidence?.scorePercent !== undefined) {
            const confText = [
                data.confidence.level,
                data.confidence.scorePercent !== undefined
                    ? `${data.confidence.scorePercent.toFixed(2)}%`
                    : "",
            ].filter(Boolean).join(" · ");
            kvRows.push({
                label: "置信度",
                value: confText,
                progressPercent: data.confidence.scorePercent,
            });
        }
        else if (data.modality === "video" && data.hasAudioTrack !== undefined) {
            kvRows.push({
                label: "视频音轨",
                value: data.hasAudioTrack ? "包含可分析音轨" : "无独立音轨",
            });
        }
        if (data.c2pa?.status === "detected") {
            const c2paParts = [data.c2pa.company, data.c2pa.system].filter(Boolean);
            const genAiLabel = data.c2pa.genAiStatus === "created"
                ? "AI 生成"
                : data.c2pa.genAiStatus === "altered"
                    ? "AI 编辑"
                    : data.c2pa.genAiStatus === "no"
                        ? "非 AI"
                        : "";
            if (genAiLabel) {
                c2paParts.push(genAiLabel);
            }
            if (c2paParts.length > 0) {
                kvRows.push({ label: "C2PA 凭证", value: c2paParts.join(" · ") });
            }
        }

        if (kvRows.length > 0) {
            const kvList = document.createElement("div");
            kvList.className = "sitools-synthid-kv-list";
            for (const row of kvRows) {
                const rowEl = document.createElement("div");
                rowEl.className = "sitools-synthid-kv-row";
                const l = document.createElement("span");
                l.className = "sitools-synthid-kv-label";
                l.textContent = row.label;
                const v = document.createElement("span");
                v.className = "sitools-synthid-kv-val";
                v.title = row.value;
                if (row.progressPercent !== undefined && Number.isFinite(row.progressPercent)) {
                    const bar = document.createElement("span");
                    bar.className = "sitools-synthid-conf-bar";
                    const fill = document.createElement("span");
                    fill.className = "sitools-synthid-conf-fill";
                    fill.style.width = `${Math.max(4, Math.min(100, row.progressPercent))}%`;
                    bar.append(fill);
                    v.append(bar);
                }
                v.append(document.createTextNode(row.value));
                rowEl.append(l, v);
                kvList.append(rowEl);
            }
            card.append(kvList);
        }

        // Image preview drawer (collapsed by default) or always-open heatmap stage
        if (hasPreview && data.previewDataUrl) {
            previewPane = document.createElement("div");
            previewPane.className = "sitools-synthid-preview-pane";
            if (collapsiblePreview) {
                previewPane.hidden = true;
            }

            const stage = document.createElement("div");
            stage.className = "sitools-synthid-stage";
            const img = document.createElement("img");
            img.src = data.previewDataUrl;
            img.alt = data.fileName;
            stage.append(img);

            let toggleBtn: HTMLButtonElement | null = null;
            if (hasHeatmap && data.heatmap) {
                const grid = document.createElement("div");
                grid.className = "sitools-synthid-heatmap";
                const rows = data.heatmap.probabilities.length;
                const cols = data.heatmap.probabilities[0]?.length ?? 1;
                grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
                grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

                for (let r = 0; r < rows; r += 1) {
                    const rowProbs = data.heatmap.probabilities[r] ?? [];
                    const rowLabels = data.heatmap.labels[r] ?? [];
                    for (let c = 0; c < cols; c += 1) {
                        const prob = rowProbs[c] ?? 0;
                        const label = rowLabels[c] ?? "uncertain";
                        const cell = document.createElement("div");
                        cell.className = "sitools-synthid-heatmap-cell";
                        cell.style.backgroundColor = heatmapCellColor(prob);
                        cell.title = `区域 (${r + 1}, ${c + 1}) · 概率 ${(prob * 100).toFixed(1)}% · ${label}`;
                        grid.append(cell);
                    }
                }
                stage.append(grid);

                let showHeatmap = true;
                toggleBtn = document.createElement("button");
                toggleBtn.type = "button";
                toggleBtn.className = "sitools-synthid-toggle-btn";
                toggleBtn.dataset.active = "true";
                toggleBtn.textContent = `热力图 ${data.heatmap.gridSize}×${data.heatmap.gridSize}：开`;
                toggleBtn.addEventListener("click", () => {
                    showHeatmap = !showHeatmap;
                    grid.hidden = !showHeatmap;
                    if (toggleBtn) {
                        toggleBtn.dataset.active = String(showHeatmap);
                        toggleBtn.textContent = `热力图 ${data.heatmap!.gridSize}×${data.heatmap!.gridSize}：${showHeatmap ? "开" : "关"}`;
                    }
                });
            }

            previewPane.append(stage);

            if (hasHeatmap) {
                const stageBar = document.createElement("div");
                stageBar.className = "sitools-synthid-stage-bar";

                const legend = document.createElement("div");
                legend.className = "sitools-synthid-legend";
                for (const [color, label] of [
                    ["rgba(239, 68, 68, 0.58)", "检出 >80%"],
                    ["rgba(245, 158, 11, 0.42)", "存疑"],
                    ["rgba(34, 197, 94, 0.3)", "未检出"],
                ] as const) {
                    const item = document.createElement("span");
                    item.className = "sitools-synthid-legend-item";
                    const sw = document.createElement("span");
                    sw.className = "sitools-synthid-legend-swatch";
                    sw.style.backgroundColor = color;
                    item.append(sw, document.createTextNode(label));
                    legend.append(item);
                }
                stageBar.append(legend);
                if (toggleBtn) {
                    stageBar.append(toggleBtn);
                }
                previewPane.append(stageBar);
            }

            card.append(previewPane);
        }

        body.append(card);

        if (data.videoSegments.length > 0) {
            body.append(renderSegmentsBlock("视频画面轨检出时段", data.videoSegments));
        }
        if (data.audioSegments.length > 0) {
            body.append(renderSegmentsBlock("音轨检出时段", data.audioSegments));
        }

        const note = document.createElement("div");
        note.className = "sitools-synthid-note";
        note.textContent = "统计概率仅供参考，二次重编码、裁剪或压缩可能影响检测结果。";
        body.append(note);
    }

    // Footer
    const footer = document.createElement("div");
    footer.className = "sitools-synthid-footer";
    const leftGroup = document.createElement("div");
    leftGroup.className = "sitools-synthid-footer-group";
    const rightGroup = document.createElement("div");
    rightGroup.className = "sitools-synthid-footer-group";

    if (options.notConfigured) {
        const openSettingsBtn = document.createElement("button");
        openSettingsBtn.type = "button";
        openSettingsBtn.className = "sitools-synthid-btn sitools-synthid-btn--primary";
        openSettingsBtn.textContent = "前往设置";
        openSettingsBtn.addEventListener("click", () => {
            closeSynthIdDialog();
            ui.openSettings(`${PLUGIN_NAME}:settings`);
        });
        leftGroup.append(openSettingsBtn);
    }
    else {
        const runLocalDetect = (filePath?: string, forceRefresh = false): void => {
            openSynthIdDialog({
                loading: true,
                loadingLabel: filePath
                    ? "正在重新检测本地文件…"
                    : "请选择本地媒体文件并等待检测…",
            });
            const reqGen = dialogGeneration;
            void siToolsApi.detectSynthIdLocalFile({ filePath, forceRefresh })
                .then(res => {
                    if (dialogGeneration !== reqGen) {
                        return;
                    }
                    if (res.cancelled) {
                        closeSynthIdDialog();
                        return;
                    }
                    if (res.ok && res.data) {
                        const targetPath = res.localFilePath || filePath;
                        openSynthIdDialog({
                            data: res.data,
                            onForceRefresh: targetPath
                                ? () => runLocalDetect(targetPath, true)
                                : undefined,
                        });
                    }
                    else {
                        openSynthIdDialog({
                            error: res.error || "检测失败",
                            notConfigured: res.notConfigured,
                        });
                    }
                })
                .catch(err => {
                    rendererLog.error(`detectSynthIdLocalFile failed: ${String(err)}`);
                    if (dialogGeneration === reqGen) {
                        openSynthIdDialog({ error: "本地文件检测失败" });
                    }
                });
        };

        const localBtn = document.createElement("button");
        localBtn.type = "button";
        localBtn.className = "sitools-synthid-btn";
        localBtn.disabled = Boolean(options.loading);
        localBtn.innerHTML = `${ICON_FOLDER_SVG}<span>本地文件</span>`;
        localBtn.title = "选择本地图片 / 音频 / 视频进行检测";
        localBtn.addEventListener("click", () => runLocalDetect());
        leftGroup.append(localBtn);

        if (options.onForceRefresh && !options.loading) {
            const recheckBtn = document.createElement("button");
            recheckBtn.type = "button";
            recheckBtn.className = "sitools-synthid-btn";
            const label = currentData?.fromCache ? "刷新重测" : "重测";
            recheckBtn.innerHTML = `${ICON_REFRESH_SVG}<span>${label}</span>`;
            recheckBtn.title = currentData?.fromCache ? "忽略本地缓存重新在线检测" : "重新在线检测";
            recheckBtn.addEventListener("click", () => {
                options.onForceRefresh?.();
            });
            leftGroup.append(recheckBtn);
        }
    }

    if (currentData) {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "sitools-synthid-btn sitools-synthid-btn--tint";
        copyBtn.innerHTML = `${ICON_COPY_SVG}<span>复制摘要</span>`;
        copyBtn.addEventListener("click", () => {
            if (!currentData) {
                return;
            }
            const summary = buildSummaryText(currentData);
            void navigator.clipboard.writeText(summary)
                .then(() => ui.toast("已复制检测摘要", "success"))
                .catch(() => ui.toast("复制失败", "error"));
        });
        rightGroup.append(copyBtn);
    }

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "sitools-synthid-btn sitools-synthid-btn--ghost";
    dismissBtn.textContent = "关闭";
    dismissBtn.addEventListener("click", closeSynthIdDialog);
    rightGroup.append(dismissBtn);

    footer.append(leftGroup, rightGroup);
    dialog.append(header, body, footer);

    if (hostEl && gen === dialogGeneration) {
        for (const img of hostEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        hostEl.replaceChildren(dialog);
        dockHandle?.mountControls({
            container: headerActions,
            before: closeBtn,
            dragHandle: header,
        });
        if (options.loading) {
            dockHandle?.setBadge("检测中…", "loading");
            dockHandle?.open();
        }
        else if (options.notConfigured) {
            dockHandle?.setBadge("未配置", "warn");
            if (isNewlyOpened || !dockHandle?.isMinimized()) {
                dockHandle?.open();
            }
        }
        else if (options.error || !options.data) {
            dockHandle?.setBadge("检测失败", "error");
            if (isNewlyOpened || !dockHandle?.isMinimized()) {
                dockHandle?.open();
            }
        }
        else {
            const st = options.data.status;
            if (st === "detected") {
                dockHandle?.setBadge(formatPartnerShort(options.data), "warn");
            }
            else if (st === "not_detected") {
                dockHandle?.setBadge("未检出", "success");
            }
            else if (st === "quota_exceeded") {
                dockHandle?.setBadge("配额超限", "error");
            }
            else {
                dockHandle?.setBadge("不确定", "idle");
            }
            if (isNewlyOpened || !dockHandle?.isMinimized()) {
                dockHandle?.open();
            }
        }
    }
    return gen;
}
