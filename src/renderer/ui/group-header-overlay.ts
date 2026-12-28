import type { CloverStyleHandle } from "clover:renderer";
import type { GetGroupTodoResult, GroupClockInResult } from "../../shared";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";

const STYLE_ID = "clovernt-sitools-group-header-overlay-styles";
const HIDDEN_TODOS_STORAGE_KEY = "clovernt-sitools:hidden-group-todos:v1";
const TODO_CACHE_TTL_MS = 60_000;
const PACKET_LOCKED_COOLDOWN_MS = 60_000;

interface HiddenTodoRecord {
    key: string;
    seq: number;
    kind: "finished" | "dismissed";
    at: number;
}

function loadHiddenTodos(): Map<string, HiddenTodoRecord> {
    const out = new Map<string, HiddenTodoRecord>();
    try {
        const raw = window.localStorage?.getItem(HIDDEN_TODOS_STORAGE_KEY);
        if (!raw) {
            return out;
        }
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return out;
        }
        for (const [gid, val] of Object.entries(parsed as Record<string, unknown>)) {
            if (!val || typeof val !== "object") {
                continue;
            }
            const rec = val as Partial<HiddenTodoRecord>;
            if (
                typeof rec.key === "string"
                && rec.key
                && (rec.kind === "finished" || rec.kind === "dismissed")
            ) {
                out.set(gid, {
                    key: rec.key,
                    seq: typeof rec.seq === "number" && Number.isFinite(rec.seq) ? rec.seq : 0,
                    kind: rec.kind,
                    at: typeof rec.at === "number" && Number.isFinite(rec.at) ? rec.at : 0,
                });
            }
        }
    }
    catch {}
    return out;
}

function persistHiddenTodos(map: Map<string, HiddenTodoRecord>): void {
    try {
        const entries = [...map.entries()]
            .sort((a, b) => b[1].at - a[1].at)
            .slice(0, 200);
        const obj: Record<string, HiddenTodoRecord> = {};
        for (const [k, v] of entries) {
            obj[k] = v;
        }
        window.localStorage?.setItem(HIDDEN_TODOS_STORAGE_KEY, JSON.stringify(obj));
    }
    catch {}
}

function matchesHiddenTodo(
    entry: HiddenTodoRecord | undefined,
    todo: GetGroupTodoResult | undefined,
): boolean {
    if (!entry || !todo?.ok || !todo.hasTodo) {
        return false;
    }
    if (entry.seq > 0 && todo.sequence && entry.seq === todo.sequence) {
        return true;
    }
    return entry.key === makeTodoKey(todo);
}

/** 群打卡 Logo（匹配 QQNT 右上角顶栏 20x20 / 1.45px 线框风格） */
export const CLOCK_IN_LOGO_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="4.2" width="14" height="12.6" rx="2.7" stroke="currentColor" stroke-width="1.45"/><path d="M6.6 2.5V5.3M13.4 2.5V5.3M3.4 8.1H16.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M7.1 12.1L9.2 14.1L13.1 10.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** 群待办 Logo（用于顶部悬浮横幅标签） */
const TODO_BADGE_LOGO_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="2.1" y="2.4" width="11.8" height="11.2" rx="2.4" stroke="currentColor" stroke-width="1.35"/><path d="M5.2 8.2L7.1 10.1L10.9 6.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const CLOSE_MINI_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M4.2 4.2L11.8 11.8M11.8 4.2L4.2 11.8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`;

