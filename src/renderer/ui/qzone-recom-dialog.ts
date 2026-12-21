import type { CloverStyleHandle } from "clover:renderer";
import type {
    QzoneRecomCommentItem,
    QzoneRecomConfig,
    QzoneRecomFeedItem,
    QzoneRecomMediaItem,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-qzone-recom-styles";

const ICON_BACK = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="12.5 4.5 7 10 12.5 15.5"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><polyline points="16.5 3.8 16.5 7.4 12.9 7.4"/></svg>`;
const ICON_EYE = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 10s2.9-5 7.8-5 7.8 5 7.8 5-2.9 5-7.8 5-7.8-5-7.8-5z"/><circle cx="10" cy="10" r="2.2"/></svg>`;
const ICON_LIKE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 9.2V16H3.8a1 1 0 0 1-1-1v-4.8a1 1 0 0 1 1-1h2.4zm0 0 2.6-5.2A1.4 1.4 0 0 1 11.4 4.6v2.8h4.2a1.6 1.6 0 0 1 1.56 1.96l-1.08 4.9A1.8 1.8 0 0 1 14.32 16H6.2"/></svg>`;
const ICON_LIKE_FILLED = `<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M3.8 8.6A1.4 1.4 0 0 0 2.4 10v5a1.4 1.4 0 0 0 1.4 1.4h1.9V8.6H3.8zm3.3 7.8h7.15a2.1 2.1 0 0 0 2.05-1.64l1.1-4.96a1.9 1.9 0 0 0-1.86-2.32h-3.9V4.6a1.9 1.9 0 0 0-3.58-.88L7.1 8.8v7.6z"/></svg>`;
const ICON_COMMENT = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 9.8a6.3 6.3 0 0 1-9.35 5.52L3.5 16.5l1.18-3.48A6.3 6.3 0 1 1 16.5 9.8z"/></svg>`;
const ICON_SHARE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12.2 4.5 17 9.2l-4.8 4.7v-2.8C7.6 11.1 4.9 12.6 3.5 15.5c.4-4.3 2.9-7.6 8.7-8.2V4.5z"/></svg>`;
const ICON_MORE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><circle cx="4.5" cy="10" r="1.4"/><circle cx="10" cy="10" r="1.4"/><circle cx="15.5" cy="10" r="1.4"/></svg>`;
const ICON_EXTERNAL = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4h5v5"/><path d="M16 4l-7.5 7.5"/><path d="M14 11.5V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5"/></svg>`;
const ICON_BADGE_STAR = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M8 1.8l1.75 3.55 3.92.57-2.84 2.76.67 3.9L8 10.74l-3.5 1.84.67-3.9L2.33 5.92l3.92-.57L8 1.8z"/></svg>`;
const ICON_BADGE_NOTE = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="2.2" width="10" height="11.6" rx="1.8"/><line x1="5.5" y1="6" x2="10.5" y2="6"/><line x1="5.5" y1="9" x2="9" y2="9"/></svg>`;
const ICON_CHEVRON_LEFT = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
const ICON_CHEVRON_RIGHT = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
const ICON_PLAY = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8.5 5.6c0-.86.93-1.4 1.67-.97l9.2 5.4a1.12 1.12 0 0 1 0 1.94l-9.2 5.4A1.12 1.12 0 0 1 8.5 16.4V5.6z"/></svg>`;

const QZONE_RECOM_CSS = `
.sitools-qzone-nav-btn {
    position: relative;
    container-type: size;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    width: 36px;
    height: 36px;
    margin: 0 auto 4px;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--icon_primary, var(--text_primary, #1c1a28));
    cursor: pointer;
    box-sizing: border-box;
    -webkit-app-region: no-drag;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-qzone-nav-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--brand_standard, #0099ff);
}

.sitools-qzone-nav-btn[data-folder-active="true"] {
    background: var(--overlay_active, rgba(0, 153, 255, 0.12));
    color: var(--brand_standard, #0099ff);
}

.sitools-qzone-nav-btn__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    flex-shrink: 0;
}

.sitools-qzone-nav-btn__label {
    display: none;
    font-size: 10px;
    font-weight: 500;
    line-height: 13px;
    white-space: nowrap;
    max-width: 64px;
    overflow: hidden;
    text-overflow: ellipsis;
}

@container (min-height: 50px) {
    .sitools-qzone-nav-btn__label {
        display: block;
    }
}

dialog.sitools-qzone-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    width: min(600px, calc(100vw - 36px));
    max-width: min(600px, calc(100vw - 36px));
    height: min(860px, calc(100vh - 44px));
    max-height: calc(100vh - 44px);
    overflow: visible;
}

dialog.sitools-qzone-dialog[open] {
    display: flex;
}

dialog.sitools-qzone-dialog::backdrop {
    background: rgba(0, 0, 0, 0.48);
    backdrop-filter: blur(2px);
    overscroll-behavior: contain;
}

.sitools-qz-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    border-radius: 14px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #111827);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.08));
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.22), 0 4px 16px rgba(0, 0, 0, 0.1);
    overflow: hidden;
    font-family: inherit;
    user-select: text;
}

body[q-theme="dark"] .sitools-qz-shell,
body.q-theme-tokens-dark .sitools-qz-shell {
    background: var(--bg_top_light, #1b222c);
    color: var(--text_primary, #eef2f7);
    border-color: var(--border_primary, rgba(255, 255, 255, 0.1));
    box-shadow: 0 24px 58px rgba(0, 0, 0, 0.56);
}

.sitools-qz-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 16px 12px 18px;
    border-bottom: 1px solid var(--border_light, rgba(0, 0, 0, 0.07));
    background: var(--bg_top_light, #ffffff);
    flex-shrink: 0;
    user-select: none;
}

body[q-theme="dark"] .sitools-qz-topbar,
body.q-theme-tokens-dark .sitools-qz-topbar {
    background: var(--bg_top_light, #1b222c);
    border-bottom-color: rgba(255, 255, 255, 0.08);
}

.sitools-qz-topbar__left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1;
}

.sitools-qz-topbar__titles {
    min-width: 0;
}

.sitools-qz-topbar__title {
    font-size: 18px;
    font-weight: 700;
    line-height: 24px;
    letter-spacing: -0.01em;
    color: var(--text_primary, #111827);
}

.sitools-qz-topbar__sub {
    margin-top: 2px;
    font-size: 12px;
    line-height: 16px;
    color: var(--text_secondary, #6b7280);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-qz-topbar__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-qz-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 32px;
    height: 32px;
    padding: 0 7px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--icon_primary, #4b5563);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-qz-icon-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_primary, #111827);
}

body[q-theme="dark"] .sitools-qz-icon-btn,
body.q-theme-tokens-dark .sitools-qz-icon-btn {
    color: var(--icon_primary, #b8c4d4);
}

body[q-theme="dark"] .sitools-qz-icon-btn:hover,
body.q-theme-tokens-dark .sitools-qz-icon-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
}

.sitools-qz-icon-btn.is-spinning svg {
    animation: sitools-qz-spin 0.8s linear infinite;
}

@keyframes sitools-qz-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}

.sitools-qz-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    background: var(--bg_bottom_standard, #f5f6f8);
}

body[q-theme="dark"] .sitools-qz-scroll,
body.q-theme-tokens-dark .sitools-qz-scroll {
    background: var(--bg_bottom_standard, #131922);
}

.sitools-qz-scroll::-webkit-scrollbar {
    width: 6px;
}

.sitools-qz-scroll::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: rgba(128, 128, 128, 0.3);
}

.sitools-qz-feed-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px 20px;
}

.sitools-qz-card {
    background: var(--bg_top_light, #ffffff);
    border-radius: 12px;
    padding: 14px 16px 12px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.05));
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
}

.sitools-qz-card:not(.sitools-qz-card--detail) {
    content-visibility: auto;
    contain-intrinsic-size: auto 420px;
}

body[q-theme="dark"] .sitools-qz-card,
body.q-theme-tokens-dark .sitools-qz-card {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.06);
    box-shadow: none;
}

.sitools-qz-card--detail {
    border-radius: 0;
    border: none;
    border-bottom: 8px solid var(--bg_bottom_standard, #f2f3f5);
    box-shadow: none;
    padding: 16px 18px 14px;
}

body[q-theme="dark"] .sitools-qz-card--detail,
body.q-theme-tokens-dark .sitools-qz-card--detail {
    border-bottom-color: var(--bg_bottom_standard, #131922);
}

.sitools-qz-author {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
}

.sitools-qz-avatar {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    overflow: hidden;
    background: rgba(64, 167, 227, 0.16);
    color: var(--brand_standard, #0099ff);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    font-weight: 600;
    flex-shrink: 0;
}

.sitools-qz-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}

.sitools-qz-author__info {
    flex: 1;
    min-width: 0;
}

.sitools-qz-author__name {
    font-size: 14.5px;
    font-weight: 600;
    line-height: 20px;
    color: #365787;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

body[q-theme="dark"] .sitools-qz-author__name,
body.q-theme-tokens-dark .sitools-qz-author__name {
    color: #82b8f5;
}

.sitools-qz-author__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 1px;
    font-size: 11.5px;
    line-height: 15px;
    color: var(--text_secondary, #8c95a3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-qz-content {
    font-size: 14.5px;
    line-height: 1.58;
    color: var(--text_primary, #111827);
    white-space: pre-wrap;
    word-break: break-word;
    margin-bottom: 10px;
}

.sitools-qz-em {
    display: inline-block;
    width: 20px;
    height: 20px;
    vertical-align: -4px;
    margin: 0 1px;
    object-fit: contain;
}

.sitools-qz-media {
    margin-bottom: 10px;
}

.sitools-qz-media--single {
    display: inline-block;
    max-width: 100%;
}

.sitools-qz-media--single .sitools-qz-media-item {
    position: relative;
    display: inline-block;
    border-radius: 10px;
    overflow: hidden;
    max-width: min(380px, 100%);
    max-height: 400px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    cursor: zoom-in;
}

.sitools-qz-media--single .sitools-qz-media-item.is-video-placeholder {
    width: 260px;
    height: 168px;
    background: linear-gradient(135deg, #252c38, #161b24);
}

.sitools-qz-media--single .sitools-qz-media-item img {
    display: block;
    max-width: 100%;
    max-height: 400px;
    width: auto;
    height: auto;
    object-fit: contain;
}

.sitools-qz-media--single .sitools-qz-media-item[data-qz-locked-size="1"] img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.sitools-qz-media-item img:not([src]),
.sitools-qz-cmt-img:not([src]) {
    opacity: 0;
}

.sitools-qz-media--grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    max-width: 400px;
}

.sitools-qz-media--grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    max-width: 460px;
}

.sitools-qz-media--grid-2 .sitools-qz-media-item,
.sitools-qz-media--grid-3 .sitools-qz-media-item {
    position: relative;
    aspect-ratio: 1 / 1;
    border-radius: 8px;
    overflow: hidden;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.05));
    cursor: zoom-in;
}

.sitools-qz-media--grid-2 .sitools-qz-media-item img,
.sitools-qz-media--grid-3 .sitools-qz-media-item img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.18s ease;
}

.sitools-qz-media-item:hover img {
    transform: scale(1.02);
}

.sitools-qz-video-badge {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.2);
    pointer-events: none;
}

.sitools-qz-video-badge__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.62);
    color: #ffffff;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
    padding-left: 2px;
    box-sizing: border-box;
}

.sitools-qz-actions-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 0 8px;
    user-select: none;
    flex-wrap: wrap;
}

.sitools-qz-meta-left {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    min-width: 0;
}

.sitools-qz-views {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--text_secondary, #8c95a3);
    font-variant-numeric: tabular-nums;
}

.sitools-qz-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 7px;
    border-radius: 5px;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 16px;
}

.sitools-qz-badge--recom {
    background: rgba(245, 166, 35, 0.14);
    color: #c57e10;
}

body[q-theme="dark"] .sitools-qz-badge--recom,
body.q-theme-tokens-dark .sitools-qz-badge--recom {
    background: rgba(245, 166, 35, 0.18);
    color: #f3b84e;
}

.sitools-qz-badge--contrib {
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.055));
    color: var(--text_secondary, #5b6573);
}

body[q-theme="dark"] .sitools-qz-badge--contrib,
body.q-theme-tokens-dark .sitools-qz-badge--contrib {
    background: rgba(255, 255, 255, 0.08);
    color: #a6b4c4;
}

.sitools-qz-badge--cat {
    background: rgba(64, 167, 227, 0.1);
    color: var(--brand_standard, #168acd);
}

.sitools-qz-act-btns {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
}

.sitools-qz-act-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 8px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--text_secondary, #5b6573);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-qz-act-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_primary, #111827);
}

body[q-theme="dark"] .sitools-qz-act-btn,
body.q-theme-tokens-dark .sitools-qz-act-btn {
    color: #9ba8b8;
}

body[q-theme="dark"] .sitools-qz-act-btn:hover,
body.q-theme-tokens-dark .sitools-qz-act-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
}

.sitools-qz-act-btn.is-liked {
    color: #ef4444 !important;
}

.sitools-qz-preview-cmts {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding-top: 6px;
    border-top: 1px solid var(--border_light, rgba(0, 0, 0, 0.05));
}

body[q-theme="dark"] .sitools-qz-preview-cmts,
body.q-theme-tokens-dark .sitools-qz-preview-cmts {
    border-top-color: rgba(255, 255, 255, 0.06);
}

.sitools-qz-preview-line {
    font-size: 13px;
    line-height: 1.5;
    color: var(--text_primary, #1f2937);
    word-break: break-word;
}

.sitools-qz-preview-user {
    color: #365787;
    font-weight: 500;
}

body[q-theme="dark"] .sitools-qz-preview-user,
body.q-theme-tokens-dark .sitools-qz-preview-user {
    color: #82b8f5;
}

.sitools-qz-preview-more {
    align-self: flex-start;
    margin-top: 2px;
    padding: 2px 0;
    border: none;
    background: transparent;
    color: #365787;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
}

body[q-theme="dark"] .sitools-qz-preview-more,
body.q-theme-tokens-dark .sitools-qz-preview-more {
    color: #70baf5;
}

.sitools-qz-preview-more:hover {
    text-decoration: underline;
}

.sitools-qz-fake-input {
    margin-top: 8px;
    width: 100%;
    height: 32px;
    padding: 0 12px;
    border: none;
    border-radius: 16px;
    background: var(--fill_light_primary, #f3f4f6);
    color: var(--text_secondary, #8c95a3);
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease;
}

.sitools-qz-fake-input:hover {
    background: var(--overlay_hover, #e5e7eb);
}

body[q-theme="dark"] .sitools-qz-fake-input,
body.q-theme-tokens-dark .sitools-qz-fake-input {
    background: rgba(255, 255, 255, 0.06);
    color: #7c8b9c;
}

body[q-theme="dark"] .sitools-qz-fake-input:hover,
body.q-theme-tokens-dark .sitools-qz-fake-input:hover {
    background: rgba(255, 255, 255, 0.1);
}

/* 详情页评论区 */
.sitools-qz-detail-cmts {
    background: var(--bg_top_light, #ffffff);
    padding: 14px 18px 20px;
}

body[q-theme="dark"] .sitools-qz-detail-cmts,
body.q-theme-tokens-dark .sitools-qz-detail-cmts {
    background: var(--bg_top_light, #1b222c);
}

.sitools-qz-detail-cmts__title {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text_secondary, #6b7280);
    margin-bottom: 12px;
}

.sitools-qz-cmt-item {
    display: flex;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border_light, rgba(0, 0, 0, 0.05));
}

body[q-theme="dark"] .sitools-qz-cmt-item,
body.q-theme-tokens-dark .sitools-qz-cmt-item {
    border-bottom-color: rgba(255, 255, 255, 0.06);
}

.sitools-qz-cmt-item:last-child {
    border-bottom: none;
}

.sitools-qz-cmt-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    overflow: hidden;
    background: rgba(64, 167, 227, 0.16);
    color: var(--brand_standard, #0099ff);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 600;
    flex-shrink: 0;
}

.sitools-qz-cmt-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}

.sitools-qz-cmt-body {
    flex: 1;
    min-width: 0;
}

.sitools-qz-cmt-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.sitools-qz-cmt-head-left {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
}

.sitools-qz-cmt-name {
    font-size: 13.5px;
    font-weight: 600;
    color: #365787;
}

body[q-theme="dark"] .sitools-qz-cmt-name,
body.q-theme-tokens-dark .sitools-qz-cmt-name {
    color: #82b8f5;
}

.sitools-qz-cmt-time {
    font-size: 11.5px;
    color: var(--text_secondary, #9ca3af);
    font-variant-numeric: tabular-nums;
}

.sitools-qz-cmt-like {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 12px;
    color: var(--text_secondary, #9ca3af);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}

.sitools-qz-cmt-text {
    margin-top: 4px;
    font-size: 14px;
    line-height: 1.52;
    color: var(--text_primary, #1f2937);
    white-space: pre-wrap;
    word-break: break-word;
    cursor: pointer;
}

.sitools-qz-cmt-imgs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
}

.sitools-qz-cmt-img {
    width: 84px;
    height: 84px;
    border-radius: 6px;
    object-fit: cover;
    cursor: zoom-in;
}

.sitools-qz-replies {
    margin-top: 8px;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--fill_light_primary, #f5f6f8);
    display: flex;
    flex-direction: column;
    gap: 8px;
}

body[q-theme="dark"] .sitools-qz-replies,
body.q-theme-tokens-dark .sitools-qz-replies {
    background: rgba(255, 255, 255, 0.045);
}

.sitools-qz-reply-row {
    display: flex;
    gap: 8px;
}

.sitools-qz-reply-avatar {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    overflow: hidden;
    background: rgba(64, 167, 227, 0.16);
    flex-shrink: 0;
    margin-top: 1px;
}

.sitools-qz-reply-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}

.sitools-qz-reply-body {
    flex: 1;
    min-width: 0;
}

.sitools-qz-reply-text {
    margin-top: 2px;
    font-size: 13px;
    line-height: 1.48;
    color: var(--text_primary, #1f2937);
    word-break: break-word;
}

/* 详情页底部评论输入框 */
.sitools-qz-composer {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 14px 12px;
    border-top: 1px solid var(--border_light, rgba(0, 0, 0, 0.07));
    background: var(--bg_top_light, #ffffff);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-qz-composer,
body.q-theme-tokens-dark .sitools-qz-composer {
    background: var(--bg_top_light, #1b222c);
    border-top-color: rgba(255, 255, 255, 0.08);
}

.sitools-qz-composer__reply-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--text_secondary, #6b7280);
    padding: 0 4px;
}

.sitools-qz-composer__reply-cancel {
    border: none;
    background: transparent;
    color: var(--brand_standard, #0099ff);
    font-size: 12px;
    cursor: pointer;
    padding: 0 4px;
}

.sitools-qz-composer__row {
    display: flex;
    align-items: center;
    gap: 8px;
}

.sitools-qz-composer__input {
    flex: 1;
    height: 36px;
    padding: 0 14px;
    border-radius: 18px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.1));
    background: var(--fill_light_primary, #f3f4f6);
    color: var(--text_primary, #111827);
    font-size: 13.5px;
    outline: none;
    box-sizing: border-box;
}

.sitools-qz-composer__input:focus {
    border-color: var(--brand_standard, #0099ff);
    background: var(--bg_top_light, #ffffff);
}

body[q-theme="dark"] .sitools-qz-composer__input,
body.q-theme-tokens-dark .sitools-qz-composer__input {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: #eef2f7;
}

.sitools-qz-composer__send {
    height: 36px;
    padding: 0 16px;
    border: none;
    border-radius: 18px;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
    transition: opacity 0.14s ease;
}

.sitools-qz-composer__send:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

/* 底部加载状态 / 空状态 */
.sitools-qz-footer-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 20px 16px 26px;
    text-align: center;
    color: var(--text_secondary, #6b7280);
    font-size: 13px;
}

.sitools-qz-load-btn {
    height: 34px;
    padding: 0 20px;
    border-radius: 17px;
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.12));
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #111827);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease;
}

.sitools-qz-load-btn:hover:not(:disabled) {
    border-color: var(--brand_standard, #0099ff);
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-qz-load-btn,
body.q-theme-tokens-dark .sitools-qz-load-btn {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.14);
    color: #dbe4ef;
}

.sitools-qz-error {
    margin: 24px 16px;
    padding: 18px 16px;
    border-radius: 12px;
    background: var(--bg_top_light, #ffffff);
    border: 1px solid rgba(239, 68, 68, 0.28);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    font-size: 13.5px;
    color: var(--text_primary, #1f2937);
}

/* 卡片右上角更多菜单 */
.sitools-qz-menu {
    position: fixed;
    z-index: 10050;
    min-width: 148px;
    padding: 5px;
    border-radius: 10px;
    background: var(--bg_top_light, #ffffff);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.1));
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
    display: flex;
    flex-direction: column;
    gap: 2px;
}

body[q-theme="dark"] .sitools-qz-menu,
body.q-theme-tokens-dark .sitools-qz-menu {
    background: #232d3b;
    border-color: rgba(255, 255, 255, 0.12);
}

.sitools-qz-menu__item {
    height: 32px;
    padding: 0 10px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text_primary, #1f2937);
    font-size: 13px;
    text-align: left;
    cursor: pointer;
}

.sitools-qz-menu__item:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-qz-menu__item:hover,
body.q-theme-tokens-dark .sitools-qz-menu__item:hover {
    background: rgba(255, 255, 255, 0.08);
}

/* 全屏图片/视频灯箱 */
.sitools-qz-lightbox {
    position: absolute;
    inset: 0;
    z-index: 30;
    background: rgba(0, 0, 0, 0.88);
    backdrop-filter: blur(4px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 46px 52px 54px;
    box-sizing: border-box;
    user-select: none;
}

.sitools-qz-lightbox__media {
    max-width: 100%;
    max-height: 100%;
    border-radius: 8px;
    object-fit: contain;
    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5);
}

.sitools-qz-lightbox__top {
    position: absolute;
    top: 12px;
    left: 16px;
    right: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: rgba(255, 255, 255, 0.88);
    font-size: 13px;
}

.sitools-qz-lightbox__btn {
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.14);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.14s ease;
}

.sitools-qz-lightbox__btn:hover {
    background: rgba(255, 255, 255, 0.26);
}

.sitools-qz-lightbox__nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

.sitools-qz-lightbox__nav--prev { left: 10px; }
.sitools-qz-lightbox__nav--next { right: 10px; }

.sitools-qz-lightbox__bottom {
    position: absolute;
    bottom: 14px;
    display: flex;
    gap: 10px;
}

.sitools-qz-lightbox__pill {
    height: 30px;
    padding: 0 14px;
    border: none;
    border-radius: 15px;
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
    font-size: 12.5px;
    cursor: pointer;
}

.sitools-qz-lightbox__pill:hover {
    background: rgba(255, 255, 255, 0.28);
}
`;

function formatCount(num: number): string {
    if (!Number.isFinite(num) || num <= 0) {
        return "";
    }
    if (num >= 100_000_000) {
        return `${(num / 100_000_000).toFixed(1).replace(/\.0$/, "")}亿`;
    }
    if (num >= 10_000) {
        return `${(num / 10_000).toFixed(1).replace(/\.0$/, "")}万`;
    }
    return String(num);
}

function formatTimestamp(sec: number): string {
    if (!Number.isFinite(sec) || sec <= 0) {
        return "";
    }
    const d = new Date(sec * 1000);
    if (Number.isNaN(d.getTime())) {
        return "";
    }
    const now = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    if (d.getFullYear() === now.getFullYear()) {
        return `${mm}-${dd} ${hh}:${mi}`;
    }
    return `${d.getFullYear()}-${mm}-${dd} ${hh}:${mi}`;
}

function appendRichText(container: HTMLElement, rawText: string): void {
    const text = rawText || "";
    const regex = /\[em\](e\d+)\[\/em\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null = regex.exec(text);
    while (match !== null) {
        if (match.index > lastIndex) {
            container.append(document.createTextNode(text.slice(lastIndex, match.index)));
        }
        const emId = match[1]!;
        const img = document.createElement("img");
        img.className = "sitools-qz-em";
        img.src = `https://qzonestyle.gtimg.cn/qzone/em/${emId}@2x.gif`;
        img.alt = `[${emId}]`;
        img.loading = "lazy";
        img.decoding = "async";
        img.onerror = () => {
            if (!img.dataset.fallback) {
                img.dataset.fallback = "1";
                img.src = `https://qzonestyle.gtimg.cn/qzone/em/${emId}.gif`;
            }
            else {
                img.replaceWith(document.createTextNode(""));
            }
        };
        container.append(img);
        lastIndex = match.index + match[0].length;
        match = regex.exec(text);
    }
    if (lastIndex < text.length) {
        container.append(document.createTextNode(text.slice(lastIndex)));
    }
}

function createAvatar(avatarUrl: string, nickname: string, className: string): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = className;
    const fallbackChar = (nickname || "Q").slice(0, 1).toUpperCase();
    if (avatarUrl) {
        const img = document.createElement("img");
        img.src = avatarUrl;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        img.onerror = () => {
            img.remove();
            wrap.textContent = fallbackChar;
        };
        wrap.append(img);
    }
    else {
        wrap.textContent = fallbackChar;
    }
    return wrap;
}

async function copyTextSafe(text: string, successTip: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text);
        ui.toast(successTip, "success");
    }
    catch {
        ui.toast("复制失败，请手动复制", "error");
    }
}

