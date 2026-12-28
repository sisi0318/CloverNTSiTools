import type {
    GenericLinkPreviewCardData,
    LinkPreviewBadgeTone,
    LinkPreviewIconName,
    LinkPreviewProviderId,
} from "../../shared";
import type {
    ExtractedLinkItem,
    LinkCardRenderHelpers,
    RendererLinkPreviewProvider,
} from "./types";

import { siToolsApi } from "../bridge-client";
import { appendSafeMarkdown } from "../ui/markdown-renderer";
import { extractExplicitUrls, isSafeHttpsMediaUrl, trimUrlCandidate } from "./url-utils";

export interface LinkPreviewCarousel {
    add: (card: HTMLElement) => void;
    remove: (card: HTMLElement) => number;
    dispose: () => void;
}

export interface CreateLinkPreviewCardOptions {
    /** 若已完成预检（例如推测性短写解析成功），直接渲染就绪态避免重复请求与闪烁 */
    initialData?: GenericLinkPreviewCardData;
    /** `silentOnFailure` 卡片在刷新或请求失败/404 时要求静默移除自身的回调 */
    onDismiss?: (card: HTMLElement) => void;
}

export const LINK_CARD_HEIGHT = 128;
const CARD_BOTTOM_GAP = 6;
const WHEEL_LOCK_MS = 420;
const INTERNAL_SCROLL_SELECTOR = ".sitools-link-card__description, [data-sitools-link-scroll]";

const ICON_PATHS: Record<LinkPreviewIconName, string> = {
    link: `<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`,
    repo: `<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>`,
    issue: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>`,
    pull: `<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v12"/><path d="M18 9a9 9 0 0 0-9-9"/>`,
    release: `<path d="M11 5H6a2 2 0 0 0-2 2v5l9 9 7-7-9-9Z"/><circle cx="8" cy="8" r=".5" fill="currentColor"/>`,
    commit: `<circle cx="12" cy="12" r="3"/><path d="M3 12h6m6 0h6"/>`,
    profile: `<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 8v6m3-3h-6"/>`,
    star: `<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>`,
    fork: `<circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v6"/><path d="M18 3v8a4 4 0 0 1-4 4H9"/><path d="m12 12-3 3 3 3"/>`,
    comments: `<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>`,
    play: `<polygon points="6 4 20 12 6 20 6 4"/>`,
    eye: `<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>`,
    like: `<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>`,
    video: `<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3v-4Z"/>`,
    image: `<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>`,
    article: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/>`,
    music: `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`,
    globe: `<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z"/>`,
    external: `<path d="M15 3h6v6"/><path d="m10 14 11-11"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>`,
    refresh: `<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/>`,
};