const OVERLAY_CSS = `
.sitools-header-clockin-wrap {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    -webkit-app-region: no-drag;
}

.sitools-header-clockin-wrap[hidden] {
    display: none !important;
}

.sitools-header-clockin-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_primary, rgba(0, 0, 0, 0.78));
    cursor: pointer;
    -webkit-app-region: no-drag;
    transition: background-color 0.14s ease, color 0.14s ease, opacity 0.14s ease;
}

.sitools-header-clockin-btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--brand_standard, #0099ff);
}

.sitools-header-clockin-btn:disabled {
    opacity: 0.55;
    cursor: wait;
}

.sitools-header-clockin-btn.is-done {
    color: var(--brand_standard, #0099ff);
}

.sitools-header-clockin-btn.is-done::after {
    content: "";
    position: absolute;
    right: 4px;
    bottom: 4px;
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: #16a34a;
    box-shadow: 0 0 0 1.5px var(--bg_top_light, #ffffff);
}

body[q-theme="dark"] .sitools-header-clockin-btn,
body.q-theme-tokens-dark .sitools-header-clockin-btn {
    color: var(--icon_primary, rgba(255, 255, 255, 0.82));
}

body[q-theme="dark"] .sitools-header-clockin-btn:hover:not(:disabled),
body.q-theme-tokens-dark .sitools-header-clockin-btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-header-clockin-btn.is-done::after,
body.q-theme-tokens-dark .sitools-header-clockin-btn.is-done::after {
    box-shadow: 0 0 0 1.5px var(--bg_top_light, #262626);
}

.sitools-header-clockin-btn svg {
    width: 19px;
    height: 19px;
    display: block;
}

.sitools-todo-host {
    position: relative !important;
}

.sitools-floating-todo {
    position: absolute;
    top: var(--sitools-todo-top, 8px);
    left: 14px;
    right: 14px;
    z-index: 30;
    pointer-events: none;
    display: flex;
    justify-content: center;
    box-sizing: border-box;
    font-family: inherit;
}

.sitools-floating-todo[hidden] {
    display: none !important;
}

.sitools-floating-todo__bar {
    pointer-events: auto;
    -webkit-app-region: no-drag;
    width: 100%;
    max-width: 780px;
    min-height: 36px;
    padding: 6px 10px 6px 10px;
    border-radius: 10px;
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.07));
    background: rgba(255, 255, 255, 0.84);
    background: color-mix(in srgb, var(--bg_top_light, #ffffff) 84%, transparent);
    -webkit-backdrop-filter: blur(18px) saturate(135%);
    backdrop-filter: blur(18px) saturate(135%);
    color: var(--text_primary, #000000);
    box-shadow:
        0 4px 16px rgba(0, 0, 0, 0.08),
        0 1px 3px rgba(0, 0, 0, 0.04);
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
}

.sitools-floating-todo__bar.is-expanded {
    align-items: flex-start;
    padding-top: 8px;
    padding-bottom: 8px;
}

body[q-theme="dark"] .sitools-floating-todo__bar,
body.q-theme-tokens-dark .sitools-floating-todo__bar {
    background: rgba(38, 38, 38, 0.84);
    background: color-mix(in srgb, var(--bg_top_light, #262626) 84%, transparent);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: var(--border_primary, rgba(255, 255, 255, 0.1));
    box-shadow: 0 6px 22px rgba(0, 0, 0, 0.42), 0 1px 4px rgba(0, 0, 0, 0.24);
}

.sitools-floating-todo__badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    line-height: 18px;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
    color: var(--brand_standard, #0099ff);
    user-select: none;
}

.sitools-floating-todo__badge svg {
    width: 13px;
    height: 13px;
    display: block;
    flex-shrink: 0;
}

.sitools-floating-todo__text-btn {
    flex: 1 1 auto;
    min-inline-size: 0;
    margin: 0;
    padding: 2px 0;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12.5px;
    line-height: 1.45;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-floating-todo__text-btn:focus-visible {
    outline: 2px solid var(--brand_standard, #0099ff);
    outline-offset: -2px;
    border-radius: 4px;
}

.sitools-floating-todo__bar.is-expanded .sitools-floating-todo__text-btn {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    overflow: visible;
    text-overflow: clip;
}

.sitools-floating-todo__actions {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
}

.sitools-floating-todo__action {
    border: none;
    border-radius: 6px;
    padding: 3px 9px;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 18px;
    cursor: pointer;
    transition: background-color 0.14s ease, opacity 0.14s ease, filter 0.14s ease;
}

.sitools-floating-todo__action:disabled {
    opacity: 0.48;
    cursor: not-allowed;
}

.sitools-floating-todo__action--done {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-floating-todo__action--done:hover:not(:disabled) {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 22%, transparent);
}

.sitools-floating-todo__action--remove {
    background: rgba(0, 0, 0, 0.05);
    color: var(--text_secondary, rgba(0, 0, 0, 0.65));
}

.sitools-floating-todo__action--remove:hover:not(:disabled) {
    background: rgba(229, 72, 59, 0.13);
    color: var(--feedback_error, #e5483b);
}

body[q-theme="dark"] .sitools-floating-todo__action--remove,
body.q-theme-tokens-dark .sitools-floating-todo__action--remove {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.72);
}

body[q-theme="dark"] .sitools-floating-todo__action--remove:hover:not(:disabled),
body.q-theme-tokens-dark .sitools-floating-todo__action--remove:hover:not(:disabled) {
    background: rgba(229, 72, 59, 0.22);
    color: #fca5a5;
}

.sitools-floating-todo__dismiss {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--text_secondary, rgba(0, 0, 0, 0.48));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-floating-todo__dismiss:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_primary, #000000);
}

body[q-theme="dark"] .sitools-floating-todo__dismiss,
body.q-theme-tokens-dark .sitools-floating-todo__dismiss {
    color: rgba(255, 255, 255, 0.52);
}

body[q-theme="dark"] .sitools-floating-todo__dismiss:hover,
body.q-theme-tokens-dark .sitools-floating-todo__dismiss:hover {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.9);
}
`;

export interface GroupToolsSharedState {
    getClockIn(groupId: string): GroupClockInResult | undefined;
    setClockIn(groupId: string, result: GroupClockInResult): void;
    getTodo(groupId: string): GetGroupTodoResult | undefined;
    setTodo(groupId: string, result: GetGroupTodoResult): void;
    isTodoDismissed(groupId: string): boolean;
    reopenTodoBanner(groupId: string): void;
    refreshTodo(
        groupId: string,
        options?: { force?: boolean; unDismiss?: boolean },
    ): Promise<GetGroupTodoResult | null>;
    onChange(listener: () => void): () => void;
}

interface CachedTodoEntry {
    result: GetGroupTodoResult;
    fetchedAt: number;
}

const DIRECT_HEADER_ACTION_SELECTORS = [
    ".aio .panel-header__action",
    ".aio .chat-header__action",
    ".aio .chat-header .header-ops",
    ".aio .chat-header .func-menu",
    ".chat-header .panel-header__action",
    ".panel-header__action",
    ".chat-header__action",
].join(", ");

const HEADER_ANCHOR_BUTTON_SELECTOR = [
    "[aria-label=\"群聊设置\"]",
    "[aria-label=\"聊天设置\"]",
    "[aria-label=\"群应用\"]",
    "[aria-label=\"邀请加群\"]",
    "[aria-label=\"屏幕共享\"]",
    "[aria-label=\"语音通话\"]",
    "[aria-label=\"视频通话\"]",
    "[title=\"群聊设置\"]",
    "[title=\"聊天设置\"]",
    "[title=\"群应用\"]",
    "[title=\"邀请加群\"]",
    "[title=\"屏幕共享\"]",
    "[title=\"语音通话\"]",
    "[title=\"视频通话\"]",
].join(", ");

