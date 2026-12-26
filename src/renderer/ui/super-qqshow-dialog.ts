import type { CloverStyleHandle } from "clover:renderer";
import type {
    SuperQQShow2DBundleResult,
    SuperQQShowConfig,
    SuperQQShowProfileResult,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { Spine2DPlayer } from "../super-qqshow/spine-player";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-super-qqshow-styles";

const SUPER_QQSHOW_ICON_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.6"/><path d="M5.5 19.5c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M18.2 4.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill="currentColor" stroke="none"/></svg>`;
const ICON_SEARCH = `<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.2" cy="7.2" r="4.5"/><path d="M10.8 10.8L13.8 13.8"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6"/><path d="M13.5 2.5v2.8h-2.8"/></svg>`;
const ICON_HEART = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.4s-7.4-4.7-9.4-9.1C1.1 8 3.1 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 2.8 1.5-1.7 3.1-2.8 5.2-2.8 3.7 0 5.7 3.5 4.2 6.8-2 4.4-9.4 9.1-9.4 9.1z"/></svg>`;
const ICON_HEART_FILLED = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.4s-7.4-4.7-9.4-9.1C1.1 8 3.1 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 2.8 1.5-1.7 3.1-2.8 5.2-2.8 3.7 0 5.7 3.5 4.2 6.8-2 4.4-9.4 9.1-9.4 9.1z"/></svg>`;
const ICON_DOWNLOAD = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7.5 11.2L12 15.7l4.5-4.5"/><path d="M4.5 18.8h15"/></svg>`;
const ICON_WARDROBE = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4a2 2 0 0 1 2 2c0 1.2-2 1.8-2 3"/><path d="M12 9L4.5 14.2a1.2 1.2 0 0 0 .7 2.2h13.6a1.2 1.2 0 0 0 .7-2.2L12 9z"/><path d="M7.5 19.5h9"/></svg>`;
const ICON_IMAGE = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="M20.5 15.5l-4.5-4.3-4.6 4.4-2.4-2.2-5.5 5"/></svg>`;
const ICON_PLAY = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="8,5.5 19,12 8,18.5" fill="currentColor" stroke="none"/></svg>`;
const ICON_PAUSE = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6.5v11M15 6.5v11"/></svg>`;
const ICON_BG = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8v16.4"/><path d="M12 12l5.8-5.8"/><path d="M12 16l6.8-6.8"/></svg>`;
const ICON_RESET = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3"/><path d="M4.5 7.5v4.5H9"/></svg>`;

const PART_2D_LABELS: Record<number, string> = {
    2: "素体",
    3: "头饰",
    4: "发型",
    5: "头饰",
    8: "脸型",
    9: "眼睛",
    10: "眉毛",
    11: "嘴巴",
    15: "服装",
    16: "上衣",
    17: "下装",
    18: "外套",
    19: "袜饰",
    20: "鼻子",
    21: "尾巴",
    22: "鞋子",
};

const DIALOG_CSS = `
.sitools-sqs-nav-btn {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 44px;
    min-height: 44px;
    padding: 5px 2px;
    margin: 4px auto;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--icon_primary, var(--text_secondary, #666));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
    -webkit-app-region: no-drag;
}
.sitools-sqs-nav-btn:hover {
    background: var(--fill_standard_primary, rgba(128, 128, 128, 0.12));
    color: var(--brand_standard, #0099ff);
}
.sitools-sqs-nav-btn[data-folder-active="true"] {
    background: rgba(0, 153, 255, 0.14);
    color: var(--brand_standard, #0099ff);
}
.sitools-sqs-nav-btn__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
}
.sitools-sqs-nav-btn__label {
    font-size: 10px;
    line-height: 1.1;
    white-space: nowrap;
}

dialog.sitools-sqs-dialog {
    width: min(416px, calc(100vw - 40px));
    max-width: calc(100vw - 24px);
    max-height: calc(100vh - 40px);
    padding: 0;
    border: 1px solid var(--border_standard, rgba(128, 128, 128, 0.18));
    border-radius: 20px;
    background: var(--bg_bottom_standard, #f5f6fa);
    color: var(--text_primary, #1d2129);
    box-shadow: 0 20px 56px rgba(15, 23, 42, 0.22);
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
}
dialog.sitools-sqs-dialog::backdrop {
    background: transparent;
}

.sitools-sqs-shell {
    display: flex;
    flex-direction: column;
    height: min(620px, calc(100vh - 52px));
    min-height: 480px;
    background: linear-gradient(180deg, var(--bg_bottom_light, #f7f8fc) 0%, var(--bg_bottom_standard, #f2f4f8) 100%);
}

.sitools-sqs-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 14px 10px;
    user-select: none;
    flex-shrink: 0;
}
.sitools-sqs-user {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
}
.sitools-sqs-avatar-box {
    position: relative;
    width: 38px;
    height: 38px;
    flex-shrink: 0;
}
.sitools-sqs-avatar {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    object-fit: cover;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.14));
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    display: block;
}
.sitools-sqs-avatar-star {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: linear-gradient(135deg, #60a5fa, #a855f7);
    color: #fff;
    font-size: 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1.5px solid var(--bg_bottom_light, #ffffff);
    box-shadow: 0 1px 4px rgba(124, 58, 237, 0.35);
}
.sitools-sqs-avatar-star[hidden] {
    display: none !important;
}
.sitools-sqs-user-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.sitools-sqs-title {
    font-size: 15.5px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-sqs-sub {
    font-size: 11px;
    color: var(--text_secondary, #86909c);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 1px;
}

.sitools-sqs-header-actions {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
}
.sitools-sqs-pill-btn {
    height: 29px;
    padding: 0 12px;
    border-radius: 999px;
    -electron-corner-smoothing: 100%;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.08));
    background: var(--nt_bg_white_2_90_2_alpha, var(--bg_top_light, #ffffff));
    color: var(--text_primary, #1d2129);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    box-shadow: var(--shadow_card_rest, 0 2px 6px rgba(15, 23, 42, 0.06));
    transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
    white-space: nowrap;
}
.sitools-sqs-pill-btn:hover {
    color: var(--brand_standard, #0099ff);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 36%, transparent);
    background: var(--bg_top_light, #ffffff);
}
.sitools-sqs-pill-btn:active {
    transform: scale(0.97);
}
.sitools-sqs-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    cursor: pointer;
    transition: background-color 0.12s ease, color 0.12s ease;
}
.sitools-sqs-icon-btn:hover {
    background: var(--fill_standard_primary, rgba(128, 128, 128, 0.14));
    color: var(--text_primary, #111);
}
.sitools-sqs-icon-btn[data-active="1"] {
    background: rgba(0, 153, 255, 0.14);
    color: var(--brand_standard, #0099ff);
}

.sitools-sqs-lookup-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 14px 10px;
    flex-shrink: 0;
}
.sitools-sqs-lookup-bar[hidden] {
    display: none !important;
}
.sitools-sqs-input {
    flex: 1;
    height: 30px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid var(--border_standard, rgba(128, 128, 128, 0.22));
    background: var(--bg_bottom_light, #ffffff);
    color: var(--text_primary, #1f2329);
    font-size: 12.5px;
    outline: none;
}
.sitools-sqs-input:focus {
    border-color: var(--brand_standard, #0099ff);
}

.sitools-sqs-stage-wrap {
    position: relative;
    flex: 1;
    min-height: 280px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
}
.sitools-sqs-stage-wrap[data-bg="dark"] {
    background: radial-gradient(circle at 50% 42%, #262e42, #151926 76%);
}
.sitools-sqs-stage-wrap[data-bg="checker"] {
    background-color: #f4f6f9;
    background-image:
        linear-gradient(45deg, rgba(0, 0, 0, 0.055) 25%, transparent 25%),
        linear-gradient(-45deg, rgba(0, 0, 0, 0.055) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.055) 75%),
        linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.055) 75%);
    background-size: 18px 18px;
    background-position: 0 0, 0 9px, 9px -9px, -9px 0;
}

.sitools-sqs-canvas {
    width: 100%;
    height: 100%;
    display: block;
    cursor: grab;
}
.sitools-sqs-canvas:active {
    cursor: grabbing;
}
.sitools-sqs-static-img {
    max-width: 84%;
    max-height: 92%;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
    filter: drop-shadow(0 10px 22px rgba(0, 0, 0, 0.1));
}

/* 右侧悬浮竖向功能胶囊（QQNT 主题自适应毛玻璃 + 手机 QQ 展柜/秀场浮条） */
.sitools-sqs-rail {
    position: absolute;
    right: 12px;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 4px;
    border-radius: 26px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_90_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 90%, transparent));
    background-clip: padding-box;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    box-shadow:
        var(--shadow_bg_top, 0 4px 12px rgba(0, 0, 0, 0.1)),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.85));
    backdrop-filter: blur(20px) saturate(165%);
    -webkit-backdrop-filter: blur(20px) saturate(165%);
    z-index: 4;
}
.sitools-sqs-rail[hidden] {
    display: none !important;
}
.sitools-sqs-rail-btn {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 42px;
    padding: 6px 2px;
    border: none;
    border-radius: 16px;
    background: transparent;
    color: var(--text_primary, #2b303a);
    font-size: 10px;
    line-height: 1.1;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}
.sitools-sqs-rail-btn:hover {
    background: var(--nt_brand_standard_2_10_2_alpha, color-mix(in srgb, var(--brand_standard, #0099ff) 11%, transparent));
    color: var(--brand_standard, #0099ff);
}
.sitools-sqs-rail-btn[data-active="1"] {
    background: var(--nt_brand_standard_2_20_2_alpha, color-mix(in srgb, var(--brand_standard, #0099ff) 16%, transparent));
    color: var(--brand_standard, #0099ff);
}
.sitools-sqs-rail-count {
    position: absolute;
    top: 2px;
    right: 4px;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    border-radius: 999px;
    background: #ef4444;
    color: #fff;
    font-size: 9px;
    font-weight: 600;
    line-height: 14px;
    text-align: center;
}

/* 装扮清单抽屉（按需展开，不破坏主卡片留白） */
.sitools-sqs-dress-drawer {
    position: absolute;
    left: 12px;
    right: 64px;
    bottom: 10px;
    max-height: 148px;
    padding: 10px 12px;
    border-radius: 14px;
    background: var(--bg_bottom_light, rgba(255, 255, 255, 0.94));
    border: 1px solid rgba(128, 128, 128, 0.14);
    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14);
    backdrop-filter: blur(12px);
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow-y: auto;
    z-index: 5;
}
.sitools-sqs-dress-drawer[hidden] {
    display: none !important;
}
.sitools-sqs-dress-title {
    font-size: 11px;
    font-weight: 600;
    color: var(--text_secondary, #667085);
}
.sitools-sqs-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
.sitools-sqs-chip {
    padding: 2px 7px;
    border-radius: 6px;
    background: var(--fill_standard_primary, rgba(128, 128, 128, 0.1));
    color: var(--text_primary, #3b4252);
    font-size: 10.5px;
}

.sitools-sqs-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 24px;
    text-align: center;
}
.sitools-sqs-spinner {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2.5px solid rgba(0, 153, 255, 0.22);
    border-top-color: var(--brand_standard, #0099ff);
    animation: sitools-sqs-spin 0.75s linear infinite;
}
@keyframes sitools-sqs-spin {
    to { transform: rotate(360deg); }
}
.sitools-sqs-status-text {
    font-size: 12.5px;
    color: var(--text_secondary, #667085);
    max-width: 270px;
    line-height: 1.5;
}

/* 底部双互动大按钮（仿手机 QQ 点赞 / 抓走布局） */
.sitools-sqs-bottom {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 6px 18px 16px;
    flex-shrink: 0;
}
.sitools-sqs-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    width: 100%;
}
.sitools-sqs-action-card {
    flex: 1;
    max-width: 132px;
    height: 66px;
    border: 1px solid rgba(128, 128, 128, 0.1);
    border-radius: 16px;
    background: var(--bg_bottom_light, #ffffff);
    color: var(--text_primary, #1d2129);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06);
    transition: transform 0.14s ease, box-shadow 0.14s ease, color 0.14s ease;
    user-select: none;
}
.sitools-sqs-action-card:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 6px 18px rgba(15, 23, 42, 0.1);
    color: var(--brand_standard, #0099ff);
}
.sitools-sqs-action-card:active:not(:disabled) {
    transform: scale(0.96);
}
.sitools-sqs-action-card:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
.sitools-sqs-action-card[data-liked="1"] {
    color: #f43f5e;
}
.sitools-sqs-action-card__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
}
.sitools-sqs-action-card[data-pop="1"] .sitools-sqs-action-card__icon {
    animation: sitools-sqs-pop 0.32s ease;
}
@keyframes sitools-sqs-pop {
    0% { transform: scale(1); }
    45% { transform: scale(1.32); }
    100% { transform: scale(1); }
}
.sitools-sqs-action-card__label {
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
}

.sitools-sqs-my-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 16px;
    border-radius: 999px;
    -electron-corner-smoothing: 100%;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    background: var(--nt_bg_white_2_90_2_alpha, var(--bg_top_light, #ffffff));
    color: var(--text_primary, #1d2129);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    box-shadow: var(--shadow_card_rest, 0 2px 8px rgba(15, 23, 42, 0.07));
    transition: color 0.14s ease, border-color 0.14s ease, background-color 0.14s ease, transform 0.12s ease;
}
.sitools-sqs-my-pill:hover {
    color: var(--brand_standard, #0099ff);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 32%, transparent);
    background: var(--bg_top_light, #ffffff);
}
.sitools-sqs-my-pill:active {
    transform: scale(0.97);
}
`;

export interface OpenSuperQQShowTarget {
    targetUin?: string;
    targetUid?: string;
    displayName?: string;
    groupId?: string;
    openNativeProfile?: () => void;
}

export class SuperQQShowDialog {
    private config: SuperQQShowConfig;
    private readonly onOpenChange?: (open: boolean) => void;
    private readonly fallbackOpenNativeProfile?: (uin: string) => boolean;

    private styleHandle: CloverStyleHandle | null = null;
    private dialog: HTMLDialogElement | null = null;
    private dock: DockableWindowHandle | null = null;
    private resizeObserver: ResizeObserver | null = null;

    // DOM refs
    private avatarImg!: HTMLImageElement;
    private avatarStar!: HTMLElement;
    private titleEl!: HTMLElement;
    private subEl!: HTMLElement;
    private profileBtn!: HTMLButtonElement;
    private searchToggleBtn!: HTMLButtonElement;
    private lookupBar!: HTMLElement;
    private uinInput!: HTMLInputElement;
    private stageWrap!: HTMLElement;
    private stageContent!: HTMLElement;
    private railEl!: HTMLElement;
    private dressDrawer!: HTMLElement;
    private likeBtn!: HTMLButtonElement;
    private likeIcon!: HTMLElement;
    private likeLabel!: HTMLElement;
    private exportBtn!: HTMLButtonElement;
    private myPillBtn!: HTMLButtonElement;

    // Active state
    private currentProfile: SuperQQShowProfileResult | null = null;
    private currentGroupId = "";
    private currentOpenNativeProfile: (() => void) | null = null;
    private stageBg: "studio" | "dark" | "checker" = "studio";
    private loadToken = 0;
    private profileToken = 0;
    private dressDrawerOpen = false;
    private liking = false;

    // Cached 2D bundle for current user
    private cached2dBundle: SuperQQShow2DBundleResult | null = null;
    private cached2dBundleUin = "";
    private spinePlayer: Spine2DPlayer | null = null;
    private show2dStaticOnly = false;
    private userPaused = false;
    private currentStaticDataUrl = "";

    private disposed = false;

    constructor(
        config: SuperQQShowConfig,
        onOpenChange?: (open: boolean) => void,
        fallbackOpenNativeProfile?: (uin: string) => boolean,
    ) {
        this.config = config;
        this.onOpenChange = onOpenChange;
        this.fallbackOpenNativeProfile = fallbackOpenNativeProfile;
    }

    ensureStyle(): void {
        if (this.styleHandle) {
            return;
        }
        this.styleHandle = dom.injectStyle(DIALOG_CSS, {
            id: STYLE_ID,
            kinds: ["main", "chat", "guild", "record"],
        });
    }

    updateConfig(next: SuperQQShowConfig): void {
        this.config = next;
    }

    isOpen(): boolean {
        return Boolean(this.dialog?.open);
    }

    toggle(target?: OpenSuperQQShowTarget): void {
        if (this.isOpen() && !target?.targetUin && !target?.targetUid) {
            if (this.dock?.isMinimized()) {
                this.dock.restore();
            }
            else {
                this.close();
            }
            return;
        }
        this.open(target);
    }

    open(target?: OpenSuperQQShowTarget): void {
        if (this.disposed) {
            return;
        }
        this.ensureStyle();
        this.ensureDialog();

        if (!this.dialog?.open) {
            this.dialog?.show();
            this.onOpenChange?.(true);
        }
        this.dock?.open();
        this.dock?.bringToFront();

        // 点击头像/右键打开他人名片时自动收起顶栏搜索框，保持手机 QQ 风格的清爽视觉
        if (target?.targetUin || target?.targetUid) {
            this.toggleLookupBar(false);
        }

        void this.loadTarget(target ?? {});
    }

    close(): void {
        this.loadToken += 1;
        this.profileToken += 1;
        this.destroyRenderers();
        this.cached2dBundle = null;
        this.cached2dBundleUin = "";
        this.currentProfile = null;
        this.currentOpenNativeProfile = null;
        this.dressDrawerOpen = false;
        if (this.avatarImg) {
            this.avatarImg.removeAttribute("src");
        }
        if (this.dressDrawer) {
            this.dressDrawer.hidden = true;
            this.dressDrawer.replaceChildren();
        }
        if (this.dialog?.open) {
            this.dialog.close();
        }
        this.dock?.notifyClosed();
        this.onOpenChange?.(false);
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        this.close();
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.dock?.destroy();
        this.dock = null;
        this.dialog?.remove();
        this.dialog = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureDialog(): void {
        if (this.dialog) {
            return;
        }

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-sqs-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-sqs-shell";

        // Header
        const header = document.createElement("div");
        header.className = "sitools-sqs-header";

        const userBox = document.createElement("div");
        userBox.className = "sitools-sqs-user";

        const avatarBox = document.createElement("div");
        avatarBox.className = "sitools-sqs-avatar-box";

        const avatarImg = document.createElement("img");
        avatarImg.className = "sitools-sqs-avatar";
        avatarImg.alt = "";
        this.avatarImg = avatarImg;

        const avatarStar = document.createElement("span");
        avatarStar.className = "sitools-sqs-avatar-star";
        avatarStar.textContent = "✦";
        avatarStar.hidden = true;
        this.avatarStar = avatarStar;

        avatarBox.append(avatarImg, avatarStar);

        const userMeta = document.createElement("div");
        userMeta.className = "sitools-sqs-user-meta";

        const titleEl = document.createElement("div");
        titleEl.className = "sitools-sqs-title";
        titleEl.textContent = "QQ 秀";
        this.titleEl = titleEl;

        const subEl = document.createElement("div");
        subEl.className = "sitools-sqs-sub";
        subEl.textContent = "2D Spine 实时动效";
        this.subEl = subEl;

        userMeta.append(titleEl, subEl);
        userBox.append(avatarBox, userMeta);

        const headerActions = document.createElement("div");
        headerActions.className = "sitools-sqs-header-actions";

        const profileBtn = document.createElement("button");
        profileBtn.type = "button";
        profileBtn.className = "sitools-sqs-pill-btn";
        profileBtn.textContent = "查看资料";
        profileBtn.addEventListener("click", () => this.handleViewNativeProfile());
        this.profileBtn = profileBtn;

        const searchToggleBtn = document.createElement("button");
        searchToggleBtn.type = "button";
        searchToggleBtn.className = "sitools-sqs-icon-btn";
        searchToggleBtn.title = "查询指定 QQ 号";
        searchToggleBtn.innerHTML = ICON_SEARCH;
        searchToggleBtn.addEventListener("click", () => this.toggleLookupBar());
        this.searchToggleBtn = searchToggleBtn;

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-sqs-icon-btn";
        refreshBtn.title = "刷新形象";
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", () => {
            const uin = this.currentProfile?.uin || normalizeNumericId(this.uinInput.value);
            void this.loadTarget({
                targetUin: uin || undefined,
                targetUid: this.currentProfile?.uid || undefined,
                displayName: this.currentProfile?.displayName || undefined,
                groupId: this.currentGroupId || undefined,
                openNativeProfile: this.currentOpenNativeProfile ?? undefined,
            }, true);
        });

        headerActions.append(profileBtn, searchToggleBtn, refreshBtn);
        header.append(userBox, headerActions);

        // Collapsible lookup bar (hidden by default for clean Mobile QQ look)
        const lookupBar = document.createElement("div");
        lookupBar.className = "sitools-sqs-lookup-bar";
        lookupBar.hidden = true;

        const uinInput = document.createElement("input");
        uinInput.type = "text";
        uinInput.className = "sitools-sqs-input";
        uinInput.placeholder = "输入 QQ 号查看 2D QQ 秀";
        uinInput.spellcheck = false;
        uinInput.autocomplete = "off";
        this.uinInput = uinInput;

        const goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.className = "sitools-sqs-pill-btn";
        goBtn.textContent = "查看";

        const doLookup = (): void => {
            const num = normalizeNumericId(uinInput.value);
            if (!num) {
                ui.toast("请输入有效的 QQ 号", "error");
                return;
            }
            this.toggleLookupBar(false);
            void this.loadTarget({ targetUin: num });
        };
        goBtn.addEventListener("click", doLookup);
        uinInput.addEventListener("keydown", e => {
            if (e.key === "Enter") {
                e.preventDefault();
                doLookup();
            }
            else if (e.key === "Escape") {
                this.toggleLookupBar(false);
            }
        });

        lookupBar.append(uinInput, goBtn);
        this.lookupBar = lookupBar;

        // Main stage
        const stageWrap = document.createElement("div");
        stageWrap.className = "sitools-sqs-stage-wrap";
        stageWrap.dataset.bg = this.stageBg;

        const stageContent = document.createElement("div");
        stageContent.style.cssText = "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center";

        const railEl = document.createElement("div");
        railEl.className = "sitools-sqs-rail";
        railEl.hidden = true;

        const dressDrawer = document.createElement("div");
        dressDrawer.className = "sitools-sqs-dress-drawer";
        dressDrawer.hidden = true;

        stageWrap.append(stageContent, railEl, dressDrawer);
        this.stageWrap = stageWrap;
        this.stageContent = stageContent;
        this.railEl = railEl;
        this.dressDrawer = dressDrawer;

        // Bottom actions (点赞 / 导出 PNG + 查看我的 QQ 秀)
        const bottom = document.createElement("div");
        bottom.className = "sitools-sqs-bottom";

        const actions = document.createElement("div");
        actions.className = "sitools-sqs-actions";

        const likeBtn = document.createElement("button");
        likeBtn.type = "button";
        likeBtn.className = "sitools-sqs-action-card";
        const likeIcon = document.createElement("span");
        likeIcon.className = "sitools-sqs-action-card__icon";
        likeIcon.innerHTML = ICON_HEART;
        const likeLabel = document.createElement("span");
        likeLabel.className = "sitools-sqs-action-card__label";
        likeLabel.textContent = "点赞";
        likeBtn.append(likeIcon, likeLabel);
        likeBtn.addEventListener("click", () => {
            void this.handleLikeClick();
        });
        this.likeBtn = likeBtn;
        this.likeIcon = likeIcon;
        this.likeLabel = likeLabel;

        const exportBtn = document.createElement("button");
        exportBtn.type = "button";
        exportBtn.className = "sitools-sqs-action-card";
        exportBtn.disabled = true;
        const exportIcon = document.createElement("span");
        exportIcon.className = "sitools-sqs-action-card__icon";
        exportIcon.innerHTML = ICON_DOWNLOAD;
        const exportLabel = document.createElement("span");
        exportLabel.className = "sitools-sqs-action-card__label";
        exportLabel.textContent = "导出 PNG";
        exportBtn.append(exportIcon, exportLabel);
        exportBtn.addEventListener("click", () => this.handleExportPng());
        this.exportBtn = exportBtn;

        actions.append(likeBtn, exportBtn);

        const myPillBtn = document.createElement("button");
        myPillBtn.type = "button";
        myPillBtn.className = "sitools-sqs-my-pill";
        myPillBtn.textContent = "查看我的 QQ 秀 ›";
        myPillBtn.onclick = () => {
            void this.loadTarget({});
        };
        this.myPillBtn = myPillBtn;

        bottom.append(actions, myPillBtn);

        shell.append(header, lookupBar, stageWrap, bottom);
        dialog.append(shell);
        document.body.append(dialog);
        this.dialog = dialog;

        this.dock = createDockableWindow({
            id: "super-qqshow",
            title: "QQ 秀",
            iconSvg: SUPER_QQSHOW_ICON_SVG,
            element: dialog,
            onClose: () => this.close(),
            isOpen: () => this.isOpen(),
            sideWidth: "416px",
            cornerWidth: "386px",
            onMinimizedChange: (minimized: boolean) => {
                if (minimized) {
                    this.spinePlayer?.setPlaying(false);
                }
                else if (this.config.autoPlayAnimation && !this.userPaused) {
                    this.spinePlayer?.setPlaying(true);
                    this.spinePlayer?.resize();
                }
            },
        });
        this.dock.mountControls({
            dragHandle: header,
        });

        this.resizeObserver = new ResizeObserver(() => {
            this.spinePlayer?.resize();
        });
        this.resizeObserver.observe(stageWrap);
    }

    private toggleLookupBar(force?: boolean): void {
        const nextOpen = force !== undefined ? force : this.lookupBar.hidden;
        this.lookupBar.hidden = !nextOpen;
        this.searchToggleBtn.dataset.active = nextOpen ? "1" : "0";
        if (nextOpen) {
            this.uinInput.focus();
            this.uinInput.select();
        }
    }

    private handleViewNativeProfile(): void {
        if (this.currentOpenNativeProfile) {
            const opener = this.currentOpenNativeProfile;
            this.close();
            requestAnimationFrame(() => opener());
            return;
        }
        const uin = this.currentProfile?.uin;
        if (!uin) {
            return;
        }
        if (this.fallbackOpenNativeProfile) {
            const hasTarget = Boolean(
                document.querySelector(`.message-container[data-sitools-sqs-aio-uin="${uin}"] .avatar-span`),
            );
            if (hasTarget) {
                const fallback = this.fallbackOpenNativeProfile;
                this.close();
                requestAnimationFrame(() => {
                    fallback(uin);
                });
                return;
            }
        }
        void navigator.clipboard.writeText(uin)
            .then(() => ui.toast(`已复制 QQ 号 ${uin}`, "success"))
            .catch(() => ui.toast(`QQ 号：${uin}`, "info"));
    }

    private async handleLikeClick(): Promise<void> {
        const profile = this.currentProfile;
        if (!profile?.uin || this.liking) {
            return;
        }
        const myProfileToken = this.profileToken;
        const targetUin = profile.uin;
        this.liking = true;
        this.likeBtn.disabled = true;
        this.likeLabel.textContent = "点赞中…";
        try {
            const res = await siToolsApi.sendProfileLike({
                targetUin,
                targetUid: profile.uid || undefined,
                groupId: this.currentGroupId || undefined,
                displayName: profile.displayName || undefined,
            });
            if (this.disposed || myProfileToken !== this.profileToken || this.currentProfile?.uin !== targetUin) {
                return;
            }
            if (res.ok) {
                this.likeBtn.dataset.liked = "1";
                this.likeIcon.innerHTML = ICON_HEART_FILLED;
                this.likeBtn.dataset.pop = "1";
                window.setTimeout(() => {
                    delete this.likeBtn.dataset.pop;
                }, 360);
                this.likeLabel.textContent = `已赞 +${res.count}`;
                ui.toast(res.message || `已给 ${profile.displayName || targetUin} 点赞 ${res.count} 次`, "success");
            }
            else {
                this.likeLabel.textContent = "点赞";
                ui.toast(res.error || "点赞失败", "error");
            }
        }
        catch {
            if (!this.disposed && myProfileToken === this.profileToken && this.currentProfile?.uin === targetUin) {
                this.likeLabel.textContent = "点赞";
                ui.toast("点赞请求失败", "error");
            }
        }
        finally {
            this.liking = false;
            if (!this.disposed) {
                this.likeBtn.disabled = !this.currentProfile?.uin;
            }
        }
    }

    private handleExportPng(): void {
        if (this.spinePlayer && !this.show2dStaticOnly) {
            this.downloadPngDataUrl(this.spinePlayer.capturePngDataUrl(), "spine");
            return;
        }
        if (this.currentStaticDataUrl) {
            this.downloadPngDataUrl(this.currentStaticDataUrl, "hd");
            return;
        }
        ui.toast("当前无可导出的形象画面", "error");
    }

    private destroyRenderers(): void {
        if (this.spinePlayer) {
            this.spinePlayer.dispose();
            this.spinePlayer = null;
        }
        this.currentStaticDataUrl = "";
        if (this.stageContent) {
            for (const img of this.stageContent.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            for (const canvas of this.stageContent.querySelectorAll("canvas")) {
                canvas.width = 0;
                canvas.height = 0;
            }
            this.stageContent.replaceChildren();
        }
        if (this.railEl) {
            this.railEl.hidden = true;
            this.railEl.replaceChildren();
        }
    }

    private showStageMessage(text: string, loading = false): void {
        this.destroyRenderers();
        this.dressDrawer.hidden = true;
        this.dressDrawerOpen = false;
        this.exportBtn.disabled = true;

        const ov = document.createElement("div");
        ov.className = "sitools-sqs-overlay";
        if (loading) {
            const sp = document.createElement("div");
            sp.className = "sitools-sqs-spinner";
            ov.append(sp);
        }
        const msg = document.createElement("div");
        msg.className = "sitools-sqs-status-text";
        msg.textContent = text;
        ov.append(msg);
        this.stageContent.append(ov);
    }

    private async loadTarget(
        target: OpenSuperQQShowTarget,
        forceRefresh = false,
    ): Promise<void> {
        const myToken = ++this.loadToken;
        const myProfileToken = ++this.profileToken;
        this.currentProfile = null;
        this.cached2dBundle = null;
        this.cached2dBundleUin = "";
        this.show2dStaticOnly = false;
        this.userPaused = false;
        this.dressDrawerOpen = false;
        this.dressDrawer.hidden = true;
        this.avatarImg.removeAttribute("src");
        this.currentGroupId = target.groupId ?? "";
        this.currentOpenNativeProfile = target.openNativeProfile ?? null;

        this.profileBtn.textContent = this.currentOpenNativeProfile ? "查看资料" : "复制 QQ";
        delete this.likeBtn.dataset.liked;
        this.likeIcon.innerHTML = ICON_HEART;
        this.likeLabel.textContent = "点赞";
        this.likeBtn.disabled = true;
        this.exportBtn.disabled = true;
        this.avatarStar.hidden = true;

        this.titleEl.textContent = target.displayName || target.targetUin || "QQ 秀";
        this.subEl.textContent = "正在加载 2D QQ 秀…";
        this.dock?.setBadge("加载中…", "loading");
        this.showStageMessage("正在拉取 2D QQ 秀形象…", true);

        let profile: SuperQQShowProfileResult;
        try {
            profile = await siToolsApi.getSuperQQShowProfile({
                targetUin: target.targetUin,
                targetUid: target.targetUid,
                displayName: target.displayName,
                forceRefresh,
            });
        }
        catch (err) {
            if (myToken !== this.loadToken || this.disposed)
                return;
            rendererLog.warn(`getSuperQQShowProfile failed: ${String(err)}`);
            this.dock?.setBadge("加载失败", "error");
            this.showStageMessage("拉取 2D QQ 秀数据失败，请稍后重试");
            return;
        }

        if (myToken !== this.loadToken || this.disposed) {
            return;
        }

        this.currentProfile = profile;
        this.uinInput.value = profile.uin;
        this.titleEl.textContent = profile.displayName || profile.uin;
        this.likeBtn.disabled = !profile.uin;
        const canOpenNative = Boolean(
            this.currentOpenNativeProfile
            || document.querySelector(`.message-container[data-sitools-sqs-aio-uin="${profile.uin}"] .avatar-span`),
        );
        this.profileBtn.textContent = canOpenNative ? "查看资料" : "复制 QQ";

        const p2 = profile.profile2d;
        const chatClosed = p2.globalSwitch === 2 || p2.aioSwitch === 2;
        this.avatarStar.hidden = !p2.available;
        if (!p2.available) {
            this.subEl.textContent = `${profile.uin} · 未开通`;
        }
        else if (chatClosed) {
            this.subEl.textContent = `${profile.uin} · 聊天已隐藏`;
        }
        else {
            this.subEl.textContent = `QQ ${profile.uin}`;
        }

        this.dock?.setTitle(`QQ 秀 · ${profile.displayName || profile.uin}`);

        const isViewingSelf = !target.targetUin && !target.targetUid;
        this.myPillBtn.textContent = isViewingSelf ? "查其他 QQ 号 ›" : "查看我的 QQ 秀 ›";
        this.myPillBtn.onclick = () => {
            if (isViewingSelf) {
                this.toggleLookupBar(true);
            }
            else {
                void this.loadTarget({});
            }
        };

        const fallbackAvatarUrl = `https://q1.qlogo.cn/g?b=qq&nk=${profile.uin}&s=140`;
        const avatarCandidates = profile.avatarUrl && profile.avatarUrl !== fallbackAvatarUrl
            ? [fallbackAvatarUrl, profile.avatarUrl]
            : [fallbackAvatarUrl];
        void (async () => {
            for (const url of avatarCandidates) {
                try {
                    const res = await siToolsApi.fetchSuperQQShowImage({ url });
                    if (res.ok && res.dataUrl && myProfileToken === this.profileToken && !this.disposed) {
                        this.avatarImg.src = res.dataUrl;
                        break;
                    }
                }
                catch {}
            }
        })();

        if (!profile.ok) {
            this.dock?.setBadge(profile.packetLocked ? "需解锁" : "失败", "warn");
            this.showStageMessage(profile.error || "未能获取到该用户的 2D QQ 秀信息");
            return;
        }

        this.dock?.setBadge(p2.available ? "2D Spine" : "未开通", p2.available ? "success" : "warn");
        await this.render2DStage(profile);
    }

    private cycleStageBg(): void {
        const order: Array<"studio" | "dark" | "checker"> = ["studio", "dark", "checker"];
        const idx = order.indexOf(this.stageBg);
        this.stageBg = order[(idx + 1) % order.length]!;
        this.stageWrap.dataset.bg = this.stageBg;
    }

    private downloadPngDataUrl(dataUrl: string, suffix: string): void {
        const uin = this.currentProfile?.uin || "qqshow";
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `qqshow-2d-${uin}-${suffix}.png`;
        a.click();
        ui.toast("已导出透明 PNG", "success");
    }

    private renderDressDrawer(profile: SuperQQShowProfileResult): void {
        this.dressDrawer.replaceChildren();
        const p2 = profile.profile2d;
        const head = document.createElement("div");
        head.className = "sitools-sqs-dress-title";
        head.textContent = `2D Spine 4.2 · 装扮 ${p2.items.length} 件 · 动作 #${p2.actionId}${p2.items.some(i => i.aigcId) ? " · 含 AIGC 定制" : ""}`;
        this.dressDrawer.append(head);

        if (p2.items.length > 0) {
            const chips = document.createElement("div");
            chips.className = "sitools-sqs-chips";
            for (const it of p2.items) {
                const c = document.createElement("span");
                c.className = "sitools-sqs-chip";
                const label = PART_2D_LABELS[it.partType] || `槽位${it.partType}`;
                c.textContent = `${label} ${it.itemId}${it.aigcId ? " ✨AIGC" : ""}`;
                chips.append(c);
            }
            this.dressDrawer.append(chips);
        }
    }

    private renderRightRail(
        profile: SuperQQShowProfileResult,
        bundle: SuperQQShow2DBundleResult,
        player: Spine2DPlayer | null,
    ): void {
        this.railEl.replaceChildren();

        const makeRailBtn = (
            iconSvg: string,
            label: string,
            onClick: () => void,
            options?: { active?: boolean; count?: number; title?: string },
        ): HTMLButtonElement => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "sitools-sqs-rail-btn";
            if (options?.title) {
                b.title = options.title;
            }
            if (options?.active) {
                b.dataset.active = "1";
            }
            b.innerHTML = `${iconSvg}<span>${label}</span>`;
            if (options?.count && options.count > 0) {
                const badge = document.createElement("span");
                badge.className = "sitools-sqs-rail-count";
                badge.textContent = String(options.count);
                b.append(badge);
            }
            b.addEventListener("click", onClick);
            return b;
        };

        // 1. 装扮明细抽屉开关
        const dressBtn = makeRailBtn(
            ICON_WARDROBE,
            "装扮",
            () => {
                this.dressDrawerOpen = !this.dressDrawerOpen;
                this.dressDrawer.hidden = !this.dressDrawerOpen;
                dressBtn.dataset.active = this.dressDrawerOpen ? "1" : "0";
            },
            {
                active: this.dressDrawerOpen,
                count: profile.profile2d.items.length,
                title: "查看装扮部件与 AIGC 明细",
            },
        );
        this.railEl.append(dressBtn);

        // 2. 高清静图 / 实时动效切换
        const hasStatic = Boolean(bundle.hdImageDataUrl || bundle.firstFrameDataUrl);
        if (hasStatic && bundle.ok) {
            const hdBtn = makeRailBtn(
                ICON_IMAGE,
                this.show2dStaticOnly ? "动效" : "高清",
                () => {
                    this.show2dStaticOnly = !this.show2dStaticOnly;
                    void this.render2DStage(profile);
                },
                {
                    active: this.show2dStaticOnly,
                    title: this.show2dStaticOnly ? "切回 Spine 实时动效" : "查看官方高清静图",
                },
            );
            this.railEl.append(hdBtn);
        }

        // 3. 播放/暂停 & 复位（仅 Spine 模式下显示）
        if (player && !this.show2dStaticOnly) {
            const playBtn = makeRailBtn(
                player.isPlaying() ? ICON_PAUSE : ICON_PLAY,
                player.isPlaying() ? "暂停" : "播放",
                () => {
                    const next = !player.isPlaying();
                    this.userPaused = !next;
                    player.setPlaying(next);
                    playBtn.innerHTML = `${next ? ICON_PAUSE : ICON_PLAY}<span>${next ? "暂停" : "播放"}</span>`;
                    playBtn.dataset.active = next ? "0" : "1";
                },
                { title: "暂停或恢复 Spine 动画" },
            );
            const resetBtn = makeRailBtn(
                ICON_RESET,
                "复位",
                () => player.resetView(),
                { title: "复位缩放与位置" },
            );
            this.railEl.append(playBtn, resetBtn);
        }

        // 4. 背景切换
        const bgBtn = makeRailBtn(
            ICON_BG,
            "背景",
            () => this.cycleStageBg(),
            { title: "切换浅色 / 深色 / 透明棋盘格背景" },
        );
        this.railEl.append(bgBtn);
        this.railEl.hidden = false;
    }

    private async render2DStage(profile: SuperQQShowProfileResult): Promise<void> {
        const myToken = ++this.loadToken;
        this.destroyRenderers();

        if (!profile.profile2d.available) {
            this.showStageMessage("该用户暂未创建新版 2D QQ 秀形象");
            return;
        }

        this.renderDressDrawer(profile);
        this.showStageMessage(
            `正在加载 ${profile.profile2d.items.length} 件 2D 装扮部件…`,
            true,
        );

        let bundle = this.cached2dBundleUin === profile.uin ? this.cached2dBundle : null;
        if (!bundle) {
            try {
                bundle = await siToolsApi.getSuperQQShow2DBundle({
                    uin: profile.uin,
                    actionId: profile.profile2d.actionId,
                    items: profile.profile2d.items,
                    firstFrameIcon: profile.profile2d.firstFrameIcon,
                    hdImage: profile.profile2d.hdImage,
                });
            }
            catch (err) {
                if (myToken !== this.loadToken || this.disposed)
                    return;
                this.showStageMessage(`加载 2D 资源失败: ${String(err)}`);
                return;
            }
        }

        if (myToken !== this.loadToken || this.disposed) {
            return;
        }
        if (bundle.ok) {
            this.cached2dBundle = bundle;
            this.cached2dBundleUin = profile.uin;
        }

        if (!bundle.ok || this.show2dStaticOnly) {
            const staticSrc = bundle.hdImageDataUrl || bundle.firstFrameDataUrl;
            if (staticSrc) {
                this.render2DStaticPreview(profile, bundle, staticSrc);
                return;
            }
            this.showStageMessage(bundle.error || "Spine 4.2 骨架加载失败");
            return;
        }

        this.stageContent.replaceChildren();
        const canvas = document.createElement("canvas");
        canvas.className = "sitools-sqs-canvas";
        canvas.title = "点击重播动作 · 拖拽移动 · 滚轮缩放";
        this.stageContent.append(canvas);

        let player: Spine2DPlayer | null = null;
        try {
            player = new Spine2DPlayer(canvas, {
                autoPlay: this.config.autoPlayAnimation && !this.userPaused && !this.dock?.isMinimized(),
            });
            this.spinePlayer = player;
            await player.loadBundle(bundle);
            if (myToken !== this.loadToken || this.disposed) {
                player.dispose();
                if (this.spinePlayer === player)
                    this.spinePlayer = null;
                return;
            }
            if (this.dock?.isMinimized() || this.userPaused) {
                player.setPlaying(false);
            }

            const activePlayer = player;
            let dragging = false;
            let moved = false;
            let lastX = 0;
            let lastY = 0;
            canvas.addEventListener("pointerdown", e => {
                dragging = true;
                moved = false;
                lastX = e.clientX;
                lastY = e.clientY;
                canvas.setPointerCapture(e.pointerId);
            });
            canvas.addEventListener("pointermove", e => {
                if (!dragging)
                    return;
                const dx = e.clientX - lastX;
                const dy = e.clientY - lastY;
                if (Math.abs(dx) > 2 || Math.abs(dy) > 2)
                    moved = true;
                lastX = e.clientX;
                lastY = e.clientY;
                activePlayer.adjustPan(dx, dy);
            });
            canvas.addEventListener("pointerup", e => {
                dragging = false;
                try {
                    canvas.releasePointerCapture(e.pointerId);
                }
                catch {}
                if (!moved) {
                    activePlayer.replay();
                }
            });
            canvas.addEventListener("wheel", e => {
                e.preventDefault();
                activePlayer.adjustZoom(e.deltaY < 0 ? 0.14 : -0.14);
            }, { passive: false });

            this.exportBtn.disabled = false;
            this.renderRightRail(profile, bundle, activePlayer);
        }
        catch (err) {
            if (player) {
                player.dispose();
                if (this.spinePlayer === player) {
                    this.spinePlayer = null;
                }
            }
            if (myToken !== this.loadToken || this.disposed) {
                return;
            }
            rendererLog.warn(`Spine2DPlayer render error: ${String(err)}`);
            const staticSrc = bundle.hdImageDataUrl || bundle.firstFrameDataUrl;
            if (staticSrc) {
                this.render2DStaticPreview(profile, bundle, staticSrc);
            }
            else {
                this.showStageMessage(`Spine 4.2 渲染失败: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }

    private render2DStaticPreview(
        profile: SuperQQShowProfileResult,
        bundle: SuperQQShow2DBundleResult,
        dataUrl: string,
    ): void {
        this.destroyRenderers();
        this.currentStaticDataUrl = dataUrl;
        this.stageContent.replaceChildren();

        const img = document.createElement("img");
        img.className = "sitools-sqs-static-img";
        img.src = dataUrl;
        img.alt = "2D QQ 秀高清图";
        this.stageContent.append(img);

        this.exportBtn.disabled = false;
        this.renderRightRail(profile, bundle, null);
    }
}
