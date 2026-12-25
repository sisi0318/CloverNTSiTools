import type { CloverStyleHandle } from "clover:renderer";
import type { FloatingDockEdge, FloatingUiConfig, FloatingWindowPlacement } from "../../shared";

import { dom } from "clover:renderer";

export type DockEdge = FloatingDockEdge;
export type WindowPlacement = FloatingWindowPlacement;
export type DockBadgeTone = "idle" | "loading" | "success" | "warn" | "error";

export interface DockableControlsMountOptions {
    /** 挂载到现有 flex 操作区（兼容旧调用；若传入 before 且为关闭按钮则自动隐藏交由统一顶栏接管） */
    container?: HTMLElement;
    before?: Element | null;
    /** 弹窗内原有的关闭按钮（交由统一顶栏的关闭按钮接管，避免重复 ×） */
    closeButton?: HTMLElement | null;
    /** 旧版绝对定位挂载容器（同时作为统一顶栏插入的卡片宿主） */
    floatingIn?: HTMLElement;
    rightOffset?: number;
    topOffset?: number;
    /** 统一顶栏需要全宽撑开时的水平负边距（例如带内边距的紧凑卡片） */
    sheetBleedX?: number;
    /** 统一顶栏是否使用顶部浅色背景以无缝衔接白色顶栏 */
    sheetSurface?: "transparent" | "topbar";
    /** 拖拽移动与双击收折的标题栏元素 */
    dragHandle: HTMLElement;
}

export interface DockableWindowOptions {
    /** 窗口唯一标识（用于记忆展开停靠方位） */
    id: string;
    /** 收折胶囊显示的标题 */
    title: string;
    /** 14~16px SVG 图标 */
    iconSvg: string;
    /** 浮窗根节点（<dialog> 或固定定位容器） */
    element: HTMLElement;
    /** 关闭当前窗口回调 */
    onClose: () => void;
    /** 判断窗口当前是否打开 */
    isOpen?: () => boolean;
    /** 自定义按 Esc 的处理（例如空友爱看先关闭内部大图灯箱，默认调用 onClose） */
    onEscape?: () => void;
    /** 贴左 / 贴右抽屉宽度 */
    sideWidth?: string;
    /** 右下角浮窗宽度 */
    cornerWidth?: string;
    /** 紧凑弹窗（贴边时保持内容自然高度，不拉伸占满整屏高） */
    compact?: boolean;
    /** 首次打开时的默认位置 */
    defaultPlacement?: WindowPlacement;
    /** 收折/展开状态实际发生变化时触发（不会在拖拽移动时误触发） */
    onMinimizedChange?: (minimized: boolean) => void;
}

export interface DockableWindowHandle {
    mountControls: (opts: DockableControlsMountOptions) => void;
    open: () => void;
    minimize: () => void;
    restore: () => void;
    isMinimized: () => boolean;
    bringToFront: () => void;
    setPlacement: (placement: WindowPlacement) => void;
    getPlacement: () => WindowPlacement;
    setTitle: (title: string) => void;
    setBadge: (subtitle: string, tone?: DockBadgeTone) => void;
    notifyClosed: () => void;
    destroy: () => void;
}

const STYLE_ID = "clovernt-sitools-dockable-dialog-styles";
const STORAGE_KEY_DOCK_EDGE = "sitools:ui:dock-edge:v1";
const STORAGE_KEY_TRAY_POS = "sitools:ui:tray-pos:v1";
const STORAGE_KEY_PLACEMENT_PREFIX = "sitools:ui:placement:v1:";
const BASE_Z_INDEX = 9520;
const TRAY_Z_INDEX = 10120;
const POPOVER_Z_INDEX = 10140;

const ICON_MINIMIZE = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><path d="M3.8 8.5H12.2"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><path d="M4.2 4.2L11.8 11.8M11.8 4.2L4.2 11.8"/></svg>`;
const ICON_FOLD_DOWN = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.8 6.2L8 10.4L12.2 6.2"/></svg>`;
const ICON_POS_CENTER = `<svg viewBox="0 0 20 15" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="1.2" y="1.2" width="17.6" height="12.6" rx="2.6" opacity="0.55"/><rect x="5.4" y="3.8" width="9.2" height="7.4" rx="1.4" fill="currentColor" stroke="none"/></svg>`;
const ICON_POS_LEFT = `<svg viewBox="0 0 20 15" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="1.2" y="1.2" width="17.6" height="12.6" rx="2.6" opacity="0.55"/><rect x="3" y="3" width="6.2" height="9" rx="1.4" fill="currentColor" stroke="none"/></svg>`;
const ICON_POS_RIGHT = `<svg viewBox="0 0 20 15" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="1.2" y="1.2" width="17.6" height="12.6" rx="2.6" opacity="0.55"/><rect x="10.8" y="3" width="6.2" height="9" rx="1.4" fill="currentColor" stroke="none"/></svg>`;
const ICON_POS_BR = `<svg viewBox="0 0 20 15" width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="1.2" y="1.2" width="17.6" height="12.6" rx="2.6" opacity="0.55"/><rect x="9.6" y="6.8" width="7.4" height="5.2" rx="1.3" fill="currentColor" stroke="none"/></svg>`;

const DOCK_EDGE_LABELS: Record<DockEdge, string> = {
    "bottom-right": "右下角",
    "right": "右侧",
    "left": "左侧",
};