function isExcludedContainer(el: Element): boolean {
    return Boolean(
        el.closest(
            [
                "dialog",
                ".chat-func-bar",
                ".chat-input-area",
                ".q-context-menu",
                ".q-popover",
                ".q-popup",
                ".q-dropdown",
                ".q-menu",
                ".record-all-msg",
                "[role=\"menu\"]",
                "[role=\"menuitem\"]",
                "[role=\"listbox\"]",
                "[class*=\"popover\"]",
                "[class*=\"popup\"]",
                "[class*=\"dropdown\"]",
                "[class*=\"context-menu\"]",
            ].join(", "),
        ),
    );
}

function isTopRightActionBarRect(rect: DOMRect): boolean {
    return (
        rect.width >= 44
        && rect.height >= 20
        && rect.height <= 72
        && rect.top >= 0
        && rect.top < 110
        && rect.bottom <= 120
        && rect.right > window.innerWidth * 0.45
    );
}

function findChatHeaderBar(scope: ParentNode): HTMLElement | null {
    const named = scope.querySelectorAll<HTMLElement>(
        ".chat-header, .panel-header, .aio-header, [class*=\"chat-header\"], [class*=\"panel-header\"], [class*=\"aio-header\"], [class*=\"header-bar\"]",
    );
    for (const el of named) {
        if (isExcludedContainer(el)) {
            continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width >= 200 && rect.height >= 32 && rect.height <= 84 && rect.top >= 0 && rect.top < 120) {
            return el;
        }
    }

    if (scope instanceof HTMLElement) {
        const queue: HTMLElement[] = [...scope.children].filter(
            (c): c is HTMLElement => c instanceof HTMLElement,
        );
        for (let i = 0; i < queue.length && i < 24; i += 1) {
            const el = queue[i]!;
            if (isExcludedContainer(el)) {
                continue;
            }
            const rect = el.getBoundingClientRect();
            if (
                rect.width >= 220
                && rect.height >= 36
                && rect.height <= 80
                && rect.top >= 0
                && rect.top < 110
                && el.querySelectorAll("svg, .q-svg-icon").length >= 2
            ) {
                return el;
            }
            if (rect.top < 120 && rect.height > 80) {
                for (const child of el.children) {
                    if (child instanceof HTMLElement) {
                        queue.push(child);
                    }
                }
            }
        }
    }

    return null;
}

function isHorizontalIconRow(el: HTMLElement): boolean {
    if (
        isExcludedContainer(el)
        || el.tagName === "BUTTON"
        || Boolean(el.closest("button"))
    ) {
        return false;
    }
    const selfRect = el.getBoundingClientRect();
    if (
        selfRect.top < 0
        || selfRect.top > 100
        || selfRect.bottom > 116
        || selfRect.height < 18
        || selfRect.height > 56
        || selfRect.width < 90
    ) {
        return false;
    }

    const style = getComputedStyle(el);
    if (
        style.flexDirection === "column"
        || style.flexDirection === "column-reverse"
    ) {
        return false;
    }

    const iconChildRects: DOMRect[] = [];
    for (const child of el.children) {
        if (!(child instanceof HTMLElement)) {
            continue;
        }
        if (
            child.classList.contains("sitools-header-clockin-wrap")
            || isExcludedContainer(child)
        ) {
            continue;
        }
        // 只统计真正包含图标的同排按钮项，排除「图标 + 文字」菜单行
        if (!child.matches("svg, .q-svg-icon") && !child.querySelector("svg, .q-svg-icon")) {
            continue;
        }
        const r = child.getBoundingClientRect();
        if (
            r.width >= 14
            && r.height >= 14
            && r.width <= 72
            && r.height <= 48
            && r.bottom <= 116
        ) {
            iconChildRects.push(r);
        }
    }
    if (iconChildRects.length < 2) {
        return false;
    }
    const first = iconChildRects[0]!;
    return iconChildRects.some(
        r => Math.abs(r.top - first.top) <= 10 && Math.abs(r.left - first.left) >= 16,
    );
}

function findInnerHorizontalIconRow(container: HTMLElement): HTMLElement | null {
    if (isHorizontalIconRow(container)) {
        return container;
    }
    for (const child of container.querySelectorAll<HTMLElement>("div, ul, nav, section")) {
        if (child.closest(".sitools-header-clockin-wrap") || isExcludedContainer(child)) {
            continue;
        }
        if (isHorizontalIconRow(child)) {
            return child;
        }
    }
    return null;
}