const MAX_LIVE_FEEDS = 35;
const MAX_CLOSED_CACHE_FEEDS = 15;
const MEDIA_VIEWPORT_MARGIN = "550px 0px";

/**
 * 将 Qzone 列表卡片里的超高分辨率原图/大图 (如 !/b 1600×2844) 按显示容器降档为合适缩略图，
 * 避免解码位图与 GPU 纹理暴涨；点击打开灯箱时仍保留原始 originUrl 高清原图。
 */
function resolveQzoneListThumbUrl(
    rawUrl: string,
    mode: "single" | "grid-2" | "grid-3" | "comment",
): string {
    const clean = (rawUrl || "").trim();
    if (!clean) {
        return "";
    }
    if (!/qpic\.cn|photo\.store\.qq\.com/i.test(clean)) {
        return clean;
    }
    const specMatch = clean.match(/!\/([a-zA-Z0-9_]+)(?=[&#?]|$)/);
    if (!specMatch) {
        return clean;
    }
    const curSpec = specMatch[1]!.toLowerCase();
    // 3 列九宫格 (<=148px) 与评论小图 (84px) 使用 !/m (短边 200px，位图仅 ~0.25 MB)
    if (mode === "grid-3" || mode === "comment") {
        if (curSpec === "b" || curSpec === "c" || curSpec === "r" || curSpec === "s" || curSpec === "d" || curSpec === "e" || curSpec === "f" || curSpec === "w") {
            return clean.replace(/!\/[a-zA-Z0-9_]+(?=[&#?]|$)/, "!/m");
        }
        return clean;
    }
    // 单图 (<=380×400) 与 2 列网格 (<=197×197) 将 !/b 等大图降档到 !/c (短边 640px，兼顾高分屏清晰度且省 3~6 倍显存)
    if (curSpec === "b" || curSpec === "r" || curSpec === "s" || curSpec === "d" || curSpec === "e" || curSpec === "f" || curSpec === "w") {
        return clean.replace(/!\/[a-zA-Z0-9_]+(?=[&#?]|$)/, "!/c");
    }
    return clean;
}

function attachLazyMediaHandlers(img: HTMLImageElement, thumbUrl: string, fallbackUrl: string, lockCellOnLoad?: HTMLElement): void {
    img.dataset.qzSrc = thumbUrl;
    if (fallbackUrl && fallbackUrl !== thumbUrl) {
        img.dataset.qzFallbackSrc = fallbackUrl;
    }
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
        if (lockCellOnLoad && !lockCellOnLoad.dataset.qzLockedSize && img.naturalWidth > 0 && img.naturalHeight > 0) {
            const rect = img.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                lockCellOnLoad.style.width = `${Math.round(rect.width)}px`;
                lockCellOnLoad.style.height = `${Math.round(rect.height)}px`;
                lockCellOnLoad.dataset.qzLockedSize = "1";
            }
        }
    };
    img.onerror = () => {
        const fb = img.dataset.qzFallbackSrc;
        if (fb && img.getAttribute("src") && img.dataset.qzSrc !== fb) {
            img.dataset.qzSrc = fb;
            delete img.dataset.qzFallbackSrc;
            img.src = fb;
        }
    };
}

function unloadMediaSrcKeepDataset(root: ParentNode | null): void {
    if (!root) {
        return;
    }
    for (const video of root.querySelectorAll("video")) {
        try {
            video.pause();
            video.removeAttribute("src");
            video.removeAttribute("poster");
            video.load();
        }
        catch {}
    }
    for (const img of root.querySelectorAll<HTMLImageElement>("img[data-qz-src]")) {
        if (img.getAttribute("src")) {
            img.removeAttribute("src");
        }
    }
}

function releaseMediaNodes(root: ParentNode | null): void {
    if (!root) {
        return;
    }
    for (const video of root.querySelectorAll("video")) {
        try {
            video.pause();
            video.removeAttribute("src");
            video.removeAttribute("poster");
            video.load();
        }
        catch {}
    }
    for (const img of root.querySelectorAll("img")) {
        img.onerror = null;
        img.onload = null;
        img.removeAttribute("src");
    }
}

export class QzoneRecomDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private shellEl: HTMLDivElement | null = null;
    private scrollEl: HTMLDivElement | null = null;
    private feedListEl: HTMLDivElement | null = null;
    private footerEl: HTMLDivElement | null = null;
    private refreshBtnEl: HTMLButtonElement | null = null;
    private loadMoreBtnEl: HTMLButtonElement | null = null;
    private activeMenuEl: HTMLDivElement | null = null;
    private lightboxEl: HTMLDivElement | null = null;
    private sentinelObserver: IntersectionObserver | null = null;
    private mediaObserver: IntersectionObserver | null = null;
    private menuListenerBound = false;

    private config: QzoneRecomConfig;
    private onOpenChange?: (open: boolean) => void;

    // 列表状态
    private title = "空友爱看";
    private subtitle = "发现更多空友们主动贡献的优质说说。";
    private footerText = "";
    private feeds: QzoneRecomFeedItem[] = [];
    private feedIds = new Set<string>();
    private attachInfo = "";
    private refreshId = "";
    private hasMore = true;
    private loadingFeeds = false;
    private listError = "";
    private savedListScrollTop = 0;

    // 详情状态
    private viewMode: "list" | "detail" = "list";
    private detailFeed: QzoneRecomFeedItem | null = null;
    private detailComments: QzoneRecomCommentItem[] = [];
    private detailAttachInfo = "";
    private detailHasMore = false;
    private loadingDetail = false;
    private detailError = "";
    private replyTarget: { commentId: string; uin: string; nickname: string } | null = null;
    private sendingComment = false;

    private readonly onGlobalMouseDown = (e: MouseEvent): void => {
        if (this.activeMenuEl && e.target instanceof Node && !this.activeMenuEl.contains(e.target)) {
            this.closeContextMenu();
        }
    };

    constructor(config: QzoneRecomConfig, onOpenChange?: (open: boolean) => void) {
        this.config = config;
        this.onOpenChange = onOpenChange;
    }

    ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(QZONE_RECOM_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record"],
            });
        }
    }

    updateConfig(next: QzoneRecomConfig): void {
        this.config = next;
    }

    isOpen(): boolean {
        return Boolean(this.dialogEl?.open);
    }

    open(): void {
        this.ensureStyle();
        const dlg = this.ensureDialog();
        const wasOpen = dlg.open;
        this.dockHandle?.open();
        if (!wasOpen) {
            this.onOpenChange?.(true);
        }
        this.render();
        if (this.feeds.length === 0 && !this.loadingFeeds) {
            void this.loadFeeds(true);
        }
    }

    close(): void {
        this.closeContextMenu();
        this.closeLightbox();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
    }

    toggle(): void {
        if (this.dockHandle?.isMinimized()) {
            this.dockHandle.restore();
            return;
        }
        if (this.isOpen()) {
            this.close();
        }
        else {
            this.open();
        }
    }

    dispose(): void {
        this.closeContextMenu();
        this.closeLightbox();
        this.disconnectSentinel();
        this.disconnectMediaObserver();
        this.clearShellDom();
        this.feeds = [];
        this.feedIds.clear();
        this.detailFeed = null;
        this.detailComments = [];
        this.dockHandle?.destroy();
        this.dockHandle = null;
        if (this.dialogEl) {
            if (this.dialogEl.open) {
                this.dialogEl.close();
            }
            this.dialogEl.remove();
            this.dialogEl = null;
            this.shellEl = null;
        }
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private disconnectSentinel(): void {
        this.sentinelObserver?.disconnect();
        this.sentinelObserver = null;
    }

    private disconnectMediaObserver(): void {
        this.mediaObserver?.disconnect();
        this.mediaObserver = null;
    }

    private ensureMediaObserver(): IntersectionObserver | null {
        if (!this.scrollEl || !this.isOpen() || this.dockHandle?.isMinimized()) {
            return null;
        }
        if (this.mediaObserver) {
            return this.mediaObserver;
        }
        this.mediaObserver = new IntersectionObserver(
            entries => {
                if (!this.isOpen() || this.dockHandle?.isMinimized()) {
                    return;
                }
                for (const entry of entries) {
                    const img = entry.target as HTMLImageElement;
                    const desiredSrc = img.dataset.qzSrc;
                    if (!desiredSrc) {
                        continue;
                    }
                    if (entry.isIntersecting) {
                        if (img.getAttribute("src") !== desiredSrc) {
                            img.src = desiredSrc;
                        }
                    }
                    else if (img.getAttribute("src")) {
                        // 离开视口缓冲带后立即释放解码位图与 GPU 纹理，保持占位尺寸不抖动
                        const cell = img.parentElement;
                        if (
                            cell
                            && cell.classList.contains("sitools-qz-media-item")
                            && !cell.dataset.qzLockedSize
                            && img.complete
                            && img.naturalWidth > 0
                        ) {
                            const rect = img.getBoundingClientRect();
                            if (rect.width > 0 && rect.height > 0) {
                                cell.style.width = `${Math.round(rect.width)}px`;
                                cell.style.height = `${Math.round(rect.height)}px`;
                                cell.dataset.qzLockedSize = "1";
                            }
                        }
                        img.removeAttribute("src");
                    }
                }
            },
            {
                root: this.scrollEl,
                rootMargin: MEDIA_VIEWPORT_MARGIN,
            },
        );
        return this.mediaObserver;
    }

    private observeLazyMediaIn(root: ParentNode | null): void {
        if (!root) {
            return;
        }
        const obs = this.ensureMediaObserver();
        if (!obs) {
            return;
        }
        for (const img of root.querySelectorAll<HTMLImageElement>("img[data-qz-src]")) {
            obs.observe(img);
        }
    }

    private clearShellDom(): void {
        this.disconnectSentinel();
        this.disconnectMediaObserver();
        releaseMediaNodes(this.shellEl);
        this.shellEl?.replaceChildren();
        this.scrollEl = null;
        this.feedListEl = null;
        this.footerEl = null;
        this.refreshBtnEl = null;
        this.loadMoreBtnEl = null;
    }

    private ensureDialog(): HTMLDialogElement {
        if (this.dialogEl && this.dialogEl.isConnected) {
            return this.dialogEl;
        }
        const dlg = document.createElement("dialog");
        dlg.className = "sitools-qzone-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-qz-shell";
        dlg.append(shell);

        dlg.addEventListener("click", e => {
            if (e.target === dlg) {
                this.close();
            }
        });
        dlg.addEventListener("cancel", e => {
            if (this.lightboxEl) {
                e.preventDefault();
                this.closeLightbox();
                return;
            }
            if (this.viewMode === "detail") {
                e.preventDefault();
                this.backToList();
            }
        });
        dlg.addEventListener("close", () => {
            this.dockHandle?.notifyClosed();
            this.closeContextMenu();
            this.closeLightbox();
            this.clearShellDom();
            this.viewMode = "list";
            this.detailFeed = null;
            this.detailComments = [];
            this.detailAttachInfo = "";
            this.detailHasMore = false;
            this.detailError = "";
            this.replyTarget = null;
            this.savedListScrollTop = 0;
            if (this.feeds.length > MAX_CLOSED_CACHE_FEEDS) {
                this.feeds = this.feeds.slice(-MAX_CLOSED_CACHE_FEEDS);
                this.feedIds = new Set(this.feeds.map(f => f.feedId));
            }
            this.onOpenChange?.(false);
        });

        document.body.append(dlg);
        this.dialogEl = dlg;
        this.shellEl = shell;
        this.dockHandle = createDockableWindow({
            id: "qzone-recom",
            title: "空友爱看",
            iconSvg: ICON_BADGE_STAR,
            element: dlg,
            sideWidth: "540px",
            cornerWidth: "460px",
            onClose: () => this.close(),
            onMinimizedChange: minimized => {
                if (!this.isOpen()) {
                    return;
                }
                if (minimized) {
                    if (this.scrollEl) {
                        this.savedListScrollTop = this.scrollEl.scrollTop;
                    }
                    this.closeContextMenu();
                    this.closeLightbox();
                    this.disconnectMediaObserver();
                    unloadMediaSrcKeepDataset(this.shellEl);
                }
                else {
                    this.disconnectMediaObserver();
                    if (this.scrollEl) {
                        this.observeLazyMediaIn(this.scrollEl);
                    }
                }
            },
            onEscape: () => {
                if (this.lightboxEl) {
                    this.closeLightbox();
                    return;
                }
                if (this.activeMenuEl) {
                    this.closeContextMenu();
                    return;
                }
                if (this.viewMode === "detail") {
                    this.backToList();
                    return;
                }
                this.close();
            },
        });
        return dlg;
    }

    private closeContextMenu(): void {
        this.activeMenuEl?.remove();
        this.activeMenuEl = null;
        if (this.menuListenerBound) {
            document.removeEventListener("mousedown", this.onGlobalMouseDown, true);
            this.menuListenerBound = false;
        }
    }

    private closeLightbox(): void {
        if (this.lightboxEl) {
            releaseMediaNodes(this.lightboxEl);
            this.lightboxEl.remove();
            this.lightboxEl = null;
        }
    }

    private openLightbox(items: QzoneRecomMediaItem[], startIndex: number): void {
        if (!this.shellEl || items.length === 0) {
            return;
        }
        this.closeLightbox();
        let currentIdx = Math.max(0, Math.min(items.length - 1, startIndex));

        const overlay = document.createElement("div");
        overlay.className = "sitools-qz-lightbox";

        const renderSlide = (): void => {
            releaseMediaNodes(overlay);
            overlay.replaceChildren();
            const item = items[currentIdx]!;

            const top = document.createElement("div");
            top.className = "sitools-qz-lightbox__top";
            const counter = document.createElement("span");
            counter.textContent = items.length > 1 ? `${currentIdx + 1} / ${items.length}` : "媒体预览";
            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.className = "sitools-qz-lightbox__btn";
            closeBtn.innerHTML = ICON_CLOSE;
            closeBtn.addEventListener("click", () => this.closeLightbox());
            top.append(counter, closeBtn);

            if (item.type === "video" && item.videoUrl) {
                const video = document.createElement("video");
                video.className = "sitools-qz-lightbox__media";
                video.src = item.videoUrl;
                video.poster = item.thumbUrl;
                video.controls = true;
                video.autoplay = true;
                overlay.append(top, video);
            }
            else {
                const img = document.createElement("img");
                img.className = "sitools-qz-lightbox__media";
                img.src = item.originUrl || item.thumbUrl;
                img.alt = "";
                img.addEventListener("click", e => e.stopPropagation());
                overlay.append(top, img);
            }

            if (items.length > 1) {
                const prevBtn = document.createElement("button");
                prevBtn.type = "button";
                prevBtn.className = "sitools-qz-lightbox__nav sitools-qz-lightbox__nav--prev";
                prevBtn.innerHTML = ICON_CHEVRON_LEFT;
                prevBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    currentIdx = (currentIdx - 1 + items.length) % items.length;
                    renderSlide();
                });

                const nextBtn = document.createElement("button");
                nextBtn.type = "button";
                nextBtn.className = "sitools-qz-lightbox__nav sitools-qz-lightbox__nav--next";
                nextBtn.innerHTML = ICON_CHEVRON_RIGHT;
                nextBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    currentIdx = (currentIdx + 1) % items.length;
                    renderSlide();
                });
                overlay.append(prevBtn, nextBtn);
            }

            const bottom = document.createElement("div");
            bottom.className = "sitools-qz-lightbox__bottom";
            const copyUrlBtn = document.createElement("button");
            copyUrlBtn.type = "button";
            copyUrlBtn.className = "sitools-qz-lightbox__pill";
            copyUrlBtn.textContent = "复制图片链接";
            copyUrlBtn.addEventListener("click", e => {
                e.stopPropagation();
                void copyTextSafe(item.originUrl || item.thumbUrl, "已复制图片链接");
            });

            const openBrowserBtn = document.createElement("button");
            openBrowserBtn.type = "button";
            openBrowserBtn.className = "sitools-qz-lightbox__pill";
            openBrowserBtn.textContent = "浏览器打开";
            openBrowserBtn.addEventListener("click", e => {
                e.stopPropagation();
                void siToolsApi.openExternalUrl(item.originUrl || item.thumbUrl);
            });
            bottom.append(copyUrlBtn, openBrowserBtn);
            overlay.append(bottom);
        };

        overlay.addEventListener("click", e => {
            if (e.target === overlay) {
                this.closeLightbox();
            }
        });

        renderSlide();
        this.shellEl.append(overlay);
        this.lightboxEl = overlay;
    }

    private openFeedMenu(anchor: HTMLElement, feed: QzoneRecomFeedItem): void {
        this.closeContextMenu();
        const menu = document.createElement("div");
        menu.className = "sitools-qz-menu";

        const addItem = (label: string, onClick: () => void): void => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sitools-qz-menu__item";
            btn.textContent = label;
            btn.addEventListener("click", () => {
                this.closeContextMenu();
                onClick();
            });
            menu.append(btn);
        };

        if (feed.content) {
            addItem("复制说说文案", () => {
                void copyTextSafe(feed.content, "已复制说说文案");
            });
        }
        if (feed.feedUrl) {
            addItem("复制说说链接", () => {
                void copyTextSafe(feed.feedUrl, "已复制说说链接");
            });
            addItem("在浏览器打开", () => {
                void siToolsApi.openExternalUrl(feed.feedUrl);
            });
        }
        if (feed.uin) {
            addItem(`复制 QQ (${feed.uin})`, () => {
                void copyTextSafe(feed.uin, "已复制对方 QQ 号");
            });
        }

        const rect = anchor.getBoundingClientRect();
        document.body.append(menu);
        const menuRect = menu.getBoundingClientRect();
        const left = Math.max(8, Math.min(window.innerWidth - menuRect.width - 8, rect.right - menuRect.width));
        const top = Math.min(window.innerHeight - menuRect.height - 8, rect.bottom + 4);
        menu.style.left = `${Math.round(left)}px`;
        menu.style.top = `${Math.round(top)}px`;
        this.activeMenuEl = menu;
        if (!this.menuListenerBound) {
            document.addEventListener("mousedown", this.onGlobalMouseDown, true);
            this.menuListenerBound = true;
        }
    }

    private syncListChrome(): void {
        if (this.refreshBtnEl && this.viewMode === "list") {
            this.refreshBtnEl.classList.toggle("is-spinning", this.loadingFeeds);
        }
        if (this.loadMoreBtnEl) {
            this.loadMoreBtnEl.disabled = this.loadingFeeds;
            this.loadMoreBtnEl.textContent = this.loadingFeeds ? "正在加载更多..." : "加载更多动态";
        }
    }

    private updateListFooterAndSentinel(): void {
        if (!this.footerEl || !this.scrollEl) {
            return;
        }
        this.disconnectSentinel();
        this.footerEl.replaceChildren();
        this.loadMoreBtnEl = null;

        if (this.hasMore) {
            const moreBtn = document.createElement("button");
            moreBtn.type = "button";
            moreBtn.className = "sitools-qz-load-btn";
            moreBtn.disabled = this.loadingFeeds;
            moreBtn.textContent = this.loadingFeeds ? "正在加载更多..." : "加载更多动态";
            moreBtn.addEventListener("click", () => void this.loadFeeds(false));
            this.footerEl.append(moreBtn);
            this.loadMoreBtnEl = moreBtn;

            if (this.config.autoLoadMore && !this.loadingFeeds) {
                const scrollRoot = this.scrollEl;
                this.sentinelObserver = new IntersectionObserver(
                    entries => {
                        if (entries.some(e => e.isIntersecting) && !this.loadingFeeds && this.hasMore && this.isOpen()) {
                            void this.loadFeeds(false);
                        }
                    },
                    { root: scrollRoot, rootMargin: "240px" },
                );
                this.sentinelObserver.observe(this.footerEl);
            }
        }
        else {
            this.footerEl.textContent = this.footerText || "暂时没有更多推荐动态啦";
        }
    }

    private appendFeedsIncrementally(newItems: QzoneRecomFeedItem[]): void {
        if (!this.feedListEl || !this.scrollEl) {
            this.render();
            return;
        }

        if (newItems.length > 0) {
            const frag = document.createDocumentFragment();
            const addedCards: HTMLElement[] = [];
            for (const item of newItems) {
                const card = this.buildFeedCard(item, false);
                addedCards.push(card);
                frag.append(card);
            }
            this.feedListEl.append(frag);
            for (const card of addedCards) {
                this.observeLazyMediaIn(card);
            }
        }

        // 限制列表窗口上限，避免无限滚动导致 DOM 与解码图像无限膨胀
        if (this.feeds.length > MAX_LIVE_FEEDS) {
            const excess = this.feeds.length - MAX_LIVE_FEEDS;
            const removedFeeds = this.feeds.splice(0, excess);
            for (const rf of removedFeeds) {
                this.feedIds.delete(rf.feedId);
            }
            let removedHeight = 0;
            const listGap = 10;
            for (let i = 0; i < excess; i += 1) {
                const firstCard = this.feedListEl.firstElementChild as HTMLElement | null;
                if (!firstCard) {
                    break;
                }
                removedHeight += firstCard.offsetHeight + listGap;
                releaseMediaNodes(firstCard);
                firstCard.remove();
            }
            if (removedHeight > 0 && this.scrollEl.scrollTop > 0) {
                this.scrollEl.scrollTop = Math.max(0, this.scrollEl.scrollTop - removedHeight);
            }
        }

        this.syncListChrome();
        this.updateListFooterAndSentinel();
    }

    private syncLikeButtons(feed: QzoneRecomFeedItem): void {
        if (!this.shellEl) {
            return;
        }
        const safeId = CSS.escape(feed.feedId);
        const buttons = this.shellEl.querySelectorAll<HTMLButtonElement>(
            `.sitools-qz-card[data-feed-id="${safeId}"] .sitools-qz-act-btn[data-action="like"]`,
        );
        for (const btn of buttons) {
            btn.className = feed.isLiked ? "sitools-qz-act-btn is-liked" : "sitools-qz-act-btn";
            btn.title = feed.isLiked ? "取消点赞" : "点赞";
            btn.innerHTML = `${feed.isLiked ? ICON_LIKE_FILLED : ICON_LIKE}<span>${formatCount(feed.likeCount) || "赞"}</span>`;
        }
    }

    private async loadFeeds(reset: boolean): Promise<void> {
        if (this.loadingFeeds) {
            return;
        }
        this.loadingFeeds = true;
        if (reset) {
            this.listError = "";
            this.attachInfo = "";
            this.refreshId = "";
            this.hasMore = true;
            if (this.feeds.length === 0) {
                this.render();
            }
            else {
                this.syncListChrome();
            }
        }
        else {
            this.disconnectSentinel();
            this.syncListChrome();
        }

        let succeeded = false;
        const newlyAdded: QzoneRecomFeedItem[] = [];
        try {
            const res = await siToolsApi.getQzoneRecomFeeds({
                attachInfo: reset ? "" : this.attachInfo,
                refreshId: reset ? "" : this.refreshId,
                filterAds: this.config.filterAds,
            });
            if (!res.ok) {
                this.listError = res.error || "拉取空友爱看动态失败";
                if (!reset) {
                    ui.toast(this.listError, "error");
                }
                return;
            }

            if (res.title)
                this.title = res.title;
            if (res.subtitle)
                this.subtitle = res.subtitle;
            if (res.footerText)
                this.footerText = res.footerText;
            this.attachInfo = res.attachInfo;
            this.refreshId = res.refreshId;
            this.hasMore = res.hasMore;

            if (reset) {
                this.feeds = [];
                this.feedIds.clear();
                this.savedListScrollTop = 0;
            }

            for (const item of res.feeds) {
                if (!this.feedIds.has(item.feedId)) {
                    this.feedIds.add(item.feedId);
                    this.feeds.push(item);
                    newlyAdded.push(item);
                }
            }
            if (!reset && newlyAdded.length === 0 && !res.attachInfo) {
                this.hasMore = false;
            }
            this.listError = "";
            succeeded = true;
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            rendererLog.warn(`loadFeeds error: ${msg}`);
            this.listError = msg || "拉取空友爱看动态失败";
        }
        finally {
            this.loadingFeeds = false;
            if (!this.isOpen()) {
                return;
            }
            if (!reset && this.viewMode === "list" && this.feedListEl?.isConnected) {
                this.appendFeedsIncrementally(newlyAdded);
            }
            else {
                this.render({ scrollToTop: reset && succeeded });
            }
        }
    }

    private openDetail(feed: QzoneRecomFeedItem, focusInput = false): void {
        const scrollEl = this.shellEl?.querySelector<HTMLElement>(".sitools-qz-scroll");
        if (scrollEl && this.viewMode === "list") {
            this.savedListScrollTop = scrollEl.scrollTop;
        }
        this.viewMode = "detail";
        this.detailFeed = feed;
        this.detailComments = [...feed.comments];
        this.detailAttachInfo = "";
        this.detailHasMore = false;
        this.detailError = "";
        this.replyTarget = null;
        this.render({ scrollToTop: true });
        if (focusInput) {
            requestAnimationFrame(() => {
                this.shellEl?.querySelector<HTMLInputElement>(".sitools-qz-composer__input")?.focus();
            });
        }
        void this.loadDetail(true);
    }

    private backToList(): void {
        this.closeContextMenu();
        this.viewMode = "list";
        this.replyTarget = null;
        this.render({ scrollToTop: true });
        requestAnimationFrame(() => {
            const scrollEl = this.shellEl?.querySelector<HTMLElement>(".sitools-qz-scroll");
            if (scrollEl) {
                scrollEl.scrollTop = this.savedListScrollTop;
            }
        });
    }

    private async loadDetail(reset: boolean, scrollToTop = false): Promise<void> {
        if (!this.detailFeed || this.loadingDetail) {
            return;
        }
        const targetFeed = this.detailFeed;
        if (!targetFeed.unionIdBase64) {
            return;
        }

        this.loadingDetail = true;
        if (reset) {
            this.detailError = "";
        }
        this.render();

        let succeeded = false;
        try {
            const res = await siToolsApi.getQzoneFeedDetail({
                feedId: targetFeed.feedId,
                uin: targetFeed.uin,
                appid: targetFeed.appid,
                createdAt: targetFeed.createdAt,
                unionIdBase64: targetFeed.unionIdBase64,
                recomInfoBase64: targetFeed.recomInfoBase64,
                attachInfo: reset ? "" : this.detailAttachInfo,
            });

            if (this.detailFeed?.feedId !== targetFeed.feedId) {
                return;
            }

            if (!res.ok || !res.feed) {
                this.detailError = res.error || "加载详情失败";
                return;
            }

            const mergedFeed: QzoneRecomFeedItem = {
                ...targetFeed,
                ...res.feed,
                unionIdBase64: res.feed.unionIdBase64 || targetFeed.unionIdBase64,
                recomInfoBase64: res.feed.recomInfoBase64 || targetFeed.recomInfoBase64,
                badgeText: res.feed.badgeText || targetFeed.badgeText,
                badgeKind: res.feed.badgeKind !== "none" ? res.feed.badgeKind : targetFeed.badgeKind,
                category: res.feed.category || targetFeed.category,
            };
            this.detailFeed = mergedFeed;

            // 同步更新列表中的计数
            const idx = this.feeds.findIndex(f => f.feedId === mergedFeed.feedId);
            if (idx >= 0) {
                this.feeds[idx] = {
                    ...this.feeds[idx]!,
                    likeCount: mergedFeed.likeCount,
                    isLiked: mergedFeed.isLiked,
                    commentCount: mergedFeed.commentCount,
                    viewCount: mergedFeed.viewCount || this.feeds[idx]!.viewCount,
                    shareCount: mergedFeed.shareCount || this.feeds[idx]!.shareCount,
                };
            }

            if (reset) {
                this.detailComments = [...res.feed.comments];
            }
            else {
                const seen = new Set(this.detailComments.map(c => `${c.id}:${c.uin}:${c.createdAt}`));
                for (const c of res.feed.comments) {
                    const key = `${c.id}:${c.uin}:${c.createdAt}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        this.detailComments.push(c);
                    }
                }
            }

            this.detailAttachInfo = res.attachInfo;
            this.detailHasMore = Boolean(
                res.attachInfo && this.detailComments.length < mergedFeed.commentCount,
            );
            this.detailError = "";
            succeeded = true;
        }
        catch (err) {
            this.detailError = err instanceof Error ? err.message : String(err);
        }
        finally {
            this.loadingDetail = false;
            if (this.isOpen() && this.viewMode === "detail") {
                this.render({ scrollToTop: scrollToTop && succeeded });
            }
        }
    }

    private async toggleLike(feed: QzoneRecomFeedItem): Promise<void> {
        const nextLike = !feed.isLiked;
        const prevLiked = feed.isLiked;
        const prevCount = feed.likeCount;

        // 乐观更新
        const applyState = (liked: boolean, count: number): void => {
            feed.isLiked = liked;
            feed.likeCount = Math.max(0, count);
            if (this.detailFeed?.feedId === feed.feedId) {
                this.detailFeed.isLiked = liked;
                this.detailFeed.likeCount = Math.max(0, count);
            }
            const listItem = this.feeds.find(f => f.feedId === feed.feedId);
            if (listItem && listItem !== feed) {
                listItem.isLiked = liked;
                listItem.likeCount = Math.max(0, count);
            }
        };

        applyState(nextLike, prevCount + (nextLike ? 1 : -1));
        this.syncLikeButtons(feed);

        const res = await siToolsApi.likeQzoneFeed({
            feedId: feed.feedId,
            uin: feed.uin,
            appid: feed.appid,
            feedUrl: feed.feedUrl,
            like: nextLike,
        });
        if (!res.ok) {
            applyState(prevLiked, prevCount);
            this.syncLikeButtons(feed);
            ui.toast(res.error || "点赞失败", "error");
        }
        else {
            ui.toast(nextLike ? "已点赞" : "已取消点赞", "success");
        }
    }

    private async submitComment(rawText: string): Promise<void> {
        const feed = this.detailFeed;
        const content = rawText.trim();
        if (!feed || !content || this.sendingComment) {
            return;
        }
        this.sendingComment = true;
        this.render();

        try {
            const res = await siToolsApi.commentQzoneFeed({
                feedId: feed.feedId,
                hostUin: feed.uin,
                appid: feed.appid,
                content,
                replyCommentId: this.replyTarget?.commentId,
                replyTargetUin: this.replyTarget?.uin,
            });
            if (!res.ok) {
                ui.toast(res.error || "发送评论失败", "error");
                return;
            }
            ui.toast(res.message || "评论已发送", "success");
            this.replyTarget = null;
            feed.commentCount += 1;
            await this.loadDetail(true);
        }
        catch (err) {
            ui.toast(err instanceof Error ? err.message : "发送评论失败", "error");
        }
        finally {
            this.sendingComment = false;
            this.render();
        }
    }

    private buildFeedCard(feed: QzoneRecomFeedItem, isDetail: boolean): HTMLElement {
        const card = document.createElement("article");
        card.className = isDetail ? "sitools-qz-card sitools-qz-card--detail" : "sitools-qz-card";
        card.dataset.feedId = feed.feedId;

        // 1. 作者头
        const authorRow = document.createElement("div");
        authorRow.className = "sitools-qz-author";
        const avatar = createAvatar(feed.avatarUrl, feed.nickname, "sitools-qz-avatar");

        const authorInfo = document.createElement("div");
        authorInfo.className = "sitools-qz-author__info";
        const nameEl = document.createElement("div");
        nameEl.className = "sitools-qz-author__name";
        nameEl.textContent = feed.nickname;
        const metaEl = document.createElement("div");
        metaEl.className = "sitools-qz-author__meta";
        const metaParts: string[] = [];
        const timeStr = formatTimestamp(feed.createdAt);
        if (timeStr)
            metaParts.push(timeStr);
        if (feed.deviceName)
            metaParts.push(feed.deviceName);
        metaEl.textContent = metaParts.join(" · ");
        authorInfo.append(nameEl);
        if (metaParts.length > 0) {
            authorInfo.append(metaEl);
        }

        const moreBtn = document.createElement("button");
        moreBtn.type = "button";
        moreBtn.className = "sitools-qz-icon-btn";
        moreBtn.title = "更多操作";
        moreBtn.innerHTML = ICON_MORE;
        moreBtn.addEventListener("click", e => {
            e.stopPropagation();
            this.openFeedMenu(moreBtn, feed);
        });

        authorRow.append(avatar, authorInfo, moreBtn);
        card.append(authorRow);

        // 2. 正文内容
        if (feed.content) {
            const contentEl = document.createElement("div");
            contentEl.className = "sitools-qz-content";
            appendRichText(contentEl, feed.content);
            if (!isDetail) {
                contentEl.style.cursor = "pointer";
                contentEl.addEventListener("click", () => this.openDetail(feed));
            }
            card.append(contentEl);
        }

        // 3. 图片/视频网格
        if (feed.media.length > 0) {
            const mediaWrap = document.createElement("div");
            const count = feed.media.length;
            const thumbMode: "single" | "grid-2" | "grid-3" = count === 1
                ? "single"
                : count === 2 || count === 4
                    ? "grid-2"
                    : "grid-3";
            const gridCls = thumbMode === "single"
                ? "sitools-qz-media sitools-qz-media--single"
                : thumbMode === "grid-2"
                    ? "sitools-qz-media sitools-qz-media--grid-2"
                    : "sitools-qz-media sitools-qz-media--grid-3";
            mediaWrap.className = gridCls;

            feed.media.slice(0, 9).forEach((m, idx) => {
                const cell = document.createElement("div");
                cell.className = "sitools-qz-media-item";
                const rawThumbUrl = m.thumbUrl || m.originUrl;
                const listThumbUrl = resolveQzoneListThumbUrl(rawThumbUrl, thumbMode);
                if (listThumbUrl) {
                    if (thumbMode === "single" && m.width > 0 && m.height > 0) {
                        const scale = Math.min(1, 380 / m.width, 400 / m.height);
                        const boxW = Math.max(80, Math.round(m.width * scale));
                        const boxH = Math.max(80, Math.round(m.height * scale));
                        cell.style.width = `${boxW}px`;
                        cell.style.height = `${boxH}px`;
                        cell.dataset.qzLockedSize = "1";
                    }
                    const img = document.createElement("img");
                    img.alt = "";
                    attachLazyMediaHandlers(img, listThumbUrl, rawThumbUrl, thumbMode === "single" ? cell : undefined);
                    cell.append(img);
                }
                else if (m.type === "video") {
                    cell.classList.add("is-video-placeholder");
                }
                if (m.type === "video") {
                    const badge = document.createElement("div");
                    badge.className = "sitools-qz-video-badge";
                    const playCircle = document.createElement("span");
                    playCircle.className = "sitools-qz-video-badge__btn";
                    playCircle.innerHTML = ICON_PLAY;
                    badge.append(playCircle);
                    cell.append(badge);
                }
                cell.addEventListener("click", e => {
                    e.stopPropagation();
                    this.openLightbox(feed.media, idx);
                });
                mediaWrap.append(cell);
            });
            card.append(mediaWrap);
        }

        // 4. 浏览量 / 标签 / 点赞评论转发栏
        const actionBar = document.createElement("div");
        actionBar.className = "sitools-qz-actions-bar";

        const metaLeft = document.createElement("div");
        metaLeft.className = "sitools-qz-meta-left";
        if (feed.viewCount > 0) {
            const views = document.createElement("span");
            views.className = "sitools-qz-views";
            views.innerHTML = `${ICON_EYE}<span>${formatCount(feed.viewCount)}</span>`;
            metaLeft.append(views);
        }
        if (feed.badgeText) {
            const badge = document.createElement("span");
            badge.className = feed.badgeKind === "contrib"
                ? "sitools-qz-badge sitools-qz-badge--contrib"
                : "sitools-qz-badge sitools-qz-badge--recom";
            const badgeIcon = feed.badgeKind === "contrib" ? ICON_BADGE_NOTE : ICON_BADGE_STAR;
            const displayBadge = !isDetail && feed.badgeText.includes("已投稿")
                ? "空友投稿"
                : feed.badgeText;
            badge.innerHTML = `${badgeIcon}<span></span>`;
            badge.querySelector("span")!.textContent = displayBadge;
            metaLeft.append(badge);
        }
        if (feed.category) {
            const cat = document.createElement("span");
            cat.className = "sitools-qz-badge sitools-qz-badge--cat";
            cat.textContent = feed.category;
            metaLeft.append(cat);
        }

        const actBtns = document.createElement("div");
        actBtns.className = "sitools-qz-act-btns";

        const likeBtn = document.createElement("button");
        likeBtn.type = "button";
        likeBtn.dataset.action = "like";
        likeBtn.className = feed.isLiked ? "sitools-qz-act-btn is-liked" : "sitools-qz-act-btn";
        likeBtn.title = feed.isLiked ? "取消点赞" : "点赞";
        likeBtn.innerHTML = `${feed.isLiked ? ICON_LIKE_FILLED : ICON_LIKE}<span>${formatCount(feed.likeCount) || "赞"}</span>`;
        likeBtn.addEventListener("click", e => {
            e.stopPropagation();
            void this.toggleLike(feed);
        });

        const cmtBtn = document.createElement("button");
        cmtBtn.type = "button";
        cmtBtn.className = "sitools-qz-act-btn";
        cmtBtn.title = "查看全部评论";
        cmtBtn.innerHTML = `${ICON_COMMENT}<span>${formatCount(feed.commentCount) || "评论"}</span>`;
        cmtBtn.addEventListener("click", e => {
            e.stopPropagation();
            if (isDetail) {
                this.shellEl?.querySelector<HTMLInputElement>(".sitools-qz-composer__input")?.focus();
            }
            else {
                this.openDetail(feed);
            }
        });

        const shareBtn = document.createElement("button");
        shareBtn.type = "button";
        shareBtn.className = "sitools-qz-act-btn";
        shareBtn.title = "复制动态分享链接";
        shareBtn.innerHTML = `${ICON_SHARE}<span>${formatCount(feed.shareCount) || "分享"}</span>`;
        shareBtn.addEventListener("click", e => {
            e.stopPropagation();
            const shareText = feed.feedUrl
                ? `${feed.nickname}：${feed.content ? `${feed.content.slice(0, 80)} ` : ""}${feed.feedUrl}`
                : feed.content;
            void copyTextSafe(shareText, "已复制动态分享链接");
        });

        actBtns.append(likeBtn, cmtBtn, shareBtn);
        actionBar.append(metaLeft, actBtns);
        card.append(actionBar);

        // 5. 列表卡片内联预览评论（前 3 条 + 查看更多评论 + 说点什么吧...）
        if (!isDetail) {
            if (feed.comments.length > 0) {
                const cmtWrap = document.createElement("div");
                cmtWrap.className = "sitools-qz-preview-cmts";

                let shownLines = 0;
                for (const cmt of feed.comments) {
                    if (shownLines >= 3)
                        break;
                    const line = document.createElement("div");
                    line.className = "sitools-qz-preview-line";
                    const userSpan = document.createElement("span");
                    userSpan.className = "sitools-qz-preview-user";
                    userSpan.textContent = cmt.nickname;
                    line.append(userSpan, document.createTextNode("："));
                    appendRichText(line, cmt.content);
                    cmtWrap.append(line);
                    shownLines += 1;

                    if (cmt.images.length > 0) {
                        const imgRow = document.createElement("div");
                        imgRow.className = "sitools-qz-cmt-imgs";
                        for (const imgUrl of cmt.images.slice(0, 2)) {
                            const im = document.createElement("img");
                            im.className = "sitools-qz-cmt-img";
                            im.alt = "";
                            attachLazyMediaHandlers(im, resolveQzoneListThumbUrl(imgUrl, "comment"), imgUrl);
                            im.addEventListener("click", e => {
                                e.stopPropagation();
                                this.openLightbox(
                                    [{ type: "image", thumbUrl: imgUrl, originUrl: imgUrl, width: 0, height: 0 }],
                                    0,
                                );
                            });
                            imgRow.append(im);
                        }
                        cmtWrap.append(imgRow);
                    }

                    for (const rep of cmt.replies) {
                        if (shownLines >= 3)
                            break;
                        const repLine = document.createElement("div");
                        repLine.className = "sitools-qz-preview-line";
                        const rUser = document.createElement("span");
                        rUser.className = "sitools-qz-preview-user";
                        rUser.textContent = rep.nickname;
                        repLine.append(rUser);
                        if (rep.targetNickname) {
                            repLine.append(document.createTextNode(" 回复 "));
                            const tUser = document.createElement("span");
                            tUser.className = "sitools-qz-preview-user";
                            tUser.textContent = rep.targetNickname;
                            repLine.append(tUser);
                        }
                        repLine.append(document.createTextNode("："));
                        appendRichText(repLine, rep.content);
                        cmtWrap.append(repLine);
                        shownLines += 1;
                    }
                }

                if (feed.commentCount > shownLines || feed.comments.length > 0) {
                    const moreCmtBtn = document.createElement("button");
                    moreCmtBtn.type = "button";
                    moreCmtBtn.className = "sitools-qz-preview-more";
                    moreCmtBtn.textContent = feed.commentCount > shownLines
                        ? `查看更多评论 (共 ${feed.commentCount} 条)`
                        : "查看详情与评论";
                    moreCmtBtn.addEventListener("click", () => this.openDetail(feed));
                    cmtWrap.append(moreCmtBtn);
                }
                card.append(cmtWrap);
            }

            const fakeInput = document.createElement("button");
            fakeInput.type = "button";
            fakeInput.className = "sitools-qz-fake-input";
            fakeInput.textContent = "说点什么吧...";
            fakeInput.addEventListener("click", () => this.openDetail(feed, true));
            card.append(fakeInput);
        }

        return card;
    }

    private buildDetailComments(): HTMLElement {
        const sec = document.createElement("section");
        sec.className = "sitools-qz-detail-cmts";

        const head = document.createElement("div");
        head.className = "sitools-qz-detail-cmts__title";
        const total = this.detailFeed?.commentCount ?? this.detailComments.length;
        head.textContent = `全部评论${total > 0 ? ` (${total})` : ""}`;
        sec.append(head);

        if (this.detailError) {
            const errEl = document.createElement("div");
            errEl.className = "sitools-qz-error";
            errEl.textContent = this.detailError;
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "sitools-qz-load-btn";
            retryBtn.textContent = "重试";
            retryBtn.addEventListener("click", () => void this.loadDetail(true));
            errEl.append(retryBtn);
            sec.append(errEl);
        }

        if (this.detailComments.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.textContent = this.loadingDetail ? "正在加载评论..." : "还没有评论，来说点什么吧";
            sec.append(empty);
            return sec;
        }

        for (const cmt of this.detailComments) {
            const row = document.createElement("div");
            row.className = "sitools-qz-cmt-item";
            const av = createAvatar(cmt.avatarUrl, cmt.nickname, "sitools-qz-cmt-avatar");
            const body = document.createElement("div");
            body.className = "sitools-qz-cmt-body";

            const cHead = document.createElement("div");
            cHead.className = "sitools-qz-cmt-head";
            const left = document.createElement("div");
            left.className = "sitools-qz-cmt-head-left";
            const nameEl = document.createElement("span");
            nameEl.className = "sitools-qz-cmt-name";
            nameEl.textContent = cmt.nickname;
            const timeEl = document.createElement("span");
            timeEl.className = "sitools-qz-cmt-time";
            timeEl.textContent = formatTimestamp(cmt.createdAt);
            left.append(nameEl, timeEl);
            cHead.append(left);

            if (cmt.likeCount > 0) {
                const likeBadge = document.createElement("span");
                likeBadge.className = "sitools-qz-cmt-like";
                likeBadge.innerHTML = `<span>${formatCount(cmt.likeCount)}</span>${ICON_LIKE}`;
                cHead.append(likeBadge);
            }

            const textEl = document.createElement("div");
            textEl.className = "sitools-qz-cmt-text";
            textEl.title = "点击回复该评论";
            appendRichText(textEl, cmt.content);
            textEl.addEventListener("click", () => {
                this.replyTarget = {
                    commentId: cmt.id,
                    uin: cmt.uin,
                    nickname: cmt.nickname,
                };
                this.render();
                requestAnimationFrame(() => {
                    this.shellEl?.querySelector<HTMLInputElement>(".sitools-qz-composer__input")?.focus();
                });
            });

            body.append(cHead, textEl);

            if (cmt.images.length > 0) {
                const imgRow = document.createElement("div");
                imgRow.className = "sitools-qz-cmt-imgs";
                for (const imgUrl of cmt.images) {
                    const im = document.createElement("img");
                    im.className = "sitools-qz-cmt-img";
                    im.alt = "";
                    attachLazyMediaHandlers(im, resolveQzoneListThumbUrl(imgUrl, "comment"), imgUrl);
                    im.addEventListener("click", () => {
                        this.openLightbox(
                            cmt.images.map(u => ({
                                type: "image",
                                thumbUrl: u,
                                originUrl: u,
                                width: 0,
                                height: 0,
                            })),
                            cmt.images.indexOf(imgUrl),
                        );
                    });
                    imgRow.append(im);
                }
                body.append(imgRow);
            }

            if (cmt.replies.length > 0) {
                const repWrap = document.createElement("div");
                repWrap.className = "sitools-qz-replies";
                for (const rep of cmt.replies) {
                    const rRow = document.createElement("div");
                    rRow.className = "sitools-qz-reply-row";
                    const rAv = createAvatar(rep.avatarUrl, rep.nickname, "sitools-qz-reply-avatar");
                    const rBody = document.createElement("div");
                    rBody.className = "sitools-qz-reply-body";

                    const rHead = document.createElement("div");
                    rHead.className = "sitools-qz-cmt-head";
                    const rLeft = document.createElement("div");
                    rLeft.className = "sitools-qz-cmt-head-left";
                    const rName = document.createElement("span");
                    rName.className = "sitools-qz-cmt-name";
                    rName.textContent = rep.nickname;
                    const rTime = document.createElement("span");
                    rTime.className = "sitools-qz-cmt-time";
                    rTime.textContent = formatTimestamp(rep.createdAt);
                    rLeft.append(rName, rTime);
                    rHead.append(rLeft);
                    if (rep.likeCount > 0) {
                        const rLike = document.createElement("span");
                        rLike.className = "sitools-qz-cmt-like";
                        rLike.innerHTML = `<span>${formatCount(rep.likeCount)}</span>${ICON_LIKE}`;
                        rHead.append(rLike);
                    }

                    const rText = document.createElement("div");
                    rText.className = "sitools-qz-reply-text";
                    if (rep.targetNickname && rep.targetUin !== cmt.uin) {
                        rText.append(document.createTextNode("回复 "));
                        const tSpan = document.createElement("span");
                        tSpan.className = "sitools-qz-preview-user";
                        tSpan.textContent = rep.targetNickname;
                        rText.append(tSpan, document.createTextNode("："));
                    }
                    appendRichText(rText, rep.content);
                    rBody.append(rHead, rText);
                    rRow.append(rAv, rBody);
                    repWrap.append(rRow);
                }
                body.append(repWrap);
            }

            row.append(av, body);
            sec.append(row);
        }

        if (this.detailHasMore || this.loadingDetail) {
            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sitools-qz-load-btn";
            btn.disabled = this.loadingDetail;
            btn.textContent = this.loadingDetail ? "正在加载评论..." : "加载更多评论";
            btn.addEventListener("click", () => void this.loadDetail(false));
            foot.append(btn);
            sec.append(foot);
        }

        return sec;
    }

    private render(options?: { scrollToTop?: boolean }): void {
        if (!this.shellEl || !this.isOpen()) {
            return;
        }

        const prevScroll = this.shellEl.querySelector<HTMLElement>(".sitools-qz-scroll");
        const preserveScrollTop = options?.scrollToTop ? 0 : (prevScroll?.scrollTop ?? 0);
        const prevInputVal = this.shellEl.querySelector<HTMLInputElement>(".sitools-qz-composer__input")?.value ?? "";

        this.clearShellDom();

        // 1. 顶部栏
        const topbar = document.createElement("header");
        topbar.className = "sitools-qz-topbar";

        const left = document.createElement("div");
        left.className = "sitools-qz-topbar__left";

        if (this.viewMode === "detail") {
            const backBtn = document.createElement("button");
            backBtn.type = "button";
            backBtn.className = "sitools-qz-icon-btn";
            backBtn.innerHTML = `${ICON_BACK}<span>返回</span>`;
            backBtn.addEventListener("click", () => this.backToList());

            const titleWrap = document.createElement("div");
            titleWrap.className = "sitools-qz-topbar__titles";
            const t = document.createElement("div");
            t.className = "sitools-qz-topbar__title";
            t.textContent = "详情";
            titleWrap.append(t);
            left.append(backBtn, titleWrap);
        }
        else {
            const titleWrap = document.createElement("div");
            titleWrap.className = "sitools-qz-topbar__titles";
            const t = document.createElement("div");
            t.className = "sitools-qz-topbar__title";
            t.textContent = this.title;
            const s = document.createElement("div");
            s.className = "sitools-qz-topbar__sub";
            s.textContent = this.subtitle;
            titleWrap.append(t, s);
            left.append(titleWrap);
        }

        const actions = document.createElement("div");
        actions.className = "sitools-qz-topbar__actions";

        if (this.viewMode === "detail" && this.detailFeed?.feedUrl) {
            const extBtn = document.createElement("button");
            extBtn.type = "button";
            extBtn.className = "sitools-qz-icon-btn";
            extBtn.title = "在浏览器打开原动态";
            extBtn.innerHTML = ICON_EXTERNAL;
            extBtn.addEventListener("click", () => {
                if (this.detailFeed?.feedUrl) {
                    void siToolsApi.openExternalUrl(this.detailFeed.feedUrl);
                }
            });
            actions.append(extBtn);
        }

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = (this.viewMode === "list" ? this.loadingFeeds : this.loadingDetail)
            ? "sitools-qz-icon-btn is-spinning"
            : "sitools-qz-icon-btn";
        refreshBtn.title = "刷新";
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", () => {
            if (this.viewMode === "detail") {
                void this.loadDetail(true, true);
            }
            else {
                void this.loadFeeds(true);
            }
        });

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-qz-icon-btn";
        closeBtn.title = "关闭 (Esc)";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());

        actions.append(refreshBtn, closeBtn);
        topbar.append(left, actions);
        this.shellEl.append(topbar);
        this.dockHandle?.mountControls({
            container: actions,
            before: closeBtn,
            dragHandle: topbar,
            sheetSurface: "topbar",
        });
        this.refreshBtnEl = refreshBtn;

        // 2. 主滚动内容区
        const scroll = document.createElement("div");
        scroll.className = "sitools-qz-scroll";
        this.scrollEl = scroll;

        if (this.viewMode === "detail" && this.detailFeed) {
            scroll.append(
                this.buildFeedCard(this.detailFeed, true),
                this.buildDetailComments(),
            );
            this.shellEl.append(scroll);

            // 详情页底部评论输入栏
            const composer = document.createElement("div");
            composer.className = "sitools-qz-composer";
            if (this.replyTarget) {
                const rBar = document.createElement("div");
                rBar.className = "sitools-qz-composer__reply-bar";
                const rLbl = document.createElement("span");
                rLbl.textContent = `正在回复 ${this.replyTarget.nickname}`;
                const rCancel = document.createElement("button");
                rCancel.type = "button";
                rCancel.className = "sitools-qz-composer__reply-cancel";
                rCancel.textContent = "取消";
                rCancel.addEventListener("click", () => {
                    this.replyTarget = null;
                    this.render();
                });
                rBar.append(rLbl, rCancel);
                composer.append(rBar);
            }

            const row = document.createElement("div");
            row.className = "sitools-qz-composer__row";
            const input = document.createElement("input");
            input.type = "text";
            input.className = "sitools-qz-composer__input";
            input.placeholder = this.replyTarget
                ? `回复 ${this.replyTarget.nickname}...`
                : "说点什么吧...";
            input.value = prevInputVal;
            input.disabled = this.sendingComment;

            const sendBtn = document.createElement("button");
            sendBtn.type = "button";
            sendBtn.className = "sitools-qz-composer__send";
            sendBtn.textContent = this.sendingComment ? "发送中" : "发送";
            sendBtn.disabled = this.sendingComment || !input.value.trim();

            input.addEventListener("input", () => {
                sendBtn.disabled = this.sendingComment || !input.value.trim();
            });
            input.addEventListener("keydown", e => {
                if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                    e.preventDefault();
                    if (input.value.trim()) {
                        const val = input.value;
                        input.value = "";
                        void this.submitComment(val);
                    }
                }
            });
            sendBtn.addEventListener("click", () => {
                if (input.value.trim()) {
                    const val = input.value;
                    input.value = "";
                    void this.submitComment(val);
                }
            });

            row.append(input, sendBtn);
            composer.append(row);
            this.shellEl.append(composer);
        }
        else {
            if (this.listError && this.feeds.length === 0) {
                const errBox = document.createElement("div");
                errBox.className = "sitools-qz-error";
                const msg = document.createElement("div");
                msg.textContent = this.listError;
                const retryBtn = document.createElement("button");
                retryBtn.type = "button";
                retryBtn.className = "sitools-qz-load-btn";
                retryBtn.textContent = "重新加载";
                retryBtn.addEventListener("click", () => void this.loadFeeds(true));
                errBox.append(msg, retryBtn);
                scroll.append(errBox);
            }
            else if (this.feeds.length === 0 && this.loadingFeeds) {
                const loadingBox = document.createElement("div");
                loadingBox.className = "sitools-qz-footer-state";
                loadingBox.style.paddingTop = "80px";
                loadingBox.textContent = "正在拉取「空友爱看」推荐动态...";
                scroll.append(loadingBox);
            }
            else {
                const list = document.createElement("div");
                list.className = "sitools-qz-feed-list";
                for (const feed of this.feeds) {
                    list.append(this.buildFeedCard(feed, false));
                }
                scroll.append(list);
                this.feedListEl = list;

                const foot = document.createElement("div");
                foot.className = "sitools-qz-footer-state";
                scroll.append(foot);
                this.footerEl = foot;
            }
            this.shellEl.append(scroll);
            if (this.footerEl) {
                this.updateListFooterAndSentinel();
            }
        }

        if (options?.scrollToTop) {
            scroll.scrollTop = 0;
        }
        else if (preserveScrollTop > 0 && prevScroll) {
            scroll.scrollTop = preserveScrollTop;
        }

        // 启动视口懒加载 + 离屏自动卸载观察器（收折状态跳过，展开时自动恢复）
        this.observeLazyMediaIn(scroll);
    }
}