const DOCKABLE_CSS = `
/* ── Dockable floating dialogs (unified Mobile-QQ sheet chrome, draggable, side/corner dockable) ── */
dialog[data-sitools-dockable="1"][open],
[data-sitools-dockable="1"][data-sitools-dock-open="1"] {
    position: fixed !important;
    margin: 0 !important;
    inset: auto !important;
    border-radius: 20px !important;
    -electron-corner-smoothing: 100% !important;
    transition: opacity 0.14s ease;
}

dialog[data-sitools-dockable="1"][open] > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"] > :first-child {
    border-radius: 20px !important;
    -electron-corner-smoothing: 100% !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-placement="left"],
dialog[data-sitools-dockable="1"][open][data-sitools-placement="right"],
dialog[data-sitools-dockable="1"][open][data-sitools-placement="bottom-right"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="left"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="right"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="bottom-right"] {
    border-radius: 18px !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-placement="left"] > :first-child,
dialog[data-sitools-dockable="1"][open][data-sitools-placement="right"] > :first-child,
dialog[data-sitools-dockable="1"][open][data-sitools-placement="bottom-right"] > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="left"] > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="right"] > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="bottom-right"] > :first-child {
    border-radius: 18px !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-dragging="1"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-dragging="1"] {
    transition: none !important;
    user-select: none !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-minimized="1"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-minimized="1"] {
    display: none !important;
    pointer-events: none !important;
}

/* Center floating placement */
dialog[data-sitools-dockable="1"][open][data-sitools-placement="center"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="center"] {
    top: 50% !important;
    left: 50% !important;
    right: auto !important;
    bottom: auto !important;
    transform: translate(
        calc(-50% + var(--sitools-drag-x, 0px)),
        calc(-50% + var(--sitools-drag-y, 0px))
    ) !important;
}

/* Right side drawer placement */
dialog[data-sitools-dockable="1"][open][data-sitools-placement="right"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="right"] {
    top: 12px !important;
    right: 12px !important;
    bottom: 12px !important;
    left: auto !important;
    width: min(var(--sitools-dock-side-width, 460px), calc(100vw - 24px)) !important;
    max-width: calc(100vw - 24px) !important;
    height: calc(100vh - 24px) !important;
    max-height: calc(100vh - 24px) !important;
    transform: none !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-placement="right"][data-sitools-compact="1"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="right"][data-sitools-compact="1"] {
    top: 50% !important;
    bottom: auto !important;
    height: auto !important;
    max-height: calc(100vh - 36px) !important;
    transform: translateY(-50%) !important;
}

/* Left side drawer placement */
dialog[data-sitools-dockable="1"][open][data-sitools-placement="left"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="left"] {
    top: 12px !important;
    left: 12px !important;
    bottom: 12px !important;
    right: auto !important;
    width: min(var(--sitools-dock-side-width, 460px), calc(100vw - 24px)) !important;
    max-width: calc(100vw - 24px) !important;
    height: calc(100vh - 24px) !important;
    max-height: calc(100vh - 24px) !important;
    transform: none !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-placement="left"][data-sitools-compact="1"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="left"][data-sitools-compact="1"] {
    top: 50% !important;
    bottom: auto !important;
    height: auto !important;
    max-height: calc(100vh - 36px) !important;
    transform: translateY(-50%) !important;
}

/* Bottom-right corner panel placement */
dialog[data-sitools-dockable="1"][open][data-sitools-placement="bottom-right"],
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="bottom-right"] {
    top: auto !important;
    left: auto !important;
    right: 16px !important;
    bottom: 58px !important;
    width: min(var(--sitools-dock-corner-width, 430px), calc(100vw - 32px)) !important;
    max-width: calc(100vw - 32px) !important;
    height: auto !important;
    max-height: min(620px, calc(100vh - 84px)) !important;
    transform: none !important;
}

dialog[data-sitools-dockable="1"][open][data-sitools-placement="bottom-right"]:not([data-sitools-compact="1"]),
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="bottom-right"]:not([data-sitools-compact="1"]) {
    height: min(560px, calc(100vh - 84px)) !important;
}

/* Ensure inner card/shell fills height cleanly when docked */
dialog[data-sitools-dockable="1"][open][data-sitools-placement="right"]:not([data-sitools-compact="1"]) > :first-child,
dialog[data-sitools-dockable="1"][open][data-sitools-placement="left"]:not([data-sitools-compact="1"]) > :first-child,
dialog[data-sitools-dockable="1"][open][data-sitools-placement="bottom-right"]:not([data-sitools-compact="1"]) > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="right"]:not([data-sitools-compact="1"]) > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="left"]:not([data-sitools-compact="1"]) > :first-child,
[data-sitools-dockable="1"][data-sitools-dock-open="1"][data-sitools-placement="bottom-right"]:not([data-sitools-compact="1"]) > :first-child {
    width: 100% !important;
    max-width: 100% !important;
    height: 100% !important;
    max-height: 100% !important;
}

/* ── Unified top sheet grabber bar & compact window controls ── */
.sitools-dock-sheetbar {
    position: relative;
    z-index: 6;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    min-height: 28px;
    padding: 0 10px;
    flex-shrink: 0;
    cursor: grab;
    user-select: none;
    touch-action: none;
    box-sizing: border-box;
}

.sitools-dock-sheetbar:active {
    cursor: grabbing;
}

.sitools-dock-sheetbar[data-surface="topbar"] {
    background: var(--bg_top_light, #ffffff);
}

body[q-theme="dark"] .sitools-dock-sheetbar[data-surface="topbar"],
body.q-theme-tokens-dark .sitools-dock-sheetbar[data-surface="topbar"] {
    background: var(--bg_top_light, #242424);
}

.sitools-dock-grabber {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 76px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    cursor: grab;
    outline: none;
    -webkit-tap-highlight-color: transparent;
}

.sitools-dock-grabber:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--brand_standard, #0099ff) 65%, transparent);
    outline-offset: 1px;
}

.sitools-dock-grabber:active {
    cursor: grabbing;
}

.sitools-dock-grabber__bar {
    display: block;
    width: 38px;
    height: 4px;
    border-radius: 999px;
    background: rgba(128, 138, 156, 0.36);
    transition:
        width 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
        height 0.16s ease,
        background-color 0.16s ease;
}

.sitools-dock-grabber[data-docked="1"] .sitools-dock-grabber__bar {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 48%, rgba(128, 138, 156, 0.36));
}

.sitools-dock-grabber:hover .sitools-dock-grabber__bar,
.sitools-dock-grabber[data-active="1"] .sitools-dock-grabber__bar {
    width: 48px;
    height: 4.5px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 68%, rgba(128, 138, 156, 0.32));
}

[data-sitools-dragging="1"] .sitools-dock-grabber__bar {
    width: 52px;
    height: 4.5px;
    background: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-dock-grabber__bar,
body.q-theme-tokens-dark .sitools-dock-grabber__bar {
    background: rgba(255, 255, 255, 0.26);
}

body[q-theme="dark"] .sitools-dock-grabber:hover .sitools-dock-grabber__bar,
body.q-theme-tokens-dark .sitools-dock-grabber:hover .sitools-dock-grabber__bar,
body[q-theme="dark"] .sitools-dock-grabber[data-active="1"] .sitools-dock-grabber__bar,
body.q-theme-tokens-dark .sitools-dock-grabber[data-active="1"] .sitools-dock-grabber__bar {
    background: color-mix(in srgb, var(--brand_standard, #38bdf8) 78%, rgba(255, 255, 255, 0.25));
}

.sitools-dock-winbtns {
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    gap: 3px;
}

.sitools-dock-winbtn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--icon_primary, var(--text_secondary, rgba(15, 23, 42, 0.6)));
    opacity: 0.68;
    cursor: pointer;
    transition:
        background-color 0.14s ease,
        color 0.14s ease,
        opacity 0.14s ease,
        transform 0.12s ease;
}

.sitools-dock-sheetbar:hover .sitools-dock-winbtn {
    opacity: 0.96;
}

.sitools-dock-winbtn--min:hover {
    opacity: 1;
    background: var(--overlay_hover, rgba(15, 23, 42, 0.08));
    color: var(--text_primary, #111827);
}

.sitools-dock-winbtn--close:hover {
    opacity: 1;
    background: rgba(239, 68, 68, 0.14);
    color: #ef4444;
}

.sitools-dock-winbtn:active {
    transform: scale(0.9);
}

body[q-theme="dark"] .sitools-dock-winbtn,
body.q-theme-tokens-dark .sitools-dock-winbtn {
    color: rgba(255, 255, 255, 0.68);
}

body[q-theme="dark"] .sitools-dock-winbtn--min:hover,
body.q-theme-tokens-dark .sitools-dock-winbtn--min:hover {
    background: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.96);
}

body[q-theme="dark"] .sitools-dock-winbtn--close:hover,
body.q-theme-tokens-dark .sitools-dock-winbtn--close:hover {
    background: rgba(239, 68, 68, 0.22);
    color: #f87171;
}

/* Header drag affordance & replaced legacy close button */
[data-sitools-drag-handle="1"] {
    cursor: grab;
    user-select: none;
}

[data-sitools-drag-handle="1"]:active {
    cursor: grabbing;
}

[data-sitools-dockable="1"] [data-sitools-drag-handle="1"]:not([data-sitools-sheetbar="1"]) {
    padding-top: 4px !important;
}

[data-sitools-replaced-close="1"] {
    display: none !important;
}

/* ── Placement chooser floating glass capsule (iPadOS / QQNT single-row pill) ── */
.sitools-dock-popover {
    position: fixed;
    z-index: ${POPOVER_Z_INDEX};
    padding: 5px 6px;
    border-radius: 18px;
    -electron-corner-smoothing: 100%;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 94%, transparent));
    background-clip: padding-box;
    backdrop-filter: blur(28px) saturate(180%);
    -webkit-backdrop-filter: blur(28px) saturate(180%);
    box-shadow:
        var(--shadow_bg_middle_secondary, 0 8px 22px rgba(0, 0, 0, 0.14)),
        0 2px 6px rgba(0, 0, 0, 0.05),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.88));
    color: var(--text_primary, #1c1a28);
    display: inline-flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    transform-origin: center top;
    animation: sitools-dock-capsule-in 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.05);
}

body[q-theme="dark"] .sitools-dock-popover,
body.q-theme-tokens-dark .sitools-dock-popover {
    background: color-mix(in srgb, var(--bg_top_light, #24262b) 94%, transparent);
    border-color: rgba(255, 255, 255, 0.12);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    box-shadow:
        0 14px 36px rgba(0, 0, 0, 0.46),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
}

.sitools-dock-popover__group {
    display: inline-flex;
    align-items: center;
    gap: 2px;
}

.sitools-dock-popover__tile {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    width: 44px;
    height: 40px;
    padding: 0;
    border: none;
    border-radius: 12px;
    -electron-corner-smoothing: 100%;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    font-size: 10px;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    white-space: nowrap;
    transition:
        background-color 0.14s ease,
        color 0.14s ease,
        transform 0.12s ease;
}

.sitools-dock-popover__tile:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.055));
    color: var(--text_primary, #1c1a28);
}

.sitools-dock-popover__tile:active {
    transform: scale(0.93);
}

.sitools-dock-popover__tile[data-selected="1"] {
    background: var(--nt_brand_standard_2_20_2_alpha, color-mix(in srgb, var(--brand_standard, #0099ff) 16%, transparent));
    color: var(--brand_standard, #0099ff);
    font-weight: 600;
}

.sitools-dock-popover__tile--action {
    width: 40px;
}

.sitools-dock-popover__tile--danger:hover {
    background: var(--nt_feedback_error_2_10_2_alpha, rgba(239, 68, 68, 0.12));
    color: var(--icon_red, #ef4444);
}

body[q-theme="dark"] .sitools-dock-popover__tile,
body.q-theme-tokens-dark .sitools-dock-popover__tile {
    color: rgba(255, 255, 255, 0.72);
}

body[q-theme="dark"] .sitools-dock-popover__tile:hover,
body.q-theme-tokens-dark .sitools-dock-popover__tile:hover {
    background: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.96);
}

body[q-theme="dark"] .sitools-dock-popover__tile[data-selected="1"],
body.q-theme-tokens-dark .sitools-dock-popover__tile[data-selected="1"] {
    background: color-mix(in srgb, var(--brand_standard, #aea2ec) 22%, transparent);
    color: var(--brand_standard, #aea2ec);
}

body[q-theme="dark"] .sitools-dock-popover__tile--danger:hover,
body.q-theme-tokens-dark .sitools-dock-popover__tile--danger:hover {
    background: rgba(239, 68, 68, 0.2);
    color: #f87171;
}

.sitools-dock-popover__vsep {
    width: 1px;
    height: 22px;
    margin: 0 3px;
    background: var(--divider_standard, rgba(128, 128, 128, 0.16));
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-dock-popover__vsep,
body.q-theme-tokens-dark .sitools-dock-popover__vsep {
    background: rgba(255, 255, 255, 0.12);
}

@keyframes sitools-dock-capsule-in {
    from {
        opacity: 0;
        transform: translateY(-4px) scale(0.96);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

/* ── Magnetic edge snap & bottom fold preview overlay ── */
.sitools-dock-snap-guide {
    position: fixed;
    z-index: ${TRAY_Z_INDEX - 10};
    pointer-events: none;
    border-radius: 16px;
    border: 2px dashed color-mix(in srgb, var(--brand_standard, #0099ff) 75%, transparent);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2);
    transition: all 0.14s cubic-bezier(0.2, 0.8, 0.2, 1);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--brand_standard, #0099ff);
    font-size: 12.5px;
    font-weight: 600;
}

.sitools-dock-snap-guide[data-mode="minimize"] {
    border-style: solid;
    border-width: 1px;
    border-radius: 999px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 92%, transparent));
    background-clip: padding-box;
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 38%, rgba(0, 0, 0, 0.06));
    backdrop-filter: blur(24px) saturate(170%);
    -webkit-backdrop-filter: blur(24px) saturate(170%);
    box-shadow:
        var(--shadow_bg_middle_secondary, 0 8px 18px rgba(0, 0, 0, 0.14)),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.85));
    gap: 5px;
}

body[q-theme="dark"] .sitools-dock-snap-guide[data-mode="minimize"],
body.q-theme-tokens-dark .sitools-dock-snap-guide[data-mode="minimize"] {
    background: color-mix(in srgb, var(--bg_top_light, #24262b) 92%, transparent);
    border-color: color-mix(in srgb, var(--brand_standard, #38bdf8) 45%, rgba(255, 255, 255, 0.12));
}

/* ── Minimized dock tray (QQNT native frosted capsule & sleek edge-tuck dock tab) ── */
.sitools-dock-tray {
    position: fixed;
    z-index: ${TRAY_Z_INDEX};
    display: flex;
    flex-direction: column;
    gap: 8px;
    pointer-events: none;
    max-width: min(286px, calc(100vw - 16px));
}

.sitools-dock-tray[data-free="0"][data-edge="bottom-right"] {
    right: 16px;
    bottom: 64px;
    align-items: flex-end;
}

.sitools-dock-tray[data-free="0"][data-edge="right"] {
    right: 0;
    top: 50%;
    transform: translateY(-50%);
    align-items: flex-end;
}

.sitools-dock-tray[data-free="0"][data-edge="left"] {
    left: 0;
    top: 50%;
    transform: translateY(-50%);
    align-items: flex-start;
}

.sitools-dock-tray[data-free="1"] {
    align-items: flex-start;
}

.sitools-dock-tray[data-free="1"][data-edge="right"] {
    align-items: flex-end;
}

.sitools-dock-tray__list {
    display: flex;
    flex-direction: column;
    gap: 7px;
    align-items: inherit;
    pointer-events: none;
}

.sitools-dock-pill {
    pointer-events: auto;
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    max-width: 272px;
    padding: 0 13px 0 6px;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    border-radius: 999px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_90_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 88%, transparent));
    background-clip: padding-box;
    backdrop-filter: blur(24px) saturate(175%);
    -webkit-backdrop-filter: blur(24px) saturate(175%);
    box-shadow:
        var(--shadow_bg_top, 0 4px 12px rgba(0, 0, 0, 0.1)),
        0 1px 2px rgba(0, 0, 0, 0.04),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.85));
    color: var(--text_primary, #1c1a28);
    font-size: 12.5px;
    cursor: grab;
    user-select: none;
    touch-action: none;
    transition:
        padding 0.2s cubic-bezier(0.2, 0.8, 0.2, 1),
        gap 0.2s cubic-bezier(0.2, 0.8, 0.2, 1),
        box-shadow 0.18s ease,
        background-color 0.16s ease,
        border-color 0.16s ease,
        border-radius 0.18s ease;
    animation: sitools-dock-pop-in 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.sitools-dock-pill:hover {
    padding-right: 7px;
    background: var(--bg_top_light, #ffffff);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 28%, rgba(0, 0, 0, 0.06));
    box-shadow:
        var(--shadow_bg_middle_secondary, 0 8px 18px rgba(0, 0, 0, 0.14)),
        0 1px 3px rgba(0, 0, 0, 0.05),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.92));
}

.sitools-dock-tray[data-dragging="1"] .sitools-dock-pill {
    cursor: grabbing;
    transition: none;
    background: var(--bg_top_light, #ffffff);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 40%, rgba(0, 0, 0, 0.08));
    box-shadow:
        0 12px 28px rgba(15, 23, 42, 0.18),
        0 2px 6px rgba(15, 23, 42, 0.08),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.9);
}

/* Flush edge grip hint (visible only when tucked against left/right edge) */
.sitools-dock-pill__grip {
    display: none;
    width: 2.5px;
    height: 14px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 32%, rgba(128, 138, 156, 0.34));
    flex-shrink: 0;
    transition: background-color 0.16s ease, height 0.16s ease;
}

.sitools-dock-pill:hover .sitools-dock-pill__grip {
    height: 16px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 72%, rgba(128, 138, 156, 0.25));
}

/* Flush left / right edge: refined QQNT frosted ear-tab at rest, glides open smoothly on hover */
.sitools-dock-tray[data-edge="right"] .sitools-dock-pill {
    height: 36px;
    border-radius: 18px 0 0 18px;
    border-right: none;
    padding: 0 5px 0 6px;
    gap: 0;
}

.sitools-dock-tray[data-edge="left"] .sitools-dock-pill {
    height: 36px;
    border-radius: 0 18px 18px 0;
    border-left: none;
    padding: 0 6px 0 5px;
    gap: 0;
}

.sitools-dock-tray[data-edge="right"] .sitools-dock-pill__grip,
.sitools-dock-tray[data-edge="left"] .sitools-dock-pill__grip {
    display: block;
}

.sitools-dock-tray[data-edge="right"]:not([data-dragging="1"]) .sitools-dock-pill:not(:hover) .sitools-dock-pill__grip {
    margin-left: 5px;
}

.sitools-dock-tray[data-edge="left"] .sitools-dock-pill__grip {
    order: -1;
}

.sitools-dock-tray[data-edge="left"]:not([data-dragging="1"]) .sitools-dock-pill:not(:hover) .sitools-dock-pill__grip {
    margin-right: 5px;
}

.sitools-dock-tray[data-edge="right"]:not([data-dragging="1"]) .sitools-dock-pill:not(:hover) .sitools-dock-pill__text,
.sitools-dock-tray[data-edge="left"]:not([data-dragging="1"]) .sitools-dock-pill:not(:hover) .sitools-dock-pill__text {
    max-width: 0;
    opacity: 0;
    margin: 0;
}

.sitools-dock-tray[data-edge="right"]:not([data-dragging="1"]) .sitools-dock-pill:not(:hover) .sitools-dock-pill__close,
.sitools-dock-tray[data-edge="left"]:not([data-dragging="1"]) .sitools-dock-pill:not(:hover) .sitools-dock-pill__close {
    margin-left: 0;
}

.sitools-dock-tray[data-edge="right"] .sitools-dock-pill:hover,
.sitools-dock-tray[data-edge="right"][data-dragging="1"] .sitools-dock-pill {
    gap: 7px;
    padding: 0 6px 0 7px;
}

.sitools-dock-tray[data-edge="left"] .sitools-dock-pill:hover,
.sitools-dock-tray[data-edge="left"][data-dragging="1"] .sitools-dock-pill {
    gap: 7px;
    padding: 0 8px 0 6px;
}

body[q-theme="dark"] .sitools-dock-pill,
body.q-theme-tokens-dark .sitools-dock-pill {
    background: color-mix(in srgb, var(--bg_top_light, #1f2228) 84%, transparent);
    border-color: rgba(255, 255, 255, 0.11);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    box-shadow:
        0 6px 18px rgba(0, 0, 0, 0.36),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.12);
}

body[q-theme="dark"] .sitools-dock-pill:hover,
body.q-theme-tokens-dark .sitools-dock-pill:hover {
    background: color-mix(in srgb, var(--bg_top_light, #282c34) 96%, transparent);
    border-color: color-mix(in srgb, var(--brand_standard, #aea2ec) 36%, rgba(255, 255, 255, 0.12));
    box-shadow:
        0 10px 24px rgba(0, 0, 0, 0.44),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.16);
}

.sitools-dock-pill[data-pulse="1"] {
    animation: sitools-dock-pulse 1.2s ease-out 2;
}

.sitools-dock-pill__icon {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--nt_brand_standard_2_10_2_alpha, color-mix(in srgb, var(--brand_standard, #0099ff) 13%, transparent));
    color: var(--brand_standard, #0099ff);
    flex-shrink: 0;
    transition: background-color 0.16s ease, transform 0.16s ease;
}

.sitools-dock-pill:hover .sitools-dock-pill__icon {
    background: var(--nt_brand_standard_2_20_2_alpha, color-mix(in srgb, var(--brand_standard, #0099ff) 19%, transparent));
}

.sitools-dock-pill__icon svg {
    width: 14px;
    height: 14px;
    display: block;
}

.sitools-dock-pill__dot {
    position: absolute;
    right: -1px;
    bottom: -1px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 1.5px solid var(--bg_top_light, #ffffff);
    box-sizing: border-box;
    display: none;
}

body[q-theme="dark"] .sitools-dock-pill__dot,
body.q-theme-tokens-dark .sitools-dock-pill__dot {
    border-color: var(--bg_top_light, #1f2228);
}

.sitools-dock-pill[data-tone="loading"] .sitools-dock-pill__dot {
    display: block;
    background: var(--brand_standard, #0099ff);
    animation: sitools-dock-blink 0.9s ease-in-out infinite;
}

.sitools-dock-pill[data-tone="success"] .sitools-dock-pill__dot {
    display: block;
    background: #10b981;
}

.sitools-dock-pill[data-tone="warn"] .sitools-dock-pill__dot {
    display: block;
    background: #f59e0b;
}

.sitools-dock-pill[data-tone="error"] .sitools-dock-pill__dot {
    display: block;
    background: var(--icon_red, #ef4444);
}

.sitools-dock-pill__text {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 196px;
    overflow: hidden;
    line-height: 1.2;
    transition: max-width 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.16s ease;
}

.sitools-dock-pill__title {
    font-size: 12.5px;
    font-weight: 500;
    letter-spacing: -0.01em;
    color: var(--text_primary, #1c1a28);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* QQNT .q-tag 风格微型状态徽章，避免与标题中点冲突 */
.sitools-dock-pill__sub {
    display: inline-flex;
    align-items: center;
    height: 17px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--fill_standard_secondary, rgba(0, 0, 0, 0.055));
    font-size: 10px;
    font-weight: 500;
    line-height: 1;
    color: var(--text_secondary, #797586);
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex-shrink: 0;
}

.sitools-dock-pill[data-tone="loading"] .sitools-dock-pill__sub {
    background: var(--nt_brand_standard_2_10_2_alpha, color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent));
    color: var(--brand_standard, #0099ff);
}

.sitools-dock-pill[data-tone="success"] .sitools-dock-pill__sub {
    background: rgba(16, 185, 129, 0.12);
    color: #059669;
}

.sitools-dock-pill[data-tone="warn"] .sitools-dock-pill__sub {
    background: rgba(245, 158, 11, 0.14);
    color: #d97706;
}

.sitools-dock-pill[data-tone="error"] .sitools-dock-pill__sub {
    background: var(--nt_feedback_error_2_10_2_alpha, rgba(239, 68, 68, 0.12));
    color: var(--icon_red, #ef4444);
}

body[q-theme="dark"] .sitools-dock-pill[data-tone="success"] .sitools-dock-pill__sub,
body.q-theme-tokens-dark .sitools-dock-pill[data-tone="success"] .sitools-dock-pill__sub {
    color: #34d399;
}

body[q-theme="dark"] .sitools-dock-pill[data-tone="warn"] .sitools-dock-pill__sub,
body.q-theme-tokens-dark .sitools-dock-pill[data-tone="warn"] .sitools-dock-pill__sub {
    color: #fbbf24;
}

.sitools-dock-pill__sub:empty {
    display: none;
}

.sitools-dock-pill__close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 0;
    height: 20px;
    margin-left: -7px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--text_secondary, #797586);
    cursor: pointer;
    flex-shrink: 0;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    transition:
        width 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
        margin-left 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
        opacity 0.14s ease,
        background-color 0.12s ease,
        color 0.12s ease;
}

.sitools-dock-tray:not([data-dragging="1"]) .sitools-dock-pill:hover .sitools-dock-pill__close {
    width: 20px;
    margin-left: 0;
    opacity: 0.78;
    pointer-events: auto;
}

.sitools-dock-pill__close:hover {
    opacity: 1 !important;
    background: var(--nt_feedback_error_2_10_2_alpha, rgba(239, 68, 68, 0.14));
    color: var(--icon_red, #ef4444);
}

@keyframes sitools-dock-pop-in {
    from {
        opacity: 0;
        transform: scale(0.95);
    }
    to {
        opacity: 1;
        transform: scale(1);
    }
}

@keyframes sitools-dock-blink {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.4; transform: scale(0.82); }
}

@keyframes sitools-dock-pulse {
    0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--brand_standard, #0099ff) 55%, transparent); }
    100% { box-shadow: 0 0 0 10px transparent; }
}
`;