function findChatHeaderActionHost(): { host: HTMLElement; headerBottom: number } | null {
    const scope: ParentNode
        = document.querySelector(".aio.vue-component, .aio, .chat-panel") ?? document;

    // 1. 直接匹配 QQNT 顶栏右侧操作区类名，并下钻到真正的横向图标行（跳过纵向列包装器）
    for (const cand of scope.querySelectorAll<HTMLElement>(DIRECT_HEADER_ACTION_SELECTORS)) {
        if (isExcludedContainer(cand)) {
            continue;
        }
        const rect = cand.getBoundingClientRect();
        if (!isTopRightActionBarRect(rect)) {
            continue;
        }
        const row = findInnerHorizontalIconRow(cand);
        if (row) {
            return { host: row, headerBottom: Math.max(rect.bottom, row.getBoundingClientRect().bottom) };
        }
    }

    // 2. 通过右上角原生功能按钮（语音通话/视频通话/群应用/群聊设置等）反查最近的横向并排容器
    for (const btn of scope.querySelectorAll<HTMLElement>(HEADER_ANCHOR_BUTTON_SELECTOR)) {
        if (isExcludedContainer(btn)) {
            continue;
        }
        const btnRect = btn.getBoundingClientRect();
        if (
            btnRect.width < 10
            || btnRect.height < 10
            || btnRect.top < 0
            || btnRect.top > 140
            || btnRect.right < window.innerWidth * 0.45
        ) {
            continue;
        }

        let cur: HTMLElement | null = btn.parentElement;
        for (let depth = 0; cur && depth < 5; depth += 1) {
            const rect = cur.getBoundingClientRect();
            if (
                rect.height >= 18
                && rect.height <= 56
                && rect.width >= 56
                && rect.width <= window.innerWidth * 0.65
                && isHorizontalIconRow(cur)
            ) {
                return { host: cur, headerBottom: rect.bottom };
            }
            cur = cur.parentElement;
        }
    }

    // 3. 结构兜底：在聊天顶栏右侧找到最靠外的纯图标横向行（不含群名文本、不进入下拉弹层）
    const header = findChatHeaderBar(scope);
    if (header) {
        const hRect = header.getBoundingClientRect();
        const candidates = header.querySelectorAll<HTMLElement>("div, ul, section");
        for (const d of candidates) {
            if (d.closest(".sitools-header-clockin-wrap") || isExcludedContainer(d)) {
                continue;
            }
            if (!isHorizontalIconRow(d)) {
                continue;
            }
            const dRect = d.getBoundingClientRect();
            if (
                dRect.left < hRect.left + hRect.width * 0.3
                || dRect.width < 56
                || dRect.width > hRect.width * 0.72
            ) {
                continue;
            }
            if (d.querySelectorAll("svg, .q-svg-icon").length < 2) {
                continue;
            }
            return { host: d, headerBottom: hRect.bottom };
        }
    }

    return null;
}

function findHeaderBottomRect(): number {
    const scope: ParentNode
        = document.querySelector(".aio.vue-component, .aio, .chat-panel") ?? document;
    const header = findChatHeaderBar(scope);
    return header ? header.getBoundingClientRect().bottom : 0;
}

function findMessageAreaHost(): { host: HTMLElement; topOffset: number } | null {
    const scope: ParentNode
        = document.querySelector(".aio.vue-component, .aio, .chat-panel") ?? document;
    const headerBottom = findHeaderBottomRect();

    const preferredSelectors = [
        ".chat-msg-area",
        ".ml-root",
        ".chat-msg-area__vlist",
        ".ml-list",
    ];

    let candidate: HTMLElement | null = null;
    for (const sel of preferredSelectors) {
        const el = scope.querySelector<HTMLElement>(sel);
        if (!el || isExcludedContainer(el)) {
            continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width >= 200 && rect.height >= 120) {
            candidate = el;
            break;
        }
    }

    if (!candidate) {
        const anyItem = scope.querySelector<HTMLElement>(".ml-item, .message-container");
        if (anyItem && !isExcludedContainer(anyItem)) {
            candidate = anyItem.closest<HTMLElement>(
                ".chat-msg-area, .ml-root, .ml-list, .vue-recycle-scroller",
            ) ?? anyItem.parentElement;
        }
    }

    if (!candidate) {
        return null;
    }

    // 避免直接挂在会随消息滚动的内层滚动容器里，向上取包住列表的非滚动外层容器
    let host = candidate;
    for (let i = 0; i < 4; i += 1) {
        const style = getComputedStyle(host);
        const isScrollable
            = style.overflowY === "auto"
                || style.overflowY === "scroll"
                || style.overflowY === "overlay"
                || host.classList.contains("ml-list")
                || host.classList.contains("vue-recycle-scroller");
        if (!isScrollable) {
            break;
        }
        const parent = host.parentElement;
        if (!parent || parent === document.body || parent.querySelector(".chat-func-bar")) {
            break;
        }
        host = parent;
    }

    const hostRect = host.getBoundingClientRect();
    let topOffset = 8;
    if (headerBottom > 0 && hostRect.top < headerBottom - 4) {
        // 如果容器包住了顶栏，自动偏移到顶栏正下方 8px
        topOffset = Math.max(8, Math.round(headerBottom - hostRect.top + 8));
    }
    return { host, topOffset };
}

function makeTodoKey(todo: GetGroupTodoResult): string {
    return `${todo.sequence ?? 0}:${todo.preview ?? ""}`;
}

export class GroupHeaderOverlayController implements GroupToolsSharedState {
    private headerClockInEnabled = false;
    private floatingTodoEnabled = false;
    private styleHandle: CloverStyleHandle | null = null;
    private observer: MutationObserver | null = null;
    private syncTimer: ReturnType<typeof setTimeout> | null = null;
    private activeClickCleanup: (() => void) | null = null;

    private headerBtnWrap: HTMLElement | null = null;
    private headerBtnEl: HTMLButtonElement | null = null;
    private headerHostEl: HTMLElement | null = null;

    private todoBannerWrap: HTMLElement | null = null;
    private todoHostEl: HTMLElement | null = null;
    private todoExpanded = false;
    private lastRenderedTodoSig = "";

    private currentGroupId = "";
    private disposed = false;
    private clockInBusy = false;
    private todoBusy = false;
    private packetLockedUntil = 0;

    private readonly clockInByGroup = new Map<string, { result: GroupClockInResult; dayKey: string }>();
    private readonly todoByGroup = new Map<string, CachedTodoEntry>();
    private readonly hiddenTodoByGroup = loadHiddenTodos();
    private readonly inflightTodoByGroup = new Map<string, Promise<GetGroupTodoResult | null>>();
    private readonly listeners = new Set<() => void>();

