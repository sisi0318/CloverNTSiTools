import type { CloverStyleHandle } from "clover:renderer";
import type {
    GetQzoneIntimateHeadResult,
    QzoneEventTagSummary,
    QzoneFollowUserItem,
    QzoneIntimateAlbumItem,
    QzoneIntimateSpaceSummary,
    QzoneMemoryMomentItem,
    QzoneRecomCommentItem,
    QzoneRecomConfig,
    QzoneRecomFeedItem,
    QzoneRecomMediaItem,
    QzoneRecomReplyItem,
    QzoneTagHeadInfo,
    QzoneTapRankItem,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";
import {
    getIntimateSpaceTheme,
    ICON_AI_ENHANCE,
    ICON_ALBUM,
    ICON_COMPARE,
    ICON_GUESTBOOK,
    ICON_HASH_TAG,
    ICON_INTIMATE_HEART,
    ICON_LOCK,
    ICON_MEMORY_CLOCK,
    ICON_SEARCH,
    ICON_TAPTAP,
    QUICK_DISCOVER_TAGS,
    QZONE_EXT_CSS,
    TAPTAP_PRESETS,
} from "./qzone-ext-styles";

const STYLE_ID = "clovernt-sitools-qzone-recom-styles";

const ICON_BACK = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="12.5 4.5 7 10 12.5 15.5"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><polyline points="16.5 3.8 16.5 7.4 12.9 7.4"/></svg>`;
const ICON_COMPOSE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.8 3.6l2.6 2.6-8.7 8.7-3.4.8.8-3.4 8.7-8.7z"/><path d="M11.7 5.7l2.6 2.6"/></svg>`;
const ICON_HAMBURGER = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="3.5" y1="5.5" x2="16.5" y2="5.5"/><line x1="3.5" y1="10" x2="16.5" y2="10"/><line x1="3.5" y1="14.5" x2="16.5" y2="14.5"/></svg>`;
const ICON_INFO = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><line x1="8" y1="7.2" x2="8" y2="11"/><circle cx="8" cy="5" r="0.7" fill="currentColor" stroke="none"/></svg>`;
const ICON_CONTRIB_BANNER = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3.2h9a1.5 1.5 0 0 1 1.5 1.5v10.6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.3V4.7a1.5 1.5 0 0 1 1.5-1.5z"/><line x1="7.2" y1="7.4" x2="12.8" y2="7.4"/><line x1="7.2" y1="10.6" x2="12.8" y2="10.6"/><path d="M7.2 13.6h3.2"/></svg>`;
const ICON_CHEVRON_RIGHT_SM = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 3.5 10.5 8 6 12.5"/></svg>`;
const ICON_UPVOTE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 10.6C8.1 9.1 6.5 7.7 6.5 6.1a2.1 2.1 0 0 1 3.5-1.55A2.1 2.1 0 0 1 13.5 6.1c0 1.6-1.6 3-3.5 4.5z"/><path d="M5.2 16.4c.7-2.2 2.5-3.4 4.8-3.4s4.1 1.2 4.8 3.4"/></svg>`;
const ICON_UPVOTE_FILLED = `<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M10 11.1c-2.05-1.55-3.8-3.05-3.8-4.85a2.4 2.4 0 0 1 3.8-1.95 2.4 2.4 0 0 1 3.8 1.95c0 1.8-1.75 3.3-3.8 4.85z"/><path d="M4.6 16.5c.75-2.55 2.8-3.85 5.4-3.85s4.65 1.3 5.4 3.85a.8.8 0 0 1-1.52.48c-.55-1.85-2-2.73-3.88-2.73s-3.33.88-3.88 2.73a.8.8 0 1 1-1.52-.48z"/></svg>`;
const ICON_EYE = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 10s2.9-5 7.8-5 7.8 5 7.8 5-2.9 5-7.8 5-7.8-5-7.8-5z"/><circle cx="10" cy="10" r="2.2"/></svg>`;
const ICON_LIKE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 9.2V16H3.8a1 1 0 0 1-1-1v-4.8a1 1 0 0 1 1-1h2.4zm0 0 2.6-5.2A1.4 1.4 0 0 1 11.4 4.6v2.8h4.2a1.6 1.6 0 0 1 1.56 1.96l-1.08 4.9A1.8 1.8 0 0 1 14.32 16H6.2"/></svg>`;
const ICON_LIKE_FILLED = `<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M3.8 8.6A1.4 1.4 0 0 0 2.4 10v5a1.4 1.4 0 0 0 1.4 1.4h1.9V8.6H3.8zm3.3 7.8h7.15a2.1 2.1 0 0 0 2.05-1.64l1.1-4.96a1.9 1.9 0 0 0-1.86-2.32h-3.9V4.6a1.9 1.9 0 0 0-3.58-.88L7.1 8.8v7.6z"/></svg>`;
const ICON_COMMENT = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 9.8a6.3 6.3 0 0 1-9.35 5.52L3.5 16.5l1.18-3.48A6.3 6.3 0 1 1 16.5 9.8z"/></svg>`;
const ICON_SHARE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12.2 4.5 17 9.2l-4.8 4.7v-2.8C7.6 11.1 4.9 12.6 3.5 15.5c.4-4.3 2.9-7.6 8.7-8.2V4.5z"/></svg>`;
const ICON_MORE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><circle cx="4.5" cy="10" r="1.4"/><circle cx="10" cy="10" r="1.4"/><circle cx="15.5" cy="10" r="1.4"/></svg>`;
const ICON_EXTERNAL = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4h5v5"/><path d="M16 4l-7.5 7.5"/><path d="M14 11.5V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5"/></svg>`;
const ICON_BADGE_STAR = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 8.7C6.6 7.6 5.4 6.5 5.4 5.3a1.65 1.65 0 0 1 2.6-1.35A1.65 1.65 0 0 1 10.6 5.3c0 1.2-1.2 2.3-2.6 3.4z"/><path d="M4.2 13.3c.6-1.7 1.9-2.7 3.8-2.7s3.2 1 3.8 2.7"/></svg>`;
const ICON_BADGE_NOTE = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="2.2" width="10" height="11.6" rx="1.8"/><line x1="5.5" y1="6" x2="10.5" y2="6"/><line x1="5.5" y1="9" x2="9" y2="9"/></svg>`;
const ICON_CHEVRON_LEFT = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
const ICON_CHEVRON_RIGHT = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
const ICON_PLAY = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8.5 5.6c0-.86.93-1.4 1.67-.97l9.2 5.4a1.12 1.12 0 0 1 0 1.94l-9.2 5.4A1.12 1.12 0 0 1 8.5 16.4V5.6z"/></svg>`;
const ICON_TRASH = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 4.4h10.4M6 4.4V3a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M4.3 4.4l.6 8.3a1 1 0 0 0 1 .9h4.2a1 1 0 0 0 1-.9l.6-8.3"/></svg>`;
const ICON_MENU_FOLLOWS = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="7" r="2.8"/><path d="M3.2 15.8c.7-2.4 2.5-3.6 4.8-3.6s4.1 1.2 4.8 3.6"/><circle cx="14.2" cy="8.2" r="2"/><path d="M13.8 12.6c1.5.2 2.7 1.1 3.2 2.8"/></svg>`;
const ICON_MENU_SPARKLE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.8l1.6 4.6 4.6 1.6-4.6 1.6-1.6 4.6-1.6-4.6-4.6-1.6 4.6-1.6L10 2.8z"/><path d="M15.4 13.6l.6 1.8 1.8.6-1.8.6-.6 1.8-.6-1.8-1.8-.6 1.8-.6.6-1.8z"/></svg>`;
const ICON_MENU_SHIELD = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.8l6 2.4v4.4c0 3.7-2.5 6.6-6 7.7-3.5-1.1-6-4-6-7.7V5.2l6-2.4z"/><path d="M7.6 10h4.8"/></svg>`;
const ICON_MENU_DISLIKE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.8"/><path d="M7 10h6"/></svg>`;
const ICON_MENU_FAV = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.4l2 4.1 4.5.65-3.25 3.17.77 4.48L10 13.68l-4.02 2.12.77-4.48L3.5 8.15l4.5-.65 2-4.1z"/></svg>`;
const ICON_MENU_USER = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="7.2" r="3.1"/><path d="M4.2 16.4c.9-2.7 3-4.1 5.8-4.1s4.9 1.4 5.8 4.1"/></svg>`;
const ICON_MENU_COPY = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="9" height="9" rx="1.8"/><path d="M13 7V5.2A1.7 1.7 0 0 0 11.3 3.5H5.2A1.7 1.7 0 0 0 3.5 5.2v6.1A1.7 1.7 0 0 0 5.2 13H7"/></svg>`;
const ICON_MENU_LINK = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 11.5l3-3"/><path d="M10.8 6.4l1.4-1.4a2.8 2.8 0 0 1 4 4l-1.4 1.4"/><path d="M9.2 13.6l-1.4 1.4a2.8 2.8 0 0 1-4-4l1.4-1.4"/></svg>`;
const ICON_MENU_IMAGE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2.2"/><circle cx="7.5" cy="8.2" r="1.25"/><path d="M3.5 13.8l3.6-3.2 2.6 2.3 2.5-2.1 4.3 3.9"/></svg>`;
const ICON_MENU_DOWNLOAD = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.6v9.2"/><polyline points="6.6 9.6 10 13 13.4 9.6"/><path d="M4.2 15.8h11.6"/></svg>`;
const ICON_MENU_ZOOM = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.2" cy="9.2" r="5.2"/><line x1="13.1" y1="13.1" x2="16.6" y2="16.6"/><line x1="7.2" y1="9.2" x2="11.2" y2="9.2"/><line x1="9.2" y1="7.2" x2="9.2" y2="11.2"/></svg>`;
const ICON_MENU_BLOCK = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.8"/><line x1="5.4" y1="5.4" x2="14.6" y2="14.6"/></svg>`;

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

.nav-item[data-sitools-qzone-native="1"][data-sitools-qzone-active="1"] .tab-item-mask {
    background-color: var(--brand_standard, #0099ff) !important;
    opacity: 0.14 !important;
}

.nav-item[data-sitools-qzone-native="1"][data-sitools-qzone-active="1"] .q-svg-icon,
.nav-item[data-sitools-qzone-native="1"][data-sitools-qzone-active="1"] .q-svg-icon svg {
    color: var(--brand_standard, #0099ff) !important;
    --340fd034: var(--brand_standard, #0099ff) !important;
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

/* 毛玻璃悬浮菜单（对齐 QQNT / dockable-dialog 质感） */
.sitools-qz-menu {
    position: fixed;
    z-index: 2147483645;
    min-width: 196px;
    max-width: 268px;
    padding: 6px;
    border-radius: 16px;
    -electron-corner-smoothing: 100%;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 94%, transparent));
    background-clip: padding-box;
    backdrop-filter: blur(28px) saturate(180%);
    -webkit-backdrop-filter: blur(28px) saturate(180%);
    box-shadow:
        var(--shadow_bg_middle_secondary, 0 12px 30px rgba(0, 0, 0, 0.14)),
        0 2px 6px rgba(0, 0, 0, 0.05),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.88));
    display: flex;
    flex-direction: column;
    gap: 2px;
    box-sizing: border-box;
    transform-origin: top right;
    animation: sitools-qz-pop-in 0.15s cubic-bezier(0.2, 0.9, 0.3, 1.05);
    user-select: none;
}

@keyframes sitools-qz-pop-in {
    from {
        opacity: 0;
        transform: translateY(-4px) scale(0.96);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

body[q-theme="dark"] .sitools-qz-menu,
body.q-theme-tokens-dark .sitools-qz-menu {
    background: color-mix(in srgb, var(--bg_top_light, #24262b) 94%, transparent);
    border-color: rgba(255, 255, 255, 0.12);
    box-shadow:
        0 16px 38px rgba(0, 0, 0, 0.5),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
}

.sitools-qz-menu__item {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 36px;
    padding: 6px 10px;
    border: none;
    border-radius: 10px;
    -electron-corner-smoothing: 100%;
    background: transparent;
    color: var(--text_primary, #1c1a28);
    font-size: 13px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.13s ease, color 0.13s ease, transform 0.1s ease;
}

.sitools-qz-menu__item:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.055));
}

.sitools-qz-menu__item:active {
    transform: scale(0.985);
}

body[q-theme="dark"] .sitools-qz-menu__item,
body.q-theme-tokens-dark .sitools-qz-menu__item {
    color: rgba(255, 255, 255, 0.9);
}

body[q-theme="dark"] .sitools-qz-menu__item:hover,
body.q-theme-tokens-dark .sitools-qz-menu__item:hover {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-qz-menu__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 7px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.045));
    color: var(--icon_primary, #4b5563);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-qz-menu__icon,
body.q-theme-tokens-dark .sitools-qz-menu__icon {
    background: rgba(255, 255, 255, 0.07);
    color: rgba(255, 255, 255, 0.78);
}

.sitools-qz-menu__item:hover .sitools-qz-menu__icon {
    color: var(--brand_standard, #0099ff);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
}

.sitools-qz-menu__item--danger .sitools-qz-menu__icon {
    color: #ef4444;
    background: rgba(239, 68, 68, 0.1);
}

.sitools-qz-menu__item--danger:hover .sitools-qz-menu__icon {
    color: #ef4444;
    background: rgba(239, 68, 68, 0.16);
}

.sitools-qz-menu__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
}

.sitools-qz-menu__label {
    font-size: 13px;
    line-height: 18px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-qz-menu__desc {
    font-size: 11px;
    line-height: 14px;
    font-weight: 400;
    color: var(--text_secondary, #8c95a3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-qz-menu__tail {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: 6px;
    color: var(--text_secondary, #9ca3af);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}

/* 原生质感滑动开关 */
.sitools-qz-switch {
    position: relative;
    display: inline-flex;
    align-items: center;
    width: 34px;
    height: 19px;
    border-radius: 999px;
    background: rgba(128, 138, 156, 0.28);
    transition: background-color 0.18s ease;
    flex-shrink: 0;
}

.sitools-qz-switch::after {
    content: "";
    position: absolute;
    left: 2px;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
    transition: transform 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.1);
}

.sitools-qz-switch[data-checked="1"] {
    background: var(--brand_standard, #0099ff);
}

.sitools-qz-switch[data-checked="1"]::after {
    transform: translateX(15px);
}

.sitools-qz-switch[data-disabled="1"] {
    opacity: 0.45;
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

/* 顶部 Tab 切换与信息按钮 */
.sitools-qz-tabs {
    display: inline-flex;
    align-items: center;
    padding: 3px;
    border-radius: 10px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.055));
    gap: 2px;
}

body[q-theme="dark"] .sitools-qz-tabs,
body.q-theme-tokens-dark .sitools-qz-tabs {
    background: rgba(255, 255, 255, 0.07);
}

.sitools-qz-tab {
    height: 28px;
    padding: 0 12px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
    white-space: nowrap;
}

.sitools-qz-tab.is-active {
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #111827);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

body[q-theme="dark"] .sitools-qz-tab.is-active,
body.q-theme-tokens-dark .sitools-qz-tab.is-active {
    background: #283344;
    color: #ffffff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}

.sitools-qz-info-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--text_secondary, #8c95a3);
    cursor: pointer;
    padding: 0;
    flex-shrink: 0;
}

.sitools-qz-info-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_primary, #111827);
}

/* 手机 QQ 风格「快来投稿」横幅 */
.sitools-qz-contrib-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 11px 14px;
    border-radius: 12px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1f2937);
    font-size: 13.5px;
    font-weight: 500;
    cursor: pointer;
    box-sizing: border-box;
    text-align: left;
    transition: background-color 0.14s ease, border-color 0.14s ease;
}

.sitools-qz-contrib-banner:hover {
    border-color: rgba(0, 153, 255, 0.35);
    background: rgba(0, 153, 255, 0.03);
}

body[q-theme="dark"] .sitools-qz-contrib-banner,
body.q-theme-tokens-dark .sitools-qz-contrib-banner {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.08);
    color: #e5ecf4;
}

.sitools-qz-contrib-banner__text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-contrib-banner__arrow {
    color: var(--text_secondary, #9ca3af);
    display: inline-flex;
    align-items: center;
}

/* 作者可点击与「蹲住/关注」按钮 */
.sitools-qz-author-trigger {
    cursor: pointer;
}

.sitools-qz-author-trigger:hover .sitools-qz-author__name {
    text-decoration: underline;
}

.sitools-qz-follow-btn {
    height: 24px;
    padding: 0 10px;
    border-radius: 12px;
    border: 1px solid rgba(0, 153, 255, 0.35);
    background: rgba(0, 153, 255, 0.08);
    color: var(--brand_standard, #0099ff);
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
    transition: all 0.14s ease;
}

.sitools-qz-follow-btn:hover {
    background: rgba(0, 153, 255, 0.16);
}

.sitools-qz-follow-btn.is-followed {
    border-color: var(--border_light, rgba(0, 0, 0, 0.1));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.045));
    color: var(--text_secondary, #6b7280);
}

body[q-theme="dark"] .sitools-qz-follow-btn.is-followed,
body.q-theme-tokens-dark .sitools-qz-follow-btn.is-followed {
    border-color: rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.07);
    color: #9ba8b8;
}

/* 推一推 (Upvote) 激活态 */
.sitools-qz-act-btn.is-upvoted {
    color: #f57c00 !important;
}

/* 快捷评论伪输入框带本人头像 */
.sitools-qz-fake-input {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px 0 6px;
}

.sitools-qz-fake-input__av {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
    background: rgba(64, 167, 227, 0.18);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 600;
    color: var(--brand_standard, #0099ff);
}

.sitools-qz-fake-input__av img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}

/* 评论交互点赞与删除 */
.sitools-qz-cmt-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-qz-cmt-like-btn,
.sitools-qz-cmt-del-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 22px;
    padding: 0 6px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text_secondary, #9ca3af);
    font-size: 11.5px;
    cursor: pointer;
    transition: background-color 0.12s ease, color 0.12s ease;
}

.sitools-qz-cmt-like-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    color: var(--text_primary, #111827);
}

.sitools-qz-cmt-like-btn.is-liked {
    color: #ef4444;
}

.sitools-qz-cmt-del-btn:hover {
    background: rgba(239, 68, 68, 0.1);
    color: #ef4444;
}

/* 菜单分隔线与危险操作 */
.sitools-qz-menu__sep {
    height: 1px;
    margin: 3px 6px;
    background: var(--border_light, rgba(0, 0, 0, 0.08));
}

body[q-theme="dark"] .sitools-qz-menu__sep,
body.q-theme-tokens-dark .sitools-qz-menu__sep {
    background: rgba(255, 255, 255, 0.1);
}

.sitools-qz-menu__item--danger {
    color: #ef4444;
}

.sitools-qz-menu__item--danger:hover {
    background: rgba(239, 68, 68, 0.1) !important;
}

/* 作者主页头部 / 投稿管理 / 关注粉丝子视图 */
.sitools-qz-hero {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
    background: var(--bg_top_light, #ffffff);
    border-bottom: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-qz-hero,
body.q-theme-tokens-dark .sitools-qz-hero {
    background: var(--bg_top_light, #1b222c);
    border-bottom-color: rgba(255, 255, 255, 0.08);
}

.sitools-qz-hero__info {
    flex: 1;
    min-width: 0;
}

.sitools-qz-hero__name {
    font-size: 16px;
    font-weight: 700;
    color: var(--text_primary, #111827);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-hero__sub {
    margin-top: 2px;
    font-size: 12px;
    color: var(--text_secondary, #6b7280);
}

.sitools-qz-subtabs {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px 4px;
}

.sitools-qz-subtab {
    height: 30px;
    padding: 0 14px;
    border-radius: 15px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.08));
    background: var(--bg_top_light, #ffffff);
    color: var(--text_secondary, #6b7280);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
}

.sitools-qz-subtab.is-active {
    border-color: var(--brand_standard, #0099ff);
    background: rgba(0, 153, 255, 0.1);
    color: var(--brand_standard, #0099ff);
    font-weight: 600;
}

body[q-theme="dark"] .sitools-qz-subtab,
body.q-theme-tokens-dark .sitools-qz-subtab {
    background: #1f2835;
    border-color: rgba(255, 255, 255, 0.1);
    color: #9ba8b8;
}

.sitools-qz-contrib-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--bg_top_light, #ffffff);
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.05));
}

body[q-theme="dark"] .sitools-qz-contrib-row,
body.q-theme-tokens-dark .sitools-qz-contrib-row {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.07);
}

.sitools-qz-contrib-row__thumb {
    width: 54px;
    height: 54px;
    border-radius: 8px;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.05));
}

.sitools-qz-contrib-row__body {
    flex: 1;
    min-width: 0;
}

.sitools-qz-contrib-row__text {
    font-size: 13.5px;
    line-height: 1.45;
    color: var(--text_primary, #1f2937);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    word-break: break-word;
}

.sitools-qz-contrib-row__meta {
    margin-top: 4px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    color: var(--text_secondary, #8c95a3);
}

.sitools-qz-follow-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--bg_top_light, #ffffff);
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.05));
}

body[q-theme="dark"] .sitools-qz-follow-row,
body.q-theme-tokens-dark .sitools-qz-follow-row {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.07);
}

/* 内嵌弹窗（发说说 / 转发说说 / 介绍卡片，QQNT 毛玻璃卡片风格） */
.sitools-qz-modal-backdrop {
    position: absolute;
    inset: 0;
    z-index: 25;
    background: rgba(15, 23, 42, 0.34);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    box-sizing: border-box;
    animation: sitools-qz-fade-in 0.14s ease;
}

@keyframes sitools-qz-fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
}

.sitools-qz-modal {
    width: min(432px, 100%);
    border-radius: 20px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 96%, transparent));
    backdrop-filter: blur(28px) saturate(180%);
    -webkit-backdrop-filter: blur(28px) saturate(180%);
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    box-shadow:
        0 20px 48px rgba(0, 0, 0, 0.2),
        0 2px 8px rgba(0, 0, 0, 0.06),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.9));
    padding: 18px 20px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 13px;
    animation: sitools-qz-pop-in 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.05);
}