type SnapTarget = WindowPlacement | "minimize";

interface ManagedWindow {
    id: string;
    title: string;
    subtitle: string;
    tone: DockBadgeTone;
    iconSvg: string;
    element: HTMLElement;
    onClose: () => void;
    isOpen: () => boolean;
    onEscape: () => void;
    onMinimizedChange?: (minimized: boolean) => void;
    compact: boolean;
    minimized: boolean;
    placement: WindowPlacement;
    dragX: number;
    dragY: number;
    zIndex: number;
    sheetBarEl: HTMLDivElement | null;
    grabberBtn: HTMLButtonElement | null;
    minimizeBtn: HTMLButtonElement | null;
    closeBtn: HTMLButtonElement | null;
    replacedCloseEl: HTMLElement | null;
    pillEl: HTMLDivElement | null;
    sheetDragCleanup: (() => void) | null;
    dragCleanup: (() => void) | null;
    abortDrag: (() => void) | null;
    abortPillDrag: (() => void) | null;
    elementPointerListener: (ev: PointerEvent) => void;
    dockActionListener: (ev: Event) => void;
    destroy: () => void;
    destroyed: boolean;
}

let styleHandle: CloverStyleHandle | null = null;
let dockTrayEl: HTMLDivElement | null = null;
let dockListEl: HTMLDivElement | null = null;
let popoverEl: HTMLDivElement | null = null;
let popoverOwnerId = "";
let snapGuideEl: HTMLDivElement | null = null;
let lastSnapGuideTarget: SnapTarget | null = null;
let topZIndex = BASE_Z_INDEX;
let globalKeyListener: ((ev: KeyboardEvent) => void) | null = null;
let globalPointerDownListener: ((ev: PointerEvent) => void) | null = null;
let globalResizeListener: (() => void) | null = null;