    setOptions(options: {
        headerClockInButton: boolean;
        floatingTodoBanner: boolean;
    }): void {
        const changed
            = this.headerClockInEnabled !== options.headerClockInButton
                || this.floatingTodoEnabled !== options.floatingTodoBanner;
        this.headerClockInEnabled = options.headerClockInButton;
        this.floatingTodoEnabled = options.floatingTodoBanner;

        if (!this.headerClockInEnabled && !this.floatingTodoEnabled) {
            this.stop();
            return;
        }
        this.start();
        if (changed) {
            if (!this.headerClockInEnabled) {
                this.unmountHeaderButton();
            }
            if (!this.floatingTodoEnabled) {
                this.unmountTodoBanner();
            }
            this.syncNow();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.headerClockInEnabled = false;
        this.floatingTodoEnabled = false;
        this.stop();
        this.styleHandle?.();
        this.styleHandle = null;
        this.clockInByGroup.clear();
        this.todoByGroup.clear();
        this.hiddenTodoByGroup.clear();
        this.inflightTodoByGroup.clear();
        this.listeners.clear();
    }

    getClockIn(groupId: string): GroupClockInResult | undefined {
        const entry = this.clockInByGroup.get(groupId);
        if (!entry) {
            return undefined;
        }
        if (entry.dayKey !== new Date().toDateString()) {
            this.clockInByGroup.delete(groupId);
            return undefined;
        }
        return entry.result;
    }

    setClockIn(groupId: string, result: GroupClockInResult): void {
        if (!groupId || this.disposed) {
            return;
        }
        const today = new Date().toDateString();
        this.clockInByGroup.delete(groupId);
        this.clockInByGroup.set(groupId, { result, dayKey: today });
        if (this.clockInByGroup.size > 100) {
            for (const [k, v] of [...this.clockInByGroup.entries()]) {
                if (v.dayKey !== today || this.clockInByGroup.size > 100) {
                    this.clockInByGroup.delete(k);
                }
            }
        }
        this.renderHeaderButton();
        this.emitChange();
    }

    getTodo(groupId: string): GetGroupTodoResult | undefined {
        const entry = this.todoByGroup.get(groupId);
        if (!entry) {
            return undefined;
        }
        // Touch LRU order
        this.todoByGroup.delete(groupId);
        this.todoByGroup.set(groupId, entry);
        return entry.result;
    }

    setTodo(groupId: string, result: GetGroupTodoResult): void {
        if (!groupId || this.disposed) {
            return;
        }
        const now = Date.now();
        this.todoByGroup.delete(groupId);
        this.todoByGroup.set(groupId, { result, fetchedAt: now });
        while (this.todoByGroup.size > 50) {
            const oldest = this.todoByGroup.keys().next().value;
            if (!oldest) {
                break;
            }
            this.todoByGroup.delete(oldest);
        }
        while (this.hiddenTodoByGroup.size > 200) {
            const oldest = this.hiddenTodoByGroup.keys().next().value;
            if (!oldest) {
                break;
            }
            this.hiddenTodoByGroup.delete(oldest);
        }
        // 仅当该群切换成了全新的待办时，才清除旧待办的已完成/已收起记录
        if (result.ok && result.hasTodo) {
            const existing = this.hiddenTodoByGroup.get(groupId);
            if (existing && !matchesHiddenTodo(existing, result)) {
                this.hiddenTodoByGroup.delete(groupId);
                persistHiddenTodos(this.hiddenTodoByGroup);
            }
        }
        this.renderTodoBanner();
        this.emitChange();
    }

    isTodoDismissed(groupId: string): boolean {
        if (!this.floatingTodoEnabled) {
            return false;
        }
        const cached = this.todoByGroup.get(groupId)?.result;
        const hidden = this.hiddenTodoByGroup.get(groupId);
        return Boolean(hidden?.kind === "dismissed" && matchesHiddenTodo(hidden, cached));
    }

    reopenTodoBanner(groupId: string): void {
        if (!groupId || !this.floatingTodoEnabled || this.disposed) {
            return;
        }
        this.hiddenTodoByGroup.delete(groupId);
        persistHiddenTodos(this.hiddenTodoByGroup);
        this.todoExpanded = false;
        this.ensureTodoBannerMounted();
        this.renderTodoBanner();
        this.emitChange();
    }

    onChange(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    async refreshTodo(
        groupId: string,
        options?: { force?: boolean; unDismiss?: boolean },
    ): Promise<GetGroupTodoResult | null> {
        if (!groupId) {
            return null;
        }
        if (options?.unDismiss) {
            this.hiddenTodoByGroup.delete(groupId);
            persistHiddenTodos(this.hiddenTodoByGroup);
            this.todoExpanded = false;
        }

        const cached = this.todoByGroup.get(groupId);
        if (
            !options?.force
            && cached
            && Date.now() - cached.fetchedAt < TODO_CACHE_TTL_MS
        ) {
            this.renderTodoBanner();
            return cached.result;
        }

        if (!options?.force && Date.now() < this.packetLockedUntil) {
            return cached?.result ?? null;
        }

        const existing = this.inflightTodoByGroup.get(groupId);
        if (existing) {
            return existing;
        }

        const reqPromise = siToolsApi
            .getGroupTodo({ groupId })
            .then(res => {
                if (this.disposed) {
                    return null;
                }
                if (res.packetLocked) {
                    this.packetLockedUntil = Date.now() + PACKET_LOCKED_COOLDOWN_MS;
                }
                else if (res.ok) {
                    this.packetLockedUntil = 0;
                }
                this.setTodo(groupId, res);
                return res;
            })
            .catch(err => {
                rendererLog.debug(`auto getGroupTodo(${groupId}) skipped: ${String(err)}`);
                return null;
            })
            .finally(() => {
                this.inflightTodoByGroup.delete(groupId);
            });

        this.inflightTodoByGroup.set(groupId, reqPromise);
        return reqPromise;
    }

    private emitChange(): void {
        for (const fn of this.listeners) {
            try {
                fn();
            }
            catch {}
        }
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(OVERLAY_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
            });
        }
    }

