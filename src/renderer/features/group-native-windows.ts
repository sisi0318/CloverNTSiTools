import type { Cleanup, CloverPageInfo, CloverStyleHandle } from "clover:renderer";
import type { GroupEssenceItem, GroupToolsConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { dom, page, ui } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId } from "../../shared";
import { siToolsApi } from "../bridge-client";

const STYLE_ID = "clovernt-sitools-group-native-windows-styles";
const ESSENCE_BAR_CLASS = "sitools-native-essence-bar";
const PHOTO_ACTION_OVERLAY_CLASS = "sitools-native-photo-actions";
const PHOTO_CTX_MENU_CLASS = "sitools-native-photo-ctx";
const PHOTO_TOOLBAR_BTN_ID = "sitools-native-photo-export-btn";

const ICON_SEARCH = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M10.7 10.7L13.8 13.8"/></svg>`;
const ICON_CHEVRON = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 6.2L8 10l3.8-3.8"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.4 8.3l3 3 6.2-6.4"/></svg>`;
const ICON_COPY = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V3.9A1.4 1.4 0 0 0 9.1 2.5H3.9A1.4 1.4 0 0 0 2.5 3.9v5.2a1.4 1.4 0 0 0 1.4 1.4h1.6"/></svg>`;
const ICON_SAVE = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7.6M5.2 7.4L8 10.2l2.8-2.8M2.8 12.8h10.4"/></svg>`;
const ICON_LINK = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 9.5l3-3M5.6 11.4l-1.2 1.2a2.1 2.1 0 1 1-3-3l1.2-1.2M10.4 4.6l1.2-1.2a2.1 2.1 0 0 1 3 3l-1.2 1.2"/></svg>`;