const managedWindows = new Set<ManagedWindow>();

interface FreeTrayPos {
    x: number;
    y: number;
    snap?: "left" | "right" | "none";
}

function loadDockEdge(): DockEdge {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY_DOCK_EDGE);
        if (raw === "bottom-right" || raw === "right" || raw === "left") {
            return raw;
        }
    }
    catch {}
    return "bottom-right";
}

function saveDockEdge(edge: DockEdge): void {
    try {
        window.localStorage.setItem(STORAGE_KEY_DOCK_EDGE, edge);
    }
    catch {}
}

function loadFreeTrayPos(): FreeTrayPos | null {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY_TRAY_POS);
        if (!raw) {
            return null;
        }
        const parsed = JSON.parse(raw) as Partial<FreeTrayPos>;
        if (
            typeof parsed.x === "number" && Number.isFinite(parsed.x)
            && typeof parsed.y === "number" && Number.isFinite(parsed.y)
        ) {
            const snap = parsed.snap === "left" || parsed.snap === "right" ? parsed.snap : "none";
            return { x: parsed.x, y: parsed.y, snap };
        }
    }
    catch {}
    return null;
}

function saveFreeTrayPos(pos: FreeTrayPos | null): void {
    try {
        if (pos) {
            window.localStorage.setItem(STORAGE_KEY_TRAY_POS, JSON.stringify(pos));
        }
        else {
            window.localStorage.removeItem(STORAGE_KEY_TRAY_POS);
        }
    }
    catch {}
}

function loadWindowPlacement(id: string, fallback: WindowPlacement): WindowPlacement {
    try {
        const raw = window.localStorage.getItem(`${STORAGE_KEY_PLACEMENT_PREFIX}${id}`);
        if (raw === "center" || raw === "right" || raw === "left" || raw === "bottom-right") {
            return raw;
        }
    }
    catch {}
    return fallback;
}

function saveWindowPlacement(id: string, placement: WindowPlacement): void {
    try {
        window.localStorage.setItem(`${STORAGE_KEY_PLACEMENT_PREFIX}${id}`, placement);
    }
    catch {}
}

function clearAllWindowPlacementOverrides(): void {
    try {
        const toRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
            const key = window.localStorage.key(i);
            if (key?.startsWith(STORAGE_KEY_PLACEMENT_PREFIX)) {
                toRemove.push(key);
            }
        }
        for (const key of toRemove) {
            window.localStorage.removeItem(key);
        }
    }
    catch {}
}

let currentDockEdge: DockEdge = loadDockEdge();
let globalDefaultPlacement: WindowPlacement = "center";
let freeTrayPos: FreeTrayPos | null = loadFreeTrayPos();
let hasAppliedConfig = false;