    private start(): void {
        this.disposed = false;
        this.ensureStyle();
        if (this.observer) {
            return;
        }

        this.observer = new MutationObserver(records => {
            const hasExternal = records.some(rec => {
                const t = rec.target;
                if (t instanceof Element) {
                    if (t.closest(".ml-list, .ml-item, .vue-recycle-scroller, .sitools-floating-todo, .sitools-header-clockin-wrap, [data-sitools-dockable], .sitools-dock-tray, .sitools-dock-popover, .sitools-dock-snap-guide, dialog.sitools-tm-dialog, dialog.sitools-qzone-dialog, dialog.sitools-gdc-dialog, dialog.sitools-ubl-dialog, .sitools-synthid-host, .sitools-qz-menu, [data-sitools-link-cards]")) {
                        return false;
                    }
                }
                return true;
            });
            if (hasExternal) {
                this.scheduleSync(180);
            }
        });
        this.observer.observe(document.body, {
            childList: true,
            subtree: true,
        });

        const onDocClick = (ev: MouseEvent): void => {
            if (
                ev.target instanceof Element
                && ev.target.closest(".sitools-floating-todo, .sitools-header-clockin-wrap, [data-sitools-dockable], .sitools-dock-tray, .sitools-dock-popover, .sitools-dock-snap-guide, dialog.sitools-tm-dialog, dialog.sitools-qzone-dialog, dialog.sitools-gdc-dialog, dialog.sitools-ubl-dialog, .sitools-synthid-host, .sitools-qz-menu, [data-sitools-link-cards]")
            ) {
                return;
            }
            this.scheduleSync(180);
        };
        const onWindowFocus = (): void => {
            this.scheduleSync(180);
        };
        const onWindowResize = (): void => {
            this.pendingResizeGeometryCheck = true;
            this.scheduleSync(180);
        };
        document.addEventListener("click", onDocClick, true);
        window.addEventListener("focus", onWindowFocus);
        window.addEventListener("resize", onWindowResize);
        this.activeClickCleanup = () => {
            document.removeEventListener("click", onDocClick, true);
            window.removeEventListener("focus", onWindowFocus);
            window.removeEventListener("resize", onWindowResize);
        };

        this.scheduleSync(50);
    }

    private stop(): void {
        if (this.syncTimer) {
            clearTimeout(this.syncTimer);
            this.syncTimer = null;
        }
        this.observer?.disconnect();
        this.observer = null;
        this.activeClickCleanup?.();
        this.activeClickCleanup = null;
        this.unmountHeaderButton();
        this.unmountTodoBanner();
        this.currentGroupId = "";
    }

    private scheduleSync(delayMs: number): void {
        if (this.syncTimer) {
            return;
        }
        this.syncTimer = setTimeout(() => {
            this.syncTimer = null;
            this.syncNow();
        }, delayMs);
    }

    private syncNow(): void {
        if (!this.headerClockInEnabled && !this.floatingTodoEnabled) {
            return;
        }

        const peer = resolveCurrentChatPeer();
        const nextGroupId = peer?.chatType === 2 ? peer.peerUid : "";
        const groupChanged = nextGroupId !== this.currentGroupId;
        const needGeometryCheck = groupChanged || this.pendingResizeGeometryCheck;
        this.pendingResizeGeometryCheck = false;
        this.currentGroupId = nextGroupId;
        if (groupChanged) {
            this.todoExpanded = false;
        }

        if (this.headerClockInEnabled) {
            this.ensureHeaderButtonMounted(needGeometryCheck);
            this.renderHeaderButton();
        }

        if (this.floatingTodoEnabled) {
            this.ensureTodoBannerMounted(groupChanged);
            this.renderTodoBanner();
            if (nextGroupId) {
                const cached = this.todoByGroup.get(nextGroupId);
                if (!cached || Date.now() - cached.fetchedAt >= TODO_CACHE_TTL_MS) {
                    void this.refreshTodo(nextGroupId);
                }
            }
        }
    }

    private pendingResizeGeometryCheck = false;