const NATIVE_WINDOWS_CSS = `
/* ── 原生「群精华」窗口顶部搜索/筛选/导出条（沿用 QQNT 原生令牌与间距） ── */
/* 修正 QQ 原生 .page-content 写死 calc(100% - 标题高) 导致插入工具条后底部溢出视口、截断末条消息并阻塞触底加载的问题 */
.group-essence__container:has(> .${ESSENCE_BAR_CLASS}) {
    display: flex !important;
    flex-direction: column !important;
    overflow: hidden !important;
}
.group-essence__container:has(> .${ESSENCE_BAR_CLASS}) > .page-title,
.group-essence__container:has(> .${ESSENCE_BAR_CLASS}) > .${ESSENCE_BAR_CLASS} {
    flex-shrink: 0 !important;
}
.group-essence__container:has(> .${ESSENCE_BAR_CLASS}) > .page-content {
    flex: 1 1 0% !important;
    min-height: 0 !important;
    height: auto !important;
    overflow: hidden !important;
}
.group-essence__container:has(> .${ESSENCE_BAR_CLASS}) > .page-content > .message-list,
.group-essence__container:has(> .${ESSENCE_BAR_CLASS}) > .page-content > .message-list > .scroll-list {
    height: 100% !important;
}
.${ESSENCE_BAR_CLASS} {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 16px 12px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--bg_top_light, rgba(255, 255, 255, 0.86));
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.06));
    box-sizing: border-box;
    flex-wrap: wrap;
}
.${ESSENCE_BAR_CLASS} [hidden] {
    display: none !important;
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS},
body[q-theme="dark"] .${ESSENCE_BAR_CLASS} {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.08);
}
.${ESSENCE_BAR_CLASS}__search-wrap {
    flex: 1 1 180px;
    min-width: 140px;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border-radius: 14px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.035));
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.08));
    color: var(--text_secondary, #666);
    box-sizing: border-box;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}
.${ESSENCE_BAR_CLASS}__search-wrap:focus-within {
    background: var(--bg_top_light, #ffffff);
    border-color: var(--brand_standard, #0099ff);
    color: var(--brand_standard, #0099ff);
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS}__search-wrap,
body[q-theme="dark"] .${ESSENCE_BAR_CLASS}__search-wrap {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.1);
}
.${ESSENCE_BAR_CLASS}__input {
    flex: 1 1 auto;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--text_primary, #1f2329);
    font-size: 12.5px;
    font-family: inherit;
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS}__input,
body[q-theme="dark"] .${ESSENCE_BAR_CLASS}__input {
    color: rgba(255, 255, 255, 0.92);
}
.${ESSENCE_BAR_CLASS}__clear {
    border: 0;
    background: transparent;
    color: var(--text_secondary, #8c8c8c);
    cursor: pointer;
    font-size: 14px;
    line-height: 1;
    padding: 0 2px;
}
.${ESSENCE_BAR_CLASS}__clear[hidden] { display: none; }
.${ESSENCE_BAR_CLASS}__dropdown-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    max-width: 168px;
    padding: 0 10px 0 12px;
    border-radius: 14px;
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.1));
    background: var(--bg_top_light, rgba(255, 255, 255, 0.88));
    color: var(--text_primary, #1f2329);
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.${ESSENCE_BAR_CLASS}__dropdown-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.04));
    border-color: var(--border_primary, rgba(0, 0, 0, 0.18));
}
.${ESSENCE_BAR_CLASS}__dropdown-btn.is-open,
.${ESSENCE_BAR_CLASS}__dropdown-btn.has-selection {
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 55%, transparent);
}
.${ESSENCE_BAR_CLASS}__dropdown-btn.has-selection {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 9%, var(--bg_top_light, #ffffff));
    color: var(--brand_standard, #0099ff);
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS}__dropdown-btn,
body[q-theme="dark"] .${ESSENCE_BAR_CLASS}__dropdown-btn {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.9);
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS}__dropdown-btn:hover,
body[q-theme="dark"] .${ESSENCE_BAR_CLASS}__dropdown-btn:hover {
    background: rgba(255, 255, 255, 0.11);
}
.${ESSENCE_BAR_CLASS}__dropdown-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.${ESSENCE_BAR_CLASS}__dropdown-arrow {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    color: var(--text_secondary, #8c8c8c);
    transition: transform 0.16s ease, color 0.14s ease;
}
.${ESSENCE_BAR_CLASS}__dropdown-btn.is-open .${ESSENCE_BAR_CLASS}__dropdown-arrow {
    transform: rotate(180deg);
    color: var(--brand_standard, #0099ff);
}
@keyframes sitools-dropdown-in {
    from { opacity: 0; transform: translateY(-4px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
}
.${ESSENCE_BAR_CLASS}__dropdown-menu {
    position: fixed;
    z-index: 10060;
    min-width: 188px;
    max-width: 268px;
    max-height: 268px;
    overflow-y: auto;
    padding: 4px;
    border-radius: 12px;
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 95%, transparent));
    -webkit-backdrop-filter: blur(24px) saturate(160%);
    backdrop-filter: blur(24px) saturate(160%);
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.08));
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.05);
    color: var(--text_primary, #1f2329);
    font-family: inherit;
    box-sizing: border-box;
    animation: sitools-dropdown-in 0.12s ease;
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS}__dropdown-menu,
body[q-theme="dark"] .${ESSENCE_BAR_CLASS}__dropdown-menu {
    background: color-mix(in srgb, var(--bg_top_light, #2b2b2b) 95%, transparent);
    border-color: rgba(255, 255, 255, 0.1);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    color: rgba(255, 255, 255, 0.92);
}
.${ESSENCE_BAR_CLASS}__dropdown-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font-size: 12.5px;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.12s ease, color 0.12s ease;
}
.${ESSENCE_BAR_CLASS}__dropdown-item:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.055));
}
body.q-theme-tokens-dark .${ESSENCE_BAR_CLASS}__dropdown-item:hover,
body[q-theme="dark"] .${ESSENCE_BAR_CLASS}__dropdown-item:hover {
    background: rgba(255, 255, 255, 0.09);
}
.${ESSENCE_BAR_CLASS}__dropdown-item.is-selected {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    color: var(--brand_standard, #0099ff);
    font-weight: 500;
}
.${ESSENCE_BAR_CLASS}__dropdown-item-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.${ESSENCE_BAR_CLASS}__dropdown-item-count {
    font-size: 11px;
    color: var(--text_secondary, #8c8c8c);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}
.${ESSENCE_BAR_CLASS}__dropdown-item.is-selected .${ESSENCE_BAR_CLASS}__dropdown-item-count {
    color: color-mix(in srgb, var(--brand_standard, #0099ff) 80%, transparent);
}
.${ESSENCE_BAR_CLASS}__dropdown-item-check {
    display: inline-flex;
    align-items: center;
    width: 13px;
    height: 13px;
    flex-shrink: 0;
    color: var(--brand_standard, #0099ff);
}
.${ESSENCE_BAR_CLASS}__count {
    font-size: 12px;
    color: var(--text_secondary, #8c8c8c);
    white-space: nowrap;
}
.${ESSENCE_BAR_CLASS}__empty {
    padding: 36px 16px;
    text-align: center;
    font-size: 13px;
    color: var(--text_secondary, #8c8c8c);
}
.message-item[data-sitools-filtered="1"] {
    display: none !important;
}

/* ── 原生「群相册」窗口照片悬停原图快捷按钮（不改动任何原网格布局） ── */
.sitools-photo-host {
    position: relative !important;
}
.${PHOTO_ACTION_OVERLAY_CLASS} {
    position: absolute;
    top: 6px;
    right: 6px;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: 4px;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: opacity 0.14s ease, visibility 0.14s ease;
}
.sitools-photo-host:hover > .${PHOTO_ACTION_OVERLAY_CLASS},
.${PHOTO_ACTION_OVERLAY_CLASS}:focus-within {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
}
.${PHOTO_ACTION_OVERLAY_CLASS}__btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 24px;
    padding: 0 7px;
    border: 0;
    border-radius: 6px;
    background: rgba(20, 22, 26, 0.78);
    color: #ffffff;
    font-size: 11.5px;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 0.12s ease;
}
.${PHOTO_ACTION_OVERLAY_CLASS}__btn:hover {
    background: var(--brand_standard, #0099ff);
}

/* ── 原生风格右键原图菜单 ── */
.${PHOTO_CTX_MENU_CLASS} {
    position: fixed;
    z-index: 10050;
    min-width: 148px;
    padding: 4px;
    border-radius: 8px;
    background: var(--bg_top_light, #ffffff);
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.08));
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
    color: var(--text_primary, #1f2329);
    font-size: 13px;
    font-family: inherit;
}
body.q-theme-tokens-dark .${PHOTO_CTX_MENU_CLASS},
body[q-theme="dark"] .${PHOTO_CTX_MENU_CLASS} {
    background: var(--bg_top_light, #2b2b2b);
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.92);
}
.${PHOTO_CTX_MENU_CLASS}__item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font-size: 12.5px;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
}
.${PHOTO_CTX_MENU_CLASS}__item:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}
body.q-theme-tokens-dark .${PHOTO_CTX_MENU_CLASS}__item:hover,
body[q-theme="dark"] .${PHOTO_CTX_MENU_CLASS}__item:hover {
    background: rgba(255, 255, 255, 0.09);
}
`;

interface VueCompLike {
    ctx?: Record<string, unknown>;
    props?: Record<string, unknown>;
    setupState?: Record<string, unknown>;
    parent?: VueCompLike | null;
}

interface VueElLike extends HTMLElement {
    __vueParentComponent?: VueCompLike;
}

function getRouteLower(info?: CloverPageInfo): string {
    const cur = info ?? page.info();
    const route = (cur.route || "").toLowerCase();
    if (route) {
        return route;
    }
    const url = (cur.url || location.href || "").toLowerCase();
    const hashIdx = url.indexOf("#");
    const hash = hashIdx >= 0 ? url.slice(hashIdx + 1) : "";
    const qIdx = hash.indexOf("?");
    return qIdx >= 0 ? hash.slice(0, qIdx) : hash;
}

function isGroupEssenceRoute(info?: CloverPageInfo): boolean {
    return getRouteLower(info).startsWith("/group-essence");
}

function isGroupPhotoRoute(info?: CloverPageInfo): boolean {
    return getRouteLower(info).startsWith("/group-photo");
}

function setTextIfChanged(el: HTMLElement | null, text: string): void {
    if (el && el.textContent !== text) {
        el.textContent = text;
    }
}