body[q-theme="dark"] .sitools-qz-modal,
body.q-theme-tokens-dark .sitools-qz-modal {
    background: color-mix(in srgb, var(--bg_top_light, #222732) 95%, transparent);
    border-color: rgba(255, 255, 255, 0.12);
    box-shadow:
        0 22px 54px rgba(0, 0, 0, 0.56),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
}

.sitools-qz-modal__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 15.5px;
    font-weight: 700;
    color: var(--text_primary, #111827);
}

.sitools-qz-modal__head-left {
    display: inline-flex;
    align-items: center;
    gap: 8px;
}

.sitools-qz-modal__head-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 9px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-qz-modal__textarea {
    width: 100%;
    min-height: 112px;
    padding: 11px 13px;
    border-radius: 12px;
    -electron-corner-smoothing: 100%;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.08));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    color: var(--text_primary, #111827);
    font-size: 13.5px;
    line-height: 1.58;
    font-family: inherit;
    resize: vertical;
    box-sizing: border-box;
    outline: none;
    transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.sitools-qz-modal__textarea:focus {
    border-color: var(--brand_standard, #0099ff);
    background: var(--bg_top_light, #ffffff);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
}

body[q-theme="dark"] .sitools-qz-modal__textarea,
body.q-theme-tokens-dark .sitools-qz-modal__textarea {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.1);
    color: #eef2f7;
}

.sitools-qz-modal__quote {
    padding: 10px 12px;
    border-radius: 11px;
    border-left: 3px solid color-mix(in srgb, var(--brand_standard, #0099ff) 65%, transparent);
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--text_secondary, #5b6573);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

.sitools-qz-toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 12px;
    border-radius: 12px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.038));
    cursor: pointer;
    user-select: none;
    transition: background-color 0.13s ease;
}

.sitools-qz-toggle-row:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-qz-toggle-row,
body.q-theme-tokens-dark .sitools-qz-toggle-row {
    background: rgba(255, 255, 255, 0.055);
}

.sitools-qz-toggle-row__text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}

.sitools-qz-toggle-row__title {
    font-size: 13px;
    font-weight: 500;
    color: var(--text_primary, #1f2937);
}

.sitools-qz-toggle-row__sub {
    font-size: 11px;
    color: var(--text_secondary, #8c95a3);
}

body[q-theme="dark"] .sitools-qz-toggle-row__title,
body.q-theme-tokens-dark .sitools-qz-toggle-row__title {
    color: rgba(255, 255, 255, 0.9);
}

.sitools-qz-modal__foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 2px;
}

.sitools-qz-btn-primary {
    height: 34px;
    padding: 0 20px;
    border: none;
    border-radius: 999px;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.14s ease, transform 0.1s ease;
}

.sitools-qz-btn-primary:hover:not(:disabled) {
    opacity: 0.92;
}

.sitools-qz-btn-primary:active:not(:disabled) {
    transform: scale(0.97);
}

.sitools-qz-btn-primary:disabled {
    opacity: 0.45;
    cursor: not-allowed;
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

function toSafeCssUrl(raw?: string): string {
    const clean = (raw || "").trim();
    if (!/^https?:\/\//i.test(clean) || /[\r\n]/.test(clean)) {
        return "";
    }
    return `url("${clean.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}")`;
}

function appendTextWithInlineTags(
    container: HTMLElement,
    segment: string,
    onTagClick?: (tagName: string) => void,
): void {
    if (!onTagClick || !segment.includes("#")) {
        container.append(document.createTextNode(segment));
        return;
    }
    const tagRe = /#([^#\s\n]{1,32})#/g;
    let last = 0;
    let m: RegExpExecArray | null = tagRe.exec(segment);
    while (m !== null) {
        if (m.index > last) {
            container.append(document.createTextNode(segment.slice(last, m.index)));
        }
        const tagName = m[1]!;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sitools-qz-inline-tag";
        btn.textContent = `#${tagName}#`;
        btn.addEventListener("click", e => {
            e.stopPropagation();
            onTagClick(tagName);
        });
        container.append(btn);
        last = m.index + m[0].length;
        m = tagRe.exec(segment);
    }
    if (last < segment.length) {
        container.append(document.createTextNode(segment.slice(last)));
    }
}

function appendRichText(
    container: HTMLElement,
    rawText: string,
    onTagClick?: (tagName: string) => void,
): void {
    const text = rawText || "";
    const regex = /\[em\](e\d+)\[\/em\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null = regex.exec(text);
    while (match !== null) {
        if (match.index > lastIndex) {
            appendTextWithInlineTags(container, text.slice(lastIndex, match.index), onTagClick);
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
        appendTextWithInlineTags(container, text.slice(lastIndex), onTagClick);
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

function convertDataUrlToPngBase64(dataUrl: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            try {
                const w = img.naturalWidth || img.width;
                const h = img.naturalHeight || img.height;
                if (!w || !h) {
                    reject(new Error("图片尺寸无效"));
                    return;
                }
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx2d = canvas.getContext("2d");
                if (!ctx2d) {
                    reject(new Error("无法初始化画布"));
                    return;
                }
                ctx2d.drawImage(img, 0, 0);
                const pngDataUrl = canvas.toDataURL("image/png");
                canvas.width = 0;
                canvas.height = 0;
                const idx = pngDataUrl.indexOf(",");
                resolve(idx >= 0 ? pngDataUrl.slice(idx + 1) : pngDataUrl);
            }
            catch (err) {
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        };
        img.onerror = () => reject(new Error("图片解码失败"));
        img.src = dataUrl;
    });
}

async function copyQzoneImageSafe(
    url: string,
    fallbackUrl?: string,
    label = "图片",
): Promise<void> {
    const cleanUrl = (url || "").trim();
    const cleanFallback = (fallbackUrl || "").trim();
    if (!cleanUrl && !cleanFallback) {
        ui.toast("未找到可复制的图片地址", "error");
        return;
    }
    try {
        const res = await siToolsApi.copyQzoneImage({
            url: cleanUrl || cleanFallback,
            fallbackUrl: cleanFallback && cleanFallback !== cleanUrl ? cleanFallback : undefined,
        });
        if (!res.ok) {
            ui.toast(res.error || "复制图片失败", "error");
            return;
        }
        if (res.copied) {
            ui.toast(
                res.isAnimatedGif
                    ? "已复制动图首帧到剪贴板（另存为可保留动图）"
                    : `已复制${label}到剪贴板`,
                "success",
            );
            return;
        }
        if (res.fallbackDataUrl) {
            const pngBase64 = await convertDataUrlToPngBase64(res.fallbackDataUrl);
            const res2 = await siToolsApi.copyQzoneImage({ pngBase64 });
            if (res2.ok && res2.copied) {
                ui.toast(
                    res.isAnimatedGif
                        ? "已复制动图首帧到剪贴板（另存为可保留动图）"
                        : `已复制${label}到剪贴板`,
                    "success",
                );
                return;
            }
            ui.toast(res2.error || "写入剪贴板失败", "error");
            return;
        }
        ui.toast("复制图片失败", "error");
    }
    catch (err) {
        ui.toast(err instanceof Error ? err.message : "复制图片失败", "error");
    }
}

async function saveQzoneMediaSafe(
    url: string,
    mediaType: "image" | "video",
    fallbackUrl?: string,
): Promise<void> {
    const cleanUrl = (url || "").trim();
    const cleanFallback = (fallbackUrl || "").trim();
    if (!cleanUrl && !cleanFallback) {
        ui.toast("未找到可保存的媒体地址", "error");
        return;
    }
    try {
        const res = await siToolsApi.saveQzoneMedia({
            url: cleanUrl || cleanFallback,
            fallbackUrl: cleanFallback && cleanFallback !== cleanUrl ? cleanFallback : undefined,
            mediaType,
        });
        if (res.cancelled) {
            return;
        }
        if (res.ok) {
            ui.toast(mediaType === "video" ? "视频已保存" : "图片已保存", "success");
        }
        else {
            ui.toast(res.error || "保存失败", "error");
        }
    }
    catch (err) {
        ui.toast(err instanceof Error ? err.message : "保存失败", "error");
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
    for (const img of root.querySelectorAll<HTMLImageElement>("img")) {
        const curSrc = img.getAttribute("src");
        if (!curSrc) {
            continue;
        }
        if (!img.dataset.qzSrc && !img.dataset.qzSavedSrc) {
            img.dataset.qzSavedSrc = curSrc;
        }
        img.removeAttribute("src");
    }
}

function restoreSavedDirectImgSrcs(root: ParentNode | null): void {
    if (!root) {
        return;
    }
    for (const img of root.querySelectorAll<HTMLImageElement>("img[data-qz-saved-src]")) {
        const saved = img.dataset.qzSavedSrc;
        if (saved && !img.getAttribute("src")) {
            img.src = saved;
        }
        delete img.dataset.qzSavedSrc;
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

interface FeedStreamState {
    title: string;
    subtitle: string;
    guideText: string;
    footerText: string;
    feeds: QzoneRecomFeedItem[];
    feedIds: Set<string>;
    attachInfo: string;
    refreshId: string;
    hasMore: boolean;
    loading: boolean;
    error: string;
    savedScrollTop: number;
    emptyPageStreak: number;
}

function createEmptyStream(kind: "public" | "friend"): FeedStreamState {
    return {
        title: kind === "friend" ? "好友动态" : "空友爱看",
        subtitle: kind === "friend"
            ? "实时浏览好友的 QQ 空间说说与互动。"
            : "发现更多空友们主动贡献的优质说说。",
        guideText: "",
        footerText: "",
        feeds: [],
        feedIds: new Set<string>(),
        attachInfo: "",
        refreshId: "",
        hasMore: true,
        loading: false,
        error: "",
        savedScrollTop: 0,
        emptyPageStreak: 0,
    };
}

export type QzoneMainTab = "public" | "friend" | "memory" | "intimate";
export type QzoneDialogWindowState = "open" | "minimized" | "closed";
export type QzoneQuickSubView = "publish" | "tag" | "guestbook" | "contribute" | "follows";
type QzoneViewMode
    = | "list"
      | "detail"
      | "author"
      | "contribute"
      | "follows"
      | "guestbook"
      | "intimate-space"
      | "intimate-album"
      | "tag";
type MemoryRangeKey = "30d" | "1y" | "3y" | "all";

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
    private lightboxSessionId = 0;
    private lightboxKeyHandler: ((e: KeyboardEvent) => void) | null = null;
    private modalEl: HTMLDivElement | null = null;
    private sentinelObserver: IntersectionObserver | null = null;
    private mediaObserver: IntersectionObserver | null = null;
    private menuListenerBound = false;

    private config: QzoneRecomConfig;
    private onStateChange?: (state: QzoneDialogWindowState) => void;
    private lastNotifiedState: QzoneDialogWindowState = "closed";
    private onOpenNativeQzone?: () => void;
    private selfUin = "";
    private selfAvatarUrl = "";
    private ensureSelfUinPromise: Promise<string> | null = null;
    private windowKeyBound = false;
    private rcmdEnabled = true;

    // 主列表四 Tab 状态（空友爱看 / 好友动态 / 空间回忆 / 亲密空间）
    private activeTab: QzoneMainTab = "public";
    private tabScrollTops: Record<QzoneMainTab, number> = {
        public: 0,
        friend: 0,
        memory: 0,
        intimate: 0,
    };
    private streams: Record<"public" | "friend", FeedStreamState> = {
        public: createEmptyStream("public"),
        friend: createEmptyStream("friend"),
    };

    // 子视图与返回历史栈
    private viewMode: QzoneViewMode = "list";
    private viewHistory: Array<{ mode: QzoneViewMode; scrollTop: number }> = [];
    private detailFeed: QzoneRecomFeedItem | null = null;
    private detailComments: QzoneRecomCommentItem[] = [];
    private detailAttachInfo = "";
    private detailHasMore = false;
    private loadingDetail = false;
    private detailError = "";
    private replyTarget: { commentId: string; uin: string; nickname: string } | null = null;
    private sendingComment = false;

    // 作者主页子视图
    private authorUin = "";
    private authorNickname = "";
    private authorAvatarUrl = "";
    private authorFollowed = false;
    private authorMode: "public" | "mainpage" = "public";
    private authorAllowFallback = true;
    private authorFeeds: QzoneRecomFeedItem[] = [];
    private authorFeedIds = new Set<string>();
    private authorAttachInfo = "";
    private authorHasMore = false;
    private authorTotalCount = 0;
    private loadingAuthor = false;
    private authorError = "";

    // 投稿管理子视图
    private contributeFeeds: QzoneRecomFeedItem[] = [];
    private contributeAttachInfo = "";
    private contributeHasMore = false;
    private loadingContribute = false;
    private contributeError = "";

    // 关注/粉丝子视图
    private followKind: "following" | "follower" = "following";
    private followingCount = 0;
    private followerCount = 0;
    private followItems: QzoneFollowUserItem[] = [];
    private followAttachInfo = "";
    private followHasMore = false;
    private loadingFollows = false;
    private followsError = "";

    // 空间回忆 / 那年今日
    private memoryMode: "moment" | "feed" = "moment";
    private memoryEffectiveMode: "moment" | "feed" = "moment";
    private memoryRange: MemoryRangeKey = "1y";
    private memoryMoments: QzoneMemoryMomentItem[] = [];
    private memoryAttachInfo = "";
    private memoryHasMore = false;
    private loadingMemory = false;
    private memoryError = "";
    private memoryLoadedOnce = false;

    // 亲密空间列表 / 空间主页 / 亲密相册
    private intimateSpaces: QzoneIntimateSpaceSummary[] = [];
    private loadingIntimateSpaces = false;
    private intimateSpacesError = "";
    private intimateSpacesLoadedOnce = false;
    private activeIntimateSpace: QzoneIntimateSpaceSummary | null = null;
    private intimateHead: GetQzoneIntimateHeadResult | null = null;
    private intimateSpaceTab: "feeds" | "albums" = "feeds";
    private intimateFeeds: QzoneRecomFeedItem[] = [];
    private intimateFeedsAttachInfo = "";
    private intimateFeedsHasMore = false;
    private loadingIntimateFeeds = false;
    private intimateFeedsError = "";
    private intimateAlbums: QzoneIntimateAlbumItem[] = [];
    private intimateAlbumNum = 0;
    private intimateAlbumsAttachInfo = "";
    private intimateAlbumsHasMore = false;
    private loadingIntimateAlbums = false;
    private intimateAlbumsError = "";
    private activeIntimateAlbum: QzoneIntimateAlbumItem | null = null;
    private intimateAlbumMedias: QzoneRecomMediaItem[] = [];
    private intimateAlbumAttachInfo = "";
    private intimateAlbumHasMore = false;
    private loadingIntimateAlbum = false;
    private intimateAlbumError = "";

    // 空间留言板 & 贴贴
    private guestbookHostUin = "";
    private guestbookHostName = "";
    private guestbookHostAvatar = "";
    private guestbookSubTab: "messages" | "taptap" = "messages";
    private guestbookMessages: QzoneRecomFeedItem[] = [];
    private guestbookAttachInfo = "";
    private guestbookHasMore = false;
    private guestbookSummaryText = "";
    private guestbookNoRightText = "";
    private loadingGuestbook = false;
    private guestbookError = "";
    private guestbookSecret = false;
    private sendingGuestbook = false;
    private taptapTabType: "week" | "total" = "week";
    private taptapItems: QzoneTapRankItem[] = [];
    private taptapAttachInfo = "";
    private taptapHasMore = false;
    private taptapFooterText = "";
    private loadingTaptap = false;
    private taptapError = "";

    // 空间话题 / 标签广场
    private tagId = "";
    private tagName = "";
    private tagSortMode: "default" | "latest" = "default";
    private tagHead: QzoneTagHeadInfo | null = null;
    private tagFeeds: QzoneRecomFeedItem[] = [];
    private tagAttachInfo = "";
    private tagHasMore = false;
    private loadingTag = false;
    private hotTags: QzoneEventTagSummary[] = [];
    private hotTagsLoaded = false;
    private loadingHotTags = false;
    private tagSearchQuery = "";
    private tagSearchResults: QzoneEventTagSummary[] = [];
    private searchingTags = false;
    private tagError = "";

    // 异步会话代数、单调请求序号与交互防重锁
    private sessionGen = 0;
    private streamSeq: Record<"public" | "friend", number> = { public: 0, friend: 0 };
    private detailSeq = 0;
    private authorSeq = 0;
    private contributeSeq = 0;
    private followSeq = 0;
    private memorySeq = 0;
    private intimateSpacesSeq = 0;
    private intimateFeedsSeq = 0;
    private intimateAlbumsSeq = 0;
    private intimateAlbumMediasSeq = 0;
    private guestbookSeq = 0;
    private taptapSeq = 0;
    private hotTagsSeq = 0;
    private tagSearchSeq = 0;
    private tagFeedsSeq = 0;
    private pendingMutations = new Set<string>();

    private get curStream(): FeedStreamState {
        return this.streams[this.activeTab === "friend" ? "friend" : "public"];
    }

    private readonly onGlobalMouseDown = (e: MouseEvent): void => {
        if (this.activeMenuEl && e.target instanceof Node && !this.activeMenuEl.contains(e.target)) {
            this.closeContextMenu();
        }
    };

    private readonly onMenuPassiveDismiss = (): void => {
        this.closeContextMenu();
    };

    private readonly onDialogKeyDown = (e: KeyboardEvent): void => {
        if (!this.isOpen() || this.dockHandle?.isMinimized() || this.lightboxEl || this.modalEl) {
            return;
        }
        const active = document.activeElement;
        if (
            active instanceof HTMLInputElement
            || active instanceof HTMLTextAreaElement
            || active instanceof HTMLSelectElement
            || (active instanceof HTMLElement && active.isContentEditable)
        ) {
            return;
        }
        const focusInsideDialog = Boolean(
            (active instanceof Node && this.dialogEl?.contains(active))
            || active === document.body
            || active === document.documentElement
            || active === null,
        );
        if (!focusInsideDialog) {
            return;
        }
        if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
            if (e.key === "ArrowLeft" && this.viewMode !== "list") {
                e.preventDefault();
                e.stopPropagation();
                this.navigateBack();
                return;
            }
            const tabMap: Record<string, QzoneMainTab> = {
                1: "public",
                2: "friend",
                3: "memory",
                4: "intimate",
            };
            const mappedTab = tabMap[e.key];
            if (mappedTab) {
                e.preventDefault();
                e.stopPropagation();
                this.switchTab(mappedTab);
                return;
            }
            if (e.key.toLowerCase() === "n") {
                e.preventDefault();
                e.stopPropagation();
                this.openPublishModal(this.activeTab === "public");
                return;
            }
        }
        if (e.key === "F5" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            this.refreshCurrentView();
        }
    };

    constructor(
        config: QzoneRecomConfig,
        onStateChange?: (state: QzoneDialogWindowState) => void,
        onOpenNativeQzone?: () => void,
    ) {
        this.config = config;
        this.onStateChange = onStateChange;
        this.onOpenNativeQzone = onOpenNativeQzone;
    }

    ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(`${QZONE_RECOM_CSS}\n${QZONE_EXT_CSS}`, {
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

    getWindowState(): QzoneDialogWindowState {
        if (!this.isOpen()) {
            return "closed";
        }
        return this.dockHandle?.isMinimized() ? "minimized" : "open";
    }

    getActiveTab(): QzoneMainTab {
        return this.activeTab;
    }

    minimize(): void {
        if (this.isOpen() && !this.dockHandle?.isMinimized()) {
            this.dockHandle?.minimize();
        }
    }

    private emitStateChange(state: QzoneDialogWindowState): void {
        if (this.lastNotifiedState === state) {
            return;
        }
        this.lastNotifiedState = state;
        this.onStateChange?.(state);
    }

    private ensureSelfUin(): Promise<string> {
        if (this.selfUin) {
            return Promise.resolve(this.selfUin);
        }
        if (!this.ensureSelfUinPromise) {
            this.ensureSelfUinPromise = siToolsApi.getStatus()
                .then(st => {
                    const normalized = normalizeNumericId(st.selfUin);
                    if (normalized) {
                        const changed = !this.selfUin;
                        this.selfUin = normalized;
                        this.selfAvatarUrl = `https://q1.qlogo.cn/g?b=qq&nk=${normalized}&s=100`;
                        if (changed && this.isOpen() && !this.dockHandle?.isMinimized()) {
                            this.render();
                        }
                    }
                    return this.selfUin;
                })
                .catch(() => "")
                .finally(() => {
                    this.ensureSelfUinPromise = null;
                });
        }
        return this.ensureSelfUinPromise;
    }

    private focusDialogSoft(): void {
        const dlg = this.dialogEl;
        if (!dlg || !dlg.open) {
            return;
        }
        const active = document.activeElement;
        if (active instanceof Node && dlg.contains(active)) {
            return;
        }
        try {
            dlg.focus({ preventScroll: true });
        }
        catch {}
    }

    private syncDockBadge(): void {
        if (!this.dockHandle) {
            return;
        }
        let sub = "";
        if (this.viewMode === "list") {
            sub = this.activeTab === "friend"
                ? "好友动态"
                : this.activeTab === "memory"
                    ? "空间回忆"
                    : this.activeTab === "intimate"
                        ? "亲密空间"
                        : "空友爱看";
        }
        else if (this.viewMode === "detail") {
            sub = "说说详情";
        }
        else if (this.viewMode === "author") {
            const name = (this.authorNickname || this.authorUin).slice(0, 8);
            sub = name ? `${name}` : "空间主页";
        }
        else if (this.viewMode === "tag") {
            sub = this.tagName ? `#${this.tagName.slice(0, 8)}` : "话题广场";
        }
        else if (this.viewMode === "guestbook") {
            sub = "留言板";
        }
        else if (this.viewMode === "contribute") {
            sub = "投稿管理";
        }
        else if (this.viewMode === "follows") {
            sub = "蹲住与粉丝";
        }
        else if (this.viewMode === "intimate-space" || this.viewMode === "intimate-album") {
            sub = "亲密空间";
        }
        this.dockHandle.setBadge(sub, "idle");
    }

    open(options?: { skipDefaultTab?: boolean }): void {
        this.ensureStyle();
        const dlg = this.ensureDialog();
        const wasOpen = dlg.open;
        if (
            !wasOpen
            && !options?.skipDefaultTab
            && this.config.defaultTab
            && this.config.defaultTab !== "last"
        ) {
            this.activeTab = this.config.defaultTab;
            this.viewMode = "list";
            this.viewHistory = [];
        }
        this.dockHandle?.open();
        this.emitStateChange("open");
        this.focusDialogSoft();
        void this.ensureSelfUin();
        this.render();
        if (this.viewMode === "list") {
            if ((this.activeTab === "public" || this.activeTab === "friend") && this.curStream.feeds.length === 0 && !this.curStream.loading) {
                void this.loadFeeds(true);
            }
            else if (this.activeTab === "memory" && !this.memoryLoadedOnce && !this.loadingMemory) {
                void this.loadMemoryMoments(true);
            }
            else if (this.activeTab === "intimate" && !this.intimateSpacesLoadedOnce && !this.loadingIntimateSpaces) {
                void this.loadIntimateSpaces();
            }
        }
    }

    openToTab(tab: QzoneMainTab): void {
        if (!this.isOpen()) {
            this.activeTab = tab;
            this.viewMode = "list";
            this.viewHistory = [];
            this.open({ skipDefaultTab: true });
            return;
        }
        this.dockHandle?.open();
        this.emitStateChange("open");
        this.focusDialogSoft();
        if (this.activeTab === tab && this.viewMode === "list") {
            this.dockHandle?.bringToFront();
            return;
        }
        this.switchTab(tab);
    }

    openToSubView(target: QzoneQuickSubView): void {
        if (!this.isOpen()) {
            this.open();
        }
        else {
            this.dockHandle?.open();
            this.emitStateChange("open");
            this.focusDialogSoft();
        }
        if (target === "publish") {
            this.openPublishModal(this.activeTab === "public");
            return;
        }
        if (target === "tag") {
            this.openTagView("", "");
            return;
        }
        if (target === "contribute") {
            this.openContributeView();
            return;
        }
        if (target === "follows") {
            this.openFollowsView();
            return;
        }
        if (this.selfUin) {
            this.openGuestbookView(this.selfUin, "我的空间", this.selfAvatarUrl, "messages");
        }
        else {
            void this.ensureSelfUin().then(uin => {
                if (!this.isOpen()) {
                    return;
                }
                this.openGuestbookView(
                    uin,
                    "我的空间",
                    uin ? `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100` : "",
                    "messages",
                );
            });
        }
    }

    openUserSpace(target: { uin: string; nickname?: string; avatarUrl?: string }): void {
        const uin = target.uin.trim();
        if (!uin) {
            return;
        }
        if (!this.isOpen()) {
            this.open();
        }
        else {
            this.dockHandle?.open();
            this.emitStateChange("open");
            this.focusDialogSoft();
        }
        if (this.viewMode === "author" && this.authorUin === uin && this.authorMode === "mainpage") {
            this.dockHandle?.bringToFront();
            return;
        }
        const avatar = target.avatarUrl || `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100`;
        this.openAuthorProfile(uin, target.nickname || uin, avatar, false, "mainpage");
    }

    close(): void {
        this.sessionGen += 1;
        this.closeContextMenu();
        this.closeModal();
        this.closeLightbox();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        else {
            this.emitStateChange("closed");
        }
    }

    toggle(): void {
        if (this.dockHandle?.isMinimized()) {
            this.dockHandle.restore();
            this.focusDialogSoft();
            return;
        }
        if (this.isOpen()) {
            this.close();
        }
        else {
            this.open();
        }
    }

    private resetLoadingFlags(): void {
        this.streams.public.loading = false;
        this.streams.friend.loading = false;
        this.loadingDetail = false;
        this.sendingComment = false;
        this.loadingAuthor = false;
        this.loadingContribute = false;
        this.loadingFollows = false;
        this.loadingMemory = false;
        this.loadingIntimateSpaces = false;
        this.loadingIntimateFeeds = false;
        this.loadingIntimateAlbums = false;
        this.loadingIntimateAlbum = false;
        this.loadingGuestbook = false;
        this.sendingGuestbook = false;
        this.loadingTaptap = false;
        this.loadingTag = false;
        this.loadingHotTags = false;
        this.searchingTags = false;
    }

    dispose(): void {
        this.sessionGen += 1;
        this.pendingMutations.clear();
        this.resetLoadingFlags();
        if (this.windowKeyBound) {
            window.removeEventListener("keydown", this.onDialogKeyDown, true);
            this.windowKeyBound = false;
        }
        this.closeContextMenu();
        this.closeModal();
        this.closeLightbox();
        this.disconnectSentinel();
        this.disconnectMediaObserver();
        this.clearShellDom();
        this.streams.public = createEmptyStream("public");
        this.streams.friend = createEmptyStream("friend");
        this.detailFeed = null;
        this.detailComments = [];
        this.authorFeeds = [];
        this.authorFeedIds.clear();
        this.contributeFeeds = [];
        this.followItems = [];
        this.viewHistory = [];
        this.memoryMoments = [];
        this.memoryLoadedOnce = false;
        this.memoryAttachInfo = "";
        this.intimateSpaces = [];
        this.intimateSpacesLoadedOnce = false;
        this.activeIntimateSpace = null;
        this.intimateHead = null;
        this.activeIntimateAlbum = null;
        this.intimateFeeds = [];
        this.intimateAlbums = [];
        this.intimateAlbumMedias = [];
        this.guestbookMessages = [];
        this.taptapItems = [];
        this.tagFeeds = [];
        this.hotTags = [];
        this.hotTagsLoaded = false;
        this.tagSearchResults = [];
        this.tagHead = null;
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
        if (this.dockHandle) {
            this.dockHandle.destroy();
            this.dockHandle = null;
        }
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.shellEl = null;
        const dlg = document.createElement("dialog");
        dlg.className = "sitools-qzone-dialog";
        dlg.tabIndex = -1;

        const shell = document.createElement("div");
        shell.className = "sitools-qz-shell";
        dlg.append(shell);

        if (!this.windowKeyBound) {
            window.addEventListener("keydown", this.onDialogKeyDown, true);
            this.windowKeyBound = true;
        }

        dlg.addEventListener("mouseup", e => {
            if (e.button === 3 && this.viewMode !== "list" && !this.lightboxEl && !this.modalEl) {
                e.preventDefault();
                e.stopPropagation();
                this.navigateBack();
            }
        });
        dlg.addEventListener("auxclick", e => {
            if (e.button === 3 && this.viewMode !== "list") {
                e.preventDefault();
                e.stopPropagation();
            }
        });
        dlg.addEventListener("click", e => {
            if (e.target === dlg) {
                this.close();
            }
        });
        dlg.addEventListener("cancel", e => {
            if (this.activeMenuEl) {
                e.preventDefault();
                this.closeContextMenu();
                return;
            }
            if (this.lightboxEl) {
                e.preventDefault();
                this.closeLightbox();
                return;
            }
            if (this.modalEl) {
                e.preventDefault();
                this.closeModal();
                return;
            }
            if (this.viewMode !== "list") {
                e.preventDefault();
                this.navigateBack();
            }
        });
        dlg.addEventListener("close", () => {
            this.sessionGen += 1;
            this.resetLoadingFlags();
            this.dockHandle?.notifyClosed();
            this.closeContextMenu();
            this.closeModal();
            this.closeLightbox();
            this.clearShellDom();
            this.viewMode = "list";
            this.viewHistory = [];
            this.detailFeed = null;
            this.detailComments = [];
            this.detailAttachInfo = "";
            this.detailHasMore = false;
            this.detailError = "";
            this.replyTarget = null;
            this.authorFeeds = [];
            this.authorFeedIds.clear();
            this.contributeFeeds = [];
            this.followItems = [];
            this.memoryMoments = [];
            this.memoryLoadedOnce = false;
            this.memoryAttachInfo = "";
            this.intimateSpaces = [];
            this.intimateSpacesLoadedOnce = false;
            this.activeIntimateSpace = null;
            this.intimateHead = null;
            this.activeIntimateAlbum = null;
            this.intimateFeeds = [];
            this.intimateAlbums = [];
            this.intimateAlbumMedias = [];
            this.guestbookMessages = [];
            this.taptapItems = [];
            this.tagFeeds = [];
            this.hotTags = [];
            this.hotTagsLoaded = false;
            this.tagSearchResults = [];
            this.tagHead = null;
            for (const s of [this.streams.public, this.streams.friend]) {
                s.savedScrollTop = 0;
                if (s.feeds.length > MAX_CLOSED_CACHE_FEEDS) {
                    s.feeds = s.feeds.slice(-MAX_CLOSED_CACHE_FEEDS);
                    s.feedIds = new Set(s.feeds.map(f => f.feedId));
                }
            }
            this.emitStateChange("closed");
        });

        document.body.append(dlg);
        this.dialogEl = dlg;
        this.shellEl = shell;
        this.dockHandle = createDockableWindow({
            id: "qzone-recom",
            title: "QQ 空间",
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
                    if (this.scrollEl && this.viewMode === "list") {
                        this.tabScrollTops[this.activeTab] = this.scrollEl.scrollTop;
                        if (this.activeTab === "public" || this.activeTab === "friend") {
                            this.streams[this.activeTab].savedScrollTop = this.scrollEl.scrollTop;
                        }
                    }
                    this.closeContextMenu();
                    this.closeModal();
                    this.closeLightbox();
                    this.disconnectMediaObserver();
                    unloadMediaSrcKeepDataset(this.shellEl);
                    this.emitStateChange("minimized");
                }
                else {
                    restoreSavedDirectImgSrcs(this.shellEl);
                    this.disconnectMediaObserver();
                    if (this.scrollEl) {
                        this.observeLazyMediaIn(this.scrollEl);
                    }
                    this.emitStateChange("open");
                }
            },
            onEscape: () => {
                if (this.activeMenuEl) {
                    this.closeContextMenu();
                    return;
                }
                if (this.lightboxEl) {
                    this.closeLightbox();
                    return;
                }
                if (this.modalEl) {
                    this.closeModal();
                    return;
                }
                if (this.viewMode !== "list") {
                    this.navigateBack();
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
            window.removeEventListener("blur", this.onMenuPassiveDismiss);
            window.removeEventListener("resize", this.onMenuPassiveDismiss);
            this.menuListenerBound = false;
        }
    }

    private closeModal(): void {
        this.modalEl?.remove();
        this.modalEl = null;
    }

    private showPopoverMenu(
        anchor: HTMLElement | { x: number; y: number },
        items: Array<
            | {
                label: string;
                desc?: string;
                icon?: string;
                hint?: string;
                chevron?: boolean;
                danger?: boolean;
                toggle?: {
                    checked: boolean;
                    onToggle: (next: boolean) => Promise<boolean> | boolean;
                };
                onClick?: () => void;
            }
            | "sep"
        >,
    ): void {
        this.closeContextMenu();
        const menu = document.createElement("div");
        menu.className = "sitools-qz-menu";

        for (const entry of items) {
            if (entry === "sep") {
                const sep = document.createElement("div");
                sep.className = "sitools-qz-menu__sep";
                menu.append(sep);
                continue;
            }
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = entry.danger
                ? "sitools-qz-menu__item sitools-qz-menu__item--danger"
                : "sitools-qz-menu__item";

            if (entry.icon) {
                const iconSpan = document.createElement("span");
                iconSpan.className = "sitools-qz-menu__icon";
                iconSpan.innerHTML = entry.icon;
                btn.append(iconSpan);
            }

            const body = document.createElement("span");
            body.className = "sitools-qz-menu__body";
            const labelEl = document.createElement("span");
            labelEl.className = "sitools-qz-menu__label";
            labelEl.textContent = entry.label;
            body.append(labelEl);
            if (entry.desc) {
                const descEl = document.createElement("span");
                descEl.className = "sitools-qz-menu__desc";
                descEl.textContent = entry.desc;
                body.append(descEl);
            }
            btn.append(body);

            if (entry.toggle) {
                let checked = entry.toggle.checked;
                let busy = false;
                const sw = document.createElement("span");
                sw.className = "sitools-qz-switch";
                sw.dataset.checked = checked ? "1" : "0";
                const tail = document.createElement("span");
                tail.className = "sitools-qz-menu__tail";
                tail.append(sw);
                btn.append(tail);

                btn.addEventListener("click", async e => {
                    e.stopPropagation();
                    if (busy)
                        return;
                    busy = true;
                    const next = !checked;
                    sw.dataset.checked = next ? "1" : "0";
                    sw.dataset.disabled = "1";
                    try {
                        const ok = await entry.toggle!.onToggle(next);
                        checked = ok ? next : checked;
                    }
                    catch {
                        // rollback
                    }
                    finally {
                        busy = false;
                        sw.dataset.checked = checked ? "1" : "0";
                        delete sw.dataset.disabled;
                    }
                });
            }
            else {
                if (entry.hint || entry.chevron) {
                    const tail = document.createElement("span");
                    tail.className = "sitools-qz-menu__tail";
                    if (entry.hint) {
                        const h = document.createElement("span");
                        h.textContent = entry.hint;
                        tail.append(h);
                    }
                    if (entry.chevron) {
                        const ch = document.createElement("span");
                        ch.style.display = "inline-flex";
                        ch.innerHTML = ICON_CHEVRON_RIGHT_SM;
                        tail.append(ch);
                    }
                    btn.append(tail);
                }
                btn.addEventListener("click", () => {
                    this.closeContextMenu();
                    entry.onClick?.();
                });
            }
            menu.append(btn);
        }

        document.body.append(menu);
        const menuRect = menu.getBoundingClientRect();
        let left = 8;
        let top = 8;
        if (anchor instanceof HTMLElement) {
            const rect = anchor.getBoundingClientRect();
            left = Math.max(8, Math.min(window.innerWidth - menuRect.width - 8, rect.right - menuRect.width));
            const spaceBelow = window.innerHeight - rect.bottom - 8;
            const spaceAbove = rect.top - 8;
            if (menuRect.height + 6 > spaceBelow && spaceAbove > spaceBelow) {
                top = Math.max(8, rect.top - menuRect.height - 6);
                menu.style.transformOrigin = "bottom right";
            }
            else {
                top = Math.max(8, Math.min(window.innerHeight - menuRect.height - 8, rect.bottom + 6));
                menu.style.transformOrigin = "top right";
            }
        }
        else {
            const flipX = anchor.x + menuRect.width + 10 > window.innerWidth;
            const flipY = anchor.y + menuRect.height + 10 > window.innerHeight;
            left = flipX
                ? Math.max(8, anchor.x - menuRect.width - 4)
                : Math.min(window.innerWidth - menuRect.width - 8, anchor.x + 4);
            top = flipY
                ? Math.max(8, anchor.y - menuRect.height - 4)
                : Math.min(window.innerHeight - menuRect.height - 8, anchor.y + 4);
            menu.style.transformOrigin = `${flipY ? "bottom" : "top"} ${flipX ? "right" : "left"}`;
        }
        menu.style.left = `${Math.round(left)}px`;
        menu.style.top = `${Math.round(top)}px`;
        this.activeMenuEl = menu;
        if (!this.menuListenerBound) {
            document.addEventListener("mousedown", this.onGlobalMouseDown, true);
            window.addEventListener("blur", this.onMenuPassiveDismiss);
            window.addEventListener("resize", this.onMenuPassiveDismiss);
            this.menuListenerBound = true;
        }
    }

    private openMediaContextMenu(
        e: MouseEvent,
        media: QzoneRecomMediaItem,
        opts?: {
            overrideImageUrl?: string;
            inLightbox?: boolean;
            onOpenLightbox?: () => void;
        },
    ): void {
        e.preventDefault();
        e.stopPropagation();

        const isVideo = media.type === "video";
        const imgUrl = (opts?.overrideImageUrl || media.originUrl || media.thumbUrl || "").trim();
        const fallbackCandidate = opts?.overrideImageUrl
            ? (media.originUrl || media.thumbUrl || "").trim()
            : (media.thumbUrl || "").trim();
        const fallbackImgUrl = fallbackCandidate && fallbackCandidate !== imgUrl
            ? fallbackCandidate
            : undefined;
        const videoUrl = (media.videoUrl || "").trim();

        const items: Parameters<QzoneRecomDialog["showPopoverMenu"]>[1] = [];
        if (isVideo) {
            if (videoUrl) {
                items.push({
                    icon: ICON_MENU_LINK,
                    label: "复制视频链接",
                    hint: opts?.inLightbox ? "Ctrl+C" : undefined,
                    onClick: () => void copyTextSafe(videoUrl, "已复制视频链接"),
                });
            }
            if (imgUrl) {
                items.push({
                    icon: ICON_MENU_IMAGE,
                    label: "复制封面图片",
                    onClick: () => void copyQzoneImageSafe(imgUrl, fallbackImgUrl, "封面图片"),
                });
            }
            if (videoUrl) {
                items.push({
                    icon: ICON_MENU_DOWNLOAD,
                    label: "另存为视频...",
                    onClick: () => void saveQzoneMediaSafe(videoUrl, "video"),
                });
            }
            if (!opts?.inLightbox && opts?.onOpenLightbox) {
                items.push({
                    icon: ICON_MENU_ZOOM,
                    label: "播放视频",
                    onClick: () => opts.onOpenLightbox?.(),
                });
            }
            const extTarget = videoUrl || imgUrl;
            if (extTarget) {
                if (items.length > 0) {
                    items.push("sep");
                }
                items.push({
                    icon: ICON_EXTERNAL,
                    label: "在浏览器打开",
                    onClick: () => void siToolsApi.openExternalUrl(extTarget),
                });
            }
        }
        else {
            const isSr = Boolean(opts?.overrideImageUrl);
            if (imgUrl) {
                items.push({
                    icon: ICON_MENU_IMAGE,
                    label: isSr ? "复制超分图片" : "复制图片",
                    hint: opts?.inLightbox ? "Ctrl+C" : undefined,
                    onClick: () => void copyQzoneImageSafe(imgUrl, fallbackImgUrl, isSr ? "超分图片" : "图片"),
                });
                items.push({
                    icon: ICON_MENU_LINK,
                    label: isSr ? "复制超分图片链接" : "复制图片链接",
                    onClick: () => void copyTextSafe(imgUrl, isSr ? "已复制超分图片链接" : "已复制图片链接"),
                });
                items.push({
                    icon: ICON_MENU_DOWNLOAD,
                    label: isSr ? "另存为超分图片..." : "另存为图片...",
                    onClick: () => void saveQzoneMediaSafe(imgUrl, "image", fallbackImgUrl),
                });
            }
            if (!opts?.inLightbox && opts?.onOpenLightbox) {
                items.push({
                    icon: ICON_MENU_ZOOM,
                    label: "查看大图",
                    onClick: () => opts.onOpenLightbox?.(),
                });
            }
            if (imgUrl) {
                if (items.length > 0) {
                    items.push("sep");
                }
                items.push({
                    icon: ICON_EXTERNAL,
                    label: "在浏览器打开",
                    onClick: () => void siToolsApi.openExternalUrl(imgUrl),
                });
            }
        }

        if (items.length === 0) {
            return;
        }
        this.showPopoverMenu({ x: e.clientX, y: e.clientY }, items);
    }

    private openInfoModal(): void {
        if (!this.shellEl)
            return;
        this.closeModal();
        const backdrop = document.createElement("div");
        backdrop.className = "sitools-qz-modal-backdrop";
        const modal = document.createElement("div");
        modal.className = "sitools-qz-modal";

        const head = document.createElement("div");
        head.className = "sitools-qz-modal__head";
        const headLeft = document.createElement("span");
        headLeft.className = "sitools-qz-modal__head-left";
        const headIcon = document.createElement("span");
        headIcon.className = "sitools-qz-modal__head-icon";
        headIcon.innerHTML = ICON_INFO;
        const title = document.createElement("span");
        title.textContent = this.activeTab === "friend"
            ? "关于好友动态"
            : this.activeTab === "memory"
                ? "关于空间回忆"
                : this.activeTab === "intimate"
                    ? "关于亲密空间"
                    : "关于空友爱看";
        headLeft.append(headIcon, title);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-qz-icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.closeModal());
        head.append(headLeft, closeBtn);

        const desc = document.createElement("div");
        desc.style.cssText = "font-size:13.5px;line-height:1.68;color:var(--text_secondary,#4b5563);";
        desc.textContent = this.activeTab === "friend"
            ? "直接在 QQNT 内浏览好友的 QQ 空间最新动态，支持点赞、评论回复、转发说说、收藏、话题探索与查看好友主页、留言板及贴贴。"
            : this.activeTab === "memory"
                ? "同步手机 QQ「空间回忆 / 那年今日」，按时间范围回顾你的历史说说与精编相册，点击任意照片可在大图灯箱中一键启用官方云端 AI 超分增强。"
                : this.activeTab === "intimate"
                    ? "同步手机 QQ「亲密空间」（情侣、闺蜜、死党、基友、搭子空间），支持查看纪念日与相伴天数、浏览空间动态与亲密相册，并可直接点赞与评论互动。"
                    : `${this.streams.public.subtitle || "发现更多空友们主动贡献的优质说说。"} 支持推一推、点赞、评论回复、转发到我的空间、蹲住创作者、话题标签探索、减少推荐与投稿管理。`;

        const foot = document.createElement("div");
        foot.className = "sitools-qz-modal__foot";
        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = "sitools-qz-btn-primary";
        okBtn.textContent = "知道了";
        okBtn.addEventListener("click", () => this.closeModal());
        foot.append(okBtn);

        modal.append(head, desc, foot);
        backdrop.append(modal);
        backdrop.addEventListener("click", e => {
            if (e.target === backdrop)
                this.closeModal();
        });
        this.shellEl.append(backdrop);
        this.modalEl = backdrop;
    }

    private openPublishModal(defaultContribute = false): void {
        if (!this.shellEl)
            return;
        this.closeModal();
        const backdrop = document.createElement("div");
        backdrop.className = "sitools-qz-modal-backdrop";
        const modal = document.createElement("div");
        modal.className = "sitools-qz-modal";

        const head = document.createElement("div");
        head.className = "sitools-qz-modal__head";
        const headLeft = document.createElement("span");
        headLeft.className = "sitools-qz-modal__head-left";
        const headIcon = document.createElement("span");
        headIcon.className = "sitools-qz-modal__head-icon";
        headIcon.innerHTML = ICON_COMPOSE;
        const title = document.createElement("span");
        title.textContent = "发表说说";
        headLeft.append(headIcon, title);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-qz-icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.closeModal());
        head.append(headLeft, closeBtn);

        const textarea = document.createElement("textarea");
        textarea.className = "sitools-qz-modal__textarea";
        textarea.placeholder = "分享此刻的想法...";

        let visibility: 1 | 4 | 64 = 1;
        let contributeChecked = defaultContribute || this.activeTab === "public";

        const visTabs = document.createElement("div");
        visTabs.className = "sitools-qz-tabs";
        visTabs.style.alignSelf = "flex-start";
        const visOpts: Array<{ v: 1 | 4 | 64; label: string }> = [
            { v: 1, label: "所有人可见" },
            { v: 4, label: "好友可见" },
            { v: 64, label: "仅自己可见" },
        ];

        const contribRow = document.createElement("div");
        contribRow.className = "sitools-qz-toggle-row";
        const contribText = document.createElement("div");
        contribText.className = "sitools-qz-toggle-row__text";
        const contribTitle = document.createElement("div");
        contribTitle.className = "sitools-qz-toggle-row__title";
        contribTitle.textContent = "同时投稿至「空友爱看」";
        const contribSub = document.createElement("div");
        contribSub.className = "sitools-qz-toggle-row__sub";
        contribSub.textContent = "仅公开说说可参与投稿，收获更多互动";
        contribText.append(contribTitle, contribSub);
        const contribSw = document.createElement("span");
        contribSw.className = "sitools-qz-switch";
        contribSw.dataset.checked = contributeChecked ? "1" : "0";
        contribRow.append(contribText, contribSw);

        contribRow.addEventListener("click", () => {
            if (visibility !== 1)
                return;
            contributeChecked = !contributeChecked;
            contribSw.dataset.checked = contributeChecked ? "1" : "0";
        });

        const visBtns: HTMLButtonElement[] = [];
        for (const opt of visOpts) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = opt.v === visibility ? "sitools-qz-tab is-active" : "sitools-qz-tab";
            btn.style.fontSize = "12.5px";
            btn.textContent = opt.label;
            btn.addEventListener("click", () => {
                visibility = opt.v;
                for (let i = 0; i < visOpts.length; i += 1) {
                    visBtns[i]!.classList.toggle("is-active", visOpts[i]!.v === visibility);
                }
                if (visibility !== 1) {
                    contributeChecked = false;
                    contribSw.dataset.checked = "0";
                    contribSw.dataset.disabled = "1";
                }
                else {
                    delete contribSw.dataset.disabled;
                }
            });
            visBtns.push(btn);
            visTabs.append(btn);
        }

        const foot = document.createElement("div");
        foot.className = "sitools-qz-modal__foot";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "sitools-qz-load-btn";
        cancelBtn.textContent = "取消";
        cancelBtn.addEventListener("click", () => this.closeModal());

        const submitBtn = document.createElement("button");
        submitBtn.type = "button";
        submitBtn.className = "sitools-qz-btn-primary";
        submitBtn.textContent = "发表";
        submitBtn.disabled = true;

        textarea.addEventListener("input", () => {
            submitBtn.disabled = !textarea.value.trim();
        });

        submitBtn.addEventListener("click", async () => {
            const content = textarea.value.trim();
            if (!content)
                return;
            submitBtn.disabled = true;
            submitBtn.textContent = "发表中...";
            let succeeded = false;
            try {
                const res = await siToolsApi.publishQzoneMood({
                    content,
                    visibility,
                    contributeToPublic: visibility === 1 && contributeChecked,
                });
                if (!res.ok) {
                    ui.toast(res.error || "发表说说失败", "error");
                    return;
                }
                succeeded = true;
                ui.toast(res.message || "说说发表成功", "success");
                if (this.modalEl === backdrop) {
                    this.closeModal();
                }
                if (this.viewMode === "contribute") {
                    void this.loadContributeFeeds(true);
                }
                else if (this.activeTab === "friend" && this.viewMode === "list") {
                    void this.loadFeeds(true);
                }
            }
            catch (err) {
                ui.toast(err instanceof Error ? err.message : "发表说说失败", "error");
            }
            finally {
                if (!succeeded && this.modalEl === backdrop) {
                    submitBtn.disabled = !textarea.value.trim();
                    submitBtn.textContent = "发表";
                }
            }
        });

        foot.append(cancelBtn, submitBtn);
        modal.append(head, textarea, visTabs, contribRow, foot);
        backdrop.append(modal);
        backdrop.addEventListener("click", e => {
            if (e.target === backdrop)
                this.closeModal();
        });
        this.shellEl.append(backdrop);
        this.modalEl = backdrop;
        requestAnimationFrame(() => textarea.focus());
    }

    private openForwardModal(feed: QzoneRecomFeedItem): void {
        if (!this.shellEl)
            return;
        if (!feed.unionIdBase64) {
            ui.toast("该动态暂不支持直接转发", "error");
            return;
        }
        this.closeModal();
        const backdrop = document.createElement("div");
        backdrop.className = "sitools-qz-modal-backdrop";
        const modal = document.createElement("div");
        modal.className = "sitools-qz-modal";

        const head = document.createElement("div");
        head.className = "sitools-qz-modal__head";
        const headLeft = document.createElement("span");
        headLeft.className = "sitools-qz-modal__head-left";
        const headIcon = document.createElement("span");
        headIcon.className = "sitools-qz-modal__head-icon";
        headIcon.innerHTML = ICON_SHARE;
        const title = document.createElement("span");
        title.textContent = "转发到我的空间";
        headLeft.append(headIcon, title);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-qz-icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.closeModal());
        head.append(headLeft, closeBtn);

        const quote = document.createElement("div");
        quote.className = "sitools-qz-modal__quote";
        quote.textContent = `@${feed.nickname}：${feed.content || (feed.media.length > 0 ? `[${feed.media.length} 张图片/视频]` : "空间动态")}`;

        const textarea = document.createElement("textarea");
        textarea.className = "sitools-qz-modal__textarea";
        textarea.style.minHeight = "82px";
        textarea.placeholder = "顺便说点什么吧...（可留空）";

        let alsoComment = false;
        const toggleRow = document.createElement("div");
        toggleRow.className = "sitools-qz-toggle-row";
        const tText = document.createElement("div");
        tText.className = "sitools-qz-toggle-row__text";
        const tTitle = document.createElement("div");
        tTitle.className = "sitools-qz-toggle-row__title";
        tTitle.textContent = "同时评论给作者";
        tText.append(tTitle);
        const tSw = document.createElement("span");
        tSw.className = "sitools-qz-switch";
        tSw.dataset.checked = "0";
        toggleRow.append(tText, tSw);
        toggleRow.addEventListener("click", () => {
            alsoComment = !alsoComment;
            tSw.dataset.checked = alsoComment ? "1" : "0";
        });

        const foot = document.createElement("div");
        foot.className = "sitools-qz-modal__foot";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "sitools-qz-load-btn";
        cancelBtn.textContent = "取消";
        cancelBtn.addEventListener("click", () => this.closeModal());

        const submitBtn = document.createElement("button");
        submitBtn.type = "button";
        submitBtn.className = "sitools-qz-btn-primary";
        submitBtn.textContent = "确认转发";
        submitBtn.addEventListener("click", async () => {
            submitBtn.disabled = true;
            submitBtn.textContent = "转发中...";
            let succeeded = false;
            try {
                const res = await siToolsApi.forwardQzoneFeed({
                    unionIdBase64: feed.unionIdBase64,
                    recomInfoBase64: feed.recomInfoBase64,
                    reason: textarea.value.trim(),
                    alsoComment,
                });
                if (!res.ok) {
                    ui.toast(res.error || "转发说说失败", "error");
                    return;
                }
                succeeded = true;
                this.mutateFeedAcrossLists(feed.feedId, f => {
                    f.shareCount += 1;
                });
                ui.toast(res.message || "已转发到我的 QQ 空间", "success");
                if (this.modalEl === backdrop) {
                    this.closeModal();
                }
                this.render();
            }
            catch (err) {
                ui.toast(err instanceof Error ? err.message : "转发说说失败", "error");
            }
            finally {
                if (!succeeded && this.modalEl === backdrop) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = "确认转发";
                }
            }
        });

        foot.append(cancelBtn, submitBtn);
        modal.append(head, quote, textarea, toggleRow, foot);
        backdrop.append(modal);
        backdrop.addEventListener("click", e => {
            if (e.target === backdrop)
                this.closeModal();
        });
        this.shellEl.append(backdrop);
        this.modalEl = backdrop;
        requestAnimationFrame(() => textarea.focus());
    }

    private openManageMenu(anchor: HTMLElement): void {
        this.showPopoverMenu(anchor, [
            {
                icon: ICON_GUESTBOOK,
                label: "留言板与贴贴",
                desc: "查看空间留言与好友贴贴榜",
                chevron: true,
                onClick: () => this.openToSubView("guestbook"),
            },
            {
                icon: ICON_HASH_TAG,
                label: "话题广场",
                desc: "按 #话题 标签探索空间动态",
                chevron: true,
                onClick: () => this.openTagView("", ""),
            },
            {
                icon: ICON_CONTRIB_BANNER,
                label: "投稿管理",
                desc: "管理我的说说投稿或撤回",
                chevron: true,
                onClick: () => this.openContributeView(),
            },
            {
                icon: ICON_MENU_FOLLOWS,
                label: "蹲住与粉丝",
                desc: "管理蹲住的空友与粉丝",
                hint: this.followingCount > 0 ? String(this.followingCount) : undefined,
                chevron: true,
                onClick: () => this.openFollowsView(),
            },
            "sep",
            {
                icon: ICON_MENU_SPARKLE,
                label: "个性化推荐",
                desc: "按兴趣推荐空友动态",
                toggle: {
                    checked: this.rcmdEnabled,
                    onToggle: async next => {
                        const res = await siToolsApi.setQzoneRcmdSwitch({ enabled: next });
                        if (res.ok) {
                            this.rcmdEnabled = next;
                            ui.toast(res.message || (next ? "已开启个性化推荐" : "已关闭个性化推荐"), "success");
                            return true;
                        }
                        ui.toast(res.error || "切换失败", "error");
                        return false;
                    },
                },
            },
            {
                icon: ICON_MENU_SHIELD,
                label: "过滤广告动态",
                desc: "自动隐藏推广卡片",
                toggle: {
                    checked: this.config.filterAds,
                    onToggle: async next => {
                        this.config = { ...this.config, filterAds: next };
                        await siToolsApi.patchConfig({ qzoneRecom: { filterAds: next } });
                        ui.toast(next ? "已开启广告过滤" : "已关闭广告过滤", "success");
                        if (this.viewMode === "list" && (this.activeTab === "public" || this.activeTab === "friend")) {
                            void this.loadFeeds(true);
                        }
                        return true;
                    },
                },
            },
            "sep",
            {
                icon: ICON_EXTERNAL,
                label: "打开原版 QQ 空间",
                desc: "访问相册、日志等完整页面",
                onClick: () => {
                    if (this.onOpenNativeQzone) {
                        this.onOpenNativeQzone();
                    }
                    else {
                        const url = this.selfUin
                            ? `https://user.qzone.qq.com/${this.selfUin}`
                            : "https://user.qzone.qq.com/";
                        void siToolsApi.openExternalUrl(url);
                    }
                },
            },
        ]);
    }

    private openShareMenu(anchor: HTMLElement, feed: QzoneRecomFeedItem): void {
        const items: Parameters<QzoneRecomDialog["showPopoverMenu"]>[1] = [];
        if (feed.unionIdBase64 && !feed.intimateSpaceId) {
            items.push({
                icon: ICON_SHARE,
                label: "转发到我的空间",
                desc: "附言转发为自己的说说",
                onClick: () => this.openForwardModal(feed),
            });
        }
        items.push({
            icon: ICON_MENU_LINK,
            label: "复制分享链接",
            desc: "复制文案与动态地址",
            onClick: () => {
                const shareText = feed.feedUrl
                    ? `${feed.nickname}：${feed.content ? `${feed.content.slice(0, 80)} ` : ""}${feed.feedUrl}`
                    : feed.content;
                void copyTextSafe(shareText, "已复制动态分享链接");
            },
        });
        this.showPopoverMenu(anchor, items);
    }

    private closeLightbox(): void {
        this.closeContextMenu();
        this.lightboxSessionId += 1;
        if (this.lightboxKeyHandler) {
            window.removeEventListener("keydown", this.lightboxKeyHandler, true);
            this.lightboxKeyHandler = null;
        }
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
        const sessionId = ++this.lightboxSessionId;
        let currentIdx = Math.max(0, Math.min(items.length - 1, startIndex));

        interface SuperResCacheEntry {
            srUrl: string;
            srWidth: number;
            srHeight: number;
            srSize: number;
        }
        const srCache = new Map<number, SuperResCacheEntry>();
        const showingOrigin = new Set<number>();
        const srLoading = new Set<number>();

        const overlay = document.createElement("div");
        overlay.className = "sitools-qz-lightbox";
        overlay.tabIndex = -1;

        const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

        const runSuperRes = async (idx: number, item: QzoneRecomMediaItem): Promise<void> => {
            if (srLoading.has(idx)) {
                return;
            }
            const targetUrl = item.originUrl || item.thumbUrl;
            if (!targetUrl) {
                ui.toast("未找到可用于超分的图片地址", "error");
                return;
            }
            srLoading.add(idx);
            if (currentIdx === idx && this.lightboxSessionId === sessionId) {
                renderSlide();
            }
            try {
                const start = await siToolsApi.startQzoneSuperRes({
                    url: targetUrl,
                    albumId: item.albumId,
                    lloc: item.lloc,
                });
                if (this.lightboxSessionId !== sessionId) {
                    return;
                }
                if (!start.ok || !start.taskId) {
                    ui.toast(start.error || "发起 AI 画质增强失败", "error");
                    return;
                }
                let delayMs = Math.max(600, Math.min(2000, start.expectedTimeMs || 1000));
                let done = false;
                for (let attempt = 0; attempt < 15; attempt += 1) {
                    await sleep(delayMs);
                    if (this.lightboxSessionId !== sessionId) {
                        return;
                    }
                    const q = await siToolsApi.queryQzoneSuperRes({ taskId: start.taskId });
                    if (this.lightboxSessionId !== sessionId) {
                        return;
                    }
                    if (!q.ok) {
                        ui.toast(q.error || "查询 AI 超分状态失败", "error");
                        return;
                    }
                    if (q.status === 1 && q.srUrl) {
                        srCache.set(idx, {
                            srUrl: q.srUrl,
                            srWidth: q.srWidth,
                            srHeight: q.srHeight,
                            srSize: q.srSize,
                        });
                        showingOrigin.delete(idx);
                        done = true;
                        ui.toast(
                            q.srWidth > 0 && q.srHeight > 0
                                ? `AI 超分完成 (${q.srWidth}×${q.srHeight})`
                                : "AI 超分画质增强完成",
                            "success",
                        );
                        break;
                    }
                    if (q.status >= 2) {
                        ui.toast(q.error || "云端 AI 超分处理失败", "error");
                        return;
                    }
                    delayMs = Math.max(800, Math.min(2500, q.nextRetryMs || 1200));
                }
                if (!done && this.lightboxSessionId === sessionId) {
                    ui.toast("AI 超分处理超时，请稍后再试", "error");
                }
            }
            catch (err) {
                if (this.lightboxSessionId === sessionId) {
                    ui.toast(err instanceof Error ? err.message : "AI 超分增强失败", "error");
                }
            }
            finally {
                srLoading.delete(idx);
                if (currentIdx === idx && this.lightboxSessionId === sessionId) {
                    renderSlide();
                }
            }
        };

        const renderSlide = (): void => {
            this.closeContextMenu();
            releaseMediaNodes(overlay);
            overlay.replaceChildren();
            const item = items[currentIdx]!;
            const srInfo = srCache.get(currentIdx);
            const isShowingSr = Boolean(srInfo && !showingOrigin.has(currentIdx));
            const isEnhancing = srLoading.has(currentIdx);
            const origUrl = item.originUrl || item.thumbUrl;
            const activeUrl = isShowingSr && srInfo ? srInfo.srUrl : origUrl;

            const top = document.createElement("div");
            top.className = "sitools-qz-lightbox__top";

            const topLeft = document.createElement("div");
            topLeft.className = "sitools-qz-lightbox__top-left";
            const counter = document.createElement("span");
            counter.className = "sitools-qz-lightbox__counter";
            counter.textContent = items.length > 1 ? `${currentIdx + 1} / ${items.length}` : "媒体预览";
            topLeft.append(counter);

            if (srInfo) {
                const srBadge = document.createElement("span");
                srBadge.className = "sitools-qz-lightbox__sr-badge";
                const dimText = srInfo.srWidth > 0 && srInfo.srHeight > 0
                    ? ` ${srInfo.srWidth}×${srInfo.srHeight}`
                    : "";
                srBadge.innerHTML = `${ICON_AI_ENHANCE}<span></span>`;
                srBadge.querySelector("span")!.textContent = isShowingSr
                    ? `AI 超分${dimText}`
                    : "正在对比原图";
                topLeft.append(srBadge);
            }

            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.className = "sitools-qz-lightbox__btn";
            closeBtn.title = "关闭预览 (Esc)";
            closeBtn.innerHTML = ICON_CLOSE;
            closeBtn.addEventListener("click", () => this.closeLightbox());
            top.append(topLeft, closeBtn);

            if (item.type === "video" && item.videoUrl) {
                const video = document.createElement("video");
                video.className = "sitools-qz-lightbox__media";
                video.src = item.videoUrl;
                video.poster = item.thumbUrl;
                video.controls = true;
                video.autoplay = true;
                video.addEventListener("click", e => e.stopPropagation());
                video.addEventListener("contextmenu", e => {
                    this.openMediaContextMenu(e, item, { inLightbox: true });
                });
                overlay.append(top, video);
            }
            else {
                const img = document.createElement("img");
                img.className = "sitools-qz-lightbox__media";
                img.src = activeUrl;
                img.alt = "";
                img.referrerPolicy = "no-referrer";
                const fbCandidates = Array.from(
                    new Set(
                        [
                            isShowingSr ? origUrl : "",
                            item.thumbUrl && item.thumbUrl !== activeUrl ? item.thumbUrl : "",
                        ].filter(u => Boolean(u) && u !== activeUrl),
                    ),
                );
                let fbIdx = 0;
                img.onerror = () => {
                    if (fbIdx < fbCandidates.length) {
                        const nextFb = fbCandidates[fbIdx++]!;
                        img.src = nextFb;
                    }
                };
                img.addEventListener("click", e => e.stopPropagation());
                img.addEventListener("contextmenu", e => {
                    this.openMediaContextMenu(e, item, {
                        overrideImageUrl: isShowingSr && srInfo ? srInfo.srUrl : undefined,
                        inLightbox: true,
                    });
                });
                overlay.append(top, img);
            }

            if (items.length > 1) {
                const prevBtn = document.createElement("button");
                prevBtn.type = "button";
                prevBtn.className = "sitools-qz-lightbox__nav sitools-qz-lightbox__nav--prev";
                prevBtn.title = "上一张 (←)";
                prevBtn.innerHTML = ICON_CHEVRON_LEFT;
                prevBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    currentIdx = (currentIdx - 1 + items.length) % items.length;
                    renderSlide();
                });

                const nextBtn = document.createElement("button");
                nextBtn.type = "button";
                nextBtn.className = "sitools-qz-lightbox__nav sitools-qz-lightbox__nav--next";
                nextBtn.title = "下一张 (→)";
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
            bottom.addEventListener("click", e => e.stopPropagation());

            if (item.type !== "video") {
                if (srInfo) {
                    const toggleSrBtn = document.createElement("button");
                    toggleSrBtn.type = "button";
                    toggleSrBtn.className = isShowingSr
                        ? "sitools-qz-lightbox__pill sitools-qz-lightbox__pill--active"
                        : "sitools-qz-lightbox__pill sitools-qz-lightbox__pill--ai";
                    toggleSrBtn.innerHTML = `${ICON_COMPARE}<span>${isShowingSr ? "对比原图" : "查看超分图"}</span>`;
                    toggleSrBtn.addEventListener("click", e => {
                        e.stopPropagation();
                        if (showingOrigin.has(currentIdx)) {
                            showingOrigin.delete(currentIdx);
                        }
                        else {
                            showingOrigin.add(currentIdx);
                        }
                        renderSlide();
                    });
                    bottom.append(toggleSrBtn);
                }
                else {
                    const srBtn = document.createElement("button");
                    srBtn.type = "button";
                    srBtn.className = "sitools-qz-lightbox__pill sitools-qz-lightbox__pill--ai";
                    srBtn.disabled = isEnhancing;
                    srBtn.innerHTML = `${ICON_AI_ENHANCE}<span>${isEnhancing ? "AI 增强中..." : "AI 超分增强"}</span>`;
                    srBtn.addEventListener("click", e => {
                        e.stopPropagation();
                        void runSuperRes(currentIdx, item);
                    });
                    bottom.append(srBtn);
                }
            }

            const fallbackImgUrl = isShowingSr
                ? (origUrl && origUrl !== activeUrl ? origUrl : undefined)
                : (item.thumbUrl && item.thumbUrl !== activeUrl ? item.thumbUrl : undefined);

            if (item.type !== "video") {
                const copyImgBtn = document.createElement("button");
                copyImgBtn.type = "button";
                copyImgBtn.className = "sitools-qz-lightbox__pill";
                copyImgBtn.title = "复制图片到剪贴板 (Ctrl+C)";
                copyImgBtn.textContent = isShowingSr ? "复制超分图" : "复制图片";
                copyImgBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    void copyQzoneImageSafe(
                        activeUrl,
                        fallbackImgUrl,
                        isShowingSr ? "超分图片" : "图片",
                    );
                });
                bottom.append(copyImgBtn);
            }

            const copyUrlBtn = document.createElement("button");
            copyUrlBtn.type = "button";
            copyUrlBtn.className = "sitools-qz-lightbox__pill";
            copyUrlBtn.textContent = isShowingSr ? "复制超分链接" : "复制链接";
            copyUrlBtn.addEventListener("click", e => {
                e.stopPropagation();
                const target = item.type === "video" && item.videoUrl ? item.videoUrl : activeUrl;
                void copyTextSafe(target, isShowingSr ? "已复制 AI 超分图片链接" : "已复制媒体链接");
            });

            const saveBtn = document.createElement("button");
            saveBtn.type = "button";
            saveBtn.className = "sitools-qz-lightbox__pill";
            saveBtn.textContent = "保存";
            saveBtn.addEventListener("click", e => {
                e.stopPropagation();
                if (item.type === "video" && item.videoUrl) {
                    void saveQzoneMediaSafe(item.videoUrl, "video");
                }
                else {
                    void saveQzoneMediaSafe(
                        activeUrl,
                        "image",
                        fallbackImgUrl,
                    );
                }
            });

            const openBrowserBtn = document.createElement("button");
            openBrowserBtn.type = "button";
            openBrowserBtn.className = "sitools-qz-lightbox__pill";
            openBrowserBtn.textContent = "浏览器打开";
            openBrowserBtn.addEventListener("click", e => {
                e.stopPropagation();
                const target = item.type === "video" && item.videoUrl ? item.videoUrl : activeUrl;
                void siToolsApi.openExternalUrl(target);
            });
            bottom.append(copyUrlBtn, saveBtn, openBrowserBtn);
            overlay.append(bottom);
        };

        overlay.addEventListener("click", e => {
            if (e.target === overlay) {
                this.closeLightbox();
            }
        });

        this.lightboxKeyHandler = (e: KeyboardEvent) => {
            if (
                !this.isOpen()
                || this.dockHandle?.isMinimized()
                || !this.lightboxEl?.isConnected
                || this.lightboxSessionId !== sessionId
            ) {
                return;
            }
            const active = document.activeElement;
            if (
                active instanceof HTMLInputElement
                || active instanceof HTMLTextAreaElement
                || active instanceof HTMLSelectElement
                || (active instanceof HTMLElement && active.isContentEditable)
            ) {
                return;
            }
            const focusInsideDialog = Boolean(
                (active instanceof Node && this.dialogEl?.contains(active))
                || active === document.body
                || active === document.documentElement
                || active === null,
            );
            if (!focusInsideDialog) {
                return;
            }
            if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "c") {
                const selText = window.getSelection?.()?.toString();
                if (selText && selText.length > 0) {
                    return;
                }
                const item = items[currentIdx];
                if (!item) {
                    return;
                }
                e.preventDefault();
                e.stopPropagation();
                if (item.type === "video" && item.videoUrl) {
                    void copyTextSafe(item.videoUrl, "已复制视频链接");
                }
                else {
                    const srInfo = srCache.get(currentIdx);
                    const isShowingSr = Boolean(srInfo && !showingOrigin.has(currentIdx));
                    const origUrl = item.originUrl || item.thumbUrl;
                    const targetUrl = isShowingSr && srInfo ? srInfo.srUrl : origUrl;
                    const fbUrl = isShowingSr
                        ? (origUrl && origUrl !== targetUrl ? origUrl : undefined)
                        : (item.thumbUrl && item.thumbUrl !== targetUrl ? item.thumbUrl : undefined);
                    void copyQzoneImageSafe(
                        targetUrl,
                        fbUrl,
                        isShowingSr ? "超分图片" : "图片",
                    );
                }
                return;
            }
            if (items.length <= 1) {
                return;
            }
            if (e.key === "ArrowLeft") {
                e.preventDefault();
                currentIdx = (currentIdx - 1 + items.length) % items.length;
                renderSlide();
            }
            else if (e.key === "ArrowRight") {
                e.preventDefault();
                currentIdx = (currentIdx + 1) % items.length;
                renderSlide();
            }
        };
        window.addEventListener("keydown", this.lightboxKeyHandler, true);

        renderSlide();
        this.shellEl.append(overlay);
        this.lightboxEl = overlay;
        requestAnimationFrame(() => {
            if (this.lightboxEl === overlay && overlay.isConnected) {
                try {
                    overlay.focus({ preventScroll: true });
                }
                catch {}
            }
        });
    }

    private openFeedMenu(anchor: HTMLElement, feed: QzoneRecomFeedItem): void {
        const items: Parameters<QzoneRecomDialog["showPopoverMenu"]>[1] = [];
        const hasNumericUin = /^\d+$/.test(feed.uin);

        if (this.activeTab === "public" && this.viewMode !== "author" && !feed.intimateSpaceId) {
            items.push({
                icon: ICON_MENU_DISLIKE,
                label: "不感兴趣",
                desc: "减少此类内容推荐",
                onClick: () => void this.dislikeFeed(feed),
            });
        }
        if (feed.unionIdBase64 && !feed.intimateSpaceId) {
            items.push({
                icon: ICON_SHARE,
                label: "转发到空间",
                onClick: () => this.openForwardModal(feed),
            });
            items.push({
                icon: ICON_MENU_FAV,
                label: "收藏说说",
                onClick: () => void this.favFeed(feed),
            });
        }
        if (hasNumericUin && this.viewMode !== "author") {
            items.push({
                icon: ICON_MENU_USER,
                label: "查看 Ta 的主页",
                chevron: true,
                onClick: () => this.openAuthorProfile(feed.uin, feed.nickname, feed.avatarUrl, feed.isFollowed),
            });
        }

        if (items.length > 0) {
            items.push("sep");
        }

        if (feed.content) {
            items.push({
                icon: ICON_MENU_COPY,
                label: "复制文案",
                onClick: () => void copyTextSafe(feed.content, "已复制说说文案"),
            });
        }
        if (feed.feedUrl) {
            items.push({
                icon: ICON_MENU_LINK,
                label: "复制链接",
                onClick: () => void copyTextSafe(feed.feedUrl, "已复制说说链接"),
            });
            items.push({
                icon: ICON_EXTERNAL,
                label: "浏览器打开",
                onClick: () => void siToolsApi.openExternalUrl(feed.feedUrl),
            });
        }
        if (hasNumericUin) {
            items.push({
                icon: ICON_MENU_COPY,
                label: "复制 QQ 号",
                hint: feed.uin,
                onClick: () => void copyTextSafe(feed.uin, "已复制对方 QQ 号"),
            });
        }
        if (this.activeTab === "public" && !feed.intimateSpaceId && hasNumericUin && feed.uin !== this.selfUin) {
            items.push("sep");
            items.push({
                icon: ICON_MENU_BLOCK,
                label: "屏蔽该作者",
                danger: true,
                onClick: () => void this.blockAuthor(feed),
            });
        }

        this.showPopoverMenu(anchor, items);
    }

    private mutateFeedAcrossLists(feedId: string, fn: (feed: QzoneRecomFeedItem) => void): void {
        if (this.detailFeed?.feedId === feedId) {
            fn(this.detailFeed);
        }
        for (const s of [this.streams.public, this.streams.friend]) {
            const hit = s.feeds.find(f => f.feedId === feedId);
            if (hit)
                fn(hit);
        }
        const aHit = this.authorFeeds.find(f => f.feedId === feedId);
        if (aHit)
            fn(aHit);
        const iHit = this.intimateFeeds.find(f => f.feedId === feedId);
        if (iHit)
            fn(iHit);
        const tHit = this.tagFeeds.find(f => f.feedId === feedId);
        if (tHit)
            fn(tHit);
        for (const m of this.memoryMoments) {
            if (m.feed?.feedId === feedId) {
                fn(m.feed);
            }
        }
    }

    private syncListChrome(): void {
        const s = this.curStream;
        if (this.refreshBtnEl && this.viewMode === "list") {
            this.refreshBtnEl.classList.toggle("is-spinning", s.loading);
        }
        if (this.loadMoreBtnEl) {
            this.loadMoreBtnEl.disabled = s.loading;
            this.loadMoreBtnEl.textContent = s.loading ? "正在加载更多..." : "加载更多动态";
        }
    }

    private updateListFooterAndSentinel(): void {
        if (!this.footerEl || !this.scrollEl) {
            return;
        }
        const s = this.curStream;
        this.disconnectSentinel();
        this.footerEl.replaceChildren();
        this.loadMoreBtnEl = null;

        if (s.hasMore) {
            if (s.error) {
                const errHint = document.createElement("div");
                errHint.style.cssText = "font-size:12px;color:#ef4444;";
                errHint.textContent = s.error;
                this.footerEl.append(errHint);
            }
            const moreBtn = document.createElement("button");
            moreBtn.type = "button";
            moreBtn.className = "sitools-qz-load-btn";
            moreBtn.disabled = s.loading;
            moreBtn.textContent = s.loading
                ? "正在加载更多..."
                : s.error
                    ? "重试加载更多"
                    : "加载更多动态";
            moreBtn.addEventListener("click", () => {
                s.error = "";
                s.emptyPageStreak = 0;
                void this.loadFeeds(false);
            });
            this.footerEl.append(moreBtn);
            this.loadMoreBtnEl = moreBtn;

            if (this.config.autoLoadMore && !s.loading && !s.error && s.emptyPageStreak < 2) {
                const scrollRoot = this.scrollEl;
                this.sentinelObserver = new IntersectionObserver(
                    entries => {
                        const cur = this.curStream;
                        if (
                            entries.some(e => e.isIntersecting)
                            && !cur.loading
                            && !cur.error
                            && cur.hasMore
                            && cur.emptyPageStreak < 2
                            && this.isOpen()
                            && !this.dockHandle?.isMinimized()
                        ) {
                            void this.loadFeeds(false);
                        }
                    },
                    { root: scrollRoot, rootMargin: "240px" },
                );
                this.sentinelObserver.observe(this.footerEl);
            }
        }
        else {
            this.footerEl.textContent = s.footerText || (this.activeTab === "friend" ? "没有更多好友动态了" : "暂时没有更多推荐动态啦");
        }
    }

    private appendFeedsIncrementally(newItems: QzoneRecomFeedItem[]): void {
        if (!this.feedListEl || !this.scrollEl) {
            this.render();
            return;
        }

        const s = this.curStream;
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
        if (s.feeds.length > MAX_LIVE_FEEDS) {
            const excess = s.feeds.length - MAX_LIVE_FEEDS;
            const removedFeeds = s.feeds.splice(0, excess);
            for (const rf of removedFeeds) {
                s.feedIds.delete(rf.feedId);
            }
            let removedHeight = 0;
            const listGap = 10;
            for (let i = 0; i < excess; i += 1) {
                const firstCard = this.feedListEl.querySelector<HTMLElement>(".sitools-qz-card");
                if (!firstCard) {
                    break;
                }
                removedHeight += firstCard.offsetHeight + listGap;
                if (this.mediaObserver) {
                    for (const img of firstCard.querySelectorAll<HTMLImageElement>("img[data-qz-src]")) {
                        this.mediaObserver.unobserve(img);
                    }
                }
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

    private syncUpvoteButtons(feed: QzoneRecomFeedItem): void {
        if (!this.shellEl) {
            return;
        }
        const safeId = CSS.escape(feed.feedId);
        const buttons = this.shellEl.querySelectorAll<HTMLButtonElement>(
            `.sitools-qz-card[data-feed-id="${safeId}"] .sitools-qz-act-btn[data-action="upvote"]`,
        );
        for (const btn of buttons) {
            btn.className = feed.isUpvoted ? "sitools-qz-act-btn is-upvoted" : "sitools-qz-act-btn";
            btn.title = feed.isUpvoted ? "取消推一推" : "推一推给更多空友";
            btn.innerHTML = `${feed.isUpvoted ? ICON_UPVOTE_FILLED : ICON_UPVOTE}<span>${formatCount(feed.upvoteCount) || "推"}</span>`;
        }
    }

    private syncFollowButtons(targetUin: string, isFollowed: boolean): void {
        if (!this.shellEl) {
            return;
        }
        const safeUin = CSS.escape(targetUin);
        const buttons = this.shellEl.querySelectorAll<HTMLButtonElement>(
            `button[data-follow-uin="${safeUin}"]`,
        );
        for (const btn of buttons) {
            btn.className = isFollowed ? "sitools-qz-follow-btn is-followed" : "sitools-qz-follow-btn";
            btn.textContent = isFollowed ? "已蹲住" : "+ 蹲住";
        }
    }

    private refreshCurrentView(): void {
        if (this.viewMode === "detail") {
            void this.loadDetail(true, true);
        }
        else if (this.viewMode === "author") {
            void this.loadAuthorFeeds(true);
        }
        else if (this.viewMode === "contribute") {
            void this.loadContributeFeeds(true);
        }
        else if (this.viewMode === "follows") {
            void this.loadFollowList(true);
        }
        else if (this.viewMode === "guestbook") {
            if (this.guestbookSubTab === "taptap") {
                void this.loadTaptapList(true);
            }
            else {
                void this.loadGuestbook(true);
            }
        }
        else if (this.viewMode === "intimate-space") {
            if (this.intimateSpaceTab === "albums") {
                void this.loadIntimateAlbums(true);
            }
            else {
                void this.loadIntimateSpaceHeadAndFeeds(true);
            }
        }
        else if (this.viewMode === "intimate-album") {
            void this.loadIntimateAlbumMedias(true);
        }
        else if (this.viewMode === "tag") {
            if (this.tagId || this.tagName) {
                void this.loadTagFeeds(true);
            }
            else {
                this.hotTagsLoaded = false;
                void this.loadHotTags();
            }
        }
        else if (this.activeTab === "memory") {
            void this.loadMemoryMoments(true);
        }
        else if (this.activeTab === "intimate") {
            void this.loadIntimateSpaces();
        }
        else {
            void this.loadFeeds(true);
        }
    }

    private switchTab(tab: QzoneMainTab): void {
        if (this.activeTab === tab && this.viewMode === "list") {
            if (this.scrollEl && this.scrollEl.scrollTop > 40) {
                this.scrollEl.scrollTo({ top: 0, behavior: "smooth" });
            }
            else {
                this.refreshCurrentView();
            }
            return;
        }
        if (this.scrollEl && this.viewMode === "list") {
            this.tabScrollTops[this.activeTab] = this.scrollEl.scrollTop;
            if (this.activeTab === "public" || this.activeTab === "friend") {
                this.streams[this.activeTab].savedScrollTop = this.scrollEl.scrollTop;
            }
        }
        this.closeContextMenu();
        this.activeTab = tab;
        this.viewMode = "list";
        this.viewHistory = [];
        this.render({ scrollToTop: false });
        const restoredScroll = this.tabScrollTops[tab] || 0;
        requestAnimationFrame(() => {
            if (this.scrollEl) {
                this.scrollEl.scrollTop = restoredScroll;
            }
        });
        if (tab === "public" || tab === "friend") {
            if (this.streams[tab].feeds.length === 0 && !this.streams[tab].loading) {
                void this.loadFeeds(true);
            }
        }
        else if (tab === "memory") {
            if (!this.memoryLoadedOnce && !this.loadingMemory) {
                void this.loadMemoryMoments(true);
            }
        }
        else if (tab === "intimate") {
            if (!this.intimateSpacesLoadedOnce && !this.loadingIntimateSpaces) {
                void this.loadIntimateSpaces();
            }
        }
    }

    private async loadFeeds(reset: boolean): Promise<void> {
        if (this.activeTab !== "public" && this.activeTab !== "friend") {
            return;
        }
        const targetTab: "public" | "friend" = this.activeTab;
        const s = this.streams[targetTab];
        if (!reset && s.loading) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.streamSeq[targetTab];
        const prevAttach = reset ? "" : s.attachInfo;
        s.loading = true;
        if (reset) {
            s.error = "";
            s.attachInfo = "";
            s.refreshId = "";
            s.hasMore = true;
            s.emptyPageStreak = 0;
            if (s.feeds.length === 0) {
                this.render();
            }
            else {
                this.syncListChrome();
            }
        }
        else {
            s.error = "";
            this.disconnectSentinel();
            this.syncListChrome();
        }

        let succeeded = false;
        const newlyAdded: QzoneRecomFeedItem[] = [];
        try {
            const reqPayload = {
                attachInfo: prevAttach,
                refreshId: reset ? "" : s.refreshId,
                filterAds: this.config.filterAds,
            };
            const res = targetTab === "friend"
                ? await siToolsApi.getQzoneFriendFeeds(reqPayload)
                : await siToolsApi.getQzoneRecomFeeds(reqPayload);
            if (this.sessionGen !== mySession || this.streamSeq[targetTab] !== mySeq) {
                return;
            }
            if (!res.ok) {
                s.error = res.error || (targetTab === "friend" ? "拉取好友动态失败" : "拉取空友爱看动态失败");
                if (!reset) {
                    ui.toast(s.error, "error");
                }
                return;
            }

            if (res.title)
                s.title = res.title;
            if (res.subtitle)
                s.subtitle = res.subtitle;
            if (res.guideText)
                s.guideText = res.guideText;
            if (res.footerText)
                s.footerText = res.footerText;
            s.attachInfo = res.attachInfo;
            s.refreshId = res.refreshId;
            s.hasMore = Boolean(res.hasMore && res.attachInfo && (reset || res.attachInfo !== prevAttach));

            if (reset) {
                s.feeds = [];
                s.feedIds.clear();
                s.savedScrollTop = 0;
            }

            for (const item of res.feeds) {
                if (!s.feedIds.has(item.feedId)) {
                    s.feedIds.add(item.feedId);
                    s.feeds.push(item);
                    newlyAdded.push(item);
                }
            }
            if (newlyAdded.length === 0) {
                s.emptyPageStreak += 1;
                if (!reset && !res.attachInfo) {
                    s.hasMore = false;
                }
            }
            else {
                s.emptyPageStreak = 0;
            }
            s.error = "";
            succeeded = true;
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.streamSeq[targetTab] !== mySeq) {
                return;
            }
            const msg = err instanceof Error ? err.message : String(err);
            rendererLog.warn(`loadFeeds(${targetTab}) error: ${msg}`);
            s.error = msg || "拉取动态失败";
        }
        finally {
            if (this.sessionGen === mySession && this.streamSeq[targetTab] === mySeq) {
                s.loading = false;
                if (this.isOpen() && this.activeTab === targetTab) {
                    if (!reset && this.viewMode === "list" && this.feedListEl?.isConnected) {
                        this.appendFeedsIncrementally(newlyAdded);
                    }
                    else if (this.viewMode === "list") {
                        this.render({ scrollToTop: reset && succeeded });
                    }
                }
            }
        }
    }

    private pushView(nextMode: QzoneViewMode): void {
        const curScroll = this.scrollEl?.scrollTop ?? 0;
        if (this.viewMode === "list") {
            this.tabScrollTops[this.activeTab] = curScroll;
            if (this.activeTab === "public" || this.activeTab === "friend") {
                this.streams[this.activeTab].savedScrollTop = curScroll;
            }
        }
        if (this.viewMode !== nextMode) {
            this.viewHistory.push({ mode: this.viewMode, scrollTop: curScroll });
            if (this.viewHistory.length > 20) {
                this.viewHistory.shift();
            }
        }
        this.viewMode = nextMode;
    }

    private navigateBack(): void {
        this.closeContextMenu();
        this.closeModal();
        this.replyTarget = null;
        const prev = this.viewHistory.pop();
        if (prev) {
            this.viewMode = prev.mode;
            this.render({ scrollToTop: false });
            requestAnimationFrame(() => {
                if (this.scrollEl) {
                    this.scrollEl.scrollTop = prev.scrollTop;
                }
            });
            return;
        }
        this.viewMode = "list";
        this.render({ scrollToTop: false });
        const restoredScroll = this.tabScrollTops[this.activeTab] || 0;
        requestAnimationFrame(() => {
            if (this.scrollEl) {
                this.scrollEl.scrollTop = restoredScroll;
            }
        });
    }

    private openDetail(feed: QzoneRecomFeedItem, focusInput = false): void {
        if (feed.intimateSpaceId) {
            this.openIntimateCommentModal(feed);
            return;
        }
        this.pushView("detail");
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

    private openAuthorProfile(
        uin: string,
        nickname: string,
        avatarUrl: string,
        isFollowed: boolean,
        preferredMode?: "public" | "mainpage",
    ): void {
        if (!uin)
            return;
        this.closeContextMenu();
        this.pushView("author");
        this.authorUin = uin;
        this.authorNickname = nickname || uin;
        this.authorAvatarUrl = avatarUrl || `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100`;
        this.authorFollowed = isFollowed;
        this.authorMode = preferredMode ?? (this.activeTab === "friend" ? "mainpage" : "public");
        this.authorAllowFallback = !preferredMode;
        this.authorFeeds = [];
        this.authorFeedIds.clear();
        this.authorAttachInfo = "";
        this.authorHasMore = false;
        this.authorTotalCount = 0;
        this.authorError = "";
        this.render({ scrollToTop: true });
        void this.loadAuthorFeeds(true);
    }

    private async loadAuthorFeeds(reset: boolean): Promise<void> {
        if (!this.authorUin || (!reset && this.loadingAuthor)) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.authorSeq;
        const targetUin = this.authorUin;
        const targetMode = this.authorMode;
        const allowFallback = this.authorAllowFallback;
        this.loadingAuthor = true;
        if (reset) {
            this.authorError = "";
            this.authorAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneAuthorFeeds({
                hostUin: targetUin,
                attachInfo: reset ? "" : this.authorAttachInfo,
                mode: targetMode,
                allowFallback,
            });
            if (this.sessionGen !== mySession || this.authorSeq !== mySeq || this.authorUin !== targetUin)
                return;
            if (!res.ok) {
                this.authorError = res.error || "拉取作者动态失败";
                return;
            }
            this.authorMode = res.mode;
            this.authorAttachInfo = res.attachInfo;
            this.authorHasMore = res.hasMore;
            if (res.mode === "public") {
                this.authorTotalCount = res.totalCount || (reset ? 0 : this.authorTotalCount);
            }
            else {
                this.authorTotalCount = 0;
            }
            if (reset) {
                this.authorFeeds = [];
                this.authorFeedIds.clear();
            }
            for (const item of res.feeds) {
                if (!this.authorFeedIds.has(item.feedId)) {
                    this.authorFeedIds.add(item.feedId);
                    this.authorFeeds.push(item);
                }
            }
            if (this.authorFeeds.length > 80) {
                this.authorFeeds = this.authorFeeds.slice(-80);
                this.authorFeedIds = new Set(this.authorFeeds.map(f => f.feedId));
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.authorSeq !== mySeq)
                return;
            this.authorError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.authorSeq === mySeq) {
                this.loadingAuthor = false;
                if (this.isOpen() && this.viewMode === "author") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private openContributeView(): void {
        this.closeContextMenu();
        this.pushView("contribute");
        this.contributeFeeds = [];
        this.contributeAttachInfo = "";
        this.contributeHasMore = false;
        this.contributeError = "";
        this.render({ scrollToTop: true });
        void this.loadContributeFeeds(true);
    }

    private async loadContributeFeeds(reset: boolean): Promise<void> {
        if (!reset && this.loadingContribute)
            return;
        const mySession = this.sessionGen;
        const mySeq = ++this.contributeSeq;
        this.loadingContribute = true;
        if (reset) {
            this.contributeError = "";
            this.contributeAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneContributeFeeds({
                attachInfo: reset ? "" : this.contributeAttachInfo,
            });
            if (this.sessionGen !== mySession || this.contributeSeq !== mySeq)
                return;
            if (!res.ok) {
                this.contributeError = res.error || "拉取可投稿说说失败";
                return;
            }
            this.contributeAttachInfo = res.attachInfo;
            this.contributeHasMore = res.hasMore;
            if (reset) {
                this.contributeFeeds = [...res.feeds];
            }
            else {
                const seen = new Set(this.contributeFeeds.map(f => f.feedId));
                for (const item of res.feeds) {
                    if (!seen.has(item.feedId)) {
                        seen.add(item.feedId);
                        this.contributeFeeds.push(item);
                    }
                }
                if (this.contributeFeeds.length > 80) {
                    this.contributeFeeds = this.contributeFeeds.slice(-80);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.contributeSeq !== mySeq)
                return;
            this.contributeError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.contributeSeq === mySeq) {
                this.loadingContribute = false;
                if (this.isOpen() && this.viewMode === "contribute") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private openFollowsView(): void {
        this.closeContextMenu();
        this.pushView("follows");
        this.followKind = "following";
        this.followItems = [];
        this.followAttachInfo = "";
        this.followHasMore = false;
        this.followsError = "";
        this.render({ scrollToTop: true });
        void siToolsApi.getQzoneFollowSummary().then(sum => {
            if (sum.ok) {
                this.followingCount = sum.followingCount;
                this.followerCount = sum.followerCount;
                if (this.isOpen() && this.viewMode === "follows") {
                    this.render();
                }
            }
        }).catch(() => {});
        void this.loadFollowList(true);
    }

    /* ==================== 空间回忆 / 那年今日 ==================== */

    private getMemoryTimeRange(): { startTime: number; endTime: number } {
        const now = Math.floor(Date.now() / 1000);
        const day = 86400;
        if (this.memoryRange === "30d") {
            return { startTime: now - 30 * day, endTime: now };
        }
        if (this.memoryRange === "3y") {
            return { startTime: now - 3 * 365 * day, endTime: now };
        }
        if (this.memoryRange === "all") {
            return { startTime: now - 12 * 365 * day, endTime: now };
        }
        return { startTime: now - 365 * day, endTime: now };
    }

    private async loadMemoryMoments(reset: boolean): Promise<void> {
        if (!reset && this.loadingMemory) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.memorySeq;
        this.loadingMemory = true;
        if (reset) {
            this.memoryError = "";
            this.memoryAttachInfo = "";
            this.memoryHasMore = false;
            this.memoryEffectiveMode = this.memoryMode;
        }
        this.render();
        try {
            const { startTime, endTime } = this.getMemoryTimeRange();
            const res = await siToolsApi.getQzoneMemoryMoments({
                attachInfo: reset ? "" : this.memoryAttachInfo,
                startTime,
                endTime,
                mode: reset ? this.memoryMode : this.memoryEffectiveMode,
            });
            if (this.sessionGen !== mySession || this.memorySeq !== mySeq) {
                return;
            }
            if (!res.ok) {
                this.memoryError = res.error || "拉取空间回忆失败";
                return;
            }
            this.memoryLoadedOnce = true;
            if (res.effectiveMode) {
                this.memoryEffectiveMode = res.effectiveMode;
            }
            this.memoryAttachInfo = res.attachInfo;
            this.memoryHasMore = res.hasMore;
            if (reset) {
                this.memoryMoments = [...res.moments];
            }
            else {
                const seen = new Set(this.memoryMoments.map(m => m.id));
                for (const m of res.moments) {
                    if (!m.id || !seen.has(m.id)) {
                        if (m.id)
                            seen.add(m.id);
                        this.memoryMoments.push(m);
                    }
                }
                if (this.memoryMoments.length > 80) {
                    this.memoryMoments = this.memoryMoments.slice(-80);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.memorySeq !== mySeq) {
                return;
            }
            this.memoryError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.memorySeq === mySeq) {
                this.loadingMemory = false;
                if (this.isOpen() && this.viewMode === "list" && this.activeTab === "memory") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    /* ==================== 亲密空间 ==================== */

    private async loadIntimateSpaces(): Promise<void> {
        const mySession = this.sessionGen;
        const mySeq = ++this.intimateSpacesSeq;
        this.loadingIntimateSpaces = true;
        this.intimateSpacesError = "";
        this.render();
        try {
            const res = await siToolsApi.getQzoneIntimateSpaces();
            if (this.sessionGen !== mySession || this.intimateSpacesSeq !== mySeq) {
                return;
            }
            if (!res.ok) {
                this.intimateSpacesError = res.error || "拉取亲密空间列表失败";
                return;
            }
            this.intimateSpacesLoadedOnce = true;
            this.intimateSpaces = [...res.spaces];
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.intimateSpacesSeq !== mySeq) {
                return;
            }
            this.intimateSpacesError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.intimateSpacesSeq === mySeq) {
                this.loadingIntimateSpaces = false;
                if (this.isOpen() && this.viewMode === "list" && this.activeTab === "intimate") {
                    this.render();
                }
            }
        }
    }

    private openIntimateSpaceView(space: QzoneIntimateSpaceSummary): void {
        this.closeContextMenu();
        this.pushView("intimate-space");
        this.activeIntimateSpace = space;
        this.intimateHead = null;
        this.intimateSpaceTab = "feeds";
        this.intimateFeeds = [];
        this.intimateFeedsAttachInfo = "";
        this.intimateFeedsHasMore = false;
        this.intimateFeedsError = "";
        this.intimateAlbums = [];
        this.intimateAlbumNum = 0;
        this.intimateAlbumsAttachInfo = "";
        this.intimateAlbumsHasMore = false;
        this.intimateAlbumsError = "";
        this.render({ scrollToTop: true });
        void this.loadIntimateSpaceHeadAndFeeds(true);
    }

    private async loadIntimateSpaceHeadAndFeeds(reset: boolean): Promise<void> {
        const space = this.activeIntimateSpace;
        if (!space || (!reset && this.loadingIntimateFeeds)) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.intimateFeedsSeq;
        const targetSpaceId = space.spaceId;
        this.loadingIntimateFeeds = true;
        if (reset) {
            this.intimateFeedsError = "";
            this.intimateFeedsAttachInfo = "";
        }
        this.render();
        try {
            const headPromise = reset
                ? siToolsApi.getQzoneIntimateHead({ spaceId: targetSpaceId }).catch(() => null)
                : Promise.resolve(null);
            const feedsPromise = siToolsApi.getQzoneIntimateFeeds({
                spaceId: targetSpaceId,
                attachInfo: reset ? "" : this.intimateFeedsAttachInfo,
            });
            const [headRes, feedsRes] = await Promise.all([headPromise, feedsPromise]);
            if (
                this.sessionGen !== mySession
                || this.intimateFeedsSeq !== mySeq
                || this.activeIntimateSpace?.spaceId !== targetSpaceId
            ) {
                return;
            }
            if (headRes?.ok) {
                this.intimateHead = headRes;
            }
            if (!feedsRes.ok) {
                this.intimateFeedsError = feedsRes.error || "拉取亲密空间动态失败";
                return;
            }
            this.intimateFeedsAttachInfo = feedsRes.attachInfo;
            this.intimateFeedsHasMore = feedsRes.hasMore;
            const tagged = feedsRes.feeds.map(f => ({ ...f, intimateSpaceId: targetSpaceId }));
            if (reset) {
                this.intimateFeeds = tagged;
            }
            else {
                const seen = new Set(this.intimateFeeds.map(f => f.feedId));
                for (const f of tagged) {
                    if (!seen.has(f.feedId)) {
                        seen.add(f.feedId);
                        this.intimateFeeds.push(f);
                    }
                }
                if (this.intimateFeeds.length > 80) {
                    this.intimateFeeds = this.intimateFeeds.slice(-80);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.intimateFeedsSeq !== mySeq) {
                return;
            }
            this.intimateFeedsError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.intimateFeedsSeq === mySeq) {
                this.loadingIntimateFeeds = false;
                if (this.isOpen() && this.viewMode === "intimate-space") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private async loadIntimateAlbums(reset: boolean): Promise<void> {
        const space = this.activeIntimateSpace;
        if (!space || (!reset && this.loadingIntimateAlbums)) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.intimateAlbumsSeq;
        const targetSpaceId = space.spaceId;
        this.loadingIntimateAlbums = true;
        if (reset) {
            this.intimateAlbumsError = "";
            this.intimateAlbumsAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneIntimateAlbums({
                spaceId: targetSpaceId,
                attachInfo: reset ? "" : this.intimateAlbumsAttachInfo,
            });
            if (
                this.sessionGen !== mySession
                || this.intimateAlbumsSeq !== mySeq
                || this.activeIntimateSpace?.spaceId !== targetSpaceId
            ) {
                return;
            }
            if (!res.ok) {
                this.intimateAlbumsError = res.error || "拉取亲密相册失败";
                return;
            }
            this.intimateAlbumNum = Math.max(res.albumNum || 0, res.albums.length);
            this.intimateAlbumsAttachInfo = res.attachInfo;
            this.intimateAlbumsHasMore = res.hasMore;
            if (reset) {
                this.intimateAlbums = [...res.albums];
            }
            else {
                const seen = new Set(this.intimateAlbums.map(a => a.albumId));
                for (const a of res.albums) {
                    if (!seen.has(a.albumId)) {
                        seen.add(a.albumId);
                        this.intimateAlbums.push(a);
                    }
                }
                if (this.intimateAlbums.length > 100) {
                    this.intimateAlbums = this.intimateAlbums.slice(-100);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.intimateAlbumsSeq !== mySeq) {
                return;
            }
            this.intimateAlbumsError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.intimateAlbumsSeq === mySeq) {
                this.loadingIntimateAlbums = false;
                if (this.isOpen() && this.viewMode === "intimate-space") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private openIntimateAlbumView(album: QzoneIntimateAlbumItem): void {
        this.closeContextMenu();
        this.pushView("intimate-album");
        this.activeIntimateAlbum = album;
        this.intimateAlbumMedias = [];
        this.intimateAlbumAttachInfo = "";
        this.intimateAlbumHasMore = false;
        this.intimateAlbumError = "";
        this.render({ scrollToTop: true });
        void this.loadIntimateAlbumMedias(true);
    }

    private async loadIntimateAlbumMedias(reset: boolean): Promise<void> {
        const space = this.activeIntimateSpace;
        const album = this.activeIntimateAlbum;
        if (!space || !album || (!reset && this.loadingIntimateAlbum)) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.intimateAlbumMediasSeq;
        const targetAlbumId = album.albumId;
        this.loadingIntimateAlbum = true;
        if (reset) {
            this.intimateAlbumError = "";
            this.intimateAlbumAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneIntimateAlbumMedias({
                spaceId: space.spaceId,
                albumId: targetAlbumId,
                attachInfo: reset ? "" : this.intimateAlbumAttachInfo,
            });
            if (
                this.sessionGen !== mySession
                || this.intimateAlbumMediasSeq !== mySeq
                || this.activeIntimateAlbum?.albumId !== targetAlbumId
            ) {
                return;
            }
            if (!res.ok) {
                this.intimateAlbumError = res.error || "拉取相册照片失败";
                return;
            }
            this.intimateAlbumAttachInfo = res.attachInfo;
            this.intimateAlbumHasMore = res.hasMore;
            if (reset) {
                this.intimateAlbumMedias = [...res.medias];
            }
            else {
                const seen = new Set(this.intimateAlbumMedias.map(m => m.originUrl || m.thumbUrl || m.videoUrl || ""));
                for (const m of res.medias) {
                    const key = m.originUrl || m.thumbUrl || m.videoUrl || "";
                    if (key && !seen.has(key)) {
                        seen.add(key);
                        this.intimateAlbumMedias.push(m);
                    }
                }
                if (this.intimateAlbumMedias.length > 120) {
                    this.intimateAlbumMedias = this.intimateAlbumMedias.slice(-120);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.intimateAlbumMediasSeq !== mySeq) {
                return;
            }
            this.intimateAlbumError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.intimateAlbumMediasSeq === mySeq) {
                this.loadingIntimateAlbum = false;
                if (this.isOpen() && this.viewMode === "intimate-album") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private openIntimateCommentModal(feed: QzoneRecomFeedItem): void {
        if (!this.shellEl || !feed.intimateSpaceId) {
            return;
        }
        this.closeModal();
        const backdrop = document.createElement("div");
        backdrop.className = "sitools-qz-modal-backdrop";
        const modal = document.createElement("div");
        modal.className = "sitools-qz-modal";

        const head = document.createElement("div");
        head.className = "sitools-qz-modal__head";
        const headLeft = document.createElement("span");
        headLeft.className = "sitools-qz-modal__head-left";
        const headIcon = document.createElement("span");
        headIcon.className = "sitools-qz-modal__head-icon";
        headIcon.innerHTML = ICON_COMMENT;
        const title = document.createElement("span");
        title.textContent = feed.comments.length > 0
            ? `亲密动态评论 (${feed.commentCount || feed.comments.length})`
            : "评论亲密空间动态";
        headLeft.append(headIcon, title);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-qz-icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.closeModal());
        head.append(headLeft, closeBtn);

        const quote = document.createElement("div");
        quote.className = "sitools-qz-modal__quote";
        quote.textContent = `${feed.nickname}：${feed.content || (feed.media.length > 0 ? `[${feed.media.length} 张照片/视频]` : "亲密动态")}`;

        let existingCmtList: HTMLDivElement | null = null;
        if (feed.comments.length > 0) {
            existingCmtList = document.createElement("div");
            existingCmtList.style.cssText = "max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:10px;background:var(--fill_light_primary,rgba(0,0,0,0.035));";
            for (const cmt of feed.comments) {
                const line = document.createElement("div");
                line.className = "sitools-qz-preview-line";
                const uSpan = document.createElement("span");
                uSpan.className = "sitools-qz-preview-user";
                uSpan.textContent = cmt.nickname || cmt.uin || "好友";
                line.append(uSpan, document.createTextNode("："));
                appendRichText(line, cmt.content);
                existingCmtList.append(line);
                for (const rep of cmt.replies) {
                    const rLine = document.createElement("div");
                    rLine.className = "sitools-qz-preview-line";
                    rLine.style.paddingLeft = "12px";
                    const rUser = document.createElement("span");
                    rUser.className = "sitools-qz-preview-user";
                    rUser.textContent = rep.nickname || rep.uin || "好友";
                    rLine.append(rUser);
                    if (rep.targetNickname) {
                        rLine.append(document.createTextNode(" 回复 "));
                        const tUser = document.createElement("span");
                        tUser.className = "sitools-qz-preview-user";
                        tUser.textContent = rep.targetNickname;
                        rLine.append(tUser);
                    }
                    rLine.append(document.createTextNode("："));
                    appendRichText(rLine, rep.content);
                    existingCmtList.append(rLine);
                }
            }
        }

        const textarea = document.createElement("textarea");
        textarea.className = "sitools-qz-modal__textarea";
        textarea.style.minHeight = "88px";
        textarea.placeholder = "写下温暖的评论吧...";

        const foot = document.createElement("div");
        foot.className = "sitools-qz-modal__foot";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "sitools-qz-load-btn";
        cancelBtn.textContent = "取消";
        cancelBtn.addEventListener("click", () => this.closeModal());

        const submitBtn = document.createElement("button");
        submitBtn.type = "button";
        submitBtn.className = "sitools-qz-btn-primary";
        submitBtn.textContent = "发送评论";
        submitBtn.disabled = true;

        textarea.addEventListener("input", () => {
            submitBtn.disabled = !textarea.value.trim();
        });

        submitBtn.addEventListener("click", async () => {
            const content = textarea.value.trim();
            if (!content || !feed.intimateSpaceId)
                return;
            submitBtn.disabled = true;
            submitBtn.textContent = "发送中...";
            let succeeded = false;
            try {
                const res = await siToolsApi.commentQzoneIntimateFeed({
                    spaceId: feed.intimateSpaceId,
                    feedId: feed.feedId,
                    feedUin: feed.uin,
                    appid: feed.appid,
                    createdAt: feed.createdAt,
                    content,
                });
                if (!res.ok) {
                    ui.toast(res.error || "发送评论失败", "error");
                    return;
                }
                succeeded = true;
                this.mutateFeedAcrossLists(feed.feedId, f => {
                    f.commentCount += 1;
                    f.comments = [
                        ...f.comments,
                        {
                            id: String(Date.now()),
                            uin: this.selfUin,
                            nickname: "我",
                            avatarUrl: this.selfAvatarUrl,
                            content,
                            createdAt: Math.floor(Date.now() / 1000),
                            likeCount: 0,
                            isLiked: false,
                            images: [],
                            replies: [],
                        },
                    ];
                });
                ui.toast(res.message || "评论已发送", "success");
                if (this.modalEl === backdrop) {
                    this.closeModal();
                }
                this.render();
            }
            catch (err) {
                ui.toast(err instanceof Error ? err.message : "发送评论失败", "error");
            }
            finally {
                if (!succeeded && this.modalEl === backdrop) {
                    submitBtn.disabled = !textarea.value.trim();
                    submitBtn.textContent = "发送评论";
                }
            }
        });

        foot.append(cancelBtn, submitBtn);
        if (existingCmtList) {
            modal.append(head, quote, existingCmtList, textarea, foot);
        }
        else {
            modal.append(head, quote, textarea, foot);
        }
        backdrop.append(modal);
        backdrop.addEventListener("click", e => {
            if (e.target === backdrop)
                this.closeModal();
        });
        this.shellEl.append(backdrop);
        this.modalEl = backdrop;
        requestAnimationFrame(() => textarea.focus());
    }

    /* ==================== 空间留言板 & 贴贴 ==================== */

    private openGuestbookView(
        hostUin: string,
        hostName: string,
        hostAvatar: string,
        subTab: "messages" | "taptap" = "messages",
    ): void {
        this.closeContextMenu();
        this.pushView("guestbook");
        const resolvedUin = hostUin || this.selfUin;
        this.guestbookHostUin = resolvedUin;
        this.guestbookHostName = hostName || (resolvedUin === this.selfUin ? "我的空间" : resolvedUin);
        this.guestbookHostAvatar = hostAvatar || (resolvedUin ? `https://q1.qlogo.cn/g?b=qq&nk=${resolvedUin}&s=100` : "");
        this.guestbookSubTab = subTab;
        this.guestbookMessages = [];
        this.guestbookAttachInfo = "";
        this.guestbookHasMore = false;
        this.guestbookSummaryText = "";
        this.guestbookNoRightText = "";
        this.guestbookError = "";
        this.guestbookSecret = false;
        this.taptapItems = [];
        this.taptapAttachInfo = "";
        this.taptapHasMore = false;
        this.taptapFooterText = "";
        this.taptapError = "";
        this.render({ scrollToTop: true });
        if (subTab === "taptap") {
            void this.loadTaptapList(true);
        }
        else {
            void this.loadGuestbook(true);
        }
    }

    private async loadGuestbook(reset: boolean): Promise<void> {
        if (!reset && this.loadingGuestbook) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.guestbookSeq;
        const hostUin = this.guestbookHostUin || this.selfUin;
        this.loadingGuestbook = true;
        if (reset) {
            this.guestbookError = "";
            this.guestbookAttachInfo = "";
            this.guestbookNoRightText = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneGuestbook({
                hostUin,
                attachInfo: reset ? "" : this.guestbookAttachInfo,
            });
            if (
                this.sessionGen !== mySession
                || this.guestbookSeq !== mySeq
                || (hostUin && this.guestbookHostUin !== hostUin)
            ) {
                return;
            }
            if (!res.ok) {
                this.guestbookError = res.error || "拉取留言板失败";
                return;
            }
            if (res.hostUin) {
                if (!this.guestbookHostUin) {
                    this.guestbookHostUin = res.hostUin;
                }
                if (!this.guestbookHostAvatar) {
                    this.guestbookHostAvatar = `https://q1.qlogo.cn/g?b=qq&nk=${res.hostUin}&s=100`;
                }
            }
            this.guestbookAttachInfo = res.attachInfo;
            this.guestbookHasMore = res.hasMore;
            if (res.summaryText)
                this.guestbookSummaryText = res.summaryText;
            this.guestbookNoRightText = res.noRightText || "";
            if (reset) {
                this.guestbookMessages = [...res.messages];
            }
            else {
                const seen = new Set(this.guestbookMessages.map(m => m.feedId));
                for (const m of res.messages) {
                    if (!seen.has(m.feedId)) {
                        seen.add(m.feedId);
                        this.guestbookMessages.push(m);
                    }
                }
                if (this.guestbookMessages.length > 120) {
                    this.guestbookMessages = this.guestbookMessages.slice(-120);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.guestbookSeq !== mySeq) {
                return;
            }
            this.guestbookError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.guestbookSeq === mySeq) {
                this.loadingGuestbook = false;
                if (this.isOpen() && this.viewMode === "guestbook") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private async submitGuestbookMessage(rawText: string): Promise<void> {
        const content = rawText.trim();
        const hostUin = this.guestbookHostUin || this.selfUin;
        if (!content || !hostUin || this.sendingGuestbook) {
            return;
        }
        const mySession = this.sessionGen;
        this.sendingGuestbook = true;
        this.render();
        try {
            const res = await siToolsApi.addQzoneGuestbookMsg({
                hostUin,
                content,
                secret: this.guestbookSecret,
            });
            if (this.sessionGen !== mySession) {
                return;
            }
            if (!res.ok) {
                ui.toast(res.error || "发送留言失败", "error");
                return;
            }
            const inp = this.shellEl?.querySelector<HTMLInputElement>(".sitools-qz-composer__input");
            if (inp) {
                inp.value = "";
            }
            ui.toast(res.message || (this.guestbookSecret ? "悄悄话留言已发送" : "留言已发送"), "success");
            await this.loadGuestbook(true);
        }
        catch (err) {
            if (this.sessionGen === mySession) {
                ui.toast(err instanceof Error ? err.message : "发送留言失败", "error");
            }
        }
        finally {
            if (this.sessionGen === mySession) {
                this.sendingGuestbook = false;
                if (this.isOpen() && this.viewMode === "guestbook") {
                    this.render();
                }
            }
        }
    }

    private async loadTaptapList(reset: boolean): Promise<void> {
        if (!reset && this.loadingTaptap) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.taptapSeq;
        const hostUin = this.guestbookHostUin || this.selfUin;
        const tabType = this.taptapTabType;
        this.loadingTaptap = true;
        if (reset) {
            this.taptapError = "";
            this.taptapAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneTaptapList({
                hostUin,
                tabType,
                attachInfo: reset ? "" : this.taptapAttachInfo,
            });
            if (
                this.sessionGen !== mySession
                || this.taptapSeq !== mySeq
                || this.taptapTabType !== tabType
            ) {
                return;
            }
            if (!res.ok) {
                this.taptapError = res.error || "拉取贴贴榜失败";
                return;
            }
            this.taptapAttachInfo = res.attachInfo;
            this.taptapHasMore = res.hasMore;
            this.taptapFooterText = res.footerText || "";
            if (reset) {
                this.taptapItems = [...res.items];
            }
            else {
                const seen = new Set(this.taptapItems.map(i => i.uin));
                for (const item of res.items) {
                    if (!seen.has(item.uin)) {
                        seen.add(item.uin);
                        this.taptapItems.push(item);
                    }
                }
                if (this.taptapItems.length > 120) {
                    this.taptapItems = this.taptapItems.slice(-120);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.taptapSeq !== mySeq) {
                return;
            }
            this.taptapError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.taptapSeq === mySeq) {
                this.loadingTaptap = false;
                if (this.isOpen() && this.viewMode === "guestbook") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private openTapPickerMenu(anchor: HTMLElement, targetUin: string, targetName: string): void {
        if (!targetUin) {
            return;
        }
        this.showPopoverMenu(
            anchor,
            TAPTAP_PRESETS.map(p => ({
                icon: ICON_TAPTAP,
                label: p.tapName,
                desc: p.desc,
                onClick: () => void this.sendTapToUser(targetUin, targetName, p.tapType, p.tapName),
            })),
        );
    }

    private async sendTapToUser(
        targetUin: string,
        targetName: string,
        tapType: number,
        tapName: string,
    ): Promise<void> {
        const res = await siToolsApi.doQzoneTap({
            targetUin,
            tapType,
            tapName,
            count: 1,
        });
        if (!res.ok) {
            ui.toast(res.error || "贴贴失败", "error");
            return;
        }
        ui.toast(res.message || `已向 ${targetName || targetUin} 发送「${tapName}」`, "success");
        if (this.viewMode === "guestbook" && this.guestbookSubTab === "taptap") {
            void this.loadTaptapList(true);
        }
    }

    /* ==================== 空间话题 / 标签广场 ==================== */

    private openTagView(tagId: string, tagName: string): void {
        this.closeContextMenu();
        this.pushView("tag");
        this.tagId = tagId.trim();
        this.tagName = (tagName || tagId).trim();
        this.tagSortMode = "default";
        this.tagHead = null;
        this.tagFeeds = [];
        this.tagAttachInfo = "";
        this.tagHasMore = false;
        this.tagError = "";
        this.tagSearchQuery = "";
        this.tagSearchResults = [];
        this.render({ scrollToTop: true });
        if (!this.hotTagsLoaded && !this.loadingHotTags) {
            void this.loadHotTags();
        }
        if (this.tagId || this.tagName) {
            void this.loadTagFeeds(true);
        }
    }

    private async loadHotTags(): Promise<void> {
        const mySession = this.sessionGen;
        const mySeq = ++this.hotTagsSeq;
        this.loadingHotTags = true;
        if (this.isOpen() && this.viewMode === "tag") {
            this.render();
        }
        try {
            const res = await siToolsApi.searchQzoneTags({ count: 12 });
            if (this.sessionGen !== mySession || this.hotTagsSeq !== mySeq) {
                return;
            }
            if (res.ok && res.tags.length > 0) {
                this.hotTags = res.tags;
                this.hotTagsLoaded = true;
            }
        }
        catch {}
        finally {
            if (this.sessionGen === mySession && this.hotTagsSeq === mySeq) {
                this.loadingHotTags = false;
                if (this.isOpen() && this.viewMode === "tag") {
                    this.render();
                }
            }
        }
    }

    private async searchAndOpenTag(keyword: string): Promise<void> {
        const clean = keyword.trim().replace(/^#+|#+$/g, "");
        if (!clean)
            return;
        const mySession = this.sessionGen;
        const mySeq = ++this.tagSearchSeq;
        this.tagSearchQuery = clean;
        this.searchingTags = true;
        this.tagName = clean;
        this.tagId = clean;
        this.tagHead = null;
        this.tagFeeds = [];
        this.tagAttachInfo = "";
        this.tagHasMore = false;
        this.tagError = "";
        this.render({ scrollToTop: true });
        try {
            const searched = await siToolsApi.searchQzoneTags({ keyword: clean, count: 10 });
            if (this.sessionGen !== mySession || this.tagSearchSeq !== mySeq || this.tagSearchQuery !== clean) {
                return;
            }
            if (searched.ok && searched.tags.length > 0) {
                this.tagSearchResults = searched.tags;
                const exact = searched.tags.find(t => t.title.toLowerCase() === clean.toLowerCase());
                const picked = exact ?? searched.tags[0];
                this.tagId = picked.tagId;
                this.tagName = picked.title;
            }
            else {
                this.tagSearchResults = [];
            }
        }
        catch {
            if (this.sessionGen === mySession && this.tagSearchSeq === mySeq) {
                this.tagSearchResults = [];
            }
        }
        finally {
            if (this.sessionGen === mySession && this.tagSearchSeq === mySeq) {
                this.searchingTags = false;
            }
        }
        if (this.sessionGen !== mySession || this.tagSearchSeq !== mySeq || this.tagSearchQuery !== clean) {
            return;
        }
        await this.loadTagFeeds(true);
    }

    private async loadTagFeeds(reset: boolean): Promise<void> {
        const queryId = (this.tagId || this.tagName).trim();
        if (!queryId || (!reset && this.loadingTag)) {
            return;
        }
        const mySession = this.sessionGen;
        const mySeq = ++this.tagFeedsSeq;
        this.loadingTag = true;
        if (reset) {
            this.tagError = "";
            this.tagAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneTagFeeds({
                tagId: queryId,
                tagName: this.tagName || queryId,
                tabType: 1,
                attachInfo: reset ? "" : this.tagAttachInfo,
                needHead: reset,
            });
            if (
                this.sessionGen !== mySession
                || this.tagFeedsSeq !== mySeq
                || (this.tagId || this.tagName).trim() !== queryId
            ) {
                return;
            }
            if (!res.ok) {
                this.tagError = res.error || "拉取话题动态失败";
                return;
            }
            if (res.tagId && /^[a-f0-9]{16,64}$/i.test(res.tagId)) {
                this.tagId = res.tagId;
            }
            if (res.head) {
                this.tagHead = res.head;
                if (res.head.tagName && /^[a-f0-9]{16,64}$/i.test(this.tagName)) {
                    this.tagName = res.head.tagName;
                }
            }
            this.tagAttachInfo = res.attachInfo;
            this.tagHasMore = res.hasMore;
            if (reset) {
                this.tagFeeds = [...res.feeds];
            }
            else {
                const seen = new Set(this.tagFeeds.map(f => f.feedId));
                for (const f of res.feeds) {
                    if (!seen.has(f.feedId)) {
                        seen.add(f.feedId);
                        this.tagFeeds.push(f);
                    }
                }
                if (this.tagFeeds.length > 80) {
                    this.tagFeeds = this.tagFeeds.slice(-80);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.tagFeedsSeq !== mySeq) {
                return;
            }
            this.tagError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.tagFeedsSeq === mySeq) {
                this.loadingTag = false;
                if (this.isOpen() && this.viewMode === "tag") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private async loadFollowList(reset: boolean): Promise<void> {
        if (!reset && this.loadingFollows)
            return;
        const mySession = this.sessionGen;
        const mySeq = ++this.followSeq;
        const kind = this.followKind;
        this.loadingFollows = true;
        if (reset) {
            this.followsError = "";
            this.followAttachInfo = "";
        }
        this.render();
        try {
            const res = await siToolsApi.getQzoneFollowList({
                kind,
                attachInfo: reset ? "" : this.followAttachInfo,
            });
            if (this.sessionGen !== mySession || this.followSeq !== mySeq || this.followKind !== kind)
                return;
            if (!res.ok) {
                this.followsError = res.error || "拉取关注列表失败";
                return;
            }
            if (kind === "following") {
                this.followingCount = Math.max(this.followingCount, res.totalCount);
            }
            else {
                this.followerCount = Math.max(this.followerCount, res.totalCount);
            }
            this.followAttachInfo = res.attachInfo;
            this.followHasMore = res.hasMore;
            if (reset) {
                this.followItems = [...res.items];
            }
            else {
                const seen = new Set(this.followItems.map(u => u.uin));
                for (const u of res.items) {
                    if (!seen.has(u.uin)) {
                        seen.add(u.uin);
                        this.followItems.push(u);
                    }
                }
                if (this.followItems.length > 150) {
                    this.followItems = this.followItems.slice(-150);
                }
            }
        }
        catch (err) {
            if (this.sessionGen !== mySession || this.followSeq !== mySeq)
                return;
            this.followsError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.followSeq === mySeq) {
                this.loadingFollows = false;
                if (this.isOpen() && this.viewMode === "follows") {
                    this.render({ scrollToTop: reset });
                }
            }
        }
    }

    private async loadDetail(reset: boolean, scrollToTop = false): Promise<void> {
        if (!this.detailFeed || (!reset && this.loadingDetail)) {
            return;
        }
        const targetFeed = this.detailFeed;
        if (!targetFeed.unionIdBase64) {
            return;
        }

        const mySession = this.sessionGen;
        const mySeq = ++this.detailSeq;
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

            if (
                this.sessionGen !== mySession
                || this.detailSeq !== mySeq
                || this.detailFeed?.feedId !== targetFeed.feedId
            ) {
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
            this.mutateFeedAcrossLists(mergedFeed.feedId, f => {
                f.likeCount = mergedFeed.likeCount;
                f.isLiked = mergedFeed.isLiked;
                f.likeKey = mergedFeed.likeKey || f.likeKey;
                f.upvoteCount = mergedFeed.upvoteCount || f.upvoteCount;
                f.isUpvoted = mergedFeed.isUpvoted;
                f.canUpvote = mergedFeed.canUpvote || f.canUpvote;
                f.isFollowed = mergedFeed.isFollowed || f.isFollowed;
                f.commentCount = mergedFeed.commentCount;
                f.viewCount = mergedFeed.viewCount || f.viewCount;
                f.shareCount = mergedFeed.shareCount || f.shareCount;
            });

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
                if (this.detailComments.length > 150) {
                    this.detailComments = this.detailComments.slice(-150);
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
            if (this.sessionGen !== mySession || this.detailSeq !== mySeq) {
                return;
            }
            this.detailError = err instanceof Error ? err.message : String(err);
        }
        finally {
            if (this.sessionGen === mySession && this.detailSeq === mySeq) {
                this.loadingDetail = false;
                if (this.isOpen() && this.viewMode === "detail") {
                    this.render({ scrollToTop: scrollToTop && succeeded });
                }
            }
        }
    }

    private async toggleLike(feed: QzoneRecomFeedItem): Promise<void> {
        const lockKey = `like:${feed.feedId}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);

        const nextLike = !feed.isLiked;
        const prevLiked = feed.isLiked;
        const prevCount = feed.likeCount;

        const applyState = (liked: boolean, count: number): void => {
            feed.isLiked = liked;
            feed.likeCount = Math.max(0, count);
            this.mutateFeedAcrossLists(feed.feedId, f => {
                f.isLiked = liked;
                f.likeCount = Math.max(0, count);
            });
        };

        applyState(nextLike, prevCount + (nextLike ? 1 : -1));
        this.syncLikeButtons(feed);

        try {
            const res = feed.intimateSpaceId
                ? await siToolsApi.likeQzoneIntimateFeed({
                    spaceId: feed.intimateSpaceId,
                    feedId: feed.feedId,
                    feedUin: feed.uin,
                    appid: feed.appid,
                    createdAt: feed.createdAt,
                    like: nextLike,
                })
                : await siToolsApi.likeQzoneFeed({
                    feedId: feed.feedId,
                    uin: feed.uin,
                    appid: feed.appid,
                    feedUrl: feed.feedUrl,
                    like: nextLike,
                    unionIdBase64: feed.unionIdBase64,
                    recomInfoBase64: feed.recomInfoBase64,
                    likeKey: feed.likeKey,
                    likeType: 0,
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
        catch (err) {
            applyState(prevLiked, prevCount);
            this.syncLikeButtons(feed);
            ui.toast(err instanceof Error ? err.message : "点赞失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async toggleUpvote(feed: QzoneRecomFeedItem): Promise<void> {
        if (!feed.unionIdBase64) {
            ui.toast("该动态暂不支持推一推", "error");
            return;
        }
        const lockKey = `upvote:${feed.feedId}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);

        const nextUp = !feed.isUpvoted;
        const prevUp = feed.isUpvoted;
        const prevCount = feed.upvoteCount;

        const applyState = (upvoted: boolean, count: number): void => {
            feed.isUpvoted = upvoted;
            feed.upvoteCount = Math.max(0, count);
            this.mutateFeedAcrossLists(feed.feedId, f => {
                f.isUpvoted = upvoted;
                f.upvoteCount = Math.max(0, count);
            });
        };

        applyState(nextUp, prevCount + (nextUp ? 1 : -1));
        this.syncUpvoteButtons(feed);

        try {
            const res = await siToolsApi.upvoteQzoneFeed({
                feedId: feed.feedId,
                unionIdBase64: feed.unionIdBase64,
                recomInfoBase64: feed.recomInfoBase64,
                upvote: nextUp,
            });
            if (!res.ok) {
                applyState(prevUp, prevCount);
                this.syncUpvoteButtons(feed);
                ui.toast(res.error || "推一推操作失败", "error");
            }
            else {
                if (typeof res.upvoteCount === "number" && res.upvoteCount >= 0) {
                    applyState(nextUp, res.upvoteCount);
                    this.syncUpvoteButtons(feed);
                }
                ui.toast(res.message || (nextUp ? "已推给更多空友" : "已取消推一推"), "success");
            }
        }
        catch (err) {
            applyState(prevUp, prevCount);
            this.syncUpvoteButtons(feed);
            ui.toast(err instanceof Error ? err.message : "推一推操作失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async toggleFollowUser(
        targetUin: string,
        nextFollow: boolean,
        ctxFeed?: QzoneRecomFeedItem,
    ): Promise<boolean> {
        if (!targetUin)
            return false;
        const lockKey = `follow:${targetUin}`;
        if (this.pendingMutations.has(lockKey)) {
            return false;
        }
        this.pendingMutations.add(lockKey);
        const prevFollow = !nextFollow;

        const applyFollow = (followed: boolean): void => {
            for (const s of [this.streams.public, this.streams.friend]) {
                for (const f of s.feeds) {
                    if (f.uin === targetUin)
                        f.isFollowed = followed;
                }
            }
            for (const f of this.authorFeeds) {
                if (f.uin === targetUin)
                    f.isFollowed = followed;
            }
            for (const f of this.tagFeeds) {
                if (f.uin === targetUin)
                    f.isFollowed = followed;
            }
            for (const m of this.memoryMoments) {
                if (m.feed?.uin === targetUin)
                    m.feed.isFollowed = followed;
            }
            if (this.detailFeed?.uin === targetUin) {
                this.detailFeed.isFollowed = followed;
            }
            if (this.authorUin === targetUin) {
                this.authorFollowed = followed;
            }
        };

        applyFollow(nextFollow);
        this.syncFollowButtons(targetUin, nextFollow);

        try {
            const res = await siToolsApi.followQzoneUser({
                targetUin,
                follow: nextFollow,
                feedId: ctxFeed?.feedId,
                recomInfoBase64: ctxFeed?.recomInfoBase64,
                publicTrans: ctxFeed?.publicTrans,
            });
            if (!res.ok) {
                applyFollow(prevFollow);
                this.syncFollowButtons(targetUin, prevFollow);
                ui.toast(res.error || (nextFollow ? "蹲住失败" : "取消蹲住失败"), "error");
                return false;
            }
            ui.toast(res.message || (nextFollow ? "已蹲住 Ta" : "已取消蹲住"), "success");
            return true;
        }
        catch (err) {
            applyFollow(prevFollow);
            this.syncFollowButtons(targetUin, prevFollow);
            ui.toast(err instanceof Error ? err.message : (nextFollow ? "蹲住失败" : "取消蹲住失败"), "error");
            return false;
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async dislikeFeed(feed: QzoneRecomFeedItem): Promise<void> {
        const lockKey = `dislike:${feed.feedId}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);
        try {
            const res = await siToolsApi.reportQzoneDislike({
                appid: feed.appid,
                feedId: feed.feedId,
                uin: feed.uin,
                createdAt: feed.createdAt,
                recomInfoBase64: feed.recomInfoBase64,
                archiveStatus: feed.archiveStatus,
            });
            if (!res.ok) {
                ui.toast(res.error || "操作失败", "error");
                return;
            }
            const pub = this.streams.public;
            pub.feeds = pub.feeds.filter(f => f.feedId !== feed.feedId);
            pub.feedIds.delete(feed.feedId);
            ui.toast(res.message || "已减少此类内容推荐", "success");
            if (this.viewMode === "detail" && this.detailFeed?.feedId === feed.feedId) {
                this.navigateBack();
            }
            else {
                this.render();
            }
        }
        catch (err) {
            ui.toast(err instanceof Error ? err.message : "操作失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async blockAuthor(feed: QzoneRecomFeedItem): Promise<void> {
        if (!feed.uin)
            return;
        const lockKey = `block:${feed.uin}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);
        try {
            const res = await siToolsApi.blockQzoneUser({ targetUin: feed.uin });
            if (!res.ok) {
                ui.toast(res.error || "屏蔽作者失败", "error");
                return;
            }
            const pub = this.streams.public;
            const removed = pub.feeds.filter(f => f.uin === feed.uin);
            pub.feeds = pub.feeds.filter(f => f.uin !== feed.uin);
            for (const r of removed) {
                pub.feedIds.delete(r.feedId);
            }
            ui.toast(res.message || `已屏蔽 ${feed.nickname}`, "success");
            if (this.viewMode === "detail" && this.detailFeed?.uin === feed.uin) {
                this.navigateBack();
            }
            else {
                this.render();
            }
        }
        catch (err) {
            ui.toast(err instanceof Error ? err.message : "屏蔽作者失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async favFeed(feed: QzoneRecomFeedItem): Promise<void> {
        if (!feed.unionIdBase64)
            return;
        const lockKey = `fav:${feed.feedId}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);
        try {
            const res = await siToolsApi.favQzoneFeed({ unionIdBase64: feed.unionIdBase64 });
            if (!res.ok) {
                ui.toast(res.error || "收藏失败", "error");
                return;
            }
            ui.toast(res.message || "已收藏到 QQ 空间", "success");
        }
        catch (err) {
            ui.toast(err instanceof Error ? err.message : "收藏失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async toggleCommentLike(
        feed: QzoneRecomFeedItem,
        target: QzoneRecomCommentItem | QzoneRecomReplyItem,
        isReply: boolean,
    ): Promise<void> {
        if (!feed.unionIdBase64 || !target.likeKey) {
            ui.toast("该评论暂不支持点赞", "error");
            return;
        }
        const lockKey = `cmtlike:${feed.feedId}:${target.likeKey}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);

        const nextLike = !target.isLiked;
        const prevLiked = target.isLiked;
        const prevCount = target.likeCount;
        target.isLiked = nextLike;
        target.likeCount = Math.max(0, prevCount + (nextLike ? 1 : -1));
        this.render();

        try {
            const res = await siToolsApi.likeQzoneFeed({
                feedId: feed.feedId,
                uin: feed.uin,
                appid: feed.appid,
                like: nextLike,
                unionIdBase64: feed.unionIdBase64,
                recomInfoBase64: feed.recomInfoBase64,
                likeKey: target.likeKey,
                likeType: isReply ? 2 : 1,
            });
            if (!res.ok) {
                target.isLiked = prevLiked;
                target.likeCount = prevCount;
                this.render();
                ui.toast(res.error || "评论点赞失败", "error");
            }
        }
        catch (err) {
            target.isLiked = prevLiked;
            target.likeCount = prevCount;
            this.render();
            ui.toast(err instanceof Error ? err.message : "评论点赞失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async deleteCommentItem(
        feed: QzoneRecomFeedItem,
        commentId: string,
        replyId?: string,
    ): Promise<void> {
        if (!feed.unionIdBase64)
            return;
        const lockKey = `delcmt:${feed.feedId}:${commentId}:${replyId || ""}`;
        if (this.pendingMutations.has(lockKey)) {
            return;
        }
        this.pendingMutations.add(lockKey);
        try {
            const res = await siToolsApi.deleteQzoneComment({
                unionIdBase64: feed.unionIdBase64,
                recomInfoBase64: feed.recomInfoBase64,
                commentId,
                replyId,
            });
            if (!res.ok) {
                ui.toast(res.error || "删除失败", "error");
                return;
            }
            ui.toast(res.message || "已删除", "success");
            await this.loadDetail(true);
        }
        catch (err) {
            ui.toast(err instanceof Error ? err.message : "删除失败", "error");
        }
        finally {
            this.pendingMutations.delete(lockKey);
        }
    }

    private async submitComment(rawText: string): Promise<void> {
        const feed = this.detailFeed;
        const content = rawText.trim();
        if (!feed || !content || this.sendingComment) {
            return;
        }
        const mySession = this.sessionGen;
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
                unionIdBase64: feed.unionIdBase64,
                recomInfoBase64: feed.recomInfoBase64,
            });
            if (this.sessionGen !== mySession) {
                return;
            }
            if (!res.ok) {
                ui.toast(res.error || "发送评论失败", "error");
                return;
            }
            const inp = this.shellEl?.querySelector<HTMLInputElement>(".sitools-qz-composer__input");
            if (inp) {
                inp.value = "";
            }
            ui.toast(res.message || "评论已发送", "success");
            this.replyTarget = null;
            this.mutateFeedAcrossLists(feed.feedId, f => {
                f.commentCount += 1;
            });
            await this.loadDetail(true);
        }
        catch (err) {
            if (this.sessionGen === mySession) {
                ui.toast(err instanceof Error ? err.message : "发送评论失败", "error");
            }
        }
        finally {
            if (this.sessionGen === mySession) {
                this.sendingComment = false;
                if (this.isOpen() && this.viewMode === "detail") {
                    this.render();
                }
            }
        }
    }

    private buildFeedCard(feed: QzoneRecomFeedItem, isDetail: boolean): HTMLElement {
        const card = document.createElement("article");
        card.className = isDetail ? "sitools-qz-card sitools-qz-card--detail" : "sitools-qz-card";
        card.dataset.feedId = feed.feedId;

        // 1. 作者头（支持点击进入作者主页 + 公域蹲住按钮）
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

        if (/^\d+$/.test(feed.uin) && this.viewMode !== "author") {
            avatar.classList.add("sitools-qz-author-trigger");
            authorInfo.classList.add("sitools-qz-author-trigger");
            const onOpenAuthor = (e: MouseEvent): void => {
                e.stopPropagation();
                this.openAuthorProfile(feed.uin, feed.nickname, feed.avatarUrl, feed.isFollowed);
            };
            avatar.addEventListener("click", onOpenAuthor);
            authorInfo.addEventListener("click", onOpenAuthor);
        }

        authorRow.append(avatar, authorInfo);

        if (
            this.activeTab === "public"
            && this.viewMode === "list"
            && !feed.intimateSpaceId
            && feed.uin
            && feed.uin !== this.selfUin
        ) {
            const followBtn = document.createElement("button");
            followBtn.type = "button";
            followBtn.dataset.followUin = feed.uin;
            followBtn.className = feed.isFollowed ? "sitools-qz-follow-btn is-followed" : "sitools-qz-follow-btn";
            followBtn.textContent = feed.isFollowed ? "已蹲住" : "+ 蹲住";
            followBtn.title = feed.isFollowed ? "点击取消蹲住" : "蹲住 Ta，后续更新优先推荐";
            followBtn.addEventListener("click", e => {
                e.stopPropagation();
                void this.toggleFollowUser(feed.uin, !feed.isFollowed, feed);
            });
            authorRow.append(followBtn);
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

        authorRow.append(moreBtn);
        card.append(authorRow);

        // 2. 正文内容（支持内联 #话题# 点击探索）
        if (feed.content) {
            const contentEl = document.createElement("div");
            contentEl.className = "sitools-qz-content";
            appendRichText(contentEl, feed.content, tagName => this.openTagView(tagName, tagName));
            if (!isDetail) {
                contentEl.style.cursor = "pointer";
                contentEl.addEventListener("click", () => this.openDetail(feed));
            }
            card.append(contentEl);
        }

        // 2.5 话题标签胶囊行
        if (feed.tags && feed.tags.length > 0) {
            const tagRow = document.createElement("div");
            tagRow.className = "sitools-qz-tag-row";
            for (const tag of feed.tags.slice(0, 6)) {
                if (!tag.name && !tag.tagId)
                    continue;
                const pill = document.createElement("button");
                pill.type = "button";
                pill.className = "sitools-qz-tag-pill";
                pill.textContent = `# ${tag.name || tag.tagId}`;
                pill.addEventListener("click", e => {
                    e.stopPropagation();
                    this.openTagView(tag.tagId || tag.name, tag.name || tag.tagId);
                });
                tagRow.append(pill);
            }
            if (tagRow.childElementCount > 0) {
                card.append(tagRow);
            }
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
                cell.addEventListener("contextmenu", e => {
                    this.openMediaContextMenu(e, m, {
                        onOpenLightbox: () => this.openLightbox(feed.media, idx),
                    });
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

        // 推一推 (手机 QQ 空友爱看专属 4 键首位，亲密空间隐藏)
        const showUpvote = !feed.intimateSpaceId && (
            feed.canUpvote
            || feed.upvoteCount > 0
            || feed.badgeKind !== "none"
            || (this.activeTab === "public" && this.viewMode === "list" && Boolean(feed.unionIdBase64))
        );
        if (showUpvote) {
            const upBtn = document.createElement("button");
            upBtn.type = "button";
            upBtn.dataset.action = "upvote";
            upBtn.className = feed.isUpvoted ? "sitools-qz-act-btn is-upvoted" : "sitools-qz-act-btn";
            upBtn.title = feed.isUpvoted ? "取消推一推" : "推一推给更多空友";
            upBtn.innerHTML = `${feed.isUpvoted ? ICON_UPVOTE_FILLED : ICON_UPVOTE}<span>${formatCount(feed.upvoteCount) || "推"}</span>`;
            upBtn.addEventListener("click", e => {
                e.stopPropagation();
                void this.toggleUpvote(feed);
            });
            actBtns.append(upBtn);
        }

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
        shareBtn.title = "转发 / 分享动态";
        shareBtn.innerHTML = `${ICON_SHARE}<span>${formatCount(feed.shareCount) || "转发"}</span>`;
        shareBtn.addEventListener("click", e => {
            e.stopPropagation();
            this.openShareMenu(shareBtn, feed);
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
                            const cmtMedia: QzoneRecomMediaItem = {
                                type: "image",
                                thumbUrl: imgUrl,
                                originUrl: imgUrl,
                                width: 0,
                                height: 0,
                            };
                            im.addEventListener("click", e => {
                                e.stopPropagation();
                                this.openLightbox([cmtMedia], 0);
                            });
                            im.addEventListener("contextmenu", e => {
                                this.openMediaContextMenu(e, cmtMedia, {
                                    onOpenLightbox: () => this.openLightbox([cmtMedia], 0),
                                });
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
            const selfAv = createAvatar(this.selfAvatarUrl, "我", "sitools-qz-fake-input__av");
            const placeholder = document.createElement("span");
            placeholder.textContent = "说点什么吧...";
            fakeInput.append(selfAv, placeholder);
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

            const cActions = document.createElement("div");
            cActions.className = "sitools-qz-cmt-actions";

            if (this.detailFeed && (cmt.likeKey || cmt.likeCount > 0)) {
                const likeBtn = document.createElement("button");
                likeBtn.type = "button";
                likeBtn.className = cmt.isLiked ? "sitools-qz-cmt-like-btn is-liked" : "sitools-qz-cmt-like-btn";
                likeBtn.title = cmt.isLiked ? "取消赞" : "赞这条评论";
                likeBtn.innerHTML = `${cmt.isLiked ? ICON_LIKE_FILLED : ICON_LIKE}<span>${formatCount(cmt.likeCount)}</span>`;
                likeBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    if (this.detailFeed) {
                        void this.toggleCommentLike(this.detailFeed, cmt, false);
                    }
                });
                cActions.append(likeBtn);
            }

            if (this.detailFeed && this.selfUin && cmt.uin === this.selfUin && cmt.id) {
                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "sitools-qz-cmt-del-btn";
                delBtn.title = "删除我的评论";
                delBtn.innerHTML = ICON_TRASH;
                delBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    if (this.detailFeed) {
                        void this.deleteCommentItem(this.detailFeed, cmt.id);
                    }
                });
                cActions.append(delBtn);
            }

            if (cActions.childElementCount > 0) {
                cHead.append(cActions);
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
                    const allCmtMedias: QzoneRecomMediaItem[] = cmt.images.map(u => ({
                        type: "image",
                        thumbUrl: u,
                        originUrl: u,
                        width: 0,
                        height: 0,
                    }));
                    const imgIdx = cmt.images.indexOf(imgUrl);
                    im.addEventListener("click", () => {
                        this.openLightbox(allCmtMedias, imgIdx);
                    });
                    im.addEventListener("contextmenu", e => {
                        const targetMedia = allCmtMedias[imgIdx] ?? allCmtMedias[0];
                        if (targetMedia) {
                            this.openMediaContextMenu(e, targetMedia, {
                                onOpenLightbox: () => this.openLightbox(allCmtMedias, imgIdx),
                            });
                        }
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
                    const rActions = document.createElement("div");
                    rActions.className = "sitools-qz-cmt-actions";
                    if (this.detailFeed && (rep.likeKey || rep.likeCount > 0)) {
                        const rLike = document.createElement("button");
                        rLike.type = "button";
                        rLike.className = rep.isLiked ? "sitools-qz-cmt-like-btn is-liked" : "sitools-qz-cmt-like-btn";
                        rLike.title = rep.isLiked ? "取消赞" : "赞这条回复";
                        rLike.innerHTML = `${rep.isLiked ? ICON_LIKE_FILLED : ICON_LIKE}<span>${formatCount(rep.likeCount)}</span>`;
                        rLike.addEventListener("click", e => {
                            e.stopPropagation();
                            if (this.detailFeed) {
                                void this.toggleCommentLike(this.detailFeed, rep, true);
                            }
                        });
                        rActions.append(rLike);
                    }
                    if (this.detailFeed && this.selfUin && rep.uin === this.selfUin && rep.id) {
                        const rDel = document.createElement("button");
                        rDel.type = "button";
                        rDel.className = "sitools-qz-cmt-del-btn";
                        rDel.title = "删除我的回复";
                        rDel.innerHTML = ICON_TRASH;
                        rDel.addEventListener("click", e => {
                            e.stopPropagation();
                            if (this.detailFeed) {
                                void this.deleteCommentItem(this.detailFeed, cmt.id, rep.id);
                            }
                        });
                        rActions.append(rDel);
                    }
                    if (rActions.childElementCount > 0) {
                        rHead.append(rActions);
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

    private buildAuthorView(): DocumentFragment {
        const frag = document.createDocumentFragment();

        const hero = document.createElement("div");
        hero.className = "sitools-qz-hero";
        const av = createAvatar(this.authorAvatarUrl, this.authorNickname, "sitools-qz-avatar");
        const info = document.createElement("div");
        info.className = "sitools-qz-hero__info";
        const name = document.createElement("div");
        name.className = "sitools-qz-hero__name";
        name.textContent = this.authorNickname || this.authorUin;
        const sub = document.createElement("div");
        sub.className = "sitools-qz-hero__sub";
        sub.textContent = `QQ ${this.authorUin}${this.authorMode === "public" && this.authorTotalCount > 0 ? ` · 共 ${this.authorTotalCount} 条公开投稿` : ""}`;
        info.append(name, sub);
        hero.append(av, info);

        const heroActions = document.createElement("div");
        heroActions.className = "sitools-qz-hero__actions";

        const gbBtn = document.createElement("button");
        gbBtn.type = "button";
        gbBtn.className = "sitools-qz-pill-btn";
        gbBtn.innerHTML = `${ICON_GUESTBOOK}<span>留言板</span>`;
        gbBtn.addEventListener("click", () => {
            this.openGuestbookView(this.authorUin, this.authorNickname, this.authorAvatarUrl, "messages");
        });
        heroActions.append(gbBtn);

        if (this.authorUin && this.authorUin !== this.selfUin) {
            const tapBtn = document.createElement("button");
            tapBtn.type = "button";
            tapBtn.className = "sitools-qz-pill-btn is-accent";
            tapBtn.innerHTML = `${ICON_TAPTAP}<span>贴贴</span>`;
            tapBtn.addEventListener("click", e => {
                e.stopPropagation();
                this.openTapPickerMenu(tapBtn, this.authorUin, this.authorNickname);
            });
            heroActions.append(tapBtn);

            const fBtn = document.createElement("button");
            fBtn.type = "button";
            fBtn.dataset.followUin = this.authorUin;
            fBtn.className = this.authorFollowed ? "sitools-qz-follow-btn is-followed" : "sitools-qz-follow-btn";
            fBtn.textContent = this.authorFollowed ? "已蹲住" : "+ 蹲住";
            fBtn.addEventListener("click", () => {
                void this.toggleFollowUser(this.authorUin, !this.authorFollowed);
            });
            heroActions.append(fBtn);
        }
        hero.append(heroActions);
        frag.append(hero);

        const subtabs = document.createElement("div");
        subtabs.className = "sitools-qz-subtabs";
        const modeOpts: Array<{ m: "public" | "mainpage"; label: string }> = [
            { m: "public", label: "Ta 的空友投稿" },
            { m: "mainpage", label: "Ta 的空间动态" },
        ];
        for (const opt of modeOpts) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = this.authorMode === opt.m ? "sitools-qz-subtab is-active" : "sitools-qz-subtab";
            btn.textContent = opt.label;
            btn.addEventListener("click", () => {
                if (this.authorMode === opt.m)
                    return;
                this.authorMode = opt.m;
                this.authorAllowFallback = false;
                this.authorFeeds = [];
                this.authorFeedIds.clear();
                this.authorTotalCount = 0;
                this.authorAttachInfo = "";
                this.authorHasMore = false;
                this.authorError = "";
                void this.loadAuthorFeeds(true);
            });
            subtabs.append(btn);
        }
        frag.append(subtabs);

        if (this.authorError && this.authorFeeds.length === 0) {
            const errBox = document.createElement("div");
            errBox.className = "sitools-qz-error";
            errBox.textContent = this.authorError;
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "sitools-qz-load-btn";
            retryBtn.textContent = "重试";
            retryBtn.addEventListener("click", () => void this.loadAuthorFeeds(true));
            errBox.append(retryBtn);
            frag.append(errBox);
        }
        else if (this.authorFeeds.length === 0 && this.loadingAuthor) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "60px";
            loading.textContent = "正在加载作者动态...";
            frag.append(loading);
        }
        else if (this.authorFeeds.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "60px";
            empty.textContent = this.authorMode === "public"
                ? "Ta 暂时还没有公域投稿动态，可切换「Ta 的空间动态」查看"
                : "暂时无法查看更多空间动态（对方可能设置了访问权限）";
            frag.append(empty);
        }
        else {
            const list = document.createElement("div");
            list.className = "sitools-qz-feed-list";
            for (const f of this.authorFeeds) {
                list.append(this.buildFeedCard(f, false));
            }
            frag.append(list);

            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            if (this.authorHasMore) {
                const more = document.createElement("button");
                more.type = "button";
                more.className = "sitools-qz-load-btn";
                more.disabled = this.loadingAuthor;
                more.textContent = this.loadingAuthor ? "正在加载..." : "加载更多动态";
                more.addEventListener("click", () => void this.loadAuthorFeeds(false));
                foot.append(more);
            }
            else {
                foot.textContent = "已加载全部可见动态";
            }
            frag.append(foot);
        }

        return frag;
    }

    private buildContributeView(): DocumentFragment {
        const frag = document.createDocumentFragment();
        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";

        const topCta = document.createElement("button");
        topCta.type = "button";
        topCta.className = "sitools-qz-contrib-banner";
        topCta.innerHTML = `${ICON_COMPOSE}<span class="sitools-qz-contrib-banner__text">发表一条新说说并投稿至「空友爱看」</span><span class="sitools-qz-contrib-banner__arrow">${ICON_CHEVRON_RIGHT_SM}</span>`;
        topCta.addEventListener("click", () => this.openPublishModal(true));
        list.append(topCta);

        if (this.contributeError && this.contributeFeeds.length === 0) {
            const errBox = document.createElement("div");
            errBox.className = "sitools-qz-error";
            errBox.textContent = this.contributeError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadContributeFeeds(true));
            errBox.append(retry);
            list.append(errBox);
        }
        else if (this.contributeFeeds.length === 0 && this.loadingContribute) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "50px";
            loading.textContent = "正在加载你可投稿的历史说说...";
            list.append(loading);
        }
        else if (this.contributeFeeds.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "50px";
            empty.textContent = "暂无可投稿的公开说说，点击上方按钮马上发一条吧！";
            list.append(empty);
        }
        else {
            for (const feed of this.contributeFeeds) {
                const row = document.createElement("div");
                row.className = "sitools-qz-contrib-row";

                const thumb = feed.media[0]?.thumbUrl || feed.media[0]?.originUrl;
                if (thumb) {
                    const img = document.createElement("img");
                    img.className = "sitools-qz-contrib-row__thumb";
                    img.alt = "";
                    attachLazyMediaHandlers(img, resolveQzoneListThumbUrl(thumb, "comment"), thumb);
                    row.append(img);
                }

                const body = document.createElement("div");
                body.className = "sitools-qz-contrib-row__body";
                const text = document.createElement("div");
                text.className = "sitools-qz-contrib-row__text";
                text.textContent = feed.content || (feed.media.length > 0 ? `[${feed.media.length} 张图片/视频]` : "无文字说说");
                const meta = document.createElement("div");
                meta.className = "sitools-qz-contrib-row__meta";
                const isContributed = feed.archiveStatus === 101 || feed.archiveStatus === 102 || feed.archiveStatus === 2 || feed.badgeKind !== "none";
                const statusLabel = feed.archiveStatus === 101
                    ? "审核中"
                    : isContributed
                        ? "已投稿"
                        : "未投稿";
                const timeSpan = document.createElement("span");
                timeSpan.textContent = formatTimestamp(feed.createdAt) || "近期";
                const statusBadge = document.createElement("span");
                statusBadge.className = isContributed
                    ? "sitools-qz-badge sitools-qz-badge--recom"
                    : "sitools-qz-badge sitools-qz-badge--contrib";
                statusBadge.textContent = statusLabel;
                meta.append(timeSpan, statusBadge);
                body.append(text, meta);

                const actBtn = document.createElement("button");
                actBtn.type = "button";
                actBtn.className = isContributed ? "sitools-qz-follow-btn is-followed" : "sitools-qz-follow-btn";
                actBtn.textContent = isContributed ? "撤回投稿" : "投稿";
                actBtn.addEventListener("click", async () => {
                    actBtn.disabled = true;
                    const nextContrib = !isContributed;
                    try {
                        const res = await siToolsApi.setQzoneFeedContribute({
                            feedId: feed.feedId,
                            contribute: nextContrib,
                        });
                        if (!res.ok) {
                            ui.toast(res.error || "操作失败", "error");
                            actBtn.disabled = false;
                            return;
                        }
                        feed.archiveStatus = nextContrib ? 102 : 0;
                        feed.badgeKind = nextContrib ? "contrib" : "none";
                        ui.toast(res.message || (nextContrib ? "投稿成功" : "已撤回投稿"), "success");
                        this.render();
                    }
                    catch (err) {
                        ui.toast(err instanceof Error ? err.message : "操作失败", "error");
                        actBtn.disabled = false;
                    }
                });

                row.append(body, actBtn);
                list.append(row);
            }

            if (this.contributeHasMore) {
                const foot = document.createElement("div");
                foot.className = "sitools-qz-footer-state";
                const more = document.createElement("button");
                more.type = "button";
                more.className = "sitools-qz-load-btn";
                more.disabled = this.loadingContribute;
                more.textContent = this.loadingContribute ? "加载中..." : "加载更多说说";
                more.addEventListener("click", () => void this.loadContributeFeeds(false));
                foot.append(more);
                list.append(foot);
            }
        }

        frag.append(list);
        return frag;
    }

    private buildFollowsView(): DocumentFragment {
        const frag = document.createDocumentFragment();
        const subtabs = document.createElement("div");
        subtabs.className = "sitools-qz-subtabs";
        const kindOpts: Array<{ k: "following" | "follower"; label: string }> = [
            { k: "following", label: `我蹲住的${this.followingCount > 0 ? ` (${this.followingCount})` : ""}` },
            { k: "follower", label: `蹲住我的${this.followerCount > 0 ? ` (${this.followerCount})` : ""}` },
        ];
        for (const opt of kindOpts) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = this.followKind === opt.k ? "sitools-qz-subtab is-active" : "sitools-qz-subtab";
            btn.textContent = opt.label;
            btn.addEventListener("click", () => {
                if (this.followKind === opt.k)
                    return;
                this.followKind = opt.k;
                this.followItems = [];
                void this.loadFollowList(true);
            });
            subtabs.append(btn);
        }
        frag.append(subtabs);

        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";
        if (this.followsError && this.followItems.length === 0) {
            const err = document.createElement("div");
            err.className = "sitools-qz-error";
            err.textContent = this.followsError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadFollowList(true));
            err.append(retry);
            list.append(err);
        }
        else if (this.followItems.length === 0 && this.loadingFollows) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "50px";
            loading.textContent = "正在加载列表...";
            list.append(loading);
        }
        else if (this.followItems.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "50px";
            empty.textContent = this.followKind === "following"
                ? "还没有蹲住任何空友，刷到喜欢的创作者可点击「+ 蹲住」"
                : "暂时还没有空友蹲住你，多投稿优质说说吸引同好吧！";
            list.append(empty);
        }
        else {
            for (const user of this.followItems) {
                const row = document.createElement("div");
                row.className = "sitools-qz-follow-row";
                const av = createAvatar(user.avatarUrl, user.nickname, "sitools-qz-avatar");
                av.classList.add("sitools-qz-author-trigger");
                const info = document.createElement("div");
                info.className = "sitools-qz-author__info sitools-qz-author-trigger";
                const nm = document.createElement("div");
                nm.className = "sitools-qz-author__name";
                nm.textContent = user.nickname;
                const meta = document.createElement("div");
                meta.className = "sitools-qz-author__meta";
                meta.textContent = `QQ ${user.uin}${user.followTime > 0 ? ` · ${formatTimestamp(user.followTime)}` : ""}`;
                info.append(nm, meta);

                const isFollowingThis = this.followKind === "following" || user.relationStatus === 1 || user.relationStatus === 3;
                const openProfile = (): void => {
                    this.openAuthorProfile(user.uin, user.nickname, user.avatarUrl, isFollowingThis);
                };
                av.addEventListener("click", openProfile);
                info.addEventListener("click", openProfile);

                const btn = document.createElement("button");
                btn.type = "button";
                btn.dataset.followUin = user.uin;
                btn.className = isFollowingThis ? "sitools-qz-follow-btn is-followed" : "sitools-qz-follow-btn";
                btn.textContent = isFollowingThis ? "已蹲住" : "+ 蹲住";
                btn.addEventListener("click", async () => {
                    const nextFollow = !btn.classList.contains("is-followed");
                    const ok = await this.toggleFollowUser(user.uin, nextFollow);
                    if (!ok) {
                        return;
                    }
                    if (this.followKind === "following" && !nextFollow) {
                        this.followItems = this.followItems.filter(u => u.uin !== user.uin);
                        this.followingCount = Math.max(0, this.followingCount - 1);
                        this.render();
                    }
                    else if (this.followKind === "follower") {
                        user.relationStatus = nextFollow ? 3 : 2;
                        this.followingCount = Math.max(0, this.followingCount + (nextFollow ? 1 : -1));
                    }
                });

                row.append(av, info, btn);
                list.append(row);
            }
            if (this.followHasMore) {
                const foot = document.createElement("div");
                foot.className = "sitools-qz-footer-state";
                const more = document.createElement("button");
                more.type = "button";
                more.className = "sitools-qz-load-btn";
                more.disabled = this.loadingFollows;
                more.textContent = this.loadingFollows ? "加载中..." : "加载更多";
                more.addEventListener("click", () => void this.loadFollowList(false));
                foot.append(more);
                list.append(foot);
            }
        }
        frag.append(list);
        return frag;
    }

    /* ==================== 新模块视图构建 ==================== */

    private buildMemoryTabView(): DocumentFragment {
        const frag = document.createDocumentFragment();

        const bar = document.createElement("div");
        bar.className = "sitools-qz-filter-bar";

        const rangePills = document.createElement("div");
        rangePills.className = "sitools-qz-filter-pills";
        const rangeDefs: Array<{ k: MemoryRangeKey; label: string }> = [
            { k: "30d", label: "近30天" },
            { k: "1y", label: "近一年" },
            { k: "3y", label: "近三年" },
            { k: "all", label: "全部" },
        ];
        for (const rd of rangeDefs) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = this.memoryRange === rd.k ? "sitools-qz-subtab is-active" : "sitools-qz-subtab";
            b.textContent = rd.label;
            b.addEventListener("click", () => {
                if (this.memoryRange === rd.k)
                    return;
                this.memoryRange = rd.k;
                void this.loadMemoryMoments(true);
            });
            rangePills.append(b);
        }

        const modeTabs = document.createElement("div");
        modeTabs.className = "sitools-qz-tabs";
        const modeDefs: Array<{ m: "moment" | "feed"; label: string }> = [
            { m: "moment", label: "精编回忆" },
            { m: "feed", label: "时光说说" },
        ];
        for (const md of modeDefs) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = this.memoryMode === md.m ? "sitools-qz-tab is-active" : "sitools-qz-tab";
            b.textContent = md.label;
            b.addEventListener("click", () => {
                if (this.memoryMode === md.m)
                    return;
                this.memoryMode = md.m;
                void this.loadMemoryMoments(true);
            });
            modeTabs.append(b);
        }

        bar.append(rangePills, modeTabs);
        frag.append(bar);

        if (this.memoryError && this.memoryMoments.length === 0) {
            const errBox = document.createElement("div");
            errBox.className = "sitools-qz-error";
            errBox.textContent = this.memoryError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadMemoryMoments(true));
            errBox.append(retry);
            frag.append(errBox);
            return frag;
        }

        if (this.memoryMoments.length === 0 && this.loadingMemory) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "68px";
            loading.textContent = "正在翻阅你的空间回忆...";
            frag.append(loading);
            return frag;
        }

        if (this.memoryMoments.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "64px";
            const tip = document.createElement("div");
            tip.textContent = "该时间范围内暂无空间回忆记录";
            const actions = document.createElement("div");
            actions.style.cssText = "display:flex;gap:8px;margin-top:4px;";
            if (this.memoryRange !== "all") {
                const expandBtn = document.createElement("button");
                expandBtn.type = "button";
                expandBtn.className = "sitools-qz-load-btn";
                expandBtn.textContent = "查看全部回忆";
                expandBtn.addEventListener("click", () => {
                    this.memoryRange = "all";
                    void this.loadMemoryMoments(true);
                });
                actions.append(expandBtn);
            }
            const swBtn = document.createElement("button");
            swBtn.type = "button";
            swBtn.className = "sitools-qz-load-btn";
            swBtn.textContent = this.memoryMode === "moment" ? "切换至「时光说说」" : "切换至「精编回忆」";
            swBtn.addEventListener("click", () => {
                this.memoryMode = this.memoryMode === "moment" ? "feed" : "moment";
                void this.loadMemoryMoments(true);
            });
            actions.append(swBtn);
            empty.append(tip, actions);
            frag.append(empty);
            return frag;
        }

        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";
        for (const moment of this.memoryMoments) {
            const group = document.createElement("div");
            group.className = "sitools-qz-memory-group";

            if (moment.summary) {
                const stamp = document.createElement("div");
                stamp.className = "sitools-qz-memory-stamp";
                stamp.innerHTML = `${ICON_MEMORY_CLOCK}<span></span>`;
                stamp.querySelector("span")!.textContent = moment.summary;
                group.append(stamp);
            }

            if (moment.feed) {
                group.append(this.buildFeedCard(moment.feed, false));
            }
            else if (moment.album) {
                const album = moment.album;
                const card = document.createElement("article");
                card.className = "sitools-qz-memory-album";

                const head = document.createElement("div");
                head.className = "sitools-qz-memory-album__head";
                const title = document.createElement("div");
                title.className = "sitools-qz-memory-album__title";
                title.innerHTML = `${ICON_ALBUM}<span></span>`;
                title.querySelector("span")!.textContent = album.name || "空间回忆相册";
                const time = document.createElement("span");
                time.className = "sitools-qz-cmt-time";
                time.textContent = formatTimestamp(album.createdAt);
                head.append(title, time);
                card.append(head);

                if (album.desc) {
                    const desc = document.createElement("div");
                    desc.className = "sitools-qz-memory-album__desc";
                    desc.textContent = album.desc;
                    card.append(desc);
                }

                const photos = album.photos.length > 0
                    ? album.photos
                    : album.coverUrl
                        ? [{ type: "image" as const, thumbUrl: album.coverUrl, originUrl: album.coverUrl, width: 0, height: 0 }]
                        : [];

                if (photos.length > 0) {
                    const grid = document.createElement("div");
                    grid.className = photos.length === 1
                        ? "sitools-qz-media sitools-qz-media--single"
                        : photos.length <= 4
                            ? "sitools-qz-media sitools-qz-media--grid-2"
                            : "sitools-qz-media sitools-qz-media--grid-3";
                    grid.style.marginBottom = "0";
                    const thumbMode = photos.length === 1 ? "single" : photos.length <= 4 ? "grid-2" : "grid-3";
                    photos.slice(0, 9).forEach((p, idx) => {
                        const cell = document.createElement("div");
                        cell.className = "sitools-qz-media-item";
                        const raw = p.thumbUrl || p.originUrl;
                        const img = document.createElement("img");
                        img.alt = "";
                        attachLazyMediaHandlers(
                            img,
                            resolveQzoneListThumbUrl(raw, thumbMode),
                            raw,
                            thumbMode === "single" ? cell : undefined,
                        );
                        cell.append(img);
                        cell.addEventListener("click", () => this.openLightbox(photos, idx));
                        cell.addEventListener("contextmenu", e => {
                            this.openMediaContextMenu(e, p, {
                                onOpenLightbox: () => this.openLightbox(photos, idx),
                            });
                        });
                        grid.append(cell);
                    });
                    card.append(grid);
                }
                group.append(card);
            }

            if (group.childElementCount > 0) {
                list.append(group);
            }
        }
        frag.append(list);

        if (this.memoryHasMore) {
            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            const more = document.createElement("button");
            more.type = "button";
            more.className = "sitools-qz-load-btn";
            more.disabled = this.loadingMemory;
            more.textContent = this.loadingMemory ? "正在加载..." : "加载更多回忆";
            more.addEventListener("click", () => void this.loadMemoryMoments(false));
            foot.append(more);
            frag.append(foot);
        }
        return frag;
    }

    private formatIntimateDisplayTitle(space: QzoneIntimateSpaceSummary): string {
        const partners = space.members.filter(m => m.uin !== this.selfUin && m.nickname);
        const list = partners.length > 0 ? partners : space.members.filter(m => m.nickname);
        if (list.length > 0) {
            return list.map(m => m.nickname).slice(0, 3).join(" · ");
        }
        return space.title || space.spaceTypeLabel || "亲密空间";
    }

    private resolveIntimateSpaceTitle(
        head: GetQzoneIntimateHeadResult | null,
        space: QzoneIntimateSpaceSummary,
    ): string {
        const raw = (head?.title || "").trim();
        if (raw && raw !== "空间" && raw !== "亲密空间") {
            return raw;
        }
        return this.formatIntimateDisplayTitle(space);
    }

    private buildIntimateTabView(): DocumentFragment {
        const frag = document.createDocumentFragment();
        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";

        if (this.intimateSpacesError && this.intimateSpaces.length === 0) {
            const errBox = document.createElement("div");
            errBox.className = "sitools-qz-error";
            errBox.textContent = this.intimateSpacesError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadIntimateSpaces());
            errBox.append(retry);
            list.append(errBox);
            frag.append(list);
            return frag;
        }

        if (this.intimateSpaces.length === 0 && this.loadingIntimateSpaces) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "68px";
            loading.textContent = "正在拉取你的亲密空间...";
            list.append(loading);
            frag.append(list);
            return frag;
        }

        if (this.intimateSpaces.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "68px";
            empty.textContent = "你暂时还没有开通情侣 / 闺蜜 / 死党等亲密空间";
            list.append(empty);
            frag.append(list);
            return frag;
        }

        for (const space of this.intimateSpaces) {
            const theme = getIntimateSpaceTheme(space.spaceType);
            const card = document.createElement("button");
            card.type = "button";
            card.className = "sitools-qz-intimate-card";
            card.style.setProperty("--sitools-space-accent", theme.color);

            const avStack = document.createElement("div");
            avStack.className = "sitools-qz-avatar-stack";
            const visibleMembers = space.members.slice(0, 3);
            if (visibleMembers.length > 0) {
                for (const m of visibleMembers) {
                    avStack.append(createAvatar(m.avatarUrl, m.nickname || "友", "sitools-qz-avatar"));
                }
            }
            else {
                avStack.append(createAvatar("", space.spaceTypeLabel || "亲", "sitools-qz-avatar"));
            }

            const body = document.createElement("div");
            body.className = "sitools-qz-intimate-card__body";

            const top = document.createElement("div");
            top.className = "sitools-qz-intimate-card__top";
            const nameEl = document.createElement("span");
            nameEl.className = "sitools-qz-intimate-card__name";
            nameEl.textContent = this.formatIntimateDisplayTitle(space);

            const badge = document.createElement("span");
            badge.className = "sitools-qz-space-badge";
            badge.style.background = theme.softBg;
            badge.style.color = theme.color;
            badge.innerHTML = `${ICON_INTIMATE_HEART}<span></span>`;
            badge.querySelector("span")!.textContent = (space.spaceTypeLabel && space.spaceTypeLabel !== "亲密空间")
                ? space.spaceTypeLabel
                : theme.labelFallback;
            top.append(nameEl, badge);

            const sub = document.createElement("div");
            sub.className = "sitools-qz-intimate-card__sub";
            const subParts: string[] = [];
            if (space.title && space.title !== nameEl.textContent) {
                subParts.push(space.title);
            }
            if (space.subtitle && !subParts.includes(space.subtitle)) {
                subParts.push(space.subtitle);
            }
            if (space.relationDays > 0 && !subParts.some(p => p.includes(String(space.relationDays)))) {
                subParts.push(`已携手 ${space.relationDays} 天`);
            }
            if (space.hasCheckinToday) {
                subParts.push("今日已打卡");
            }
            sub.textContent = subParts.join(" · ") || "点击进入空间动态与亲密相册";

            body.append(top, sub);

            const arrow = document.createElement("span");
            arrow.className = "sitools-qz-contrib-banner__arrow";
            arrow.innerHTML = ICON_CHEVRON_RIGHT_SM;

            card.append(avStack, body, arrow);
            card.addEventListener("click", () => this.openIntimateSpaceView(space));
            list.append(card);
        }

        frag.append(list);
        return frag;
    }

    private buildIntimateSpaceView(): DocumentFragment {
        const frag = document.createDocumentFragment();
        const space = this.activeIntimateSpace;
        if (!space) {
            return frag;
        }
        const head = this.intimateHead;
        const theme = getIntimateSpaceTheme(head?.spaceType ?? space.spaceType);
        const isDark = document.body.getAttribute("q-theme") === "dark" || document.body.classList.contains("q-theme-tokens-dark");
        const bgImg = isDark ? (head?.bgImageDark || head?.bgImageLight) : (head?.bgImageLight || head?.bgImageDark);

        const hero = document.createElement("div");
        hero.className = "sitools-qz-intimate-hero";
        hero.style.setProperty("--sitools-space-accent", theme.color);
        const safeBgCss = toSafeCssUrl(bgImg);
        if (safeBgCss) {
            hero.style.backgroundImage = safeBgCss;
        }
        const scrim = document.createElement("div");
        scrim.className = "sitools-qz-intimate-hero__scrim";
        hero.append(scrim);

        const inner = document.createElement("div");
        inner.className = "sitools-qz-intimate-hero__inner";

        const members = (head?.members && head.members.length > 0) ? head.members : space.members;
        const avStack = document.createElement("div");
        avStack.className = "sitools-qz-avatar-stack";
        for (const m of members.slice(0, 3)) {
            const av = createAvatar(m.avatarUrl, m.nickname || "友", "sitools-qz-avatar");
            if (m.uin) {
                av.classList.add("sitools-qz-author-trigger");
                av.title = `查看 ${m.nickname || m.uin} 的空间主页`;
                av.addEventListener("click", () => {
                    this.openAuthorProfile(m.uin, m.nickname || m.uin, m.avatarUrl, false);
                });
            }
            avStack.append(av);
        }

        const info = document.createElement("div");
        info.className = "sitools-qz-intimate-hero__info";
        const title = document.createElement("div");
        title.className = "sitools-qz-intimate-hero__title";
        title.textContent = this.resolveIntimateSpaceTitle(head, space);

        const meta = document.createElement("div");
        meta.className = "sitools-qz-intimate-hero__meta";

        const typePill = document.createElement("span");
        typePill.className = "sitools-qz-hero-glass-pill";
        typePill.innerHTML = `${ICON_INTIMATE_HEART}<span></span>`;
        const resolvedBadge = (head?.spaceTypeLabel && head.spaceTypeLabel !== "亲密空间")
            ? head.spaceTypeLabel
            : (space.spaceTypeLabel && space.spaceTypeLabel !== "亲密空间")
                ? space.spaceTypeLabel
                : theme.labelFallback;
        typePill.querySelector("span")!.textContent = resolvedBadge;
        meta.append(typePill);

        const days = head?.relationDays || space.relationDays || 0;
        if (days > 0) {
            const dayPill = document.createElement("span");
            dayPill.className = "sitools-qz-hero-glass-pill";
            dayPill.textContent = `相伴 ${days} 天`;
            meta.append(dayPill);
        }
        if (head?.relationMsg) {
            const msgSpan = document.createElement("span");
            msgSpan.textContent = head.relationMsg;
            meta.append(msgSpan);
        }
        else if (head?.anniversaryTimestamp && head.anniversaryTimestamp > 0) {
            const anniv = new Date(head.anniversaryTimestamp * 1000);
            if (!Number.isNaN(anniv.getTime())) {
                const annivSpan = document.createElement("span");
                annivSpan.textContent = `始于 ${anniv.getFullYear()}-${String(anniv.getMonth() + 1).padStart(2, "0")}-${String(anniv.getDate()).padStart(2, "0")}`;
                meta.append(annivSpan);
            }
        }

        info.append(title, meta);
        inner.append(avStack, info);
        hero.append(inner);
        frag.append(hero);

        const subtabs = document.createElement("div");
        subtabs.className = "sitools-qz-subtabs";
        const tabOpts: Array<{ t: "feeds" | "albums"; label: string }> = [
            { t: "feeds", label: "空间动态" },
            { t: "albums", label: `亲密相册${this.intimateAlbumNum > 0 ? ` (${this.intimateAlbumNum})` : ""}` },
        ];
        for (const opt of tabOpts) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = this.intimateSpaceTab === opt.t ? "sitools-qz-subtab is-active" : "sitools-qz-subtab";
            btn.textContent = opt.label;
            btn.addEventListener("click", () => {
                if (this.intimateSpaceTab === opt.t)
                    return;
                this.intimateSpaceTab = opt.t;
                this.render();
                if (opt.t === "albums" && this.intimateAlbums.length === 0 && !this.loadingIntimateAlbums) {
                    void this.loadIntimateAlbums(true);
                }
            });
            subtabs.append(btn);
        }
        frag.append(subtabs);

        if (this.intimateSpaceTab === "albums") {
            if (this.intimateAlbumsError && this.intimateAlbums.length === 0) {
                const err = document.createElement("div");
                err.className = "sitools-qz-error";
                err.textContent = this.intimateAlbumsError;
                const retry = document.createElement("button");
                retry.type = "button";
                retry.className = "sitools-qz-load-btn";
                retry.textContent = "重试";
                retry.addEventListener("click", () => void this.loadIntimateAlbums(true));
                err.append(retry);
                frag.append(err);
                return frag;
            }
            if (this.intimateAlbums.length === 0 && this.loadingIntimateAlbums) {
                const loading = document.createElement("div");
                loading.className = "sitools-qz-footer-state";
                loading.style.paddingTop = "50px";
                loading.textContent = "正在加载亲密相册...";
                frag.append(loading);
                return frag;
            }
            if (this.intimateAlbums.length === 0) {
                const empty = document.createElement("div");
                empty.className = "sitools-qz-footer-state";
                empty.style.paddingTop = "50px";
                empty.textContent = "这个亲密空间里还没有相册";
                frag.append(empty);
                return frag;
            }

            const grid = document.createElement("div");
            grid.className = "sitools-qz-album-grid";
            for (const album of this.intimateAlbums) {
                const card = document.createElement("button");
                card.type = "button";
                card.className = "sitools-qz-album-card";

                const cover = document.createElement("div");
                cover.className = "sitools-qz-album-card__cover";
                if (album.coverUrl) {
                    const img = document.createElement("img");
                    img.alt = "";
                    attachLazyMediaHandlers(img, resolveQzoneListThumbUrl(album.coverUrl, "grid-2"), album.coverUrl);
                    cover.append(img);
                }
                else {
                    cover.innerHTML = ICON_ALBUM;
                }
                const cnt = document.createElement("span");
                cnt.className = "sitools-qz-album-card__count";
                cnt.textContent = `${album.uploadNumber} 张`;
                cover.append(cnt);

                const metaBox = document.createElement("div");
                metaBox.className = "sitools-qz-album-card__meta";
                const nm = document.createElement("div");
                nm.className = "sitools-qz-album-card__name";
                nm.textContent = album.name || "未命名相册";
                const sb = document.createElement("div");
                sb.className = "sitools-qz-album-card__sub";
                const sbParts: string[] = [];
                if (album.creatorNick)
                    sbParts.push(album.creatorNick);
                const tStr = formatTimestamp(album.modifyTime || album.createTime);
                if (tStr)
                    sbParts.push(tStr);
                sb.textContent = sbParts.join(" · ") || album.desc || "点击浏览照片";
                metaBox.append(nm, sb);

                card.append(cover, metaBox);
                card.addEventListener("click", () => this.openIntimateAlbumView(album));
                grid.append(card);
            }
            frag.append(grid);

            if (this.intimateAlbumsHasMore) {
                const foot = document.createElement("div");
                foot.className = "sitools-qz-footer-state";
                const more = document.createElement("button");
                more.type = "button";
                more.className = "sitools-qz-load-btn";
                more.disabled = this.loadingIntimateAlbums;
                more.textContent = this.loadingIntimateAlbums ? "加载中..." : "加载更多相册";
                more.addEventListener("click", () => void this.loadIntimateAlbums(false));
                foot.append(more);
                frag.append(foot);
            }
            return frag;
        }

        // 空间动态子 Tab
        if (this.intimateFeedsError && this.intimateFeeds.length === 0) {
            const err = document.createElement("div");
            err.className = "sitools-qz-error";
            err.textContent = this.intimateFeedsError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadIntimateSpaceHeadAndFeeds(true));
            err.append(retry);
            frag.append(err);
            return frag;
        }
        if (this.intimateFeeds.length === 0 && this.loadingIntimateFeeds) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "50px";
            loading.textContent = "正在加载亲密空间动态...";
            frag.append(loading);
            return frag;
        }
        if (this.intimateFeeds.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "50px";
            empty.textContent = "暂无亲密空间动态，去「亲密相册」看看吧";
            frag.append(empty);
            return frag;
        }

        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";
        for (const f of this.intimateFeeds) {
            list.append(this.buildFeedCard(f, false));
        }
        frag.append(list);

        if (this.intimateFeedsHasMore) {
            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            const more = document.createElement("button");
            more.type = "button";
            more.className = "sitools-qz-load-btn";
            more.disabled = this.loadingIntimateFeeds;
            more.textContent = this.loadingIntimateFeeds ? "加载中..." : "加载更多动态";
            more.addEventListener("click", () => void this.loadIntimateSpaceHeadAndFeeds(false));
            foot.append(more);
            frag.append(foot);
        }
        return frag;
    }

    private buildIntimateAlbumView(): DocumentFragment {
        const frag = document.createDocumentFragment();
        const album = this.activeIntimateAlbum;
        if (!album) {
            return frag;
        }

        if (this.intimateAlbumError && this.intimateAlbumMedias.length === 0) {
            const err = document.createElement("div");
            err.className = "sitools-qz-error";
            err.textContent = this.intimateAlbumError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadIntimateAlbumMedias(true));
            err.append(retry);
            frag.append(err);
            return frag;
        }

        if (this.intimateAlbumMedias.length === 0 && this.loadingIntimateAlbum) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "60px";
            loading.textContent = "正在加载相册照片...";
            frag.append(loading);
            return frag;
        }

        if (this.intimateAlbumMedias.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "60px";
            empty.textContent = "该相册内暂无照片";
            frag.append(empty);
            return frag;
        }

        const wall = document.createElement("div");
        wall.className = "sitools-qz-photo-wall";
        this.intimateAlbumMedias.forEach((m, idx) => {
            const cell = document.createElement("div");
            cell.className = "sitools-qz-media-item";
            const raw = m.thumbUrl || m.originUrl;
            if (raw) {
                const img = document.createElement("img");
                img.alt = "";
                attachLazyMediaHandlers(img, resolveQzoneListThumbUrl(raw, "grid-3"), raw);
                cell.append(img);
            }
            if (m.type === "video") {
                const badge = document.createElement("div");
                badge.className = "sitools-qz-video-badge";
                const play = document.createElement("span");
                play.className = "sitools-qz-video-badge__btn";
                play.innerHTML = ICON_PLAY;
                badge.append(play);
                cell.append(badge);
            }
            cell.addEventListener("click", () => this.openLightbox(this.intimateAlbumMedias, idx));
            cell.addEventListener("contextmenu", e => {
                this.openMediaContextMenu(e, m, {
                    onOpenLightbox: () => this.openLightbox(this.intimateAlbumMedias, idx),
                });
            });
            wall.append(cell);
        });
        frag.append(wall);

        if (this.intimateAlbumHasMore) {
            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            const more = document.createElement("button");
            more.type = "button";
            more.className = "sitools-qz-load-btn";
            more.disabled = this.loadingIntimateAlbum;
            more.textContent = this.loadingIntimateAlbum ? "加载中..." : "加载更多照片";
            more.addEventListener("click", () => void this.loadIntimateAlbumMedias(false));
            foot.append(more);
            frag.append(foot);
        }
        return frag;
    }

    private buildGuestbookView(): DocumentFragment {
        const frag = document.createDocumentFragment();
        const isSelf = !this.guestbookHostUin || this.guestbookHostUin === this.selfUin;

        const hero = document.createElement("div");
        hero.className = "sitools-qz-hero";
        const av = createAvatar(this.guestbookHostAvatar, this.guestbookHostName || "Q", "sitools-qz-avatar");
        const info = document.createElement("div");
        info.className = "sitools-qz-hero__info";
        const nm = document.createElement("div");
        nm.className = "sitools-qz-hero__name";
        nm.textContent = isSelf ? "我的留言板与贴贴" : `${this.guestbookHostName} 的留言板`;
        const sub = document.createElement("div");
        sub.className = "sitools-qz-hero__sub";
        sub.textContent = this.guestbookSummaryText || (this.guestbookHostUin ? `QQ ${this.guestbookHostUin}` : "空间互动记录");
        info.append(nm, sub);
        hero.append(av, info);

        if (!isSelf && this.guestbookHostUin) {
            const tapBtn = document.createElement("button");
            tapBtn.type = "button";
            tapBtn.className = "sitools-qz-pill-btn is-accent";
            tapBtn.innerHTML = `${ICON_TAPTAP}<span>贴贴 Ta</span>`;
            tapBtn.addEventListener("click", e => {
                e.stopPropagation();
                this.openTapPickerMenu(tapBtn, this.guestbookHostUin, this.guestbookHostName);
            });
            hero.append(tapBtn);
        }
        frag.append(hero);

        const bar = document.createElement("div");
        bar.className = "sitools-qz-filter-bar";

        const subtabs = document.createElement("div");
        subtabs.className = "sitools-qz-filter-pills";
        const tabOpts: Array<{ t: "messages" | "taptap"; label: string }> = [
            { t: "messages", label: "留言板" },
            { t: "taptap", label: "贴贴榜" },
        ];
        for (const opt of tabOpts) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = this.guestbookSubTab === opt.t ? "sitools-qz-subtab is-active" : "sitools-qz-subtab";
            b.textContent = opt.label;
            b.addEventListener("click", () => {
                if (this.guestbookSubTab === opt.t)
                    return;
                this.guestbookSubTab = opt.t;
                this.render();
                if (opt.t === "taptap" && this.taptapItems.length === 0 && !this.loadingTaptap) {
                    void this.loadTaptapList(true);
                }
                else if (opt.t === "messages" && this.guestbookMessages.length === 0 && !this.loadingGuestbook) {
                    void this.loadGuestbook(true);
                }
            });
            subtabs.append(b);
        }
        bar.append(subtabs);

        if (this.guestbookSubTab === "taptap") {
            const rangeTabs = document.createElement("div");
            rangeTabs.className = "sitools-qz-tabs";
            const rOpts: Array<{ r: "week" | "total"; label: string }> = [
                { r: "week", label: "周榜" },
                { r: "total", label: "总榜" },
            ];
            for (const ro of rOpts) {
                const b = document.createElement("button");
                b.type = "button";
                b.className = this.taptapTabType === ro.r ? "sitools-qz-tab is-active" : "sitools-qz-tab";
                b.textContent = ro.label;
                b.addEventListener("click", () => {
                    if (this.taptapTabType === ro.r)
                        return;
                    this.taptapTabType = ro.r;
                    this.taptapItems = [];
                    void this.loadTaptapList(true);
                });
                rangeTabs.append(b);
            }
            bar.append(rangeTabs);
        }
        frag.append(bar);

        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";

        if (this.guestbookSubTab === "messages") {
            if (this.guestbookNoRightText) {
                const noRight = document.createElement("div");
                noRight.className = "sitools-qz-error";
                noRight.style.borderColor = "var(--border_light, rgba(0, 0, 0, 0.08))";
                noRight.textContent = this.guestbookNoRightText;
                list.append(noRight);
                frag.append(list);
                return frag;
            }
            if (this.guestbookError && this.guestbookMessages.length === 0) {
                const err = document.createElement("div");
                err.className = "sitools-qz-error";
                err.textContent = this.guestbookError;
                const retry = document.createElement("button");
                retry.type = "button";
                retry.className = "sitools-qz-load-btn";
                retry.textContent = "重试";
                retry.addEventListener("click", () => void this.loadGuestbook(true));
                err.append(retry);
                list.append(err);
                frag.append(list);
                return frag;
            }
            if (this.guestbookMessages.length === 0 && this.loadingGuestbook) {
                const loading = document.createElement("div");
                loading.className = "sitools-qz-footer-state";
                loading.style.paddingTop = "50px";
                loading.textContent = "正在加载留言板...";
                list.append(loading);
                frag.append(list);
                return frag;
            }
            if (this.guestbookMessages.length === 0) {
                const empty = document.createElement("div");
                empty.className = "sitools-qz-footer-state";
                empty.style.paddingTop = "50px";
                empty.textContent = "留言板还是空的，在下方写下第一条留言吧";
                list.append(empty);
                frag.append(list);
                return frag;
            }

            for (const msg of this.guestbookMessages) {
                const card = document.createElement("article");
                card.className = "sitools-qz-card";

                const head = document.createElement("div");
                head.className = "sitools-qz-author";
                const mAv = createAvatar(msg.avatarUrl, msg.nickname || "友", "sitools-qz-avatar");
                const mInfo = document.createElement("div");
                mInfo.className = "sitools-qz-author__info";
                const mName = document.createElement("div");
                mName.className = "sitools-qz-author__name";
                mName.textContent = msg.nickname || msg.uin || "好友";
                const mMeta = document.createElement("div");
                mMeta.className = "sitools-qz-author__meta";
                mMeta.textContent = formatTimestamp(msg.createdAt) || "留言";
                mInfo.append(mName, mMeta);
                if (msg.uin) {
                    mAv.classList.add("sitools-qz-author-trigger");
                    mInfo.classList.add("sitools-qz-author-trigger");
                    const goProfile = (): void => {
                        this.openAuthorProfile(msg.uin, msg.nickname, msg.avatarUrl, false);
                    };
                    mAv.addEventListener("click", goProfile);
                    mInfo.addEventListener("click", goProfile);
                }
                head.append(mAv, mInfo);
                card.append(head);

                if (msg.content) {
                    const body = document.createElement("div");
                    body.className = "sitools-qz-content";
                    body.style.marginBottom = msg.media.length > 0 ? "10px" : "2px";
                    appendRichText(body, msg.content);
                    card.append(body);
                }
                if (msg.media.length > 0) {
                    const row = document.createElement("div");
                    row.className = "sitools-qz-cmt-imgs";
                    msg.media.slice(0, 6).forEach((m, idx) => {
                        const raw = m.thumbUrl || m.originUrl;
                        if (!raw)
                            return;
                        const im = document.createElement("img");
                        im.className = "sitools-qz-cmt-img";
                        im.alt = "";
                        attachLazyMediaHandlers(im, resolveQzoneListThumbUrl(raw, "comment"), raw);
                        im.addEventListener("click", () => this.openLightbox(msg.media, idx));
                        im.addEventListener("contextmenu", e => {
                            this.openMediaContextMenu(e, m, {
                                onOpenLightbox: () => this.openLightbox(msg.media, idx),
                            });
                        });
                        row.append(im);
                    });
                    card.append(row);
                }
                list.append(card);
            }

            if (this.guestbookHasMore) {
                const foot = document.createElement("div");
                foot.className = "sitools-qz-footer-state";
                const more = document.createElement("button");
                more.type = "button";
                more.className = "sitools-qz-load-btn";
                more.disabled = this.loadingGuestbook;
                more.textContent = this.loadingGuestbook ? "加载中..." : "加载更多留言";
                more.addEventListener("click", () => void this.loadGuestbook(false));
                foot.append(more);
                list.append(foot);
            }
            frag.append(list);
            return frag;
        }

        // 贴贴榜子 Tab
        if (this.taptapError && this.taptapItems.length === 0) {
            const err = document.createElement("div");
            err.className = "sitools-qz-error";
            err.textContent = this.taptapError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadTaptapList(true));
            err.append(retry);
            list.append(err);
            frag.append(list);
            return frag;
        }
        if (this.taptapItems.length === 0 && this.loadingTaptap) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "50px";
            loading.textContent = "正在加载贴贴榜...";
            list.append(loading);
            frag.append(list);
            return frag;
        }
        if (this.taptapItems.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "50px";
            empty.textContent = this.taptapFooterText || (this.taptapTabType === "week" ? "本周暂无贴贴记录，可切换「总榜」看看" : "暂时还没有贴贴互动记录");
            list.append(empty);
            frag.append(list);
            return frag;
        }

        this.taptapItems.forEach((item, idx) => {
            const row = document.createElement("div");
            row.className = "sitools-qz-follow-row";

            const rank = item.rank || (idx + 1);
            const rBadge = document.createElement("span");
            rBadge.className = rank <= 3
                ? `sitools-qz-rank-badge sitools-qz-rank-badge--${rank}`
                : "sitools-qz-rank-badge";
            rBadge.textContent = String(rank);

            const av = createAvatar(item.avatarUrl, item.nickname || "友", "sitools-qz-avatar");
            const infoBox = document.createElement("div");
            infoBox.className = "sitools-qz-author__info";
            const nameEl = document.createElement("div");
            nameEl.className = "sitools-qz-author__name";
            nameEl.textContent = item.nickname || item.uin;
            const metaEl = document.createElement("div");
            metaEl.className = "sitools-qz-author__meta";
            metaEl.textContent = item.tip || item.tags.join(" · ") || `QQ ${item.uin}`;
            infoBox.append(nameEl, metaEl);

            if (item.uin) {
                av.classList.add("sitools-qz-author-trigger");
                infoBox.classList.add("sitools-qz-author-trigger");
                const openProfile = (): void => {
                    this.openAuthorProfile(item.uin, item.nickname, item.avatarUrl, false);
                };
                av.addEventListener("click", openProfile);
                infoBox.addEventListener("click", openProfile);
            }

            row.append(rBadge, av, infoBox);

            if (item.count > 0) {
                const cnt = document.createElement("span");
                cnt.className = "sitools-qz-tap-count";
                cnt.textContent = `${item.count} 次`;
                row.append(cnt);
            }
            if (item.uin && item.uin !== this.selfUin) {
                const tapBtn = document.createElement("button");
                tapBtn.type = "button";
                tapBtn.className = "sitools-qz-pill-btn is-accent";
                tapBtn.innerHTML = `${ICON_TAPTAP}<span>回贴</span>`;
                tapBtn.addEventListener("click", e => {
                    e.stopPropagation();
                    this.openTapPickerMenu(tapBtn, item.uin, item.nickname);
                });
                row.append(tapBtn);
            }
            list.append(row);
        });

        if (this.taptapHasMore) {
            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            const more = document.createElement("button");
            more.type = "button";
            more.className = "sitools-qz-load-btn";
            more.disabled = this.loadingTaptap;
            more.textContent = this.loadingTaptap ? "加载中..." : "加载更多";
            more.addEventListener("click", () => void this.loadTaptapList(false));
            foot.append(more);
            list.append(foot);
        }
        frag.append(list);
        return frag;
    }

    private buildTagView(preservedDraft?: string): DocumentFragment {
        const frag = document.createDocumentFragment();

        const searchBar = document.createElement("div");
        searchBar.className = "sitools-qz-tag-search";
        const box = document.createElement("div");
        box.className = "sitools-qz-tag-search__box";
        const icon = document.createElement("span");
        icon.style.display = "inline-flex";
        icon.innerHTML = ICON_SEARCH;
        const input = document.createElement("input");
        input.type = "text";
        input.className = "sitools-qz-tag-search__input";
        input.placeholder = "输入话题名探索，例如：日常、摄影、二次元...";
        input.value = preservedDraft !== undefined ? preservedDraft : (this.tagName || this.tagSearchQuery);

        const doSearch = (): void => {
            const raw = input.value.trim().replace(/^#+|#+$/g, "");
            if (!raw)
                return;
            void this.searchAndOpenTag(raw);
        };
        input.addEventListener("keydown", e => {
            if (e.key === "Enter" && !e.isComposing) {
                e.preventDefault();
                doSearch();
            }
        });
        box.append(icon, input);

        const goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.className = "sitools-qz-btn-primary";
        goBtn.style.height = "36px";
        goBtn.textContent = this.searchingTags ? "搜索中..." : "探索";
        goBtn.disabled = this.searchingTags;
        goBtn.addEventListener("click", doSearch);
        searchBar.append(box, goBtn);
        frag.append(searchBar);

        const displayTags: Array<{ tagId: string; title: string; joinNum?: number }> = this.tagSearchResults.length > 0
            ? this.tagSearchResults
            : this.hotTags.length > 0
                ? this.hotTags
                : QUICK_DISCOVER_TAGS.map(t => ({ tagId: t, title: t }));

        const chipRow = document.createElement("div");
        chipRow.className = "sitools-qz-tag-chips";
        for (const item of displayTags) {
            const chip = document.createElement("button");
            chip.type = "button";
            const isActive = (this.tagId && this.tagId === item.tagId) || this.tagName === item.title;
            chip.className = isActive ? "sitools-qz-subtab is-active" : "sitools-qz-tag-pill";
            chip.textContent = `# ${item.title}`;
            if (item.joinNum && item.joinNum > 0) {
                chip.title = `${formatCount(item.joinNum)} 人参与`;
            }
            chip.addEventListener("click", () => {
                this.tagId = item.tagId;
                this.tagName = item.title;
                this.tagHead = null;
                this.tagFeeds = [];
                this.tagAttachInfo = "";
                this.tagHasMore = false;
                this.tagError = "";
                void this.loadTagFeeds(true);
            });
            chipRow.append(chip);
        }
        frag.append(chipRow);

        if (!this.tagId && !this.tagName) {
            const guide = document.createElement("div");
            guide.className = "sitools-qz-footer-state";
            guide.style.paddingTop = "48px";
            guide.textContent = "点击上方热门话题标签，或输入任意关键词探索空间话题动态";
            frag.append(guide);
            return frag;
        }

        if (this.tagHead) {
            const isDark = document.body.getAttribute("q-theme") === "dark" || document.body.classList.contains("q-theme-tokens-dark");
            const cover = isDark ? (this.tagHead.tagCoverDark || this.tagHead.tagCover) : (this.tagHead.tagCover || this.tagHead.tagCoverDark);
            const hero = document.createElement("div");
            hero.className = "sitools-qz-intimate-hero";
            hero.style.setProperty("--sitools-space-accent", "#0099ff");
            const safeCoverCss = toSafeCssUrl(cover);
            if (safeCoverCss) {
                hero.style.backgroundImage = safeCoverCss;
            }
            const scrim = document.createElement("div");
            scrim.className = "sitools-qz-intimate-hero__scrim";
            hero.append(scrim);

            const inner = document.createElement("div");
            inner.className = "sitools-qz-intimate-hero__inner";
            const info = document.createElement("div");
            info.className = "sitools-qz-intimate-hero__info";
            const title = document.createElement("div");
            title.className = "sitools-qz-intimate-hero__title";
            title.textContent = `# ${this.tagHead.tagName || this.tagName}`;
            info.append(title);

            if (this.tagHead.tagIntro) {
                const intro = document.createElement("div");
                intro.style.cssText = "font-size:12.5px;line-height:1.45;color:rgba(255,255,255,0.88);";
                intro.textContent = this.tagHead.tagIntro;
                info.append(intro);
            }

            const meta = document.createElement("div");
            meta.className = "sitools-qz-intimate-hero__meta";
            if (this.tagHead.popularityDesc) {
                const p = document.createElement("span");
                p.className = "sitools-qz-hero-glass-pill";
                p.textContent = this.tagHead.popularityDesc;
                meta.append(p);
            }
            if (this.tagHead.feedCount && this.tagHead.feedCount > 0) {
                const p = document.createElement("span");
                p.className = "sitools-qz-hero-glass-pill";
                p.textContent = `${formatCount(this.tagHead.feedCount)} 条动态`;
                meta.append(p);
            }
            if (this.tagHead.viewCount && this.tagHead.viewCount > 0 && !this.tagHead.popularityDesc) {
                const p = document.createElement("span");
                p.className = "sitools-qz-hero-glass-pill";
                p.textContent = `${formatCount(this.tagHead.viewCount)} 浏览`;
                meta.append(p);
            }
            if (meta.childElementCount > 0) {
                info.append(meta);
            }
            inner.append(info);
            hero.append(inner);
            frag.append(hero);
        }

        const subtabs = document.createElement("div");
        subtabs.className = "sitools-qz-subtabs";
        const sortOpts: Array<{ mode: "default" | "latest"; label: string }> = [
            { mode: "default", label: "精选推荐" },
            { mode: "latest", label: "按时间最新" },
        ];
        for (const opt of sortOpts) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = this.tagSortMode === opt.mode ? "sitools-qz-subtab is-active" : "sitools-qz-subtab";
            b.textContent = opt.label;
            b.addEventListener("click", () => {
                if (this.tagSortMode === opt.mode)
                    return;
                this.tagSortMode = opt.mode;
                this.render();
            });
            subtabs.append(b);
        }
        frag.append(subtabs);

        if (this.tagError && this.tagFeeds.length === 0) {
            const err = document.createElement("div");
            err.className = "sitools-qz-error";
            err.textContent = this.tagError;
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "sitools-qz-load-btn";
            retry.textContent = "重试";
            retry.addEventListener("click", () => void this.loadTagFeeds(true));
            err.append(retry);
            frag.append(err);
            return frag;
        }
        if (this.tagFeeds.length === 0 && (this.loadingTag || this.searchingTags)) {
            const loading = document.createElement("div");
            loading.className = "sitools-qz-footer-state";
            loading.style.paddingTop = "50px";
            loading.textContent = `正在加载 #${this.tagName}# 话题动态...`;
            frag.append(loading);
            return frag;
        }
        if (this.tagFeeds.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-qz-footer-state";
            empty.style.paddingTop = "50px";
            empty.textContent = `话题 #${this.tagName}# 暂无更多可展示动态，试试点击上方其他话题或说说中的 #话题# 标签`;
            frag.append(empty);
            return frag;
        }

        const displayFeeds = this.tagSortMode === "latest"
            ? [...this.tagFeeds].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
            : this.tagFeeds;
        const list = document.createElement("div");
        list.className = "sitools-qz-feed-list";
        for (const f of displayFeeds) {
            list.append(this.buildFeedCard(f, false));
        }
        frag.append(list);

        if (this.tagHasMore) {
            const foot = document.createElement("div");
            foot.className = "sitools-qz-footer-state";
            const more = document.createElement("button");
            more.type = "button";
            more.className = "sitools-qz-load-btn";
            more.disabled = this.loadingTag;
            more.textContent = this.loadingTag ? "加载中..." : "加载更多动态";
            more.addEventListener("click", () => void this.loadTagFeeds(false));
            foot.append(more);
            frag.append(foot);
        }
        return frag;
    }

    private render(options?: { scrollToTop?: boolean }): void {
        if (!this.shellEl || !this.isOpen()) {
            return;
        }

        const prevScroll = this.shellEl.querySelector<HTMLElement>(".sitools-qz-scroll");
        const preserveScrollTop = options?.scrollToTop ? 0 : (prevScroll?.scrollTop ?? 0);
        const prevInputVal = this.shellEl.querySelector<HTMLInputElement>(".sitools-qz-composer__input")?.value ?? "";
        const prevTagSearchVal = this.viewMode === "tag"
            ? this.shellEl.querySelector<HTMLInputElement>(".sitools-qz-tag-search__input")?.value
            : undefined;
        const preservedModal = this.modalEl;
        if (preservedModal) {
            preservedModal.remove();
        }
        const preservedLightbox = this.lightboxEl;
        if (preservedLightbox) {
            preservedLightbox.remove();
        }

        this.clearShellDom();

        // 1. 顶部栏
        const topbar = document.createElement("header");
        topbar.className = "sitools-qz-topbar";

        const left = document.createElement("div");
        left.className = "sitools-qz-topbar__left";

        if (this.viewMode !== "list") {
            const backBtn = document.createElement("button");
            backBtn.type = "button";
            backBtn.className = "sitools-qz-icon-btn";
            backBtn.title = "返回 (Alt+← / 鼠标侧键)";
            backBtn.innerHTML = `${ICON_BACK}<span>返回</span>`;
            backBtn.addEventListener("click", () => this.navigateBack());

            const titleWrap = document.createElement("div");
            titleWrap.className = "sitools-qz-topbar__titles";
            const t = document.createElement("div");
            t.className = "sitools-qz-topbar__title";
            t.textContent = this.viewMode === "detail"
                ? "说说详情"
                : this.viewMode === "author"
                    ? `${this.authorNickname || this.authorUin}`
                    : this.viewMode === "contribute"
                        ? "投稿管理"
                        : this.viewMode === "follows"
                            ? "蹲住与粉丝"
                            : this.viewMode === "guestbook"
                                ? "留言板与贴贴"
                                : this.viewMode === "intimate-space"
                                    ? (this.activeIntimateSpace ? this.resolveIntimateSpaceTitle(this.intimateHead, this.activeIntimateSpace) : "亲密空间")
                                    : this.viewMode === "intimate-album"
                                        ? (this.activeIntimateAlbum?.name || "亲密相册")
                                        : this.tagName
                                            ? `# ${this.tagName}`
                                            : "话题广场";
            titleWrap.append(t);
            left.append(backBtn, titleWrap);
        }
        else {
            const tabs = document.createElement("div");
            tabs.className = "sitools-qz-tabs";
            const tabDefs: Array<{ id: QzoneMainTab; label: string }> = [
                { id: "public", label: "空友爱看" },
                { id: "friend", label: "好友动态" },
                { id: "memory", label: "空间回忆" },
                { id: "intimate", label: "亲密空间" },
            ];
            tabDefs.forEach((td, idx) => {
                const tb = document.createElement("button");
                tb.type = "button";
                tb.className = this.activeTab === td.id ? "sitools-qz-tab is-active" : "sitools-qz-tab";
                tb.textContent = td.label;
                tb.title = this.activeTab === td.id
                    ? `${td.label} (Alt+${idx + 1}) · 再次点击回顶或刷新`
                    : `${td.label} (Alt+${idx + 1})`;
                tb.addEventListener("click", () => this.switchTab(td.id));
                tabs.append(tb);
            });
            const infoBtn = document.createElement("button");
            infoBtn.type = "button";
            infoBtn.className = "sitools-qz-info-btn";
            infoBtn.title = "功能说明";
            infoBtn.innerHTML = ICON_INFO;
            infoBtn.addEventListener("click", () => this.openInfoModal());
            left.append(tabs, infoBtn);
        }

        const actions = document.createElement("div");
        actions.className = "sitools-qz-topbar__actions";

        if (this.viewMode === "list") {
            const tagQuickBtn = document.createElement("button");
            tagQuickBtn.type = "button";
            tagQuickBtn.className = "sitools-qz-icon-btn";
            tagQuickBtn.title = "话题广场";
            tagQuickBtn.innerHTML = ICON_HASH_TAG;
            tagQuickBtn.addEventListener("click", () => this.openTagView("", ""));

            const gbQuickBtn = document.createElement("button");
            gbQuickBtn.type = "button";
            gbQuickBtn.className = "sitools-qz-icon-btn";
            gbQuickBtn.title = "留言板与贴贴";
            gbQuickBtn.innerHTML = ICON_GUESTBOOK;
            gbQuickBtn.addEventListener("click", () => this.openToSubView("guestbook"));

            const composeBtn = document.createElement("button");
            composeBtn.type = "button";
            composeBtn.className = "sitools-qz-icon-btn";
            composeBtn.title = "发表说说 / 投稿 (Alt+N)";
            composeBtn.innerHTML = ICON_COMPOSE;
            composeBtn.addEventListener("click", () => this.openPublishModal(this.activeTab === "public"));
            actions.append(tagQuickBtn, gbQuickBtn, composeBtn);
        }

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

        const isSpinning = this.viewMode === "list"
            ? (this.activeTab === "memory"
                ? this.loadingMemory
                : this.activeTab === "intimate"
                    ? this.loadingIntimateSpaces
                    : this.curStream.loading)
            : this.viewMode === "detail"
                ? this.loadingDetail
                : this.viewMode === "author"
                    ? this.loadingAuthor
                    : this.viewMode === "contribute"
                        ? this.loadingContribute
                        : this.viewMode === "follows"
                            ? this.loadingFollows
                            : this.viewMode === "guestbook"
                                ? (this.guestbookSubTab === "taptap" ? this.loadingTaptap : this.loadingGuestbook)
                                : this.viewMode === "intimate-space"
                                    ? (this.intimateSpaceTab === "albums" ? this.loadingIntimateAlbums : this.loadingIntimateFeeds)
                                    : this.viewMode === "intimate-album"
                                        ? this.loadingIntimateAlbum
                                        : (this.tagId || this.tagName ? (this.loadingTag || this.searchingTags) : this.loadingHotTags);

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = isSpinning
            ? "sitools-qz-icon-btn is-spinning"
            : "sitools-qz-icon-btn";
        refreshBtn.title = "刷新 (F5)";
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", () => {
            this.refreshCurrentView();
        });
        actions.append(refreshBtn);

        if (this.viewMode === "list") {
            const menuBtn = document.createElement("button");
            menuBtn.type = "button";
            menuBtn.className = "sitools-qz-icon-btn";
            menuBtn.title = "空间功能菜单";
            menuBtn.innerHTML = ICON_HAMBURGER;
            menuBtn.addEventListener("click", e => {
                e.stopPropagation();
                this.openManageMenu(menuBtn);
            });
            actions.append(menuBtn);
        }

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-qz-icon-btn";
        closeBtn.title = "关闭 (Esc)";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());

        actions.append(closeBtn);
        topbar.append(left, actions);
        this.shellEl.append(topbar);
        this.dockHandle?.mountControls({
            container: actions,
            before: closeBtn,
            dragHandle: topbar,
            sheetSurface: "topbar",
        });
        this.syncDockBadge();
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
                        void this.submitComment(input.value);
                    }
                }
            });
            sendBtn.addEventListener("click", () => {
                if (input.value.trim()) {
                    void this.submitComment(input.value);
                }
            });

            row.append(input, sendBtn);
            composer.append(row);
            this.shellEl.append(composer);
        }
        else if (this.viewMode === "author") {
            scroll.append(this.buildAuthorView());
            this.shellEl.append(scroll);
        }
        else if (this.viewMode === "contribute") {
            scroll.append(this.buildContributeView());
            this.shellEl.append(scroll);
        }
        else if (this.viewMode === "follows") {
            scroll.append(this.buildFollowsView());
            this.shellEl.append(scroll);
        }
        else if (this.viewMode === "guestbook") {
            scroll.append(this.buildGuestbookView());
            this.shellEl.append(scroll);

            if (this.guestbookSubTab === "messages" && !this.guestbookNoRightText) {
                const composer = document.createElement("div");
                composer.className = "sitools-qz-composer";
                const row = document.createElement("div");
                row.className = "sitools-qz-composer__row";

                const secretBtn = document.createElement("button");
                secretBtn.type = "button";
                secretBtn.className = this.guestbookSecret ? "sitools-qz-secret-btn is-active" : "sitools-qz-secret-btn";
                secretBtn.title = "开启后仅空间主人和自己可见";
                secretBtn.innerHTML = `${ICON_LOCK}<span>悄悄话</span>`;

                const input = document.createElement("input");
                input.type = "text";
                input.className = "sitools-qz-composer__input";
                input.placeholder = this.guestbookSecret
                    ? "写下仅双方可见的悄悄话留言..."
                    : "给留言板写点什么吧...";
                input.value = prevInputVal;
                input.disabled = this.sendingGuestbook;

                secretBtn.addEventListener("click", () => {
                    this.guestbookSecret = !this.guestbookSecret;
                    secretBtn.className = this.guestbookSecret ? "sitools-qz-secret-btn is-active" : "sitools-qz-secret-btn";
                    input.placeholder = this.guestbookSecret
                        ? "写下仅双方可见的悄悄话留言..."
                        : "给留言板写点什么吧...";
                });

                const sendBtn = document.createElement("button");
                sendBtn.type = "button";
                sendBtn.className = "sitools-qz-composer__send";
                sendBtn.textContent = this.sendingGuestbook ? "发送中" : "留言";
                sendBtn.disabled = this.sendingGuestbook || !input.value.trim();

                input.addEventListener("input", () => {
                    sendBtn.disabled = this.sendingGuestbook || !input.value.trim();
                });
                input.addEventListener("keydown", e => {
                    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                        e.preventDefault();
                        if (input.value.trim()) {
                            void this.submitGuestbookMessage(input.value);
                        }
                    }
                });
                sendBtn.addEventListener("click", () => {
                    if (input.value.trim()) {
                        void this.submitGuestbookMessage(input.value);
                    }
                });

                row.append(secretBtn, input, sendBtn);
                composer.append(row);
                this.shellEl.append(composer);
            }
        }
        else if (this.viewMode === "intimate-space") {
            scroll.append(this.buildIntimateSpaceView());
            this.shellEl.append(scroll);
        }
        else if (this.viewMode === "intimate-album") {
            scroll.append(this.buildIntimateAlbumView());
            this.shellEl.append(scroll);
        }
        else if (this.viewMode === "tag") {
            scroll.append(this.buildTagView(prevTagSearchVal));
            this.shellEl.append(scroll);
        }
        else if (this.activeTab === "memory") {
            scroll.append(this.buildMemoryTabView());
            this.shellEl.append(scroll);
        }
        else if (this.activeTab === "intimate") {
            scroll.append(this.buildIntimateTabView());
            this.shellEl.append(scroll);
        }
        else {
            const s = this.curStream;
            if (s.error && s.feeds.length === 0) {
                const errBox = document.createElement("div");
                errBox.className = "sitools-qz-error";
                const msg = document.createElement("div");
                msg.textContent = s.error;
                const retryBtn = document.createElement("button");
                retryBtn.type = "button";
                retryBtn.className = "sitools-qz-load-btn";
                retryBtn.textContent = "重新加载";
                retryBtn.addEventListener("click", () => void this.loadFeeds(true));
                errBox.append(msg, retryBtn);
                scroll.append(errBox);
            }
            else if (s.feeds.length === 0 && s.loading) {
                const loadingBox = document.createElement("div");
                loadingBox.className = "sitools-qz-footer-state";
                loadingBox.style.paddingTop = "80px";
                loadingBox.textContent = this.activeTab === "friend"
                    ? "正在拉取好友空间动态..."
                    : "正在拉取「空友爱看」推荐动态...";
                scroll.append(loadingBox);
            }
            else {
                const list = document.createElement("div");
                list.className = "sitools-qz-feed-list";

                // 手机 QQ 同款顶部投稿横幅
                if (this.activeTab === "public") {
                    const banner = document.createElement("button");
                    banner.type = "button";
                    banner.className = "sitools-qz-contrib-banner";
                    banner.innerHTML = `${ICON_CONTRIB_BANNER}<span class="sitools-qz-contrib-banner__text"></span><span class="sitools-qz-contrib-banner__arrow">${ICON_CHEVRON_RIGHT_SM}</span>`;
                    banner.querySelector(".sitools-qz-contrib-banner__text")!.textContent
                        = s.guideText || "快来投稿，收获更多互动";
                    banner.addEventListener("click", () => this.openContributeView());
                    list.append(banner);
                }

                for (const feed of s.feeds) {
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

        if (preservedModal) {
            this.shellEl.append(preservedModal);
            this.modalEl = preservedModal;
        }
        if (preservedLightbox) {
            this.shellEl.append(preservedLightbox);
            this.lightboxEl = preservedLightbox;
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