    private ensureHeaderButtonMounted(checkGeometry = false): void {
        if (
            this.headerBtnWrap
            && this.headerBtnWrap.isConnected
            && this.headerHostEl
            && this.headerHostEl.isConnected
            && (!checkGeometry || isHorizontalIconRow(this.headerHostEl))
        ) {
            return;
        }
        // 若旧宿主已脱离文档，立即释放强引用避免钉住游离的 Vue/DOM 子树
        if (
            (this.headerBtnWrap && !this.headerBtnWrap.isConnected)
            || (this.headerHostEl && !this.headerHostEl.isConnected)
        ) {
            this.unmountHeaderButton();
        }

        const found = findChatHeaderActionHost();
        if (!found) {
            return;
        }
        const { host } = found;
        if (
            this.headerBtnWrap
            && this.headerBtnWrap.isConnected
            && this.headerHostEl === host
        ) {
            return;
        }

        this.unmountHeaderButton();

        const wrap = document.createElement("div");
        wrap.className = "sitools-header-clockin-wrap";

        // 与同排首个原生按钮保持一致的横向间距与垂直高度
        try {
            const firstNative = host.firstElementChild instanceof HTMLElement
                ? host.firstElementChild
                : null;
            const hostStyle = getComputedStyle(host);
            const rawGap = parseFloat(hostStyle.columnGap || hostStyle.gap || "0");
            if (!Number.isFinite(rawGap) || rawGap < 2) {
                if (firstNative) {
                    const ns = getComputedStyle(firstNative);
                    const mr = parseFloat(ns.marginRight || "0");
                    const ml = parseFloat(ns.marginLeft || "0");
                    if (Number.isFinite(mr) && mr >= 4) {
                        wrap.style.marginRight = `${mr}px`;
                    }
                    else if (Number.isFinite(ml) && ml >= 4) {
                        wrap.style.marginLeft = `${ml}px`;
                    }
                    else {
                        wrap.style.marginInlineEnd = "12px";
                    }
                }
                else {
                    wrap.style.marginInlineEnd = "12px";
                }
            }
        }
        catch {}

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sitools-header-clockin-btn";
        btn.innerHTML = CLOCK_IN_LOGO_SVG;
        btn.addEventListener("click", ev => {
            ev.stopPropagation();
            void this.runClockIn();
        });

        wrap.append(btn);
        host.prepend(wrap);

        this.headerBtnWrap = wrap;
        this.headerBtnEl = btn;
        this.headerHostEl = host;
    }

    private unmountHeaderButton(): void {
        this.headerBtnWrap?.remove();
        for (const stray of document.querySelectorAll(".sitools-header-clockin-wrap")) {
            stray.remove();
        }
        this.headerBtnWrap = null;
        this.headerBtnEl = null;
        this.headerHostEl = null;
    }

    private renderHeaderButton(): void {
        if (this.headerClockInEnabled && (!this.headerBtnWrap || !this.headerBtnWrap.isConnected)) {
            this.ensureHeaderButtonMounted();
        }
        if (!this.headerBtnWrap || !this.headerBtnEl) {
            return;
        }
        if (!this.currentGroupId) {
            this.headerBtnWrap.hidden = true;
            return;
        }
        this.headerBtnWrap.hidden = false;
        const done = this.getClockIn(this.currentGroupId);
        const isDone = Boolean(done?.ok);
        this.headerBtnEl.disabled = this.clockInBusy;
        this.headerBtnEl.classList.toggle("is-done", isDone);

        if (this.clockInBusy) {
            this.headerBtnEl.title = "正在群打卡…";
            this.headerBtnEl.setAttribute("aria-label", "正在群打卡");
        }
        else if (isDone && done) {
            const parts = [done.title, done.keepDayText, done.groupRankText].filter(Boolean);
            const tip = parts.join(" · ") || "今日已完成群打卡";
            this.headerBtnEl.title = tip;
            this.headerBtnEl.setAttribute("aria-label", tip);
        }
        else {
            this.headerBtnEl.title = "今日群打卡";
            this.headerBtnEl.setAttribute("aria-label", "今日群打卡");
        }
    }

    private async runClockIn(): Promise<void> {
        const groupId = this.currentGroupId;
        if (!groupId || this.clockInBusy) {
            return;
        }
        this.clockInBusy = true;
        this.renderHeaderButton();
        try {
            const res = await siToolsApi.groupClockIn({ groupId });
            if (this.disposed) {
                return;
            }
            this.setClockIn(groupId, res);
            if (res.ok) {
                const summary = [res.title, res.keepDayText, res.groupRankText]
                    .filter(Boolean)
                    .join(" · ");
                ui.toast(summary || "今日已完成群打卡", "success");
            }
            else {
                ui.toast(res.error || "群打卡失败", "error");
            }
        }
        catch (err) {
            if (!this.disposed) {
                rendererLog.error(`header groupClockIn threw: ${String(err)}`);
                ui.toast("群打卡失败", "error");
            }
        }
        finally {
            this.clockInBusy = false;
            if (!this.disposed) {
                this.renderHeaderButton();
            }
        }
    }

    private ensureTodoBannerMounted(forceRecompute = false): void {
        if (
            !forceRecompute
            && this.todoBannerWrap
            && this.todoBannerWrap.isConnected
            && this.todoHostEl
            && this.todoHostEl.isConnected
        ) {
            return;
        }
        if (
            (this.todoBannerWrap && !this.todoBannerWrap.isConnected)
            || (this.todoHostEl && !this.todoHostEl.isConnected)
        ) {
            this.unmountTodoBanner();
        }
        const found = findMessageAreaHost();
        if (!found) {
            return;
        }
        const { host, topOffset } = found;
        if (
            this.todoBannerWrap
            && this.todoBannerWrap.isConnected
            && this.todoHostEl === host
        ) {
            this.todoBannerWrap.style.setProperty("--sitools-todo-top", `${topOffset}px`);
            return;
        }

        this.unmountTodoBanner();

        if (getComputedStyle(host).position === "static") {
            host.classList.add("sitools-todo-host");
        }

        const wrap = document.createElement("div");
        wrap.className = "sitools-floating-todo";
        wrap.hidden = true;
        wrap.style.setProperty("--sitools-todo-top", `${topOffset}px`);
        host.append(wrap);

        this.todoBannerWrap = wrap;
        this.todoHostEl = host;
    }