export const LINK_PREVIEW_CARD_STYLES = `
[data-sitools-link-cards].sitools-link-card-carousel {
    position: relative;
    box-sizing: border-box;
    display: flex;
    width: 360px;
    max-width: calc(100vw - 32px);
    flex: 0 0 auto;
    height: var(--sitools-link-card-height, 128px);
    max-height: var(--sitools-link-card-height, 128px);
    min-width: 0;
    margin: 0;
    overflow: hidden;
    align-items: stretch;
}

[data-sitools-link-cards].sitools-link-card-carousel[data-multiple="true"] {
    width: 379px;
    padding-right: 19px;
}

.sitools-link-card-carousel__viewport {
    height: 100%;
    width: min(360px, 100%);
    max-width: 100%;
    flex: 0 0 min(360px, 100%);
    min-width: 0;
    overflow: hidden;
}

.sitools-link-card-carousel__page:not([hidden]) {
    height: 100%;
    width: min(360px, 100%);
    max-width: 100%;
    flex: 0 0 min(360px, 100%);
    min-width: 0;
}

.sitools-link-card {
    --sitools-card-radius: var(--tg-bubble-radius, 12px);
    box-sizing: border-box;
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: 100%;
    max-height: var(--sitools-link-card-height, 128px);
    margin: 0;
    overflow: hidden;
    border: 1px solid var(--tg-bubble-other-border, var(--border_dark, rgba(128, 128, 128, 0.16))) !important;
    border-radius: var(--sitools-card-radius) !important;
    background: var(--tg-bubble-other-bg, var(--bg_top_light, var(--bubble_guest, #ffffff))) !important;
    box-shadow: var(--tg-bubble-shadow, 0 1px 3px rgba(0, 0, 0, 0.08));
    color: var(--tg-bubble-other-text, var(--text_primary, #222)) !important;
    font-size: 12px;
    line-height: 1.4;
    text-align: left;
    white-space: normal;
}

.sitools-link-card,
.sitools-link-card * {
    box-sizing: border-box;
}

.sitools-link-card[data-provider="github"],
.sitools-link-card[data-provider="github"] * {
    font-family: "Cascadia Mono", Consolas, "Liberation Mono", monospace !important;
}

[data-sitools-link-cards][data-owner="self"] .sitools-link-card {
    border-color: var(--tg-bubble-self-border, var(--border_dark, rgba(128, 128, 128, 0.16))) !important;
    background: var(--tg-bubble-self-bg, var(--bg_top_light, var(--bubble_guest, #ffffff))) !important;
    color: var(--tg-bubble-self-text, var(--text_primary, #222)) !important;
}

[data-sitools-link-cards][data-owner="self"] .sitools-link-card__footer {
    border-top-color: var(--tg-bubble-self-border, var(--border_dark, rgba(128, 128, 128, 0.14)));
    color: var(--tg-bubble-self-meta, var(--text_secondary, #777)) !important;
}

[data-sitools-link-cards][data-owner="self"] .sitools-link-card__source,
[data-sitools-link-cards][data-owner="self"] .sitools-link-card__refresh {
    color: var(--tg-bubble-self-meta, var(--text_secondary, #777)) !important;
}

.sitools-link-card__body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
    min-height: 0;
    padding: 9px 14px 6px;
    overflow: hidden;
}

.sitools-link-card__body--media {
    flex-direction: row;
    align-items: stretch;
    gap: 10px;
    padding: 11px 14px 9px;
}

.sitools-link-card__main {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
}

.sitools-link-card__thumb-wrap {
    position: relative;
    flex: 0 0 110px;
    width: 110px;
    height: 74px;
    align-self: center;
    margin-right: 18px;
    overflow: hidden;
    border: 1px solid var(--border_dark, rgba(128, 128, 128, 0.14));
    border-radius: 7px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.1));
}

.sitools-link-card__thumb-wrap--square {
    flex: 0 0 74px;
    width: 74px;
    height: 74px;
}

.sitools-link-card__thumb {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.sitools-link-card__thumb-badge {
    position: absolute;
    right: 4px;
    bottom: 4px;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    max-width: calc(100% - 8px);
    padding: 1.5px 5px;
    border-radius: 4px;
    background: rgba(15, 23, 42, 0.72);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
    color: #ffffff !important;
    font-size: 10px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    line-height: 13px;
    letter-spacing: 0.01em;
    pointer-events: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-link-card__thumb-badge-play {
    display: block;
    width: 7px;
    height: 8px;
    flex: 0 0 auto;
    opacity: 0.92;
}

.sitools-link-card__identity {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 9px;
    min-width: 0;
}

.sitools-link-card__avatar,
.sitools-link-card__avatar-fallback {
    display: inline-flex;
    flex: 0 0 21px;
    align-items: center;
    justify-content: center;
    width: 21px;
    height: 21px;
    overflow: hidden;
    border-radius: 6px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.1));
    color: var(--text_secondary, #777) !important;
    object-fit: cover;
    font-size: 10px;
}

.sitools-link-card__avatar--circle {
    border-radius: 50%;
}

.sitools-link-card__avatar--profile {
    flex-basis: 42px;
    width: 42px;
    height: 42px;
    border-radius: 10px;
}

.sitools-link-card__identity-text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding-right: 27px;
}

.sitools-link-card__body--media .sitools-link-card__identity-text {
    padding-right: 0;
    gap: 4px;
}

.sitools-link-card__title {
    display: block;
    min-width: 0;
    overflow: hidden;
    color: inherit !important;
    font-size: 13px;
    font-weight: 700;
    line-height: 18px;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-link-card__title:hover {
    color: var(--text_link, var(--brand_standard, #0969da)) !important;
}

.sitools-link-card__title.sitools-link-card__title--multiline {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 18px;
    max-height: 54px;
}

.sitools-link-card__repo-owner {
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 12px;
    font-weight: 400;
}

.sitools-link-card__subtitle {
    overflow: hidden;
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 11px;
    font-weight: 400;
    line-height: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

[data-sitools-link-cards][data-owner="self"] .sitools-link-card__repo-owner,
[data-sitools-link-cards][data-owner="self"] .sitools-link-card__subtitle {
    color: var(--tg-bubble-self-meta, var(--text_secondary, #777)) !important;
}

.sitools-link-card__repo-name {
    color: inherit !important;
    font-weight: 700;
}

.sitools-link-card__heading,
.sitools-link-card__profile-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
}

.sitools-link-card__source {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 11px;
    line-height: 15px;
}

.sitools-link-card__source-icon,
.sitools-link-card__metric-icon {
    display: block;
    flex: 0 0 14px;
    width: 14px;
    height: 14px;
}

.sitools-link-card__source-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-link-card__badge {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    max-width: 52%;
    min-height: 19px;
    padding: 1px 7px;
    overflow: hidden;
    border-radius: 5px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.1));
    color: var(--text_secondary, #777) !important;
    font-size: 10px;
    line-height: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-link-card__badge--open {
    background: color-mix(in srgb, var(--tg-success, #4fae4e) 14%, transparent);
    color: var(--tg-success, #287d35) !important;
}

.sitools-link-card__badge--merged,
.sitools-link-card__badge--accent {
    background: color-mix(in srgb, var(--brand_standard, #8250df) 14%, transparent);
    color: var(--brand_standard, #8250df) !important;
}

.sitools-link-card__badge--closed {
    background: color-mix(in srgb, var(--tg-danger, #e55353) 13%, transparent);
    color: var(--tg-danger, #cf222e) !important;
}

.sitools-link-card__badge--warn {
    background: color-mix(in srgb, #e69d2a 16%, transparent);
    color: #b77409 !important;
}

.sitools-link-card__title--repo {
    display: block;
    font-size: 13.5px;
    line-height: 19px;
}

.sitools-link-card__description {
    flex: 0 1 auto;
    max-height: 34px;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior-y: contain;
    padding-right: 4px;
    color: var(--tg-bubble-other-meta, var(--text_primary_light, var(--text_secondary, #666))) !important;
    font-size: 11.5px;
    line-height: 17px;
    overflow-wrap: anywhere;
}

.sitools-link-card[data-kind="repo"] .sitools-link-card__description {
    max-height: 51px;
}

.sitools-link-card__description::-webkit-scrollbar {
    width: 4px;
    height: 4px;
}

.sitools-link-card__description::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
}

.sitools-link-card__description::-webkit-scrollbar-track {
    background: transparent;
}

.sitools-link-card__description::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: transparent;
}

.sitools-link-card__description:hover::-webkit-scrollbar-thumb {
    background: rgba(128, 128, 128, 0.36);
}

[data-sitools-link-cards][data-owner="self"] .sitools-link-card__description {
    color: var(--tg-bubble-self-meta, var(--text_primary_light, var(--text_secondary, #666))) !important;
}

.sitools-link-card__description > :first-child { margin-top: 0; }
.sitools-link-card__description > :last-child { margin-bottom: 0; }
.sitools-link-card__description p { margin: 0; }
.sitools-link-card__description p + p { margin-top: 3px; }
.sitools-link-card__description h1,
.sitools-link-card__description h2,
.sitools-link-card__description h3,
.sitools-link-card__description h4,
.sitools-link-card__description h5,
.sitools-link-card__description h6 {
    margin: 3px 0 2px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.4;
}
.sitools-link-card__description ul,
.sitools-link-card__description ol { margin: 2px 0; padding-left: 1.4em; }
.sitools-link-card__description li { margin: 0; }
.sitools-link-card__description blockquote {
    margin: 3px 0;
    padding-left: 7px;
    border-left: 2px solid var(--brand_standard, #3390ec);
    color: var(--text_secondary, #777) !important;
}
.sitools-link-card__description pre {
    margin: 3px 0;
    padding: 4px 6px;
    overflow: auto;
    border-radius: 5px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.08));
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
.sitools-link-card__description code {
    padding: 0 3px;
    border-radius: 3px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.12));
    font-size: 0.94em;
}
.sitools-link-card__description pre code { padding: 0; background: transparent; }
.sitools-link-card__description table { display: block; max-width: 100%; overflow: auto; border-collapse: collapse; }
.sitools-link-card__description th,
.sitools-link-card__description td {
    padding: 2px 5px;
    border: 1px solid var(--border_dark, rgba(128, 128, 128, 0.18));
    text-align: left;
}
.sitools-link-card__description a {
    color: var(--text_link, var(--brand_standard, #0969da)) !important;
    text-decoration: none;
}
.sitools-link-card__description a:hover { text-decoration: underline; }

.sitools-link-card__footer {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    min-height: 26px;
    margin: 0 13px;
    padding: 5px 0 6px;
    border-top: 1px solid var(--tg-bubble-other-border, var(--border_dark, rgba(128, 128, 128, 0.14)));
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 10px;
    line-height: 14px;
}

.sitools-link-card__accent-bar {
    display: flex;
    flex: 0 0 4px;
    width: 100%;
    min-height: 4px;
    overflow: hidden;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.12));
}

.sitools-link-card__accent-segment {
    display: block;
    flex: 0 0 auto;
    height: 100%;
    min-width: 1px;
}

.sitools-link-card__footer-details,
.sitools-link-card__metrics {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 9px;
    min-width: 0;
    overflow: hidden;
}

.sitools-link-card__footer-details { flex: 1 1 auto; gap: 6px; }
.sitools-link-card__footer-sep {
    flex: 0 0 auto;
    opacity: 0.55;
    user-select: none;
}
.sitools-link-card__metrics { flex: 0 0 auto; gap: 8px; }
.sitools-link-card__language,
.sitools-link-card__byline,
.sitools-link-card__date,
.sitools-link-card__footer-labels {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.sitools-link-card__byline { max-width: 120px; }
.sitools-link-card__date { flex: 0 0 auto; }
.sitools-link-card__metric {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
}
.sitools-link-card__metric-icon { width: 13px; height: 13px; flex-basis: 13px; }
.sitools-link-card__metric--add .sitools-link-card__metric-icon,
.sitools-link-card__metric--delete .sitools-link-card__metric-icon { display: none; }
.sitools-link-card__metric--add { color: var(--tg-success, #4fae4e) !important; }
.sitools-link-card__metric--delete { color: var(--tg-danger, #e55353) !important; }
.sitools-link-card__metric--accent { color: var(--brand_standard, #3390ec) !important; }
.sitools-link-card__footer-labels { max-width: 72px; }

.sitools-link-card__refresh {
    position: absolute;
    z-index: 2;
    top: 8px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 23px;
    height: 23px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-link-card__refresh:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(128, 128, 128, 0.12));
    color: inherit !important;
}

.sitools-link-card__refresh:disabled { cursor: default; opacity: 0.55; }
.sitools-link-card[data-state="loading"] .sitools-link-card__refresh {
    animation: sitools-link-card-spin 1s linear infinite;
}
.sitools-link-card__refresh:focus-visible,
.sitools-link-card-carousel__dot:focus-visible {
    outline: 2px solid var(--brand_standard, #3390ec);
    outline-offset: 1px;
}

.sitools-link-card__message {
    padding: 14px 38px 14px 14px;
    color: var(--text_secondary, #777) !important;
    font-size: 11px;
    line-height: 1.5;
}

.sitools-link-card-carousel__pagination {
    position: absolute;
    z-index: 2;
    top: 0;
    right: 0;
    bottom: 0;
    display: flex;
    width: 16px;
    max-height: 100%;
    flex-direction: column;
    align-items: center;
    justify-content: safe center;
    gap: 1px;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: none;
}

.sitools-link-card-carousel__pagination[hidden] { display: none !important; }
.sitools-link-card-carousel__dot {
    display: inline-flex;
    flex: 0 0 14px;
    align-items: center;
    justify-content: center;
    width: 14px !important;
    height: 14px !important;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent !important;
    opacity: 1 !important;
    cursor: pointer;
}
.sitools-link-card-carousel__dot::before {
    display: block;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--text_secondary, #888);
    content: "";
    transition: width 0.14s ease, height 0.14s ease, background-color 0.14s ease;
}
.sitools-link-card-carousel__dot[data-active="true"]::before {
    width: 6px;
    height: 6px;
    background: var(--brand_standard, #3390ec);
}

@keyframes sitools-link-card-spin { to { transform: rotate(360deg); } }

[data-sitools-hide-native-preview="1"] .link-info,
[data-sitools-hide-native-preview="1"] .link-info__area,
[data-sitools-hide-native-preview="1"] .link-info__placeholder,
[data-sitools-hide-native-preview="1"] .link-info__content,
[data-sitools-hide-native-preview="1"] .link-info__loading {
    display: none !important;
    height: 0 !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
}
`;