function isOwnPhotoMutation(records: MutationRecord[]): boolean {
    for (const rec of records) {
        const target = rec.target instanceof HTMLElement ? rec.target : null;
        if (
            target
            && (target.classList.contains(PHOTO_ACTION_OVERLAY_CLASS)
                || target.id === PHOTO_TOOLBAR_BTN_ID
                || Boolean(target.closest(`.${PHOTO_ACTION_OVERLAY_CLASS}`)))
        ) {
            continue;
        }
        const nodes = [...rec.addedNodes, ...rec.removedNodes];
        if (
            nodes.length > 0
            && nodes.every(
                n =>
                    n instanceof HTMLElement
                    && (n.classList.contains(PHOTO_ACTION_OVERLAY_CLASS) || n.id === PHOTO_TOOLBAR_BTN_ID),
            )
        ) {
            continue;
        }
        return false;
    }
    return true;
}

/** 将 QQ 群相册 CDN 缩略图 URL（如 `/200?` / `/400?` / `/640?`）升级为高清原图 `/0?` */
function upgradeGroupPhotoUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
        return "";
    }
    // qungz.photo.store.qq.com/qun-qungz/<album>/<photo>/200?ek=1... -> /0?ek=1...
    if (/qungz\.photo\.store\.qq\.com/i.test(trimmed)) {
        return trimmed.replace(/\/(?:100|200|400|640|800)(\?|$)/, "/0$1");
    }
    return trimmed;
}