    private unmountTodoBanner(): void {
        this.todoBannerWrap?.remove();
        for (const stray of document.querySelectorAll(".sitools-floating-todo")) {
            stray.remove();
        }
        this.todoHostEl?.classList.remove("sitools-todo-host");
        this.todoBannerWrap = null;
        this.todoHostEl = null;
        this.lastRenderedTodoSig = "";
    }

    private renderTodoBanner(): void {
        if (this.floatingTodoEnabled && (!this.todoBannerWrap || !this.todoBannerWrap.isConnected)) {
            this.ensureTodoBannerMounted();
        }
        const wrap = this.todoBannerWrap;
        if (!wrap) {
            return;
        }

        const groupId = this.currentGroupId;
        const cached = groupId ? this.todoByGroup.get(groupId)?.result : undefined;
        const todoKey = cached?.ok && cached.hasTodo ? makeTodoKey(cached) : "";
        const hiddenEntry = groupId ? this.hiddenTodoByGroup.get(groupId) : undefined;
        const isHidden = matchesHiddenTodo(hiddenEntry, cached);
        const visible = Boolean(
            this.floatingTodoEnabled
            && groupId
            && cached?.ok
            && cached.hasTodo
            && !isHidden,
        );

        const nextSig = visible
            ? `show|${groupId}|${todoKey}|${this.todoExpanded ? 1 : 0}|${this.todoBusy ? 1 : 0}`
            : "hide";

        if (nextSig === this.lastRenderedTodoSig) {
            return;
        }
        this.lastRenderedTodoSig = nextSig;

        if (!visible || !cached) {
            wrap.hidden = true;
            if (wrap.childElementCount > 0) {
                wrap.replaceChildren();
            }
            return;
        }

        wrap.hidden = false;
        const previewText = cached.preview || (cached.sequence ? `消息 #${cached.sequence}` : "群待办");

        const bar = document.createElement("div");
        bar.className = this.todoExpanded
            ? "sitools-floating-todo__bar is-expanded"
            : "sitools-floating-todo__bar";
        bar.setAttribute("role", "region");
        bar.setAttribute("aria-label", "当前群待办");

        const badge = document.createElement("span");
        badge.className = "sitools-floating-todo__badge";
        badge.innerHTML = `${TODO_BADGE_LOGO_SVG}<span>群待办</span>`;

        const textBtn = document.createElement("button");
        textBtn.type = "button";
        textBtn.className = "sitools-floating-todo__text-btn";
        textBtn.textContent = previewText;
        textBtn.setAttribute("aria-expanded", String(this.todoExpanded));
        textBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            this.todoExpanded = !this.todoExpanded;
            this.renderTodoBanner();
        });

        const actions = document.createElement("div");
        actions.className = "sitools-floating-todo__actions";

        const finishBtn = document.createElement("button");
        finishBtn.type = "button";
        finishBtn.className = "sitools-floating-todo__action sitools-floating-todo__action--done";
        finishBtn.textContent = this.todoBusy ? "处理中…" : "完成";
        finishBtn.disabled = this.todoBusy;
        finishBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            void this.runTodoMutation("finish");
        });

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "sitools-floating-todo__action sitools-floating-todo__action--remove";
        removeBtn.textContent = "移除";
        removeBtn.disabled = this.todoBusy;
        removeBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            void this.runTodoMutation("remove");
        });

        const dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.className = "sitools-floating-todo__dismiss";
        dismissBtn.title = "暂时收起（可在群工具箱重新展开）";
        dismissBtn.setAttribute("aria-label", "暂时收起群待办");
        dismissBtn.innerHTML = CLOSE_MINI_SVG;
        dismissBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            this.hiddenTodoByGroup.set(groupId, {
                key: todoKey,
                seq: cached.sequence ?? 0,
                kind: "dismissed",
                at: Date.now(),
            });
            persistHiddenTodos(this.hiddenTodoByGroup);
            this.renderTodoBanner();
            this.emitChange();
        });

        actions.append(finishBtn, removeBtn, dismissBtn);
        bar.append(badge, textBtn, actions);
        wrap.replaceChildren(bar);
    }

    private async runTodoMutation(action: "finish" | "remove"): Promise<void> {
        const groupId = this.currentGroupId;
        if (!groupId || this.todoBusy) {
            return;
        }
        const prevTodo = this.todoByGroup.get(groupId)?.result;
        const prevKey = prevTodo?.ok && prevTodo.hasTodo ? makeTodoKey(prevTodo) : "";
        const prevSeq = prevTodo?.ok && prevTodo.hasTodo ? (prevTodo.sequence ?? 0) : 0;
        this.todoBusy = true;
        this.renderTodoBanner();
        try {
            const res = action === "finish"
                ? await siToolsApi.finishGroupTodo({ groupId })
                : await siToolsApi.removeGroupTodo({ groupId });
            if (this.disposed) {
                return;
            }
            if (res.ok) {
                ui.toast(res.message || "操作成功", "success");
                if (prevKey) {
                    this.hiddenTodoByGroup.set(groupId, {
                        key: prevKey,
                        seq: prevSeq,
                        kind: "finished",
                        at: Date.now(),
                    });
                    persistHiddenTodos(this.hiddenTodoByGroup);
                }
                this.setTodo(groupId, { ok: true, groupId, hasTodo: false });
            }
            else {
                ui.toast(res.error || "操作失败", "error");
            }
        }
        catch (err) {
            if (!this.disposed) {
                rendererLog.error(`floating todo ${action} threw: ${String(err)}`);
                ui.toast("操作群待办失败", "error");
            }
        }
        finally {
            this.todoBusy = false;
            if (!this.disposed) {
                this.renderTodoBanner();
            }
        }
    }
}