export function createEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    element.className = className;
    if (text) {
        element.textContent = text;
    }
    return element;
}

export function appendIcon(
    parent: HTMLElement,
    name: LinkPreviewIconName,
    className: string,
): void {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", className);
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "14");
    icon.setAttribute("height", "14");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "1.75");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = ICON_PATHS[name] ?? ICON_PATHS.link;
    parent.append(icon);
}

export function compactCount(value: number): string {
    if (value >= 1e6) {
        return `${(value / 1e6).toFixed(1).replace(/\.0$/, "")}m`;
    }
    if (value >= 1e3) {
        return `${(value / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return String(value);
}

export function relativeTime(value: string): string {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) {
        return "";
    }
    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1_000));
    if (seconds < 60) {
        return "刚刚";
    }
    if (seconds < 3_600) {
        return `${Math.floor(seconds / 60)} 分钟前`;
    }
    if (seconds < 86_400) {
        return `${Math.floor(seconds / 3_600)} 小时前`;
    }
    if (seconds < 2_592_000) {
        return `${Math.floor(seconds / 86_400)} 天前`;
    }
    const date = new Date(timestamp);
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

export function makeBadge(
    label: string,
    tone: LinkPreviewBadgeTone = "neutral",
): HTMLSpanElement {
    return createEl("span", `sitools-link-card__badge sitools-link-card__badge--${tone}`, label);
}

export function makeSourceLine(label: string, icon: LinkPreviewIconName): HTMLDivElement {
    const line = createEl("div", "sitools-link-card__source");
    appendIcon(line, icon, "sitools-link-card__source-icon");
    const source = createEl("span", "sitools-link-card__source-text", label);
    source.title = label;
    line.append(source);
    return line;
}

function isSafeHttpLink(url: string): boolean {
    try {
        const parsed = new URL(url);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    }
    catch {
        return false;
    }
}

export function addLinkedTitle(
    parent: HTMLElement,
    titleText: string,
    url: string,
    ariaLabel?: string,
): HTMLAnchorElement {
    const title = createEl("a", "sitools-link-card__title", titleText);
    if (isSafeHttpLink(url)) {
        title.href = url;
        title.target = "_blank";
        title.rel = "noopener noreferrer";
    }
    title.title = titleText;
    title.setAttribute("aria-label", ariaLabel ?? `打开 ${titleText}`);
    parent.append(title);
    return title;
}

export function addDescription(
    parent: HTMLElement,
    text: string,
    format: "plain" | "markdown" = "plain",
): void {
    const trimmed = text.trim();
    if (!trimmed) {
        return;
    }
    const description = createEl("div", "sitools-link-card__description");
    description.setAttribute("data-sitools-link-scroll", "true");
    if (format === "markdown") {
        appendSafeMarkdown(description, trimmed);
        if (!description.childNodes.length) {
            description.textContent = trimmed;
        }
    }
    else {
        description.textContent = trimmed;
    }
    parent.append(description);
}

const MAIN_IMAGE_PROXY_HOST_SUFFIXES = [
    "hdslb.com",
    "qpic.cn",
    "baidu.com",
    "bdstatic.com",
    "coolapk.com",
    "xhscdn.com",
    "xiaohongshu.com",
    "doubanio.com",
    "bgm.tv",
    "steamstatic.com",
] as const;

function shouldPreferMainImageFetch(rawUrl: string): boolean {
    try {
        const host = new URL(rawUrl).hostname.toLowerCase();
        return MAIN_IMAGE_PROXY_HOST_SUFFIXES.some(
            suffix => host === suffix || host.endsWith(`.${suffix}`),
        );
    }
    catch {
        return false;
    }
}

const MAX_CARD_IMAGE_BLOBS = 48;
const cardImageBlobCache = new Map<string, string>();
const pendingLazyImageLoads = new Map<Element, () => void>();
let sharedLazyImageObserver: IntersectionObserver | null = null;

function dataUrlToBlobUrl(dataUrl: string): string | null {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx < 0) {
        return null;
    }
    const header = dataUrl.slice(0, commaIdx);
    const base64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = /^data:([^;,]+)/i.exec(header);
    const mime = mimeMatch?.[1] || "image/png";
    try {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
        }
        return URL.createObjectURL(new Blob([bytes], { type: mime }));
    }
    catch {
        return null;
    }
}

function getOrCreateCardBlobUrl(cacheKey: string, dataUrl: string): string {
    const existing = cardImageBlobCache.get(cacheKey);
    if (existing) {
        cardImageBlobCache.delete(cacheKey);
        cardImageBlobCache.set(cacheKey, existing);
        return existing;
    }
    const blobUrl = dataUrlToBlobUrl(dataUrl);
    if (!blobUrl) {
        return dataUrl;
    }
    cardImageBlobCache.set(cacheKey, blobUrl);
    if (cardImageBlobCache.size > MAX_CARD_IMAGE_BLOBS) {
        const activeSrcs = new Set<string>();
        for (const el of document.querySelectorAll<HTMLImageElement>(
            ".sitools-link-card img[src^=\"blob:\"]",
        )) {
            if (el.isConnected && el.src) {
                activeSrcs.add(el.src);
            }
        }
        for (const [key, url] of [...cardImageBlobCache.entries()]) {
            if (cardImageBlobCache.size <= MAX_CARD_IMAGE_BLOBS) {
                break;
            }
            if (key === cacheKey || activeSrcs.has(url)) {
                continue;
            }
            cardImageBlobCache.delete(key);
            URL.revokeObjectURL(url);
        }
    }
    return blobUrl;
}

function observeLazyCardImage(img: HTMLImageElement, load: () => void): void {
    if (typeof IntersectionObserver === "undefined") {
        load();
        return;
    }
    if (!sharedLazyImageObserver) {
        sharedLazyImageObserver = new IntersectionObserver(
            entries => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) {
                        continue;
                    }
                    const fn = pendingLazyImageLoads.get(entry.target);
                    pendingLazyImageLoads.delete(entry.target);
                    sharedLazyImageObserver?.unobserve(entry.target);
                    fn?.();
                }
                // 顺便清理已脱离文档的等待项，避免强引用游离 <img>
                if (pendingLazyImageLoads.size > 32) {
                    for (const el of [...pendingLazyImageLoads.keys()]) {
                        if (!el.isConnected) {
                            pendingLazyImageLoads.delete(el);
                            sharedLazyImageObserver?.unobserve(el);
                        }
                    }
                }
            },
            { rootMargin: "160px 0px", threshold: 0.01 },
        );
    }
    pendingLazyImageLoads.set(img, load);
    sharedLazyImageObserver.observe(img);
}

export function clearCardImageBlobCache(): void {
    sharedLazyImageObserver?.disconnect();
    sharedLazyImageObserver = null;
    pendingLazyImageLoads.clear();
    for (const url of cardImageBlobCache.values()) {
        URL.revokeObjectURL(url);
    }
    cardImageBlobCache.clear();
}

function stripImagesIn(root: ParentNode): void {
    for (const img of root.querySelectorAll("img")) {
        pendingLazyImageLoads.delete(img);
        sharedLazyImageObserver?.unobserve(img);
        img.removeAttribute("src");
    }
}

function attachCardImageLoader(
    img: HTMLImageElement,
    url: string,
    providerId: LinkPreviewProviderId | undefined,
    onFinalError: () => void,
): void {
    img.referrerPolicy = "no-referrer";
    let triedMainFallback = false;

    const loadViaMain = (): void => {
        if (triedMainFallback || !img.isConnected) {
            if (!triedMainFallback) {
                triedMainFallback = true;
            }
            return;
        }
        triedMainFallback = true;
        const cachedBlob = cardImageBlobCache.get(url);
        if (cachedBlob) {
            cardImageBlobCache.delete(url);
            cardImageBlobCache.set(url, cachedBlob);
            img.src = cachedBlob;
            return;
        }
        void siToolsApi.fetchLinkPreviewImage({ url, providerId })
            .then(res => {
                if (!img.isConnected) {
                    return;
                }
                if (res.ok && res.dataUrl) {
                    img.src = getOrCreateCardBlobUrl(url, res.dataUrl);
                    return;
                }
                onFinalError();
            })
            .catch(() => {
                if (img.isConnected) {
                    onFinalError();
                }
            });
    };

    img.addEventListener("error", () => {
        if (!triedMainFallback) {
            loadViaMain();
        }
        else {
            onFinalError();
        }
    });

    if (shouldPreferMainImageFetch(url)) {
        observeLazyCardImage(img, loadViaMain);
    }
    else {
        img.src = url;
    }
}

export function appendSafeAvatar(
    parent: HTMLElement,
    url: string | undefined,
    fallbackText: string,
    shape: "square" | "circle" | "profile" = "square",
    isSafeUrl: (candidate: string) => boolean = candidate => isSafeHttpsMediaUrl(candidate),
    providerId?: LinkPreviewProviderId,
): void {
    const shapeClass = shape === "profile"
        ? " sitools-link-card__avatar--profile"
        : shape === "circle"
            ? " sitools-link-card__avatar--circle"
            : "";

    const createFallback = (): HTMLSpanElement => {
        const fallback = createEl(
            "span",
            `sitools-link-card__avatar-fallback${shapeClass}`,
            fallbackText.slice(0, 1).toUpperCase(),
        );
        fallback.setAttribute("aria-hidden", "true");
        return fallback;
    };

    if (!url || !isSafeUrl(url)) {
        parent.append(createFallback());
        return;
    }

    const avatar = createEl("img", `sitools-link-card__avatar${shapeClass}`);
    avatar.alt = "";
    avatar.loading = "lazy";
    parent.append(avatar);
    attachCardImageLoader(avatar, url, providerId, () => {
        if (avatar.isConnected) {
            avatar.replaceWith(createFallback());
        }
    });
}

export const CARD_RENDER_HELPERS: LinkCardRenderHelpers = {
    createEl,
    appendIcon,
    compactCount,
    relativeTime,
    makeBadge,
    makeSourceLine,
    addLinkedTitle,
    addDescription,
    appendSafeAvatar,
};

/**
 * 通用跨平台卡片内容渲染器：
 * 任何只返回 `GenericLinkPreviewCardData` 而未自定义 `renderContent` 的新平台，
 * 均可自动渲染出风格统一的卡片（支持封面图、头像、徽章、滚动简介、指标与底部占比条）。
 */
function resolveMediaBadgeLayout(
    badge: GenericLinkPreviewCardData["badge"],
    hasThumb: boolean,
): {
    headerBadge: GenericLinkPreviewCardData["badge"] | null;
    thumbOverlay: { text: string; isVideo: boolean } | null;
} {
    if (!badge?.label) {
        return { headerBadge: null, thumbOverlay: null };
    }
    if (!hasThumb) {
        return { headerBadge: badge, thumbOverlay: null };
    }
    const label = badge.label.trim();
    if (/^\d+:\d{2}(?::\d{2})?$/.test(label)) {
        return {
            headerBadge: null,
            thumbOverlay: { text: label, isVideo: true },
        };
    }
    const videoMatch = label.match(/^(?:视频|短视频)\s*·\s*(\d+:\d{2}(?::\d{2})?)$/);
    if (videoMatch?.[1]) {
        return {
            headerBadge: null,
            thumbOverlay: { text: videoMatch[1], isVideo: true },
        };
    }
    const multiPartMatch = label.match(/^(P\d+\/\d+)\s*·\s*(\d+:\d{2}(?::\d{2})?)$/);
    if (multiPartMatch?.[1] && multiPartMatch[2]) {
        return {
            headerBadge: { label: multiPartMatch[1], tone: badge.tone },
            thumbOverlay: { text: multiPartMatch[2], isVideo: true },
        };
    }
    const photoMatch = label.match(/^图文\s*·\s*(\d+P)$/);
    if (photoMatch?.[1]) {
        return {
            headerBadge: null,
            thumbOverlay: { text: photoMatch[1], isVideo: false },
        };
    }
    return { headerBadge: badge, thumbOverlay: null };
}

function normalizePlatformSourceLabel(data: GenericLinkPreviewCardData): string {
    const raw = (data.sourceText || data.providerLabel || "").trim();
    const byline = (data.byline || "").trim();
    if (!raw) {
        return data.providerLabel;
    }
    // 统一规范：左上角展示平台（含分区/话题），作者统一展示在左下角，兼容旧缓存数据
    if (byline && raw === byline) {
        return data.providerLabel;
    }
    if (byline && raw.endsWith(` · ${byline}`)) {
        return raw.slice(0, -(` · ${byline}`.length)).trim() || data.providerLabel;
    }
    if (data.providerId === "twitter" && raw.startsWith("X · @")) {
        return "X / Twitter";
    }
    return raw;
}

export function renderGenericLinkCardContent(
    card: HTMLElement,
    data: GenericLinkPreviewCardData,
    helpers: LinkCardRenderHelpers,
    isAllowedMediaUrl?: (url: string) => boolean,
): void {
    const allowMedia = isAllowedMediaUrl ?? (url => isSafeHttpsMediaUrl(url));
    const hasThumb = Boolean(data.thumbnailUrl && allowMedia(data.thumbnailUrl));
    const sourceLabel = normalizePlatformSourceLabel(data);
    const { headerBadge: rawHeaderBadge, thumbOverlay } = resolveMediaBadgeLayout(data.badge, hasThumb);
    const headerBadge = rawHeaderBadge
        && !(rawHeaderBadge.label === "公众号" && sourceLabel === "微信公众号")
        ? rawHeaderBadge
        : null;
    const body = helpers.createEl(
        "div",
        hasThumb ? "sitools-link-card__body sitools-link-card__body--media" : "sitools-link-card__body",
    );
    const main = hasThumb ? helpers.createEl("div", "sitools-link-card__main") : body;

    const identity = helpers.createEl("div", "sitools-link-card__identity");
    if (!hasThumb && data.avatarUrl) {
        helpers.appendSafeAvatar(
            identity,
            data.avatarUrl,
            data.title || data.providerLabel,
            data.avatarShape ?? "square",
            allowMedia,
            data.providerId,
        );
    }

    const identityText = helpers.createEl("div", "sitools-link-card__identity-text");
    let headingEl: HTMLDivElement | null = null;
    if (sourceLabel || headerBadge) {
        headingEl = helpers.createEl("div", "sitools-link-card__heading");
        if (sourceLabel) {
            headingEl.append(helpers.makeSourceLine(sourceLabel, data.sourceIcon ?? "link"));
        }
        if (headerBadge) {
            headingEl.append(helpers.makeBadge(headerBadge.label, headerBadge.tone ?? "neutral"));
        }
        identityText.append(headingEl);
    }

    const titleEl = helpers.addLinkedTitle(
        identityText,
        data.title,
        data.url,
        `在 ${data.providerLabel} 打开 ${data.title}`,
    );
    if (!data.description) {
        titleEl.classList.add("sitools-link-card__title--multiline");
    }
    if (data.subtitle && data.subtitle !== sourceLabel) {
        identityText.append(helpers.createEl("span", "sitools-link-card__subtitle", data.subtitle));
    }

    identity.append(identityText);
    main.append(identity);

    if (data.description) {
        helpers.addDescription(main, data.description, data.descriptionFormat ?? "plain");
    }

    if (hasThumb && data.thumbnailUrl) {
        const isSquareThumb = data.kind === "music";
        const thumbWrap = helpers.createEl(
            "div",
            isSquareThumb
                ? "sitools-link-card__thumb-wrap sitools-link-card__thumb-wrap--square"
                : "sitools-link-card__thumb-wrap",
        );
        const img = helpers.createEl("img", "sitools-link-card__thumb");
        img.alt = "";
        img.loading = "lazy";
        thumbWrap.append(img);
        if (thumbOverlay) {
            const overlay = helpers.createEl("span", "sitools-link-card__thumb-badge");
            if (thumbOverlay.isVideo) {
                const playSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
                playSvg.setAttribute("class", "sitools-link-card__thumb-badge-play");
                playSvg.setAttribute("viewBox", "0 0 8 9");
                playSvg.setAttribute("fill", "currentColor");
                playSvg.setAttribute("aria-hidden", "true");
                playSvg.innerHTML = `<path d="M1.2 0.8a.6.6 0 0 1 .9-.5l5.4 3.7a.6.6 0 0 1 0 1L2.1 8.7a.6.6 0 0 1-.9-.5V0.8Z"/>`;
                overlay.append(playSvg);
            }
            overlay.append(document.createTextNode(thumbOverlay.text));
            thumbWrap.append(overlay);
        }
        body.append(main, thumbWrap);
        attachCardImageLoader(img, data.thumbnailUrl, data.providerId, () => {
            thumbWrap.remove();
            body.classList.remove("sitools-link-card__body--media");
            if (!headerBadge && data.badge && headingEl) {
                headingEl.append(helpers.makeBadge(data.badge.label, data.badge.tone ?? "neutral"));
            }
        });
    }

    card.append(body);

    const hasFooter = Boolean(
        data.byline
        || data.timestamp
        || (data.footerTags && data.footerTags.length > 0)
        || (data.metrics && data.metrics.length > 0),
    );
    if (hasFooter) {
        const footer = helpers.createEl("div", "sitools-link-card__footer");
        const details = helpers.createEl("div", "sitools-link-card__footer-details");
        const appendDetail = (node: HTMLElement): void => {
            if (details.childElementCount > 0) {
                const sep = helpers.createEl("span", "sitools-link-card__footer-sep", "·");
                sep.setAttribute("aria-hidden", "true");
                details.append(sep);
            }
            details.append(node);
        };
        if (data.byline) {
            const byline = helpers.createEl("span", "sitools-link-card__byline", data.byline);
            byline.title = data.byline;
            appendDetail(byline);
        }
        if (data.footerTags && data.footerTags.length > 0) {
            const labelsEl = helpers.createEl(
                "span",
                "sitools-link-card__footer-labels",
                data.footerTags[0],
            );
            labelsEl.title = data.footerTags.join(", ");
            appendDetail(labelsEl);
        }
        if (data.timestamp) {
            const timeText = helpers.relativeTime(data.timestamp);
            if (timeText) {
                const time = helpers.createEl("time", "sitools-link-card__date", timeText);
                time.dateTime = data.timestamp;
                time.title = new Date(data.timestamp).toLocaleString();
                appendDetail(time);
            }
        }

        const metrics = helpers.createEl("div", "sitools-link-card__metrics");
        for (const item of data.metrics ?? []) {
            if (!item.value) {
                continue;
            }
            const toneClass = item.tone && item.tone !== "default"
                ? ` sitools-link-card__metric--${item.tone}`
                : "";
            const metricEl = helpers.createEl("span", `sitools-link-card__metric${toneClass}`);
            if (item.icon) {
                helpers.appendIcon(metricEl, item.icon, "sitools-link-card__metric-icon");
            }
            metricEl.append(helpers.createEl("span", "sitools-link-card__metric-value", item.value));
            metricEl.title = `${item.label} ${item.value}`;
            metrics.append(metricEl);
        }

        footer.append(details, metrics);
        card.append(footer);
    }

    if (data.accentBar && data.accentBar.length > 0) {
        const bar = helpers.createEl("div", "sitools-link-card__accent-bar");
        bar.setAttribute("role", "group");
        bar.setAttribute("aria-label", data.accentBar.map(s => s.label).join(", "));
        for (const seg of data.accentBar) {
            const segmentEl = helpers.createEl("span", "sitools-link-card__accent-segment");
            segmentEl.style.width = `${seg.ratio}%`;
            segmentEl.style.backgroundColor = seg.color;
            segmentEl.title = seg.tooltip ?? seg.label;
            segmentEl.setAttribute("aria-label", seg.label);
            bar.append(segmentEl);
        }
        card.append(bar);
    }
}

/**
 * 创建单张跨平台链接预览卡片（封装加载态、刷新按钮、错误态与统一 `previewLink` RPC 调用）
 */
export function createLinkPreviewCard(
    item: ExtractedLinkItem,
    provider: RendererLinkPreviewProvider,
    isLive: () => boolean,
    options?: CreateLinkPreviewCardOptions,
): HTMLElement {
    const card = createEl("article", "sitools-link-card");
    card.dataset.provider = provider.id;

    const refreshButton = document.createElement("button");
    refreshButton.type = "button";
    refreshButton.className = "sitools-link-card__refresh";
    refreshButton.setAttribute("aria-label", `重新获取 ${provider.name} 预览`);
    refreshButton.title = "重新获取预览";
    appendIcon(refreshButton, "refresh", "sitools-link-card__icon");

    let requestGeneration = 0;

    const showMessage = (message: string, state: string): void => {
        stripImagesIn(card);
        card.dataset.state = state;
        card.replaceChildren(
            refreshButton,
            createEl("div", "sitools-link-card__message", message),
        );
    };

    const renderReady = (data: GenericLinkPreviewCardData): void => {
        stripImagesIn(card);
        card.dataset.state = "ready";
        card.dataset.kind = data.kind;
        card.replaceChildren(refreshButton);
        if (provider.renderContent) {
            provider.renderContent(card, data, CARD_RENDER_HELPERS);
        }
        else {
            renderGenericLinkCardContent(
                card,
                data,
                CARD_RENDER_HELPERS,
                provider.isAllowedMediaUrl,
            );
        }
    };

    const handleFailure = (message: string, state: string, preservePreview: boolean): void => {
        if (item.silentOnFailure) {
            if (preservePreview && state !== "not-found") {
                card.dataset.state = "ready";
                return;
            }
            if (options?.onDismiss) {
                options.onDismiss(card);
            }
            else {
                card.remove();
            }
            return;
        }
        showMessage(message, state);
    };

    const loadPreview = async (forceRefresh: boolean): Promise<void> => {
        const generation = ++requestGeneration;
        const preservePreview = forceRefresh && card.dataset.state === "ready";
        card.dataset.state = "loading";
        if (!preservePreview) {
            showMessage(provider.loadingText ?? `正在读取 ${provider.name} 预览…`, "loading");
        }
        refreshButton.disabled = true;
        refreshButton.setAttribute("aria-label", `正在获取 ${provider.name} 预览`);
        refreshButton.title = "正在获取预览";

        try {
            const result = await siToolsApi.previewLink({
                providerId: item.providerId,
                target: item.target,
                url: item.url,
                forceRefresh,
            });
            if (!isLive() || generation !== requestGeneration) {
                return;
            }
            if (result.status === "ok") {
                renderReady(result.data);
            }
            else if (result.status === "skipped") {
                if (options?.onDismiss) {
                    options.onDismiss(card);
                }
                else {
                    card.remove();
                }
            }
            else if (result.status === "rate-limited") {
                handleFailure(
                    result.message
                        ?? provider.rateLimitedText
                        ?? `${provider.name} 当前限流，普通链接仍可直接打开`,
                    "rate-limited",
                    preservePreview,
                );
            }
            else if (result.status === "not-found") {
                handleFailure(
                    result.message
                        ?? provider.notFoundText
                        ?? `${provider.name} 返回 404，内容可能已删除或无权访问`,
                    "not-found",
                    preservePreview,
                );
            }
            else {
                handleFailure(
                    result.status === "error" && result.message
                        ? result.message
                        : provider.errorText ?? "暂时无法生成预览",
                    "error",
                    preservePreview,
                );
            }
        }
        catch {
            if (!isLive() || generation !== requestGeneration) {
                return;
            }
            handleFailure(provider.errorText ?? "暂时无法生成预览", "error", preservePreview);
        }
        finally {
            if (isLive() && generation === requestGeneration && card.isConnected) {
                refreshButton.disabled = false;
                refreshButton.setAttribute("aria-label", `重新获取 ${provider.name} 预览`);
                refreshButton.title = "重新获取预览";
            }
        }
    };

    refreshButton.addEventListener("click", () => {
        void loadPreview(true);
    });
    if (options?.initialData) {
        renderReady(options.initialData);
    }
    else {
        void loadPreview(false);
    }
    return card;
}

export function appendCardsToMessage(
    contentEl: HTMLElement,
    container: HTMLElement,
    options: { alignRight: boolean; pageHeight: number },
): () => void {
    const computed = contentEl.ownerDocument.defaultView?.getComputedStyle(contentEl);
    const previousPosition = contentEl.style.position;
    const previousPaddingBottom = contentEl.style.paddingBottom;
    const previousContainerPosition = container.style.position;
    const previousContainerBottom = container.style.bottom;
    const previousContainerLeft = container.style.left;
    const previousContainerRight = container.style.right;

    const position = computed?.position || contentEl.style.position;
    const computedPaddingBottom = Number.parseFloat(computed?.paddingBottom ?? "0") || 0;
    const inlinePaddingBottom = Number.parseFloat(contentEl.style.paddingBottom) || 0;
    const basePaddingBottom = contentEl.isConnected ? computedPaddingBottom : inlinePaddingBottom;

    if (!position || position === "static") {
        contentEl.style.position = "relative";
    }
    contentEl.style.paddingBottom = `${basePaddingBottom + options.pageHeight + CARD_BOTTOM_GAP}px`;
    container.style.position = "absolute";
    container.style.bottom = "0";
    container.style.left = options.alignRight ? "auto" : "0";
    container.style.right = options.alignRight ? "0" : "auto";
    contentEl.append(container);

    return () => {
        stripImagesIn(container);
        container.remove();
        contentEl.style.position = previousPosition;
        contentEl.style.paddingBottom = previousPaddingBottom;
        container.style.position = previousContainerPosition;
        container.style.bottom = previousContainerBottom;
        container.style.left = previousContainerLeft;
        container.style.right = previousContainerRight;
    };
}

function updateActivePage(
    pages: HTMLElement[],
    dots: HTMLButtonElement[],
    activeIndex: number,
): void {
    pages.forEach((pageEl, index) => {
        const active = index === activeIndex;
        pageEl.hidden = !active;
        pageEl.dataset.active = String(active);
        pageEl.setAttribute("aria-hidden", String(!active));
    });
    dots.forEach((dot, index) => {
        const active = index === activeIndex;
        dot.dataset.active = String(active);
        dot.setAttribute("aria-selected", String(active));
        dot.setAttribute("aria-pressed", String(active));
        dot.setAttribute("aria-label", `第 ${index + 1} 张链接预览`);
    });
}

function canScrollInternally(target: EventTarget | null, deltaY: number): boolean {
    if (!(target instanceof Element)) {
        return false;
    }
    const scrollArea = target.closest(INTERNAL_SCROLL_SELECTOR);
    if (!scrollArea) {
        return false;
    }
    const maxScroll = scrollArea.scrollHeight - scrollArea.clientHeight;
    if (maxScroll <= 1) {
        return false;
    }
    return deltaY < 0 ? scrollArea.scrollTop > 1 : scrollArea.scrollTop < maxScroll - 1;
}

export function createLinkPreviewCarousel(container: HTMLElement): LinkPreviewCarousel {
    const doc = container.ownerDocument;
    const viewport = doc.createElement("div");
    viewport.className = "sitools-link-card-carousel__viewport";
    viewport.setAttribute("aria-label", "链接预览卡片");
    viewport.setAttribute("role", "region");

    const pagination = doc.createElement("div");
    pagination.className = "sitools-link-card-carousel__pagination";
    pagination.setAttribute("role", "tablist");
    pagination.setAttribute("aria-label", "选择链接预览");
    pagination.hidden = true;

    container.classList.add("sitools-link-card-carousel");
    container.style.setProperty("--sitools-link-card-height", `${LINK_CARD_HEIGHT}px`);
    container.replaceChildren(viewport, pagination);

    const pages: HTMLElement[] = [];
    const dots: HTMLButtonElement[] = [];
    let activeIndex = 0;
    let wheelLocked = false;
    let wheelTimer: ReturnType<typeof setTimeout> | null = null;

    const selectPage = (index: number): void => {
        const nextIndex = Math.max(0, Math.min(index, pages.length - 1));
        if (nextIndex === activeIndex || pages.length === 0) {
            return;
        }
        activeIndex = nextIndex;
        updateActivePage(pages, dots, activeIndex);
    };

    const handleWheel = (event: WheelEvent): void => {
        if (pages.length < 2 || event.deltaY === 0) {
            return;
        }
        if (canScrollInternally(event.target, event.deltaY)) {
            return;
        }
        const nextIndex = activeIndex + (event.deltaY > 0 ? 1 : -1);
        if (nextIndex < 0 || nextIndex >= pages.length) {
            return;
        }
        event.preventDefault();
        if (wheelLocked) {
            return;
        }
        wheelLocked = true;
        selectPage(nextIndex);
        if (wheelTimer) {
            clearTimeout(wheelTimer);
        }
        wheelTimer = setTimeout(() => {
            wheelLocked = false;
        }, WHEEL_LOCK_MS);
    };

    viewport.addEventListener("wheel", handleWheel, { passive: false });

    return {
        add(card: HTMLElement) {
            const index = pages.length;
            const pageEl = doc.createElement("div");
            pageEl.className = "sitools-link-card-carousel__page";
            pageEl.setAttribute("role", "tabpanel");
            pageEl.setAttribute("aria-label", `第 ${index + 1} 张链接预览`);
            pageEl.hidden = index !== activeIndex;
            pageEl.dataset.active = String(index === activeIndex);
            card.style.removeProperty("height");
            card.style.removeProperty("max-height");
            pageEl.append(card);
            pages.push(pageEl);
            viewport.append(pageEl);

            const dot = doc.createElement("button");
            dot.type = "button";
            dot.className = "sitools-link-card-carousel__dot";
            dot.setAttribute("role", "tab");
            dot.setAttribute("aria-label", `第 ${index + 1} 张链接预览`);
            dot.setAttribute("aria-pressed", "false");
            dot.addEventListener("click", () => {
                const currentIdx = dots.indexOf(dot);
                if (currentIdx >= 0) {
                    selectPage(currentIdx);
                }
            });
            dots.push(dot);
            pagination.append(dot);

            pagination.hidden = dots.length < 2;
            container.dataset.multiple = String(dots.length > 1);
            updateActivePage(pages, dots, activeIndex);
        },
        remove(card: HTMLElement): number {
            const idx = pages.findIndex(pageEl => pageEl.contains(card));
            if (idx < 0) {
                return pages.length;
            }
            const [removedPage] = pages.splice(idx, 1);
            const [removedDot] = dots.splice(idx, 1);
            if (removedPage) {
                stripImagesIn(removedPage);
                removedPage.remove();
            }
            removedDot?.remove();
            if (pages.length > 0) {
                activeIndex = Math.max(0, Math.min(activeIndex, pages.length - 1));
                pages.forEach((pageEl, pageIdx) => {
                    pageEl.setAttribute("aria-label", `第 ${pageIdx + 1} 张链接预览`);
                });
                updateActivePage(pages, dots, activeIndex);
            }
            else {
                activeIndex = 0;
            }
            pagination.hidden = dots.length < 2;
            container.dataset.multiple = String(dots.length > 1);
            return pages.length;
        },
        dispose() {
            viewport.removeEventListener("wheel", handleWheel);
            if (wheelTimer) {
                clearTimeout(wheelTimer);
                wheelTimer = null;
            }
            for (const pageEl of pages) {
                stripImagesIn(pageEl);
            }
            pages.length = 0;
            dots.length = 0;
            viewport.replaceChildren();
            pagination.replaceChildren();
        },
    };
}

/**
 * 跨平台统一的 QQ 原生 `.link-info` 预览屏蔽器：
 * - 若消息中所有显式链接都已被当前启用的平台接管，隐藏整条消息内的原生 `.link-info`
 * - 若包含未被接管的第三方网站链接，则仅隐藏已接管 `.text-element` 内的原生预览
 */
export function suppressNativeLinkPreviews(
    contentEl: HTMLElement,
    body: string,
    anchors: string[],
    activeProviders: readonly RendererLinkPreviewProvider[],
    providerOptions: ReadonlyMap<string, Record<string, unknown>>,
): () => void {
    const marked: HTMLElement[] = [];
    const mark = (el: HTMLElement): void => {
        if (el.dataset.sitoolsHideNativePreview === "1") {
            return;
        }
        el.dataset.sitoolsHideNativePreview = "1";
        marked.push(el);
    };

    const isHandledUrl = (url: string): boolean =>
        activeProviders.some(provider =>
            provider.matchesUrl(url, providerOptions.get(provider.id)),
        );

    const allUrls = extractExplicitUrls(body, anchors);
    const hasUnhandledUrl = allUrls.some(url => !isHandledUrl(url));
    if (!hasUnhandledUrl) {
        mark(contentEl);
    }
    else {
        for (const textEl of contentEl.querySelectorAll<HTMLElement>(".text-element")) {
            const links = [
                ...textEl.querySelectorAll<HTMLAnchorElement>("a[href]").values(),
            ].map(a => trimUrlCandidate(a.href));
            for (const linkEl of textEl.querySelectorAll<HTMLElement>(".text-link")) {
                const txt = (linkEl.textContent ?? "").trim();
                if (txt) {
                    links.push(trimUrlCandidate(txt));
                }
            }
            if (links.length === 0) {
                continue;
            }
            const hasHandled = links.some(isHandledUrl);
            const hasOther = links.some(u => /^https?:\/\//i.test(u) && !isHandledUrl(u));
            if (hasHandled && !hasOther) {
                mark(textEl);
            }
        }
    }

    return () => {
        for (const el of marked) {
            delete el.dataset.sitoolsHideNativePreview;
        }
    };
}