function formatDateTime(sec: number): string {
    if (!sec) {
        return "";
    }
    const d = new Date(sec * 1000);
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatEssenceItemsToMarkdown(title: string, items: GroupEssenceItem[]): string {
    const lines: string[] = [`# ${title || "群精华消息"}（共 ${items.length} 条）`, ""];
    for (const item of items) {
        const who = item.senderName || item.senderUin || "未知成员";
        const when = formatDateTime(item.addTime);
        const by = item.operatorName ? ` · 由 ${item.operatorName} 设为精华` : "";
        lines.push(`## ${who}${when ? ` (${when})` : ""}${by}`);
        lines.push("");
        for (const seg of item.segments) {
            if (seg.kind === "text" && seg.text) {
                lines.push(seg.text);
            }
            else if (seg.kind === "image" && seg.imageUrl) {
                lines.push(`![图片](${seg.imageUrl})`);
            }
            else if (seg.kind === "file" && seg.fileName) {
                lines.push(`[文件: ${seg.fileName}]`);
            }
            else if (seg.text) {
                lines.push(seg.text);
            }
        }
        if (item.segments.length === 0 && item.contentSummary) {
            lines.push(item.contentSummary);
        }
        lines.push("");
        lines.push("---");
        lines.push("");
    }
    return lines.join("\n");
}

/**
 * 直接注入 QQNT 原生「群精华」(`#/group-essence`) 与「群相册」(`#/group-photo`) 窗口：
 * - 完整保留 QQ 原生亚克力风格、卡片排版、图片查看器与原生功能；
 * - 在群精华窗口顶栏下方融入原生风格「搜索 / 按发送人筛选 / 加载全部 / 导出 Markdown」工具条；
 * - 在群相册窗口为照片叠加极简悬停「复制 / 保存原图」按钮、右键高清原图菜单与顶栏「复制原图链接」原生按钮。
 */
export class GroupNativeWindowsRendererFeature implements RendererFeature {
    readonly id = "group-native-windows";

    private config: GroupToolsConfig = structuredClone(DEFAULT_CONFIG.groupTools);
    private styleHandle: CloverStyleHandle | null = null;
    private stopRouteWatch: Cleanup | null = null;
    private lastPageInfo: CloverPageInfo | undefined;
    private activeMode: "none" | "essence" | "photo" = "none";
    private cleanupActive: (() => void) | null = null;
    private disposed = false;

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config.groupTools;
        this.stopRouteWatch = page.onRouteChange(
            info => {
                if (this.disposed) {
                    return;
                }
                this.lastPageInfo = info;
                this.syncForCurrentRoute();
            },
            { immediate: true },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.groupTools;
        this.syncForCurrentRoute();
    }

    dispose(): void {
        this.disposed = true;
        this.stopRouteWatch?.();
        this.stopRouteWatch = null;
        this.teardownActive();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureStyles(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(NATIVE_WINDOWS_CSS, {
                id: STYLE_ID,
                kinds: ["other", "main", "chat"],
            });
        }
    }

    private teardownActive(): void {
        this.cleanupActive?.();
        this.cleanupActive = null;
        this.activeMode = "none";
    }

    private syncForCurrentRoute(): void {
        const wantEssence = this.config.enabled && this.config.essencePanel && isGroupEssenceRoute(this.lastPageInfo);
        const wantPhoto = this.config.enabled && this.config.groupAlbum && isGroupPhotoRoute(this.lastPageInfo);
        const nextMode: "none" | "essence" | "photo" = wantEssence
            ? "essence"
            : wantPhoto
                ? "photo"
                : "none";

        if (nextMode === this.activeMode) {
            return;
        }
        this.teardownActive();
        if (nextMode === "none") {
            return;
        }
        this.ensureStyles();
        this.activeMode = nextMode;
        if (nextMode === "essence") {
            this.cleanupActive = this.mountEssenceEnhancer();
        }
        else {
            this.cleanupActive = this.mountPhotoEnhancer();
        }
    }

    /* ==================== 原生「群精华」窗口注入 ==================== */

    private mountEssenceEnhancer(): () => void {
        let localDisposed = false;
        let stopObserveTitle: Cleanup | null = null;
        let stopObserveContent: Cleanup | null = null;
        let listObserver: MutationObserver | null = null;
        let filterRafId = 0;
        let barEl: HTMLElement | null = null;
        let emptyEl: HTMLElement | null = null;
        let searchQuery = "";
        let selectedSender = "";
        let loadingAll = false;
        let exporting = false;

        let searchInput: HTMLInputElement | null = null;
        let clearBtn: HTMLButtonElement | null = null;
        let senderBtn: HTMLButtonElement | null = null;
        let senderBtnLabel: HTMLElement | null = null;
        let senderMenuEl: HTMLElement | null = null;
        let senderOptions: Array<{ value: string; label: string; count: number }> = [];
        let countEl: HTMLElement | null = null;
        let loadAllBtn: HTMLButtonElement | null = null;
        let exportBtn: HTMLButtonElement | null = null;

        const closeSenderMenu = (): void => {
            senderMenuEl?.remove();
            senderMenuEl = null;
            senderBtn?.classList.remove("is-open");
            senderBtn?.setAttribute("aria-expanded", "false");
            document.removeEventListener("mousedown", onSenderMenuOutside, true);
            window.removeEventListener("keydown", onSenderMenuEsc, true);
            window.removeEventListener("resize", closeSenderMenu);
            window.removeEventListener("blur", closeSenderMenu);
        };

        const onSenderMenuOutside = (ev: MouseEvent): void => {
            if (
                ev.target instanceof Node
                && (senderMenuEl?.contains(ev.target) || senderBtn?.contains(ev.target))
            ) {
                return;
            }
            closeSenderMenu();
        };

        const onSenderMenuEsc = (ev: KeyboardEvent): void => {
            if (ev.key === "Escape") {
                closeSenderMenu();
            }
        };

        const updateSenderButtonLabel = (): void => {
            if (!senderBtn || !senderBtnLabel) {
                return;
            }
            const active = senderOptions.find(opt => opt.value === selectedSender);
            const text = active
                ? `${active.label} (${active.count})`
                : `全部发送人 (${senderOptions[0]?.count ?? 0})`;
            setTextIfChanged(senderBtnLabel, text);
            senderBtn.classList.toggle("has-selection", Boolean(selectedSender));
        };

        const openSenderMenu = (): void => {
            if (!senderBtn || localDisposed) {
                return;
            }
            if (senderMenuEl) {
                closeSenderMenu();
                return;
            }
            const menu = document.createElement("div");
            menu.className = `${ESSENCE_BAR_CLASS}__dropdown-menu`;
            menu.setAttribute("role", "listbox");

            for (const opt of senderOptions) {
                const isSelected = opt.value === selectedSender;
                const item = document.createElement("button");
                item.type = "button";
                item.role = "option";
                item.setAttribute("aria-selected", String(isSelected));
                item.className = isSelected
                    ? `${ESSENCE_BAR_CLASS}__dropdown-item is-selected`
                    : `${ESSENCE_BAR_CLASS}__dropdown-item`;

                const nameSpan = document.createElement("span");
                nameSpan.className = `${ESSENCE_BAR_CLASS}__dropdown-item-name`;
                nameSpan.textContent = opt.label;

                const cntSpan = document.createElement("span");
                cntSpan.className = `${ESSENCE_BAR_CLASS}__dropdown-item-count`;
                cntSpan.textContent = String(opt.count);

                const checkSpan = document.createElement("span");
                checkSpan.className = `${ESSENCE_BAR_CLASS}__dropdown-item-check`;
                if (isSelected) {
                    checkSpan.innerHTML = ICON_CHECK;
                }

                item.append(nameSpan, cntSpan, checkSpan);
                item.addEventListener("click", () => {
                    selectedSender = opt.value;
                    closeSenderMenu();
                    updateSenderButtonLabel();
                    scheduleFilterSync();
                });
                menu.append(item);
            }

            document.body.append(menu);
            const anchor = senderBtn.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            const left = Math.max(8, Math.min(window.innerWidth - menuRect.width - 8, anchor.left));
            const spaceBelow = window.innerHeight - anchor.bottom - 10;
            const top = spaceBelow >= Math.min(menuRect.height, 140)
                ? anchor.bottom + 6
                : Math.max(8, anchor.top - menuRect.height - 6);
            menu.style.left = `${Math.round(left)}px`;
            menu.style.top = `${Math.round(top)}px`;

            senderMenuEl = menu;
            senderBtn.classList.add("is-open");
            senderBtn.setAttribute("aria-expanded", "true");
            document.addEventListener("mousedown", onSenderMenuOutside, true);
            window.addEventListener("keydown", onSenderMenuEsc, true);
            window.addEventListener("resize", closeSenderMenu);
            window.addEventListener("blur", closeSenderMenu);
        };

        const getEssenceCtx = (): {
            groupId: string;
            title: string;
            isEnd: boolean;
            loadMoreFn?: () => Promise<unknown> | unknown;
        } => {
            try {
                const container = document.querySelector<VueElLike>(".group-essence__container");
                const root = document.querySelector<VueElLike>(".group-essence");
                const ctx = container?.__vueParentComponent?.ctx ?? {};
                const rootCtx = root?.__vueParentComponent?.ctx ?? {};
                const groupId = normalizeNumericId(ctx.groupId ?? rootCtx.groupId);
                const title = String(
                    ctx.title
                    ?? document.querySelector(".group-essence__container .page-title")?.textContent
                    ?? "群精华消息",
                ).trim();
                const isEnd = Boolean(ctx.isEnd ?? rootCtx.isEnd ?? true);
                const loadMoreFn = typeof rootCtx.getDigestList === "function"
                    ? (rootCtx.getDigestList as () => Promise<unknown> | unknown)
                    : typeof ctx.getDigestList === "function"
                        ? (ctx.getDigestList as () => Promise<unknown> | unknown)
                        : undefined;
                return { groupId, title, isEnd, loadMoreFn };
            }
            catch {
                return {
                    groupId: "",
                    title: (document.querySelector(".group-essence__container .page-title")?.textContent ?? "群精华消息").trim(),
                    isEnd: true,
                };
            }
        };

        const applyFilterAndSyncMeta = (): void => {
            if (localDisposed) {
                return;
            }
            const scrollList = document.querySelector<HTMLElement>(".group-essence__container .message-list .scroll-list");
            const items = scrollList
                ? [...scrollList.querySelectorAll<HTMLElement>(":scope > .message-item")]
                : [];
            const { isEnd } = getEssenceCtx();

            const senderCounts = new Map<string, number>();
            const q = searchQuery.trim().toLowerCase();
            let visibleCount = 0;

            for (const item of items) {
                const nick = (item.querySelector(".message-item-container-top-info-nick")?.textContent ?? "").trim();
                if (nick) {
                    senderCounts.set(nick, (senderCounts.get(nick) ?? 0) + 1);
                }
                const matchSender = !selectedSender || nick === selectedSender;
                const matchQuery = !q || (item.textContent ?? "").toLowerCase().includes(q);
                const visible = matchSender && matchQuery;
                if (visible) {
                    if (item.dataset.sitoolsFiltered !== undefined) {
                        delete item.dataset.sitoolsFiltered;
                    }
                    visibleCount += 1;
                }
                else if (item.dataset.sitoolsFiltered !== "1") {
                    item.dataset.sitoolsFiltered = "1";
                }
            }

            const sortedSenders = [...senderCounts.entries()].sort((a, b) => b[1] - a[1]);
            if (selectedSender && !senderCounts.has(selectedSender)) {
                selectedSender = "";
            }
            senderOptions = [
                { value: "", label: "全部发送人", count: items.length },
                ...sortedSenders.map(([nick, cnt]) => ({ value: nick, label: nick, count: cnt })),
            ];
            updateSenderButtonLabel();

            const filtered = Boolean(q || selectedSender);
            setTextIfChanged(
                countEl,
                filtered
                    ? `匹配 ${visibleCount} / ${items.length} 条`
                    : `已加载 ${items.length} 条${isEnd ? "" : "+"}`,
            );

            if (clearBtn) {
                const shouldHideClear = !searchQuery;
                if (clearBtn.hidden !== shouldHideClear) {
                    clearBtn.hidden = shouldHideClear;
                }
            }

            if (loadAllBtn) {
                const shouldHideLoadAll = isEnd && !loadingAll;
                if (loadAllBtn.hidden !== shouldHideLoadAll) {
                    loadAllBtn.hidden = shouldHideLoadAll;
                }
                if (loadAllBtn.disabled !== loadingAll) {
                    loadAllBtn.disabled = loadingAll;
                }
                setTextIfChanged(
                    loadAllBtn.querySelector<HTMLElement>(".q-button__slot-warp"),
                    loadingAll ? "加载中…" : "加载全部",
                );
            }

            if (scrollList) {
                const showEmpty = items.length > 0 && visibleCount === 0;
                if (showEmpty) {
                    if (!emptyEl) {
                        emptyEl = document.createElement("div");
                        emptyEl.className = `${ESSENCE_BAR_CLASS}__empty`;
                        emptyEl.textContent = "没有匹配当前条件的群精华消息";
                    }
                    if (!emptyEl.isConnected) {
                        scrollList.append(emptyEl);
                        listObserver?.takeRecords();
                    }
                }
                else if (emptyEl?.isConnected) {
                    emptyEl.remove();
                    listObserver?.takeRecords();
                }
            }
        };

        const scheduleFilterSync = (): void => {
            if (localDisposed || filterRafId) {
                return;
            }
            filterRafId = requestAnimationFrame(() => {
                filterRafId = 0;
                if (!localDisposed) {
                    applyFilterAndSyncMeta();
                }
            });
        };

        const runLoadAll = async (): Promise<void> => {
            if (loadingAll || localDisposed) {
                return;
            }
            loadingAll = true;
            applyFilterAndSyncMeta();
            try {
                const scrollList = document.querySelector<HTMLElement>(".group-essence__container .message-list .scroll-list");
                let stagnant = 0;
                let prevCount = scrollList?.querySelectorAll(":scope > .message-item").length ?? 0;
                for (let step = 0; step < 30 && !localDisposed; step += 1) {
                    const { isEnd, loadMoreFn } = getEssenceCtx();
                    if (isEnd) {
                        break;
                    }
                    if (loadMoreFn) {
                        try {
                            await Promise.resolve(loadMoreFn());
                        }
                        catch {}
                    }
                    else if (scrollList) {
                        scrollList.scrollTop = scrollList.scrollHeight;
                        scrollList.dispatchEvent(new Event("scroll"));
                    }
                    await new Promise(r => setTimeout(r, 320));
                    const nextCount = scrollList?.querySelectorAll(":scope > .message-item").length ?? 0;
                    if (nextCount <= prevCount) {
                        stagnant += 1;
                        if (stagnant >= 3) {
                            break;
                        }
                    }
                    else {
                        stagnant = 0;
                        prevCount = nextCount;
                    }
                }
            }
            finally {
                loadingAll = false;
                if (!localDisposed) {
                    applyFilterAndSyncMeta();
                }
            }
        };

        const runExportMarkdown = async (): Promise<void> => {
            if (exporting || localDisposed) {
                return;
            }
            exporting = true;
            const slot = exportBtn?.querySelector(".q-button__slot-warp");
            if (exportBtn) {
                exportBtn.disabled = true;
            }
            if (slot) {
                slot.textContent = "导出中…";
            }

            try {
                const { groupId, title } = getEssenceCtx();
                const hasActiveFilter = Boolean(searchQuery.trim() || selectedSender);
                let md = "";

                if (!hasActiveFilter && groupId) {
                    // 未筛选时直接拉取本群完整精华消息导出（包含全部页与清晰图片链接）
                    const res = await siToolsApi.getGroupEssenceMessages({ groupId });
                    if (localDisposed) {
                        return;
                    }
                    if (res.ok && res.items.length > 0) {
                        md = formatEssenceItemsToMarkdown(title, res.items);
                    }
                }

                if (!md) {
                    // 按当前筛选条件从原生列表直接导出
                    const scrollList = document.querySelector<HTMLElement>(".group-essence__container .message-list .scroll-list");
                    const visibleItems = scrollList
                        ? [...scrollList.querySelectorAll<HTMLElement>(":scope > .message-item")]
                                .filter(el => el.dataset.sitoolsFiltered !== "1")
                        : [];
                    if (visibleItems.length === 0) {
                        ui.toast("当前没有可导出的群精华消息", "info");
                        return;
                    }
                    const lines: string[] = [`# ${title}（${hasActiveFilter ? "筛选结果 " : ""}共 ${visibleItems.length} 条）`, ""];
                    for (const item of visibleItems) {
                        const nick = (item.querySelector(".message-item-container-top-info-nick")?.textContent ?? "未知成员").trim();
                        const meta = (item.querySelector(".message-item-container-top-info-send")?.textContent ?? "").trim();
                        const body = (item.querySelector(".message-item-container-bottom")?.textContent ?? "").replace(/展开$|收起$/, "").trim();
                        const imgs = [...item.querySelectorAll<HTMLImageElement>("img")]
                            .map(img => img.src)
                            .filter(s => /^https?:\/\//i.test(s));
                        lines.push(`## ${nick}${meta ? ` · ${meta}` : ""}`);
                        lines.push("");
                        if (body) {
                            lines.push(body);
                        }
                        for (const url of imgs) {
                            lines.push(`![图片](${url})`);
                        }
                        lines.push("", "---", "");
                    }
                    md = lines.join("\n");
                }

                await navigator.clipboard.writeText(md);
                if (!localDisposed) {
                    ui.toast("已将群精华 Markdown 复制到剪贴板", "success");
                }
            }
            catch (err) {
                if (!localDisposed) {
                    ui.toast(`导出失败：${err instanceof Error ? err.message : String(err)}`, "error");
                }
            }
            finally {
                exporting = false;
                if (!localDisposed) {
                    if (exportBtn) {
                        exportBtn.disabled = false;
                    }
                    if (slot) {
                        slot.textContent = "导出 Markdown";
                    }
                }
            }
        };

        const mountBarAfterTitle = (pageTitle: HTMLElement): void => {
            if (localDisposed) {
                return;
            }
            const container = pageTitle.closest<HTMLElement>(".group-essence__container");
            if (!container || container.querySelector(`.${ESSENCE_BAR_CLASS}`)) {
                scheduleFilterSync();
                return;
            }
            closeSenderMenu();

            const bar = document.createElement("div");
            bar.className = ESSENCE_BAR_CLASS;

            const searchWrap = document.createElement("div");
            searchWrap.className = `${ESSENCE_BAR_CLASS}__search-wrap`;
            const iconSpan = document.createElement("span");
            iconSpan.style.cssText = "display:inline-flex;align-items:center;flex-shrink:0";
            iconSpan.innerHTML = ICON_SEARCH;

            searchInput = document.createElement("input");
            searchInput.type = "text";
            searchInput.className = `${ESSENCE_BAR_CLASS}__input`;
            searchInput.placeholder = "搜索精华内容或发送人…";
            searchInput.addEventListener("input", () => {
                searchQuery = searchInput?.value ?? "";
                scheduleFilterSync();
            });

            clearBtn = document.createElement("button");
            clearBtn.type = "button";
            clearBtn.className = `${ESSENCE_BAR_CLASS}__clear`;
            clearBtn.textContent = "×";
            clearBtn.title = "清空搜索";
            clearBtn.hidden = true;
            clearBtn.addEventListener("click", () => {
                searchQuery = "";
                if (searchInput) {
                    searchInput.value = "";
                    searchInput.focus();
                }
                scheduleFilterSync();
            });

            searchWrap.append(iconSpan, searchInput, clearBtn);

            senderBtn = document.createElement("button");
            senderBtn.type = "button";
            senderBtn.className = `${ESSENCE_BAR_CLASS}__dropdown-btn`;
            senderBtn.title = "按发送人筛选";
            senderBtn.setAttribute("aria-haspopup", "listbox");
            senderBtn.setAttribute("aria-expanded", "false");

            senderBtnLabel = document.createElement("span");
            senderBtnLabel.className = `${ESSENCE_BAR_CLASS}__dropdown-label`;
            senderBtnLabel.textContent = "全部发送人 (0)";

            const arrowSpan = document.createElement("span");
            arrowSpan.className = `${ESSENCE_BAR_CLASS}__dropdown-arrow`;
            arrowSpan.innerHTML = ICON_CHEVRON;

            senderBtn.append(senderBtnLabel, arrowSpan);
            senderBtn.addEventListener("click", ev => {
                ev.preventDefault();
                ev.stopPropagation();
                openSenderMenu();
            });

            countEl = document.createElement("span");
            countEl.className = `${ESSENCE_BAR_CLASS}__count`;

            loadAllBtn = document.createElement("button");
            loadAllBtn.type = "button";
            loadAllBtn.className = "q-button q-button--secondary q-button--small";
            loadAllBtn.hidden = true;
            loadAllBtn.innerHTML = `<span class="q-button__slot-warp">加载全部</span>`;
            loadAllBtn.addEventListener("click", () => {
                void runLoadAll();
            });

            exportBtn = document.createElement("button");
            exportBtn.type = "button";
            exportBtn.className = "q-button q-button--secondary q-button--small";
            exportBtn.innerHTML = `<span class="q-button__slot-warp">导出 Markdown</span>`;
            exportBtn.addEventListener("click", () => {
                void runExportMarkdown();
            });

            bar.append(searchWrap, senderBtn, countEl, loadAllBtn, exportBtn);
            pageTitle.insertAdjacentElement("afterend", bar);
            barEl = bar;
            scheduleFilterSync();
        };

        const attachListObserver = (pageContent: HTMLElement): void => {
            if (localDisposed) {
                return;
            }
            listObserver?.disconnect();
            // 严禁监听包含 barEl 的外层 container，仅监听独立的 .page-content，并按帧节流 + 过滤自身空态节点
            listObserver = new MutationObserver(records => {
                const onlyOwnEmpty = records.every(rec => {
                    const nodes = [...rec.addedNodes, ...rec.removedNodes];
                    return nodes.length > 0 && nodes.every(n => n === emptyEl);
                });
                if (!onlyOwnEmpty) {
                    scheduleFilterSync();
                }
            });
            listObserver.observe(pageContent, { childList: true, subtree: true });
            scheduleFilterSync();
        };

        stopObserveTitle = dom.observe(".group-essence__container .page-title", el => {
            if (el instanceof HTMLElement) {
                mountBarAfterTitle(el);
            }
        });

        stopObserveContent = dom.observe(".group-essence__container .page-content", el => {
            if (el instanceof HTMLElement) {
                attachListObserver(el);
                return () => {
                    listObserver?.disconnect();
                    listObserver = null;
                };
            }
        });

        return () => {
            localDisposed = true;
            closeSenderMenu();
            if (filterRafId) {
                cancelAnimationFrame(filterRafId);
                filterRafId = 0;
            }
            stopObserveTitle?.();
            stopObserveTitle = null;
            stopObserveContent?.();
            stopObserveContent = null;
            listObserver?.disconnect();
            listObserver = null;
            barEl?.remove();
            barEl = null;
            emptyEl?.remove();
            emptyEl = null;
            for (const item of document.querySelectorAll<HTMLElement>(".message-item[data-sitools-filtered]")) {
                delete item.dataset.sitoolsFiltered;
            }
        };
    }

    /* ==================== 原生「群相册」窗口注入 ==================== */

    private mountPhotoEnhancer(): () => void {
        let localDisposed = false;
        let mainObserver: MutationObserver | null = null;
        let photoRafId = 0;
        let stopObserve: Cleanup | null = null;
        let ctxMenuEl: HTMLElement | null = null;
        let exportLinksBtn: HTMLButtonElement | null = null;

        const closeCtxMenu = (): void => {
            ctxMenuEl?.remove();
            ctxMenuEl = null;
            document.removeEventListener("mousedown", onDocDismiss, true);
            window.removeEventListener("keydown", onEscDismiss, true);
            window.removeEventListener("blur", closeCtxMenu);
        };

        const onDocDismiss = (ev: MouseEvent): void => {
            if (ctxMenuEl && ev.target instanceof Node && !ctxMenuEl.contains(ev.target)) {
                closeCtxMenu();
            }
        };

        const onEscDismiss = (ev: KeyboardEvent): void => {
            if (ev.key === "Escape") {
                closeCtxMenu();
            }
        };

        const resolveOriginalPhotoUrl = (img: HTMLImageElement): { url: string; fallbackUrl: string } => {
            const rawSrc = (img.currentSrc || img.src || "").trim();
            // 优先从原生 Feed Vue props 读取高分辨率链接，再升级 CDN /0 原图
            let bestUrl = "";
            const feedDetail = img.closest<VueElLike>(".feed-detail");
            if (feedDetail?.__vueParentComponent?.props) {
                const pics = feedDetail.__vueParentComponent.props.pictureList;
                if (Array.isArray(pics)) {
                    const feedImgs = [...feedDetail.querySelectorAll<HTMLImageElement>("img.feed-detail__content-photo")];
                    const idx = feedImgs.indexOf(img);
                    const rec = idx >= 0 ? (pics[idx] as Record<string, unknown> | undefined) : undefined;
                    const photourl = rec?.photourl as Record<string, { url?: string }> | undefined;
                    if (photourl) {
                        const orig = photourl["0"]?.url || photourl["1"]?.url || photourl["11"]?.url || "";
                        if (orig) {
                            bestUrl = upgradeGroupPhotoUrl(orig);
                        }
                    }
                }
            }
            const url = bestUrl || upgradeGroupPhotoUrl(rawSrc);
            return {
                url,
                fallbackUrl: rawSrc && rawSrc !== url ? rawSrc : "",
            };
        };

        const doCopyImage = (img: HTMLImageElement): void => {
            const { url, fallbackUrl } = resolveOriginalPhotoUrl(img);
            if (!url) {
                return;
            }
            void siToolsApi
                .copyQzoneImage({ url, fallbackUrl: fallbackUrl || undefined })
                .then(res => {
                    ui.toast(
                        res.ok ? "已复制高清原图到剪贴板" : (res.error || "复制原图失败"),
                        res.ok ? "success" : "error",
                    );
                })
                .catch(() => ui.toast("复制原图失败", "error"));
        };

        const doSaveImage = (img: HTMLImageElement): void => {
            const { url, fallbackUrl } = resolveOriginalPhotoUrl(img);
            if (!url) {
                return;
            }
            void siToolsApi
                .saveQzoneMedia({
                    url,
                    fallbackUrl: fallbackUrl || undefined,
                    mediaType: "image",
                })
                .then(res => {
                    if (!res.cancelled) {
                        ui.toast(
                            res.ok ? "已保存高清原图" : (res.error || "保存原图失败"),
                            res.ok ? "success" : "error",
                        );
                    }
                })
                .catch(() => ui.toast("保存原图失败", "error"));
        };

        const openPhotoCtxMenu = (img: HTMLImageElement, clientX: number, clientY: number): void => {
            closeCtxMenu();
            const { url } = resolveOriginalPhotoUrl(img);
            if (!url) {
                return;
            }
            const menu = document.createElement("div");
            menu.className = PHOTO_CTX_MENU_CLASS;

            const addItem = (iconSvg: string, label: string, onClick: () => void): void => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `${PHOTO_CTX_MENU_CLASS}__item`;
                const ico = document.createElement("span");
                ico.style.cssText = "display:inline-flex;align-items:center";
                ico.innerHTML = iconSvg;
                const txt = document.createElement("span");
                txt.textContent = label;
                btn.append(ico, txt);
                btn.addEventListener("click", () => {
                    closeCtxMenu();
                    onClick();
                });
                menu.append(btn);
            };

            addItem(ICON_COPY, "复制高清原图", () => doCopyImage(img));
            addItem(ICON_SAVE, "保存高清原图", () => doSaveImage(img));
            addItem(ICON_LINK, "复制原图链接", () => {
                void navigator.clipboard
                    .writeText(url)
                    .then(() => ui.toast("已复制原图链接", "success"))
                    .catch(() => ui.toast("复制链接失败", "error"));
            });

            document.body.append(menu);
            const rect = menu.getBoundingClientRect();
            const left = Math.max(8, Math.min(window.innerWidth - rect.width - 8, clientX));
            const top = Math.max(8, Math.min(window.innerHeight - rect.height - 8, clientY));
            menu.style.left = `${Math.round(left)}px`;
            menu.style.top = `${Math.round(top)}px`;

            ctxMenuEl = menu;
            document.addEventListener("mousedown", onDocDismiss, true);
            window.addEventListener("keydown", onEscDismiss, true);
            window.addEventListener("blur", closeCtxMenu);
        };

        const onPhotoContextMenu = (ev: MouseEvent): void => {
            if (!(ev.target instanceof HTMLElement)) {
                return;
            }
            const img = ev.target.closest<HTMLImageElement>(
                "img.feed-detail__content-photo, .img-wrapper img.img",
            );
            if (!img || !/^https?:\/\//i.test(img.currentSrc || img.src || "")) {
                return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            openPhotoCtxMenu(img, ev.clientX, ev.clientY);
        };

        const onPhotoActionClick = (ev: MouseEvent): void => {
            if (localDisposed || !(ev.target instanceof Element)) {
                return;
            }
            const btn = ev.target.closest<HTMLButtonElement>("[data-sitools-photo-action]");
            if (!btn) {
                return;
            }
            const host = btn.closest<HTMLElement>(".sitools-photo-host");
            const img = host?.querySelector<HTMLImageElement>(
                "img.feed-detail__content-photo, .img-wrapper img.img",
            );
            if (!img) {
                return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            if (btn.dataset.sitoolsPhotoAction === "copy") {
                doCopyImage(img);
            }
            else if (btn.dataset.sitoolsPhotoAction === "save") {
                doSaveImage(img);
            }
        };

        const decoratePhotos = (root: HTMLElement): void => {
            if (localDisposed) {
                return;
            }
            const imgs = root.querySelectorAll<HTMLImageElement>(
                "img.feed-detail__content-photo, .img-wrapper img.img",
            );
            for (const img of imgs) {
                const host = img.parentElement;
                if (!host || host.querySelector(`:scope > .${PHOTO_ACTION_OVERLAY_CLASS}`)) {
                    continue;
                }
                if (!/^https?:\/\//i.test(img.currentSrc || img.src || "")) {
                    continue;
                }
                host.classList.add("sitools-photo-host");

                const overlay = document.createElement("div");
                overlay.className = PHOTO_ACTION_OVERLAY_CLASS;

                const copyBtn = document.createElement("button");
                copyBtn.type = "button";
                copyBtn.className = `${PHOTO_ACTION_OVERLAY_CLASS}__btn`;
                copyBtn.dataset.sitoolsPhotoAction = "copy";
                copyBtn.title = "复制高清原图";
                copyBtn.innerHTML = `${ICON_COPY}<span>复制</span>`;

                const saveBtn = document.createElement("button");
                saveBtn.type = "button";
                saveBtn.className = `${PHOTO_ACTION_OVERLAY_CLASS}__btn`;
                saveBtn.dataset.sitoolsPhotoAction = "save";
                saveBtn.title = "保存高清原图";
                saveBtn.innerHTML = `${ICON_SAVE}<span>保存</span>`;

                overlay.append(copyBtn, saveBtn);
                host.append(overlay);
            }

            // 顶栏右侧原生按钮组补充「复制原图链接」按钮（沿用 QQ 原生 q-button--secondary 样式）
            const rightBar = root.querySelector<HTMLElement>(".func-bar__right .right-bar");
            const hasPhotosOnScreen = root.querySelector("img.feed-detail__content-photo, .img-wrapper img.img") !== null;
            if (rightBar) {
                let btn = rightBar.querySelector<HTMLButtonElement>(`#${PHOTO_TOOLBAR_BTN_ID}`);
                if (hasPhotosOnScreen && !btn) {
                    btn = document.createElement("button");
                    btn.id = PHOTO_TOOLBAR_BTN_ID;
                    btn.type = "button";
                    btn.className = "q-button q-button--secondary q-button--small item-btn";
                    btn.title = "复制当前页全部照片高清原图链接";
                    btn.innerHTML = `<span class="q-button__slot-warp"> 复制原图链接 </span>`;
                    btn.addEventListener("click", () => {
                        const currentImgs = [...root.querySelectorAll<HTMLImageElement>(
                            "img.feed-detail__content-photo, .img-wrapper img.img",
                        )];
                        const urls = [...new Set(
                            currentImgs
                                .map(im => resolveOriginalPhotoUrl(im).url)
                                .filter(Boolean),
                        )];
                        if (urls.length === 0) {
                            ui.toast("当前页面暂无可复制的照片", "info");
                            return;
                        }
                        void navigator.clipboard
                            .writeText(urls.join("\n"))
                            .then(() => ui.toast(`已复制 ${urls.length} 条高清原图链接`, "success"))
                            .catch(() => ui.toast("复制链接失败", "error"));
                    });
                    const firstBtn = rightBar.querySelector("button");
                    if (firstBtn) {
                        rightBar.insertBefore(btn, firstBtn);
                    }
                    else {
                        rightBar.append(btn);
                    }
                    exportLinksBtn = btn;
                }
                else if (!hasPhotosOnScreen && btn) {
                    btn.remove();
                    if (exportLinksBtn === btn) {
                        exportLinksBtn = null;
                    }
                }
            }
            // 清空本次自身 DOM 注入产生的变更队列，避免二次触发 MutationObserver
            mainObserver?.takeRecords();
        };

        const attachMain = (root: HTMLElement): void => {
            if (localDisposed) {
                return;
            }
            decoratePhotos(root);
            mainObserver?.disconnect();
            mainObserver = new MutationObserver(records => {
                if (photoRafId || localDisposed || isOwnPhotoMutation(records)) {
                    return;
                }
                photoRafId = requestAnimationFrame(() => {
                    photoRafId = 0;
                    if (!localDisposed && root.isConnected) {
                        decoratePhotos(root);
                    }
                });
            });
            mainObserver.observe(root, { childList: true, subtree: true });
        };

        document.addEventListener("contextmenu", onPhotoContextMenu, true);
        document.addEventListener("click", onPhotoActionClick, true);
        stopObserve = dom.observe(".group-photo__container", el => {
            if (el instanceof HTMLElement) {
                attachMain(el);
                return () => {
                    mainObserver?.disconnect();
                    mainObserver = null;
                };
            }
        });

        return () => {
            localDisposed = true;
            if (photoRafId) {
                cancelAnimationFrame(photoRafId);
                photoRafId = 0;
            }
            closeCtxMenu();
            document.removeEventListener("contextmenu", onPhotoContextMenu, true);
            document.removeEventListener("click", onPhotoActionClick, true);
            stopObserve?.();
            stopObserve = null;
            mainObserver?.disconnect();
            mainObserver = null;
            exportLinksBtn?.remove();
            exportLinksBtn = null;
            for (const el of document.querySelectorAll(`.${PHOTO_ACTION_OVERLAY_CLASS}`)) {
                el.remove();
            }
            for (const host of document.querySelectorAll<HTMLElement>(".sitools-photo-host")) {
                host.classList.remove("sitools-photo-host");
            }
        };
    }
}