function ensureGlobalDockRuntime(): void {
    if (!styleHandle) {
        styleHandle = dom.injectStyle(DOCKABLE_CSS, {
            id: STYLE_ID,
            kinds: ["main", "chat", "guild", "record", "setting"],
        });
    }

    if (!globalKeyListener) {
        globalKeyListener = (ev: KeyboardEvent): void => {
            if (ev.key !== "Escape" || ev.isComposing || ev.keyCode === 229) {
                return;
            }
            if (popoverEl) {
                ev.preventDefault();
                ev.stopPropagation();
                closePlacementPopover();
                return;
            }
            const topWin = findTopmostVisibleWindow();
            if (!topWin) {
                return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            topWin.onEscape();
        };
        window.addEventListener("keydown", globalKeyListener, true);
    }

    if (!globalPointerDownListener) {
        globalPointerDownListener = (ev: PointerEvent): void => {
            if (!popoverEl) {
                return;
            }
            const target = ev.target as Node | null;
            if (target && popoverEl.contains(target)) {
                return;
            }
            for (const win of managedWindows) {
                if (win.id === popoverOwnerId && win.grabberBtn && target && win.grabberBtn.contains(target)) {
                    return;
                }
            }
            closePlacementPopover();
        };
        document.addEventListener("pointerdown", globalPointerDownListener, true);
    }

    if (!globalResizeListener) {
        globalResizeListener = (): void => {
            closePlacementPopover();
            for (const win of managedWindows) {
                if (!win.minimized && win.placement === "center" && win.isOpen()) {
                    clampDragOffsets(win);
                    applyWindowLayout(win);
                }
            }
            if (dockTrayEl && freeTrayPos) {
                applyDockTrayPosition(dockTrayEl);
            }
        };
        window.addEventListener("resize", globalResizeListener);
    }
}

function findTopmostVisibleWindow(): ManagedWindow | null {
    let best: ManagedWindow | null = null;
    for (const win of managedWindows) {
        if (win.destroyed || win.minimized || !win.isOpen()) {
            continue;
        }
        if (!best || win.zIndex > best.zIndex) {
            best = win;
        }
    }
    return best;
}

function closePlacementPopover(): void {
    popoverEl?.remove();
    popoverEl = null;
    popoverOwnerId = "";
    for (const win of managedWindows) {
        if (win.grabberBtn) {
            win.grabberBtn.dataset.active = "0";
            win.grabberBtn.dataset.docked = win.placement !== "center" ? "1" : "0";
        }
    }
}

function showSnapGuide(target: SnapTarget | null): void {
    const normalized = target && target !== "center" ? target : null;
    if (normalized === lastSnapGuideTarget) {
        return;
    }
    lastSnapGuideTarget = normalized;
    if (!normalized) {
        snapGuideEl?.remove();
        snapGuideEl = null;
        return;
    }
    if (!snapGuideEl) {
        snapGuideEl = document.createElement("div");
        snapGuideEl.className = "sitools-dock-snap-guide";
        document.body.append(snapGuideEl);
    }
    snapGuideEl.dataset.mode = normalized;
    if (normalized === "minimize") {
        snapGuideEl.innerHTML = `${ICON_FOLD_DOWN}<span>松手收折为胶囊</span>`;
        snapGuideEl.style.cssText = "left:50%;bottom:18px;top:auto;right:auto;transform:translateX(-50%);padding:0 18px;height:36px;width:auto;";
    }
    else if (normalized === "left") {
        snapGuideEl.textContent = "";
        snapGuideEl.style.cssText = "top:12px;left:12px;bottom:12px;right:auto;width:min(440px,42vw);height:auto;";
    }
    else if (normalized === "right") {
        snapGuideEl.textContent = "";
        snapGuideEl.style.cssText = "top:12px;right:12px;bottom:12px;left:auto;width:min(440px,42vw);height:auto;";
    }
    else {
        snapGuideEl.textContent = "";
        snapGuideEl.style.cssText = "right:16px;bottom:58px;top:auto;left:auto;width:min(420px,44vw);height:min(480px,56vh);";
    }
}

function clampDragOffsets(win: ManagedWindow, cachedHalfW?: number, cachedHalfH?: number): void {
    let halfW = cachedHalfW;
    let halfH = cachedHalfH;
    if (halfW === undefined || halfH === undefined) {
        const rect = win.element.getBoundingClientRect();
        halfW = Math.max(120, rect.width / 2);
        halfH = Math.max(80, rect.height / 2);
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxOffsetX = Math.max(40, vw / 2 - 48);
    const maxOffsetY = Math.max(40, vh / 2 - 48);
    const limitX = Math.max(0, Math.min(maxOffsetX, vw / 2 - Math.min(halfW, vw / 2) + 80));
    const limitY = Math.max(0, Math.min(maxOffsetY, vh / 2 - Math.min(halfH, vh / 2) + 60));
    win.dragX = Math.max(-limitX, Math.min(limitX, win.dragX));
    win.dragY = Math.max(-limitY, Math.min(limitY, win.dragY));
}

function setDatasetIfChanged(el: HTMLElement, key: string, val: string): void {
    if (el.dataset[key] !== val) {
        el.dataset[key] = val;
    }
}

function applyWindowLayout(win: ManagedWindow): void {
    setDatasetIfChanged(win.element, "sitoolsDockable", "1");
    setDatasetIfChanged(win.element, "sitoolsDockId", win.id);
    setDatasetIfChanged(win.element, "sitoolsDockTitle", win.title);
    setDatasetIfChanged(win.element, "sitoolsPlacement", win.placement);
    setDatasetIfChanged(win.element, "sitoolsMinimized", win.minimized ? "1" : "0");
    if (win.compact) {
        setDatasetIfChanged(win.element, "sitoolsCompact", "1");
    }
    const nextZ = String(win.zIndex);
    if (win.element.style.zIndex !== nextZ) {
        win.element.style.zIndex = nextZ;
    }
    const nextX = `${Math.round(win.dragX)}px`;
    const nextY = `${Math.round(win.dragY)}px`;
    if (win.element.style.getPropertyValue("--sitools-drag-x") !== nextX) {
        win.element.style.setProperty("--sitools-drag-x", nextX);
    }
    if (win.element.style.getPropertyValue("--sitools-drag-y") !== nextY) {
        win.element.style.setProperty("--sitools-drag-y", nextY);
    }

    if (win.minimizeBtn) {
        const edgeLabel = DOCK_EDGE_LABELS[currentDockEdge];
        const nextTitle = `收折到${edgeLabel}（双击顶栏或拖至底边也可收折）`;
        const nextAria = `收折到${edgeLabel}`;
        if (win.minimizeBtn.title !== nextTitle) {
            win.minimizeBtn.title = nextTitle;
        }
        if (win.minimizeBtn.getAttribute("aria-label") !== nextAria) {
            win.minimizeBtn.setAttribute("aria-label", nextAria);
        }
    }
    if (win.grabberBtn) {
        setDatasetIfChanged(win.grabberBtn, "active", popoverEl && popoverOwnerId === win.id ? "1" : "0");
        setDatasetIfChanged(win.grabberBtn, "docked", win.placement !== "center" ? "1" : "0");
    }
}

function applyDockTrayPosition(tray: HTMLDivElement): void {
    if (!freeTrayPos) {
        tray.dataset.free = "0";
        tray.dataset.edge = currentDockEdge;
        tray.style.left = "";
        tray.style.top = "";
        tray.style.right = "";
        tray.style.bottom = "";
        tray.style.transform = "";
        return;
    }

    const rect = tray.getBoundingClientRect();
    const width = rect.width || 140;
    const height = rect.height || 34;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isDragging = tray.dataset.dragging === "1";
    const clampedY = Math.max(8, Math.min(vh - height - 8, freeTrayPos.y));

    if (!isDragging && freeTrayPos.snap === "right") {
        freeTrayPos = { x: Math.max(0, vw - width), y: clampedY, snap: "right" };
        tray.dataset.free = "1";
        tray.dataset.edge = "right";
        tray.style.left = "auto";
        tray.style.right = "0";
        tray.style.top = `${Math.round(clampedY)}px`;
        tray.style.bottom = "auto";
        tray.style.transform = "none";
        return;
    }

    if (!isDragging && freeTrayPos.snap === "left") {
        freeTrayPos = { x: 0, y: clampedY, snap: "left" };
        tray.dataset.free = "1";
        tray.dataset.edge = "left";
        tray.style.left = "0";
        tray.style.right = "auto";
        tray.style.top = `${Math.round(clampedY)}px`;
        tray.style.bottom = "auto";
        tray.style.transform = "none";
        return;
    }

    const clampedX = Math.max(0, Math.min(vw - width, freeTrayPos.x));
    freeTrayPos = { x: clampedX, y: clampedY, snap: isDragging ? "none" : (freeTrayPos.snap ?? "none") };

    const flushRight = !isDragging && clampedX + width >= vw - 4;
    const flushLeft = !isDragging && clampedX <= 4;
    tray.dataset.free = "1";
    tray.dataset.edge = isDragging
        ? "free"
        : flushLeft
            ? "left"
            : flushRight
                ? "right"
                : "free";
    if (flushRight) {
        tray.style.left = "auto";
        tray.style.right = "0";
    }
    else if (flushLeft) {
        tray.style.left = "0";
        tray.style.right = "auto";
    }
    else {
        tray.style.left = `${Math.round(clampedX)}px`;
        tray.style.right = "auto";
    }
    tray.style.top = `${Math.round(clampedY)}px`;
    tray.style.bottom = "auto";
    tray.style.transform = "none";
}

export function applyDockConfig(cfg: FloatingUiConfig): void {
    const edgeChanged = hasAppliedConfig && cfg.dockEdge !== currentDockEdge;
    const placementChanged = hasAppliedConfig && cfg.defaultPlacement !== globalDefaultPlacement;
    hasAppliedConfig = true;

    currentDockEdge = cfg.dockEdge;
    globalDefaultPlacement = cfg.defaultPlacement;
    saveDockEdge(cfg.dockEdge);

    if (edgeChanged) {
        freeTrayPos = null;
        saveFreeTrayPos(null);
    }

    if (placementChanged) {
        clearAllWindowPlacementOverrides();
        for (const win of managedWindows) {
            if (!win.destroyed) {
                win.placement = cfg.defaultPlacement;
                win.dragX = 0;
                win.dragY = 0;
                applyWindowLayout(win);
            }
        }
    }
    else {
        for (const win of managedWindows) {
            if (!win.destroyed) {
                applyWindowLayout(win);
            }
        }
    }

    if (dockTrayEl) {
        applyDockTrayPosition(dockTrayEl);
    }
}

function ensureDockTray(): HTMLDivElement {
    if (dockTrayEl && dockTrayEl.isConnected) {
        applyDockTrayPosition(dockTrayEl);
        return dockTrayEl;
    }
    const tray = document.createElement("div");
    tray.className = "sitools-dock-tray";

    const list = document.createElement("div");
    list.className = "sitools-dock-tray__list";

    tray.append(list);
    document.body.append(tray);
    dockTrayEl = tray;
    dockListEl = list;
    applyDockTrayPosition(tray);
    return tray;
}

function cleanupDockTrayIfEmpty(): void {
    if (!dockTrayEl || !dockListEl) {
        return;
    }
    if (dockListEl.childElementCount === 0) {
        dockTrayEl.remove();
        dockTrayEl = null;
        dockListEl = null;
    }
}

function buildMinimizedPill(win: ManagedWindow): HTMLDivElement {
    const pill = document.createElement("div");
    pill.className = "sitools-dock-pill";
    pill.dataset.tone = win.tone;
    pill.title = `左键展开 · 按住任意拖动 · 中键关闭 · 右键复位「${win.title}」`;

    const iconWrap = document.createElement("span");
    iconWrap.className = "sitools-dock-pill__icon";
    iconWrap.innerHTML = win.iconSvg;
    const dot = document.createElement("span");
    dot.className = "sitools-dock-pill__dot";
    iconWrap.append(dot);

    const textWrap = document.createElement("div");
    textWrap.className = "sitools-dock-pill__text";
    const titleEl = document.createElement("span");
    titleEl.className = "sitools-dock-pill__title";
    titleEl.textContent = win.title;
    const subEl = document.createElement("span");
    subEl.className = "sitools-dock-pill__sub";
    subEl.textContent = win.subtitle;
    textWrap.append(titleEl, subEl);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sitools-dock-pill__close";
    closeBtn.title = "关闭";
    closeBtn.setAttribute("aria-label", `关闭${win.title}`);
    closeBtn.innerHTML = ICON_CLOSE;
    closeBtn.addEventListener("pointerdown", ev => ev.stopPropagation());
    closeBtn.addEventListener("click", ev => {
        ev.stopPropagation();
        win.onClose();
    });

    const grip = document.createElement("span");
    grip.className = "sitools-dock-pill__grip";
    grip.setAttribute("aria-hidden", "true");

    pill.append(iconWrap, textWrap, closeBtn, grip);

    // Middle-click to close quickly, right-click to reset to default edge
    pill.addEventListener("auxclick", ev => {
        if (ev.button === 1) {
            ev.preventDefault();
            ev.stopPropagation();
            win.onClose();
        }
    });
    pill.addEventListener("contextmenu", ev => {
        ev.preventDefault();
        ev.stopPropagation();
        freeTrayPos = null;
        saveFreeTrayPos(null);
        if (dockTrayEl) {
            applyDockTrayPosition(dockTrayEl);
        }
    });

    // Click to restore, or drag freely to any coordinate inside viewport
    let dragging = false;
    let moved = false;
    let startClientX = 0;
    let startClientY = 0;
    let originLeft = 0;
    let originTop = 0;
    let pillRafId = 0;
    let pendingClientX = 0;
    let pendingClientY = 0;

    pill.addEventListener("pointerdown", ev => {
        if (ev.button !== 0 || closeBtn.contains(ev.target as Node) || !dockTrayEl) {
            return;
        }
        const trayRect = dockTrayEl.getBoundingClientRect();
        dragging = true;
        moved = false;
        startClientX = ev.clientX;
        startClientY = ev.clientY;
        originLeft = trayRect.left;
        originTop = trayRect.top;
        try {
            pill.setPointerCapture(ev.pointerId);
        }
        catch {}
    });

    const flushPillDrag = (): void => {
        pillRafId = 0;
        if (!dragging || !moved || !dockTrayEl) {
            return;
        }
        const dx = pendingClientX - startClientX;
        const dy = pendingClientY - startClientY;
        freeTrayPos = {
            x: originLeft + dx,
            y: originTop + dy,
            snap: "none",
        };
        applyDockTrayPosition(dockTrayEl);
    };

    pill.addEventListener("pointermove", ev => {
        if (!dragging || !dockTrayEl) {
            return;
        }
        pendingClientX = ev.clientX;
        pendingClientY = ev.clientY;
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        if (!moved && Math.hypot(dx, dy) > 4) {
            moved = true;
            dockTrayEl.dataset.dragging = "1";
            // 贴边胶囊初次拖动时展开宽度会变化，重新锚定光标与胶囊左上角偏移避免跳变
            const expandedRect = dockTrayEl.getBoundingClientRect();
            originLeft = Math.min(originLeft, window.innerWidth - expandedRect.width);
        }
        if (moved && !pillRafId) {
            pillRafId = window.requestAnimationFrame(flushPillDrag);
        }
    });

    const abortPillDrag = (): void => {
        if (pillRafId) {
            window.cancelAnimationFrame(pillRafId);
            pillRafId = 0;
        }
        dragging = false;
        moved = false;
        if (dockTrayEl) {
            delete dockTrayEl.dataset.dragging;
        }
    };
    win.abortPillDrag = abortPillDrag;

    const finishDrag = (ev: PointerEvent, cancelled: boolean): void => {
        if (!dragging) {
            return;
        }
        if (!cancelled && moved) {
            pendingClientX = ev.clientX;
            pendingClientY = ev.clientY;
            if (pillRafId) {
                window.cancelAnimationFrame(pillRafId);
                pillRafId = 0;
            }
            flushPillDrag();
        }
        else if (pillRafId) {
            window.cancelAnimationFrame(pillRafId);
            pillRafId = 0;
        }
        dragging = false;
        const tray = dockTrayEl;
        if (tray) {
            delete tray.dataset.dragging;
        }
        try {
            if (pill.hasPointerCapture(ev.pointerId)) {
                pill.releasePointerCapture(ev.pointerId);
            }
        }
        catch {}
        if (!cancelled && moved && freeTrayPos && tray) {
            const rect = tray.getBoundingClientRect();
            const vw = window.innerWidth;
            const snap: "left" | "right" | "none" = freeTrayPos.x <= 16
                ? "left"
                : freeTrayPos.x + rect.width >= vw - 16
                    ? "right"
                    : "none";
            freeTrayPos = { x: freeTrayPos.x, y: freeTrayPos.y, snap };
            applyDockTrayPosition(tray);
            saveFreeTrayPos(freeTrayPos);
            return;
        }
        if (!cancelled && !moved) {
            restoreManagedWindow(win);
        }
    };

    pill.addEventListener("pointerup", ev => finishDrag(ev, false));
    pill.addEventListener("pointercancel", ev => finishDrag(ev, true));
    pill.addEventListener("lostpointercapture", ev => finishDrag(ev, true));

    return pill;
}

function updatePillContent(win: ManagedWindow, pulse = false): void {
    const pill = win.pillEl;
    if (!pill) {
        return;
    }
    pill.dataset.tone = win.tone;
    pill.title = `左键展开 · 按住任意拖动 · 中键关闭 · 右键复位「${win.title}」`;
    const titleEl = pill.querySelector<HTMLElement>(".sitools-dock-pill__title");
    const subEl = pill.querySelector<HTMLElement>(".sitools-dock-pill__sub");
    if (titleEl) {
        titleEl.textContent = win.title;
    }
    if (subEl) {
        subEl.textContent = win.subtitle;
    }
    if (pulse) {
        pill.dataset.pulse = "0";
        void pill.offsetWidth;
        pill.dataset.pulse = "1";
    }
}

function bringManagedWindowToFront(win: ManagedWindow): void {
    topZIndex += 1;
    if (topZIndex >= TRAY_Z_INDEX - 40) {
        // Re-pack z-index values safely if user clicks thousands of times
        const sorted = [...managedWindows].sort((a, b) => a.zIndex - b.zIndex);
        topZIndex = BASE_Z_INDEX;
        for (const item of sorted) {
            topZIndex += 1;
            item.zIndex = topZIndex;
            item.element.style.zIndex = String(item.zIndex);
        }
        topZIndex += 1;
    }
    win.zIndex = topZIndex;
    win.element.style.zIndex = String(win.zIndex);
}

function minimizeManagedWindow(win: ManagedWindow): void {
    if (win.destroyed || !win.isOpen()) {
        return;
    }
    const wasMinimized = win.minimized;
    closePlacementPopover();
    win.minimized = true;
    applyWindowLayout(win);
    const tray = ensureDockTray();
    if (!win.pillEl) {
        win.pillEl = buildMinimizedPill(win);
        dockListEl?.append(win.pillEl);
    }
    else {
        updatePillContent(win);
    }
    applyDockTrayPosition(tray);
    if (!wasMinimized) {
        win.onMinimizedChange?.(true);
    }
}

function restoreManagedWindow(win: ManagedWindow): void {
    if (win.destroyed) {
        return;
    }
    const wasMinimized = win.minimized;
    win.abortPillDrag?.();
    win.abortPillDrag = null;
    win.minimized = false;
    win.pillEl?.remove();
    win.pillEl = null;
    cleanupDockTrayIfEmpty();
    bringManagedWindowToFront(win);
    applyWindowLayout(win);
    if (win.placement === "center" && win.isOpen()) {
        clampDragOffsets(win);
        applyWindowLayout(win);
    }
    if (wasMinimized) {
        win.onMinimizedChange?.(false);
    }
}

function openPlacementPopover(win: ManagedWindow, anchorBtn: HTMLButtonElement): void {
    if (popoverEl && popoverOwnerId === win.id) {
        closePlacementPopover();
        return;
    }
    closePlacementPopover();
    if (win.destroyed || win.minimized || !win.isOpen()) {
        return;
    }
    const rect = anchorBtn.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
        return;
    }

    const pop = document.createElement("div");
    pop.className = "sitools-dock-popover";
    pop.setAttribute("role", "menu");

    const placeGroup = document.createElement("div");
    placeGroup.className = "sitools-dock-popover__group";

    for (const [val, label, title, icon] of [
        ["center", "居中", "居中浮窗", ICON_POS_CENTER],
        ["left", "左侧", "停靠左侧", ICON_POS_LEFT],
        ["right", "右侧", "停靠右侧", ICON_POS_RIGHT],
        ["bottom-right", "右下", "右下角浮窗", ICON_POS_BR],
    ] as const) {
        const opt = document.createElement("button");
        opt.type = "button";
        opt.className = "sitools-dock-popover__tile";
        opt.dataset.selected = win.placement === val ? "1" : "0";
        opt.title = title;
        opt.innerHTML = `${icon}<span>${label}</span>`;
        opt.addEventListener("click", ev => {
            ev.stopPropagation();
            win.placement = val;
            win.dragX = 0;
            win.dragY = 0;
            saveWindowPlacement(win.id, val);
            applyWindowLayout(win);
            bringManagedWindowToFront(win);
            closePlacementPopover();
        });
        placeGroup.append(opt);
    }

    const vsep = document.createElement("div");
    vsep.className = "sitools-dock-popover__vsep";

    const actionGroup = document.createElement("div");
    actionGroup.className = "sitools-dock-popover__group";

    const minOpt = document.createElement("button");
    minOpt.type = "button";
    minOpt.className = "sitools-dock-popover__tile sitools-dock-popover__tile--action";
    minOpt.title = `收折到${DOCK_EDGE_LABELS[currentDockEdge]}`;
    minOpt.innerHTML = `${ICON_FOLD_DOWN}<span>收折</span>`;
    minOpt.addEventListener("click", ev => {
        ev.stopPropagation();
        closePlacementPopover();
        minimizeManagedWindow(win);
    });

    const closeOpt = document.createElement("button");
    closeOpt.type = "button";
    closeOpt.className = "sitools-dock-popover__tile sitools-dock-popover__tile--action sitools-dock-popover__tile--danger";
    closeOpt.title = "关闭窗口（Esc）";
    closeOpt.innerHTML = `${ICON_CLOSE}<span>关闭</span>`;
    closeOpt.addEventListener("click", ev => {
        ev.stopPropagation();
        closePlacementPopover();
        win.onClose();
    });

    actionGroup.append(minOpt, closeOpt);
    pop.append(placeGroup, vsep, actionGroup);
    document.body.append(pop);
    popoverEl = pop;
    popoverOwnerId = win.id;
    anchorBtn.dataset.active = "1";

    // Center capsule cleanly below the top grabber pill, clamped inside viewport
    const popRect = pop.getBoundingClientRect();
    const centeredLeft = rect.left + rect.width / 2 - popRect.width / 2;
    const left = Math.max(8, Math.min(window.innerWidth - popRect.width - 8, centeredLeft));
    let top = rect.bottom + 4;
    if (top + popRect.height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - popRect.height - 6);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) {
        return false;
    }
    // 顶部居中手柄条允许按住拖动，同时单击可展开快捷停靠菜单
    if (target.closest("[data-sitools-grabber='1']")) {
        return false;
    }
    return Boolean(target.closest("button, a, input, textarea, select, [role='button'], [contenteditable='true']"));
}

function bindDragHandle(
    win: ManagedWindow,
    dragHandle: HTMLElement,
    opts?: {
        onGrabberClick?: (anchor: HTMLButtonElement) => void;
        enableMiddleClose?: boolean;
    },
): () => void {
    dragHandle.dataset.sitoolsDragHandle = "1";

    let dragging = false;
    let startedDrag = false;
    let pressedGrabber: HTMLButtonElement | null = null;
    let startClientX = 0;
    let startClientY = 0;
    let originDragX = 0;
    let originDragY = 0;
    let cachedHalfW = 240;
    let cachedHalfH = 200;
    let pendingClientX = 0;
    let pendingClientY = 0;
    let dragRafId = 0;
    let snapCandidate: SnapTarget | null = null;

    const onDblClick = (ev: MouseEvent): void => {
        if (isInteractiveTarget(ev.target)) {
            return;
        }
        ev.preventDefault();
        closePlacementPopover();
        minimizeManagedWindow(win);
    };

    const onAuxClick = (ev: MouseEvent): void => {
        if (!opts?.enableMiddleClose || ev.button !== 1) {
            return;
        }
        if (isInteractiveTarget(ev.target)) {
            return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        closePlacementPopover();
        win.onClose();
    };

    const onPointerDown = (ev: PointerEvent): void => {
        if (ev.button !== 0 || isInteractiveTarget(ev.target)) {
            return;
        }
        bringManagedWindowToFront(win);
        const grabberEl = ev.target instanceof Element
            ? ev.target.closest<HTMLButtonElement>("[data-sitools-grabber='1']")
            : null;
        pressedGrabber = grabberEl;
        if (!grabberEl) {
            closePlacementPopover();
        }

        dragging = true;
        startedDrag = false;
        startClientX = ev.clientX;
        startClientY = ev.clientY;
        pendingClientX = ev.clientX;
        pendingClientY = ev.clientY;
        snapCandidate = null;

        const rect = win.element.getBoundingClientRect();
        cachedHalfW = Math.max(120, rect.width / 2);
        cachedHalfH = Math.max(80, rect.height / 2);
        if (win.placement === "center") {
            originDragX = win.dragX;
            originDragY = win.dragY;
        }
        else {
            originDragX = rect.left + rect.width / 2 - window.innerWidth / 2;
            originDragY = rect.top + rect.height / 2 - window.innerHeight / 2;
        }

        try {
            dragHandle.setPointerCapture(ev.pointerId);
        }
        catch {}
    };

    const flushWindowDrag = (): void => {
        dragRafId = 0;
        if (!dragging || !startedDrag) {
            return;
        }
        const dx = pendingClientX - startClientX;
        const dy = pendingClientY - startClientY;
        win.dragX = originDragX + dx;
        win.dragY = originDragY + dy;
        clampDragOffsets(win, cachedHalfW, cachedHalfH);

        // 拖拽帧仅更新轻量 CSS 变量，不触发全量布局属性重写或同步回流
        win.element.style.setProperty("--sitools-drag-x", `${Math.round(win.dragX)}px`);
        win.element.style.setProperty("--sitools-drag-y", `${Math.round(win.dragY)}px`);

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        if (pendingClientX <= 38) {
            snapCandidate = "left";
        }
        else if (pendingClientX >= vw - 38 && pendingClientY < vh - 120) {
            snapCandidate = "right";
        }
        else if (pendingClientX >= vw - 130 && pendingClientY >= vh - 120) {
            snapCandidate = "bottom-right";
        }
        else if (pendingClientY >= vh - 46 && dy > 24) {
            snapCandidate = "minimize";
        }
        else {
            snapCandidate = null;
        }
        showSnapGuide(snapCandidate);
    };

    const onPointerMove = (ev: PointerEvent): void => {
        if (!dragging) {
            return;
        }
        pendingClientX = ev.clientX;
        pendingClientY = ev.clientY;
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        if (!startedDrag && Math.hypot(dx, dy) < 6) {
            return;
        }
        if (!startedDrag) {
            startedDrag = true;
            closePlacementPopover();
            win.element.dataset.sitoolsDragging = "1";
            if (win.placement !== "center") {
                win.placement = "center";
                win.dragX = originDragX;
                win.dragY = originDragY;
                applyWindowLayout(win);
                const centerRect = win.element.getBoundingClientRect();
                cachedHalfW = Math.max(120, centerRect.width / 2);
                cachedHalfH = Math.max(80, centerRect.height / 2);
            }
        }
        if (!dragRafId) {
            dragRafId = window.requestAnimationFrame(flushWindowDrag);
        }
    };

    const abortDragState = (): void => {
        if (dragRafId) {
            window.cancelAnimationFrame(dragRafId);
            dragRafId = 0;
        }
        dragging = false;
        startedDrag = false;
        pressedGrabber = null;
        snapCandidate = null;
        delete win.element.dataset.sitoolsDragging;
        showSnapGuide(null);
    };
    const prevAbort = win.abortDrag;
    win.abortDrag = () => {
        prevAbort?.();
        abortDragState();
    };

    const finishDrag = (ev: PointerEvent, cancelled: boolean): void => {
        if (!dragging) {
            return;
        }
        if (!cancelled && startedDrag) {
            pendingClientX = ev.clientX;
            pendingClientY = ev.clientY;
            if (dragRafId) {
                window.cancelAnimationFrame(dragRafId);
                dragRafId = 0;
            }
            flushWindowDrag();
        }
        else if (dragRafId) {
            window.cancelAnimationFrame(dragRafId);
            dragRafId = 0;
        }
        dragging = false;
        const clickedGrabber = !cancelled && !startedDrag ? pressedGrabber : null;
        pressedGrabber = null;

        delete win.element.dataset.sitoolsDragging;
        try {
            if (dragHandle.hasPointerCapture(ev.pointerId)) {
                dragHandle.releasePointerCapture(ev.pointerId);
            }
        }
        catch {}
        showSnapGuide(null);
        if (!cancelled && startedDrag) {
            if (snapCandidate === "minimize") {
                win.dragX = 0;
                win.dragY = 0;
                applyWindowLayout(win);
                minimizeManagedWindow(win);
            }
            else if (snapCandidate) {
                win.placement = snapCandidate;
                win.dragX = 0;
                win.dragY = 0;
                saveWindowPlacement(win.id, snapCandidate);
                applyWindowLayout(win);
            }
            else {
                saveWindowPlacement(win.id, "center");
                applyWindowLayout(win);
            }
        }
        else if (clickedGrabber && opts?.onGrabberClick && ev.detail <= 1) {
            opts.onGrabberClick(clickedGrabber);
        }
        startedDrag = false;
        snapCandidate = null;
    };

    const onPointerUp = (ev: PointerEvent): void => finishDrag(ev, false);
    const onPointerCancel = (ev: PointerEvent): void => finishDrag(ev, true);

    dragHandle.addEventListener("dblclick", onDblClick);
    dragHandle.addEventListener("auxclick", onAuxClick);
    dragHandle.addEventListener("pointerdown", onPointerDown);
    dragHandle.addEventListener("pointermove", onPointerMove);
    dragHandle.addEventListener("pointerup", onPointerUp);
    dragHandle.addEventListener("pointercancel", onPointerCancel);
    dragHandle.addEventListener("lostpointercapture", onPointerCancel);

    return () => {
        abortDragState();
        dragHandle.removeEventListener("dblclick", onDblClick);
        dragHandle.removeEventListener("auxclick", onAuxClick);
        dragHandle.removeEventListener("pointerdown", onPointerDown);
        dragHandle.removeEventListener("pointermove", onPointerMove);
        dragHandle.removeEventListener("pointerup", onPointerUp);
        dragHandle.removeEventListener("pointercancel", onPointerCancel);
        dragHandle.removeEventListener("lostpointercapture", onPointerCancel);
    };
}

function resolveLegacyCloseButton(
    mountOpts: DockableControlsMountOptions,
    sheetHost: HTMLElement,
): HTMLElement | null {
    if (mountOpts.closeButton) {
        return mountOpts.closeButton;
    }
    if (mountOpts.before instanceof HTMLElement) {
        const title = mountOpts.before.getAttribute("title") ?? "";
        const aria = mountOpts.before.getAttribute("aria-label") ?? "";
        const cls = mountOpts.before.className || "";
        if (
            title.includes("关闭")
            || aria.includes("关闭")
            || /close/i.test(cls)
        ) {
            return mountOpts.before;
        }
    }
    if (mountOpts.floatingIn) {
        const directClose = sheetHost.querySelector<HTMLElement>(
            ":scope > button[aria-label*='关闭'], :scope > button[title*='关闭'], :scope > [class*='__close'], [data-sitools-drag-handle='1'] > [class*='__close']",
        ) ?? mountOpts.dragHandle.querySelector<HTMLElement>(
            "button[aria-label*='关闭'], button[title*='关闭'], [class*='__close']",
        );
        if (directClose) {
            return directClose;
        }
    }
    return null;
}

export function createDockableWindow(options: DockableWindowOptions): DockableWindowHandle {
    ensureGlobalDockRuntime();

    const el = options.element;
    if (el instanceof HTMLDialogElement) {
        el.removeAttribute("closedby");
    }
    if (options.sideWidth) {
        el.style.setProperty("--sitools-dock-side-width", options.sideWidth);
    }
    if (options.cornerWidth) {
        el.style.setProperty("--sitools-dock-corner-width", options.cornerWidth);
    }

    const isOpenFn = options.isOpen ?? (() => (
        el instanceof HTMLDialogElement ? el.open : el.isConnected
    ));

    const win: ManagedWindow = {
        id: options.id,
        title: options.title,
        subtitle: "",
        tone: "idle",
        iconSvg: options.iconSvg,
        element: el,
        onClose: options.onClose,
        isOpen: isOpenFn,
        onEscape: options.onEscape ?? options.onClose,
        onMinimizedChange: options.onMinimizedChange,
        compact: Boolean(options.compact),
        minimized: false,
        placement: loadWindowPlacement(options.id, options.defaultPlacement ?? globalDefaultPlacement),
        dragX: 0,
        dragY: 0,
        zIndex: ++topZIndex,
        sheetBarEl: null,
        grabberBtn: null,
        minimizeBtn: null,
        closeBtn: null,
        replacedCloseEl: null,
        pillEl: null,
        sheetDragCleanup: null,
        dragCleanup: null,
        abortDrag: null,
        abortPillDrag: null,
        elementPointerListener: () => {
            if (!win.destroyed && !win.minimized) {
                bringManagedWindowToFront(win);
            }
        },
        dockActionListener: (ev: Event) => {
            if (win.destroyed) {
                return;
            }
            const detail = (ev as CustomEvent<unknown>).detail;
            if (detail === "close") {
                win.onClose();
            }
            else if (detail === "focus") {
                if (win.minimized) {
                    restoreManagedWindow(win);
                }
                else {
                    bringManagedWindowToFront(win);
                }
            }
        },
        destroy: () => {},
        destroyed: false,
    };

    el.addEventListener("pointerdown", win.elementPointerListener, true);
    el.addEventListener("sitools-dock-action", win.dockActionListener);
    managedWindows.add(win);
    applyWindowLayout(win);

    const mountControls = (mountOpts: DockableControlsMountOptions): void => {
        if (win.destroyed) {
            return;
        }
        win.sheetDragCleanup?.();
        win.sheetDragCleanup = null;
        win.dragCleanup?.();
        win.dragCleanup = null;
        win.sheetBarEl?.remove();
        win.sheetBarEl = null;
        if (win.replacedCloseEl) {
            delete win.replacedCloseEl.dataset.sitoolsReplacedClose;
            win.replacedCloseEl = null;
        }

        const sheetHost = mountOpts.floatingIn
            ?? mountOpts.dragHandle.parentElement
            ?? (win.element.firstElementChild as HTMLElement | null)
            ?? win.element;

        // 统一手机 QQ 风格顶部条：居中交互式拖拽手柄（单击选停靠 / 拖动移位 / 拖至底边收折）+ 右上角精简收折与关闭按钮
        const sheetBar = document.createElement("div");
        sheetBar.className = "sitools-dock-sheetbar";
        sheetBar.dataset.sitoolsSheetbar = "1";
        if (mountOpts.sheetSurface) {
            sheetBar.dataset.surface = mountOpts.sheetSurface;
        }
        if (mountOpts.sheetBleedX && mountOpts.sheetBleedX > 0) {
            sheetBar.style.marginLeft = `-${mountOpts.sheetBleedX}px`;
            sheetBar.style.marginRight = `-${mountOpts.sheetBleedX}px`;
        }

        const grabberBtn = document.createElement("button");
        grabberBtn.type = "button";
        grabberBtn.className = "sitools-dock-grabber";
        grabberBtn.dataset.sitoolsGrabber = "1";
        grabberBtn.title = "拖动移动 · 单击切换停靠 · 双击或拖至底边收折";
        grabberBtn.setAttribute("aria-label", "拖动窗口或切换停靠位置");
        const grabberBar = document.createElement("span");
        grabberBar.className = "sitools-dock-grabber__bar";
        grabberBtn.append(grabberBar);
        grabberBtn.addEventListener("click", ev => {
            if (ev.detail === 0) {
                ev.stopPropagation();
                openPlacementPopover(win, grabberBtn);
            }
        });

        const winBtns = document.createElement("div");
        winBtns.className = "sitools-dock-winbtns";

        const minimizeBtn = document.createElement("button");
        minimizeBtn.type = "button";
        minimizeBtn.className = "sitools-dock-winbtn sitools-dock-winbtn--min";
        minimizeBtn.innerHTML = ICON_MINIMIZE;
        minimizeBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            closePlacementPopover();
            minimizeManagedWindow(win);
        });

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-dock-winbtn sitools-dock-winbtn--close";
        closeBtn.title = "关闭（Esc）";
        closeBtn.setAttribute("aria-label", `关闭${win.title}`);
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            closePlacementPopover();
            win.onClose();
        });

        winBtns.append(minimizeBtn, closeBtn);
        sheetBar.append(grabberBtn, winBtns);

        if (sheetHost.firstChild) {
            sheetHost.insertBefore(sheetBar, sheetHost.firstChild);
        }
        else {
            sheetHost.append(sheetBar);
        }

        const legacyClose = resolveLegacyCloseButton(mountOpts, sheetHost);
        if (legacyClose && legacyClose !== closeBtn) {
            legacyClose.dataset.sitoolsReplacedClose = "1";
            win.replacedCloseEl = legacyClose;
        }

        win.abortDrag = null;
        win.sheetBarEl = sheetBar;
        win.grabberBtn = grabberBtn;
        win.minimizeBtn = minimizeBtn;
        win.closeBtn = closeBtn;
        win.sheetDragCleanup = bindDragHandle(win, sheetBar, {
            onGrabberClick: anchor => openPlacementPopover(win, anchor),
            enableMiddleClose: true,
        });
        if (mountOpts.dragHandle !== sheetBar) {
            win.dragCleanup = bindDragHandle(win, mountOpts.dragHandle, {
                enableMiddleClose: true,
            });
        }
        applyWindowLayout(win);
    };

    const open = (): void => {
        if (win.destroyed) {
            return;
        }
        win.placement = loadWindowPlacement(win.id, options.defaultPlacement ?? globalDefaultPlacement);
        if (el instanceof HTMLDialogElement) {
            if (!el.open) {
                el.show();
            }
        }
        else {
            el.dataset.sitoolsDockOpen = "1";
        }
        restoreManagedWindow(win);
    };

    const notifyClosed = (): void => {
        win.abortDrag?.();
        win.abortPillDrag?.();
        win.abortPillDrag = null;
        if (popoverOwnerId === win.id) {
            closePlacementPopover();
        }
        win.minimized = false;
        win.pillEl?.remove();
        win.pillEl = null;
        if (!(el instanceof HTMLDialogElement)) {
            delete el.dataset.sitoolsDockOpen;
        }
        cleanupDockTrayIfEmpty();
    };

    const destroy = (): void => {
        if (win.destroyed) {
            return;
        }
        win.destroyed = true;
        notifyClosed();
        win.sheetDragCleanup?.();
        win.sheetDragCleanup = null;
        win.dragCleanup?.();
        win.dragCleanup = null;
        win.sheetBarEl?.remove();
        win.sheetBarEl = null;
        win.grabberBtn = null;
        win.minimizeBtn = null;
        win.closeBtn = null;
        if (win.replacedCloseEl) {
            delete win.replacedCloseEl.dataset.sitoolsReplacedClose;
            win.replacedCloseEl = null;
        }
        el.removeEventListener("pointerdown", win.elementPointerListener, true);
        el.removeEventListener("sitools-dock-action", win.dockActionListener);
        managedWindows.delete(win);
    };
    win.destroy = destroy;

    return {
        mountControls,
        open,
        minimize: () => minimizeManagedWindow(win),
        restore: () => restoreManagedWindow(win),
        isMinimized: () => win.minimized,
        bringToFront: () => bringManagedWindowToFront(win),
        setPlacement: (placement: WindowPlacement) => {
            win.placement = placement;
            win.dragX = 0;
            win.dragY = 0;
            saveWindowPlacement(win.id, placement);
            applyWindowLayout(win);
        },
        getPlacement: () => win.placement,
        setTitle: (title: string) => {
            win.title = title.trim() || options.title;
            setDatasetIfChanged(win.element, "sitoolsDockTitle", win.title);
            updatePillContent(win);
        },
        setBadge: (subtitle: string, tone: DockBadgeTone = "idle") => {
            const changed = win.subtitle !== subtitle || win.tone !== tone;
            const prevTone = win.tone;
            win.subtitle = subtitle;
            win.tone = tone;
            const shouldPulse = Boolean(
                win.minimized
                && changed
                && prevTone === "loading"
                && (tone === "success" || tone === "warn" || tone === "error"),
            );
            updatePillContent(win, shouldPulse);
        },
        notifyClosed,
        destroy,
    };
}

export function disposeDockManager(): void {
    for (const win of [...managedWindows]) {
        win.destroy();
    }
    managedWindows.clear();
    closePlacementPopover();
    snapGuideEl?.remove();
    snapGuideEl = null;
    lastSnapGuideTarget = null;
    dockTrayEl?.remove();
    dockTrayEl = null;
    dockListEl = null;

    if (globalKeyListener) {
        window.removeEventListener("keydown", globalKeyListener, true);
        globalKeyListener = null;
    }
    if (globalPointerDownListener) {
        document.removeEventListener("pointerdown", globalPointerDownListener, true);
        globalPointerDownListener = null;
    }
    if (globalResizeListener) {
        window.removeEventListener("resize", globalResizeListener);
        globalResizeListener = null;
    }
    styleHandle?.();
    styleHandle = null;
}
