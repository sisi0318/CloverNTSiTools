import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { LocalMarketEmojiPack, LocalMarketEmojiSticker } from "../../shared";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";

const STYLE_ID = "clovernt-sitools-native-emoji-panel-styles";

const REMOVE_MINI_SVG = `<svg viewBox="0 0 12 12" width="10" height="10" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3 3L9 9M9 3L3 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

const PANEL_ROOT_SELECTOR = [
    ".sticker-panel",
    ".expression-panel-inner",
    ".expression-panel",
    ".face-panel",
    ".emoji-panel",
    "[class*=\"sticker-panel\"]",
    "[class*=\"expression-panel\"]",
].join(", ");

const NATIVE_BRIDGE_CSS = `
.sitools-native-tabbar-scroll {
    overflow-x: auto !important;
    scrollbar-width: none !important;
}

.sitools-native-tabbar-scroll::-webkit-scrollbar {
    display: none !important;
}

.sitools-native-tabs {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
}

.sitools-native-tabs[hidden] {
    display: none;
}

.sitools-native-tab-wrap {
    position: relative;
    flex-shrink: 0;
}

.sitools-native-tab {
    width: 42px;
    height: 42px;
    padding: 6px;
    border: none;
    border-radius: 9px;
    background: transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease;
}

.sitools-native-tabbar-local-active > :not(.sitools-native-tabs):not(:hover),
.sitools-native-tabbar-local-active > :not(.sitools-native-tabs):not(:hover) *,
.sitools-native-tabbar-local-active > :not(.sitools-native-tabs):not(:hover)::before,
.sitools-native-tabbar-local-active > :not(.sitools-native-tabs):not(:hover)::after,
.sitools-native-tabbar-local-active > :not(.sitools-native-tabs):not(:hover) *::before,
.sitools-native-tabbar-local-active > :not(.sitools-native-tabs):not(:hover) *::after {
    background-color: transparent !important;
}

.sitools-native-local-active :is(.is-active, .active, .selected, .is-selected, [class*="active"], [class*="selected"], [aria-selected="true"]):not(.sitools-native-tab):not(.sitools-native-tab *) {
    background-color: transparent !important;
}

.sitools-native-tab:hover {
    background: rgba(0, 0, 0, 0.045);
}

.sitools-native-tab.is-active {
    background: rgba(0, 0, 0, 0.085);
}

body[q-theme="dark"] .sitools-native-tab:hover {
    background: rgba(255, 255, 255, 0.07);
}

body[q-theme="dark"] .sitools-native-tab.is-active {
    background: rgba(255, 255, 255, 0.14);
}

.sitools-native-tab img {
    width: 30px;
    height: 30px;
    object-fit: contain;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
    pointer-events: none;
}

.sitools-native-tab-del {
    position: absolute;
    top: -3px;
    right: -3px;
    width: 16px;
    height: 16px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_secondary, rgba(0, 0, 0, 0.6));
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease, background-color 0.12s ease, color 0.12s ease;
}

.sitools-native-tab-wrap:hover .sitools-native-tab-del,
.sitools-native-tab-del:focus-visible {
    opacity: 1;
    pointer-events: auto;
}

.sitools-native-tab-del:hover {
    background: var(--feedback_error, #e5483b);
    color: #ffffff;
}

body[q-theme="dark"] .sitools-native-tab-del {
    background: #3a3a3a;
    color: rgba(255, 255, 255, 0.78);
}

.sitools-native-hidden-content {
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
}

.sitools-native-overlay {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 56px;
    z-index: 999;
    display: flex;
    flex-direction: column;
    background: transparent;
    color: var(--text_primary, #000000);
    border-top-left-radius: 12px;
    border-top-right-radius: 12px;
    overflow: hidden;
    box-sizing: border-box;
}

.sitools-native-overlay.has-divider {
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
}

.sitools-native-overlay.is-fallback-surface {
    background: rgba(255, 255, 255, 0.82);
    background: color-mix(in srgb, var(--bg_top_light, #ffffff) 82%, transparent);
    -webkit-backdrop-filter: blur(22px) saturate(135%);
    backdrop-filter: blur(22px) saturate(135%);
}

.sitools-native-overlay[hidden] {
    display: none;
}

body[q-theme="dark"] .sitools-native-overlay {
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
}

body[q-theme="dark"] .sitools-native-overlay.has-divider {
    border-bottom-color: rgba(255, 255, 255, 0.1);
}

body[q-theme="dark"] .sitools-native-overlay.is-fallback-surface {
    background: rgba(38, 38, 38, 0.82);
    background: color-mix(in srgb, var(--bg_top_light, #262626) 82%, transparent);
}

.sitools-native-overlay__body {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 24%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 18px 20px 14px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

@supports not (scrollbar-color: auto) {
    .sitools-native-overlay__body {
        scrollbar-width: auto;
    }

    .sitools-native-overlay__body::-webkit-scrollbar {
        width: 5px;
    }

    .sitools-native-overlay__body::-webkit-scrollbar-thumb {
        background: var(--sitools-scrollbar-thumb);
        border-radius: 999px;
    }

    .sitools-native-overlay__body::-webkit-scrollbar-track {
        background: var(--sitools-scrollbar-track);
    }
}

.sitools-native-overlay__grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 10px 12px;
}

.sitools-native-overlay__tile {
    aspect-ratio: 1;
    border: none;
    background: transparent;
    border-radius: 8px;
    padding: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease, transform 0.1s ease, opacity 0.14s ease;
}

.sitools-native-overlay__tile:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.045));
}

body[q-theme="dark"] .sitools-native-overlay__tile:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.08));
}

.sitools-native-overlay__tile:active:not(:disabled) {
    transform: scale(0.93);
}

.sitools-native-overlay__tile.is-sending {
    opacity: 0.45;
    pointer-events: none;
}

.sitools-native-overlay__tile img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
    pointer-events: none;
}
`;

interface BoundNativePanel {
    panelEl: HTMLElement;
    tabBarEl: HTMLElement;
    footerScopeEl: HTMLElement;
    tabsWrap: HTMLElement;
    overlayEl: HTMLElement;
    bodyEl: HTMLElement;
    hiddenContentNodes: Set<HTMLElement>;
    cancelPendingNativeReveal: (() => void) | null;
    activePackId: number;
    renderedPacksSignature: string;
    renderedOverlayPackId: number;
    cleanup: () => void;
}

function isPanelStillVisible(panelEl: HTMLElement): boolean {
    if (!panelEl.isConnected) {
        return false;
    }
    const r = panelEl.getBoundingClientRect();
    if (r.width <= 120 || r.height <= 120) {
        return false;
    }
    let cur: HTMLElement | null = panelEl;
    for (let i = 0; cur && i < 4; i += 1) {
        const st = window.getComputedStyle(cur);
        if (
            st.display === "none"
            || st.visibility === "hidden"
            || Number.parseFloat(st.opacity || "1") < 0.95
        ) {
            return false;
        }
        const cls = String(cur.className ?? "");
        if (/leave-active|leave-to/.test(cls)) {
            return false;
        }
        cur = cur.parentElement;
    }
    return true;
}

function findNativeEmojiToggle(panelEl: HTMLElement): HTMLElement | null {
    const funcBar
        = panelEl
            .closest(".aio, .chat-input-area, .main-chat")
            ?.querySelector<HTMLElement>(".chat-func-bar")
            ?? document.querySelector<HTMLElement>(".chat-func-bar");
    if (!funcBar) {
        return null;
    }

    const labeled = funcBar.querySelector<HTMLElement>(
        "[aria-label=\"表情\"]:not(.sitools-local-bar-btn), [title=\"表情\"]:not(.sitools-local-bar-btn), [aria-label*=\"表情\"]:not(.sitools-local-bar-btn):not(.sitools-local-bar-icon), [title*=\"表情\"]:not(.sitools-local-bar-btn):not(.sitools-local-bar-icon)",
    );
    if (labeled) {
        return labeled;
    }

    const firstGroup
        = funcBar.querySelector<HTMLElement>(
            ".func-bar-native.func-bar-shortcuts, .chat-func-bar__left, .func-bar-native",
        ) ?? funcBar;
    for (const child of firstGroup.children) {
        if (
            !(child instanceof HTMLElement)
            || child.classList.contains("sitools-local-bar-icon")
        ) {
            continue;
        }
        return (
            child.querySelector<HTMLElement>("button, .icon-item, [role=\"button\"]")
            ?? child
        );
    }
    return null;
}

let suppressToolbarScan = false;

function dismissNativeEmojiPopover(panelEl: HTMLElement): void {
    try {
        // 1. 若位于原生 [popover] 容器内，立即关闭浮层
        const popoverHost = panelEl.closest<HTMLElement>("[popover]");
        if (popoverHost && typeof popoverHost.hidePopover === "function") {
            try {
                popoverHost.hidePopover();
            }
            catch {}
        }

        // 2. 立即派发聊天输入框/消息区的外部点击触发 click-outside（与原生一致，顺带聚焦输入框）
        const outsideCandidates = [
            document.querySelector<HTMLElement>(".ck-editor__editable"),
            document.querySelector<HTMLElement>(".qq-msg-editor"),
            document.querySelector<HTMLElement>(".ml-list"),
            document.querySelector<HTMLElement>(".chat-msg-area"),
        ];
        const outsideTarget = outsideCandidates.find(
            (el): el is HTMLElement =>
                Boolean(el && !panelEl.contains(el) && !el.contains(panelEl)),
        );
        if (outsideTarget) {
            const rect = outsideTarget.getBoundingClientRect();
            const clientX = Math.round(rect.left + Math.min(24, rect.width / 2));
            const clientY = Math.round(rect.top + Math.min(16, rect.height / 2));
            for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
                const isDown = type === "pointerdown" || type === "mousedown";
                const init: MouseEventInit = {
                    bubbles: true,
                    cancelable: true,
                    composed: true,
                    view: window,
                    button: 0,
                    buttons: isDown ? 1 : 0,
                    clientX,
                    clientY,
                };
                const ev = type.startsWith("pointer") && typeof PointerEvent === "function"
                    ? new PointerEvent(type, { ...init, pointerId: 1, pointerType: "mouse" })
                    : new MouseEvent(type, init);
                outsideTarget.dispatchEvent(ev);
            }
        }
    }
    catch {}

    // 3. 若下一帧（约 8-16ms）面板仍完全展开，直接点击工具栏原生 😊 开关收起
    window.requestAnimationFrame(() => {
        if (!isPanelStillVisible(panelEl)) {
            return;
        }
        const emojiToggle = findNativeEmojiToggle(panelEl);
        if (!emojiToggle) {
            return;
        }
        suppressToolbarScan = true;
        try {
            emojiToggle.click();
        }
        finally {
            suppressToolbarScan = false;
        }
    });
}

function cancelPendingNativeReveal(bound: BoundNativePanel): void {
    bound.cancelPendingNativeReveal?.();
    bound.cancelPendingNativeReveal = null;
}

function collectNativeContentNodes(
    panelEl: HTMLElement,
    footerScopeEl: HTMLElement,
    overlayEl: HTMLElement,
): HTMLElement[] {
    const result: HTMLElement[] = [];
    let cur: HTMLElement | null = footerScopeEl;
    while (cur && cur !== panelEl) {
        const parent: HTMLElement | null = cur.parentElement;
        if (!parent) {
            break;
        }
        for (const child of parent.children) {
            if (child instanceof HTMLElement && child !== cur && child !== overlayEl) {
                result.push(child);
            }
        }
        cur = parent;
    }
    return result;
}

function hasOuterPanelSurface(panelEl: HTMLElement): boolean {
    const panelRect = panelEl.getBoundingClientRect();
    const checkStyle = (st: CSSStyleDeclaration): boolean => {
        const bg = st.backgroundColor;
        const hasBg = Boolean(bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)");
        const webkitBlur = (st as CSSStyleDeclaration & { webkitBackdropFilter?: string })
            .webkitBackdropFilter;
        const hasBlur = Boolean(
            (st.backdropFilter && st.backdropFilter !== "none")
            || (webkitBlur && webkitBlur !== "none"),
        );
        return hasBg || hasBlur;
    };

    let cur: HTMLElement | null = panelEl;
    for (let i = 0; cur && cur !== document.body && i < 6; i += 1) {
        const r = cur.getBoundingClientRect();
        if (
            i > 0
            && (r.width > panelRect.width + 48 || r.height > panelRect.height + 48)
        ) {
            break;
        }
        if (
            checkStyle(window.getComputedStyle(cur))
            || checkStyle(window.getComputedStyle(cur, "::before"))
        ) {
            return true;
        }
        cur = cur.parentElement;
    }
    return false;
}

function hasVisibleTopBorder(el: HTMLElement): boolean {
    const st = window.getComputedStyle(el);
    const width = Number.parseFloat(st.borderTopWidth || "0");
    if (!(width > 0) || st.borderTopStyle === "none") {
        return false;
    }
    const color = st.borderTopColor;
    return Boolean(color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)");
}

function restoreHiddenNativeContent(bound: BoundNativePanel): void {
    for (const node of bound.hiddenContentNodes) {
        node.classList.remove("sitools-native-hidden-content");
    }
    bound.hiddenContentNodes.clear();
}

function countHorizontalIconChildren(el: HTMLElement): number {
    let count = 0;
    for (const child of el.children) {
        if (!(child instanceof HTMLElement)) {
            continue;
        }
        if (child.classList.contains("sitools-native-tabs")) {
            continue;
        }
        const r = child.getBoundingClientRect();
        if (r.width >= 20 && r.width <= 84 && r.height >= 20 && r.height <= 72) {
            count += 1;
        }
    }
    return count;
}

function findNativeEmojiTabBar(panelEl: HTMLElement): HTMLElement | null {
    const panelRect = panelEl.getBoundingClientRect();
    if (panelRect.width < 260 || panelRect.height < 200) {
        return null;
    }

    let best: HTMLElement | null = null;
    let bestScore = -1;

    const all = panelEl.querySelectorAll<HTMLElement>("div, ul, nav, footer");
    for (const cand of all) {
        if (cand.closest(".sitools-native-tabs, .sitools-native-overlay")) {
            continue;
        }
        const rect = cand.getBoundingClientRect();
        if (
            rect.width < panelRect.width * 0.4
            || rect.height < 32
            || rect.height > 84
        ) {
            continue;
        }
        if (rect.bottom < panelRect.bottom - 20 || rect.top < panelRect.top + panelRect.height * 0.6) {
            continue;
        }

        const iconChildren = countHorizontalIconChildren(cand);
        if (iconChildren < 2) {
            continue;
        }

        const style = window.getComputedStyle(cand);
        const isFlexRow
            = (style.display === "flex" || style.display === "inline-flex")
                && !style.flexDirection.startsWith("column");
        const hasImgs = cand.querySelectorAll("img").length > 0;
        const hasSvgs = cand.querySelectorAll("svg").length > 0;
        if (!hasImgs && !hasSvgs) {
            continue;
        }

        const cls = String(cand.className ?? "").toLowerCase();
        const nameBonus = /tab|bar|bottom|footer|nav|list/.test(cls) ? 10 : 0;
        const score = iconChildren * 5 + (isFlexRow ? 8 : 0) + (hasImgs ? 6 : 0) + nameBonus;

        if (score >= bestScore) {
            bestScore = score;
            best = cand;
        }
    }

    return best;
}

function resolveFooterScope(panelEl: HTMLElement, tabBarEl: HTMLElement): HTMLElement {
    const panelRect = panelEl.getBoundingClientRect();
    let cur: HTMLElement | null = tabBarEl;
    let best: HTMLElement = tabBarEl;
    while (cur && cur !== panelEl) {
        const r = cur.getBoundingClientRect();
        if (r.height >= 32 && r.height <= 88 && r.width >= panelRect.width * 0.75) {
            best = cur;
        }
        cur = cur.parentElement;
    }
    return best;
}

function hasPackVisual(el: HTMLElement): boolean {
    if (el.querySelector("img, canvas")) {
        return true;
    }
    const checkBg = (node: HTMLElement): boolean => {
        const inlineBg = node.style.backgroundImage;
        if (inlineBg && inlineBg.includes("url(")) {
            return true;
        }
        const computedBg = window.getComputedStyle(node).backgroundImage;
        return Boolean(computedBg && computedBg !== "none" && computedBg.includes("url("));
    };
    if (checkBg(el)) {
        return true;
    }
    for (const child of el.querySelectorAll<HTMLElement>("div, span, i")) {
        if (checkBg(child)) {
            return true;
        }
    }
    return false;
}

function insertTabsAtFront(tabBarEl: HTMLElement, tabsWrap: HTMLElement): void {
    const children = [...tabBarEl.children].filter(
        (c): c is HTMLElement => c instanceof HTMLElement && c !== tabsWrap,
    );

    // 1. 优先插在首个商城表情封面标签之前（紧跟在 🔍 / 😊 / ❤️ 后面、所有云端套图最前面）
    const firstMarketPackTab = children.find(child => hasPackVisual(child));
    if (firstMarketPackTab) {
        if (tabsWrap.nextElementSibling !== firstMarketPackTab) {
            firstMarketPackTab.insertAdjacentElement("beforebegin", tabsWrap);
        }
        return;
    }

    // 2. 若暂未渲染出商城封面图，检查是否包含固定 3 项（🔍 / 😊 / ❤️）并紧随其后；否则直接置顶到最前
    if (children.length >= 3) {
        const anchor = children[2]!;
        if (anchor.nextElementSibling !== tabsWrap) {
            anchor.insertAdjacentElement("afterend", tabsWrap);
        }
        return;
    }

    if (tabBarEl.firstElementChild !== tabsWrap) {
        tabBarEl.prepend(tabsWrap);
    }
}

function createOverlayStickerTile(
    pack: LocalMarketEmojiPack,
    item: LocalMarketEmojiSticker,
    onSent: () => void,
): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sitools-native-overlay__tile";
    btn.title = item.name || pack.name;
    btn.setAttribute("aria-label", item.name ? `发送 ${item.name}` : "发送表情");

    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.alt = item.name || "";
    img.src = item.url;

    let fbIdx = 0;
    img.addEventListener("error", () => {
        const next = item.fallbackUrls[fbIdx];
        fbIdx += 1;
        if (next) {
            img.src = next;
        }
    });

    btn.addEventListener("mousedown", ev => {
        ev.stopPropagation();
    });

    btn.addEventListener("click", ev => {
        ev.stopPropagation();
        if (btn.classList.contains("is-sending")) {
            return;
        }
        const peer = resolveCurrentChatPeer();
        if (!peer) {
            ui.toast("未检测到当前聊天会话", "error");
            return;
        }

        btn.classList.add("is-sending");
        btn.disabled = true;

        // 对齐 QQ 原生手感：点击即刻关闭面板，消息在后台发送
        onSent();

        void siToolsApi
            .sendMarketEmoji({
                chatType: peer.chatType,
                peerUid: peer.peerUid,
                guildId: peer.guildId,
                itemId: pack.id,
                emojiId: item.id,
                key: item.key,
                faceName: item.name,
            })
            .then(res => {
                if (!res.ok) {
                    ui.toast(res.error || "发送商城表情失败", "error");
                }
            })
            .catch(err => {
                rendererLog.error(`sendMarketEmoji(${item.id}) threw: ${String(err)}`);
                ui.toast("发送商城表情失败", "error");
            })
            .finally(() => {
                btn.classList.remove("is-sending");
                btn.disabled = false;
            });
    });

    btn.append(img);
    return btn;
}

export class NativeEmojiPanelBridge {
    private enabled = false;
    private packs: LocalMarketEmojiPack[] = [];
    private styleHandle: CloverStyleHandle | null = null;
    private stopObserve: Cleanup | null = null;
    private clickTriggerHandler: ((ev: MouseEvent) => void) | null = null;
    private readonly boundPanels = new Map<HTMLElement, BoundNativePanel>();
    private readonly watchedContainers = new Map<HTMLElement, MutationObserver>();
    private readonly pendingTimers = new Set<number>();
    private readonly pendingRafs = new Set<number>();
    private loggedDiagOnce = false;

    private scheduleTimeout(fn: () => void, ms: number): number {
        const tid = window.setTimeout(() => {
            this.pendingTimers.delete(tid);
            if (this.enabled) {
                fn();
            }
        }, ms);
        this.pendingTimers.add(tid);
        return tid;
    }

    private scheduleRaf(fn: () => void): number {
        const rafId = window.requestAnimationFrame(() => {
            this.pendingRafs.delete(rafId);
            if (this.enabled) {
                fn();
            }
        });
        this.pendingRafs.add(rafId);
        return rafId;
    }

    setEnabled(next: boolean): void {
        if (this.enabled === next) {
            return;
        }
        this.enabled = next;
        if (next) {
            this.start();
        }
        else {
            this.stop();
        }
    }

    setPacks(nextPacks: LocalMarketEmojiPack[]): void {
        this.packs = nextPacks;
        for (const bound of this.boundPanels.values()) {
            this.syncBoundPanel(bound);
        }
        if (this.enabled && nextPacks.length > 0) {
            this.scanVisiblePanels(false);
        }
    }

    dispose(): void {
        this.enabled = false;
        this.stop();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(NATIVE_BRIDGE_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
            });
        }
    }

    private start(): void {
        this.ensureStyle();
        if (this.stopObserve) {
            return;
        }

        this.stopObserve = dom.observe(PANEL_ROOT_SELECTOR, candidateEl => {
            if (!this.enabled) {
                return;
            }
            if (
                candidateEl.classList.contains("sitools-local-popover")
                || candidateEl.closest(".sitools-local-popover, dialog")
            ) {
                return;
            }
            // 若外层容器（如 .expression-panel）包含规范内层 .sticker-panel，交由内层节点统一绑定，避免重复观察与竞态
            const innerSticker = candidateEl.querySelector<HTMLElement>(".sticker-panel");
            if (innerSticker && innerSticker !== candidateEl) {
                return;
            }

            let pendingRaf = 0;
            let mo: MutationObserver | null = null;
            const scheduleScan = (): void => {
                if (pendingRaf || !this.enabled) {
                    return;
                }
                // 若内层 .sticker-panel 已被绑定，立即断开外层容器（如 .expression-panel）的冗余子树观察器
                if (
                    !this.boundPanels.has(candidateEl)
                    && candidateEl.querySelector("[data-sitools-native-panel=\"1\"]")
                ) {
                    mo?.disconnect();
                    if (this.watchedContainers.get(candidateEl) === mo) {
                        this.watchedContainers.delete(candidateEl);
                    }
                    return;
                }
                // 已绑定且挂载完整时不再重复重建，避免打断点击事件
                const existing = this.boundPanels.get(candidateEl);
                if (
                    existing
                    && existing.tabBarEl.isConnected
                    && existing.tabsWrap.isConnected
                    && existing.overlayEl.isConnected
                ) {
                    return;
                }
                pendingRaf = this.scheduleRaf(() => {
                    pendingRaf = 0;
                    if (this.enabled && candidateEl.isConnected) {
                        this.tryBindPanel(candidateEl, false);
                    }
                });
            };

            const prevMo = this.watchedContainers.get(candidateEl);
            if (prevMo) {
                prevMo.disconnect();
            }
            mo = new MutationObserver(scheduleScan);
            mo.observe(candidateEl, {
                attributes: true,
                attributeFilter: ["style", "class", "hidden"],
                childList: true,
                subtree: true,
            });
            this.watchedContainers.set(candidateEl, mo);
            scheduleScan();

            return () => {
                if (pendingRaf) {
                    window.cancelAnimationFrame(pendingRaf);
                    this.pendingRafs.delete(pendingRaf);
                    pendingRaf = 0;
                }
                mo?.disconnect();
                if (this.watchedContainers.get(candidateEl) === mo) {
                    this.watchedContainers.delete(candidateEl);
                }
                const bound = this.boundPanels.get(candidateEl);
                if (bound) {
                    bound.cleanup();
                    this.boundPanels.delete(candidateEl);
                }
            };
        });

        this.clickTriggerHandler = (ev: MouseEvent): void => {
            if (suppressToolbarScan || !this.enabled || !(ev.target instanceof Element)) {
                return;
            }
            if (!ev.target.closest(".chat-func-bar")) {
                return;
            }
            if (ev.target.closest(".sitools-local-bar-icon")) {
                return;
            }
            this.scheduleTimeout(() => this.scanVisiblePanels(false), 60);
            this.scheduleTimeout(() => this.scanVisiblePanels(false), 180);
            this.scheduleTimeout(() => this.scanVisiblePanels(true), 420);
        };
        document.addEventListener("click", this.clickTriggerHandler, true);

        this.scanVisiblePanels(false);
    }

    private stop(): void {
        for (const tid of this.pendingTimers) {
            window.clearTimeout(tid);
        }
        this.pendingTimers.clear();
        for (const rafId of this.pendingRafs) {
            window.cancelAnimationFrame(rafId);
        }
        this.pendingRafs.clear();
        if (this.clickTriggerHandler) {
            document.removeEventListener("click", this.clickTriggerHandler, true);
            this.clickTriggerHandler = null;
        }
        this.stopObserve?.();
        this.stopObserve = null;
        for (const mo of this.watchedContainers.values()) {
            mo.disconnect();
        }
        this.watchedContainers.clear();
        for (const [el, bound] of [...this.boundPanels.entries()]) {
            bound.cleanup();
            this.boundPanels.delete(el);
        }
    }

    private scanVisiblePanels(allowDiagnosticLog: boolean): void {
        if (!this.enabled) {
            return;
        }
        for (const [el, mo] of [...this.watchedContainers.entries()]) {
            if (!el.isConnected) {
                mo.disconnect();
                this.watchedContainers.delete(el);
            }
        }
        for (const [el, bound] of [...this.boundPanels.entries()]) {
            if (!el.isConnected || !bound.tabBarEl.isConnected) {
                bound.cleanup();
                this.boundPanels.delete(el);
            }
        }

        const nodes = document.querySelectorAll<HTMLElement>(PANEL_ROOT_SELECTOR);
        for (const el of nodes) {
            if (
                el.classList.contains("sitools-local-popover")
                || el.closest(".sitools-local-popover, dialog")
            ) {
                continue;
            }
            const innerSticker = el.querySelector<HTMLElement>(".sticker-panel");
            if (innerSticker && innerSticker !== el) {
                this.tryBindPanel(innerSticker, allowDiagnosticLog);
                continue;
            }
            this.tryBindPanel(el, allowDiagnosticLog);
        }
    }

    private tryBindPanel(
        panelEl: HTMLElement,
        allowDiagnosticLog: boolean,
    ): void {
        if (!this.enabled || !panelEl.isConnected) {
            return;
        }
        const existing = this.boundPanels.get(panelEl);
        if (existing) {
            if (
                existing.tabBarEl.isConnected
                && existing.tabsWrap.isConnected
                && existing.overlayEl.isConnected
            ) {
                return;
            }
            existing.cleanup();
            this.boundPanels.delete(panelEl);
        }

        if (
            panelEl.closest("[data-sitools-native-panel=\"1\"]")
            || panelEl.querySelector("[data-sitools-native-panel=\"1\"]")
        ) {
            return;
        }

        const rect = panelEl.getBoundingClientRect();
        if (rect.width < 260 || rect.height < 200) {
            return;
        }

        const tabBarEl = findNativeEmojiTabBar(panelEl);
        if (!tabBarEl) {
            if (allowDiagnosticLog && !this.loggedDiagOnce) {
                this.loggedDiagOnce = true;
                const childClasses = [...panelEl.children]
                    .map(c => `<${c.tagName.toLowerCase()} class="${String(c.className ?? "").slice(0, 60)}">`)
                    .join(", ");
                rendererLog.info(
                    `NativeEmojiPanel visible (${panelEl.className}, ${Math.round(rect.width)}x${Math.round(rect.height)}) but tabBar not matched; children=[${childClasses}]`,
                );
            }
            return;
        }

        const bound = this.bindPanel(panelEl, tabBarEl);
        this.boundPanels.set(panelEl, bound);
        this.syncBoundPanel(bound);
        rendererLog.info(
            `NativeEmojiPanel attached: panel="${String(panelEl.className ?? "")}" tabBar="${String(tabBarEl.className ?? "")}"`,
        );
    }

    private bindPanel(
        panelEl: HTMLElement,
        tabBarEl: HTMLElement,
    ): BoundNativePanel {
        panelEl.dataset.sitoolsNativePanel = "1";

        const prevPosition = panelEl.style.position;
        const needRelative = window.getComputedStyle(panelEl).position === "static";
        if (needRelative) {
            panelEl.style.position = "relative";
        }

        const footerScopeEl = resolveFooterScope(panelEl, tabBarEl);

        tabBarEl.classList.add("sitools-native-tabbar-scroll");
        const onTabWheel = (ev: WheelEvent): void => {
            if (ev.deltaY !== 0 && tabBarEl.scrollWidth > tabBarEl.clientWidth) {
                ev.preventDefault();
                tabBarEl.scrollLeft += ev.deltaY;
            }
        };
        tabBarEl.addEventListener("wheel", onTabWheel, { passive: false });

        const tabsWrap = document.createElement("div");
        tabsWrap.className = "sitools-native-tabs";
        tabsWrap.hidden = true;
        insertTabsAtFront(tabBarEl, tabsWrap);

        // 若 Vue 延迟渲染了官方套图标签，补一次前置定位校验
        const repositionTimer = window.setTimeout(() => {
            if (tabBarEl.isConnected && tabsWrap.isConnected) {
                insertTabsAtFront(tabBarEl, tabsWrap);
            }
        }, 180);

        const overlayEl = document.createElement("div");
        overlayEl.className = "sitools-native-overlay";
        overlayEl.hidden = true;

        // 防止叠层内点击穿透关闭 QQ 原生表情面板
        const stopOverlayDown = (ev: Event): void => {
            ev.stopPropagation();
        };
        overlayEl.addEventListener("mousedown", stopOverlayDown);
        overlayEl.addEventListener("pointerdown", stopOverlayDown);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-native-overlay__body";

        overlayEl.append(bodyEl);
        panelEl.append(overlayEl);

        const bound: BoundNativePanel = {
            panelEl,
            tabBarEl,
            footerScopeEl,
            tabsWrap,
            overlayEl,
            bodyEl,
            hiddenContentNodes: new Set<HTMLElement>(),
            cancelPendingNativeReveal: null,
            activePackId: 0,
            renderedPacksSignature: "",
            renderedOverlayPackId: 0,
            cleanup: () => {},
        };

        // 仅在 click（而非 pointerdown）且原生目标标签完成切换后再隐藏本地叠层，避免闪出上次选中的原生表情包
        const onFooterNativeClick = (ev: MouseEvent): void => {
            if (ev.target instanceof Node && tabsWrap.contains(ev.target)) {
                return;
            }
            if (bound.activePackId === 0) {
                return;
            }
            const clickedEl = ev.target instanceof Element ? ev.target : null;
            const clickedAlreadyActive = Boolean(
                clickedEl?.closest(
                    ".is-active, .active, .selected, .is-selected, [class*=\"active\"], [class*=\"selected\"], [aria-selected=\"true\"]",
                ),
            );
            this.scheduleNativeReveal(bound, clickedAlreadyActive);
        };
        footerScopeEl.addEventListener("click", onFooterNativeClick, true);

        bound.cleanup = () => {
            window.clearTimeout(repositionTimer);
            cancelPendingNativeReveal(bound);
            restoreHiddenNativeContent(bound);
            footerScopeEl.classList.remove("sitools-native-local-active");
            tabBarEl.classList.remove("sitools-native-tabbar-local-active");
            footerScopeEl.removeEventListener("click", onFooterNativeClick, true);
            tabBarEl.removeEventListener("wheel", onTabWheel);
            tabBarEl.classList.remove("sitools-native-tabbar-scroll");
            overlayEl.removeEventListener("mousedown", stopOverlayDown);
            overlayEl.removeEventListener("pointerdown", stopOverlayDown);
            for (const img of tabsWrap.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            for (const img of bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            tabsWrap.replaceChildren();
            bodyEl.replaceChildren();
            tabsWrap.remove();
            overlayEl.remove();
            delete panelEl.dataset.sitoolsNativePanel;
            if (needRelative) {
                panelEl.style.position = prevPosition;
            }
        };

        return bound;
    }

    private scheduleNativeReveal(
        bound: BoundNativePanel,
        clickedAlreadyActive: boolean,
    ): void {
        cancelPendingNativeReveal(bound);

        let done = false;
        let rafId = 0;
        let fallbackTimer = 0;
        let mo: MutationObserver | null = null;

        const cleanupWaiters = (): void => {
            if (rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
            }
            if (fallbackTimer) {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = 0;
            }
            mo?.disconnect();
            mo = null;
        };

        const finish = (): void => {
            if (done) {
                return;
            }
            done = true;
            cleanupWaiters();
            bound.cancelPendingNativeReveal = null;
            if (bound.activePackId !== 0) {
                bound.activePackId = 0;
                this.updateActiveState(bound);
            }
        };

        const finishOnNextFrame = (): void => {
            if (done || rafId) {
                return;
            }
            mo?.disconnect();
            mo = null;
            rafId = window.requestAnimationFrame(() => {
                rafId = 0;
                finish();
            });
        };

        bound.cancelPendingNativeReveal = () => {
            done = true;
            cleanupWaiters();
        };

        if (clickedAlreadyActive) {
            finishOnNextFrame();
            return;
        }

        mo = new MutationObserver(records => {
            const hasContentChange = records.some(rec => {
                const target = rec.target;
                if (!(target instanceof Node)) {
                    return false;
                }
                if (
                    bound.footerScopeEl.contains(target)
                    || bound.overlayEl.contains(target)
                ) {
                    return false;
                }
                if (rec.type === "childList" || rec.attributeName === "src") {
                    return true;
                }
                if (rec.attributeName === "style" && target instanceof HTMLElement) {
                    const prev = rec.oldValue ?? "";
                    const next = target.getAttribute("style") ?? "";
                    return prev.includes("display") !== next.includes("display");
                }
                return false;
            });
            if (hasContentChange) {
                finishOnNextFrame();
            }
        });
        mo.observe(bound.panelEl, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeOldValue: true,
            attributeFilter: ["src", "style"],
        });

        fallbackTimer = window.setTimeout(finish, 140);
    }

    private syncBoundPanel(bound: BoundNativePanel): void {
        const packs = this.packs;
        const signature = packs
            .map(p => `${p.id}:${p.downloadedAt}:${p.imgs.length}`)
            .join("|");

        if (packs.length === 0) {
            cancelPendingNativeReveal(bound);
            bound.activePackId = 0;
            bound.renderedPacksSignature = "";
            bound.renderedOverlayPackId = 0;
            restoreHiddenNativeContent(bound);
            bound.footerScopeEl.classList.remove("sitools-native-local-active");
            bound.tabBarEl.classList.remove("sitools-native-tabbar-local-active");
            bound.tabsWrap.hidden = true;
            bound.tabsWrap.replaceChildren();
            bound.overlayEl.hidden = true;
            bound.bodyEl.replaceChildren();
            return;
        }

        if (bound.activePackId !== 0 && !packs.some(p => p.id === bound.activePackId)) {
            bound.activePackId = 0;
        }

        bound.tabsWrap.hidden = false;

        // 仅当本地表情包集合发生变化时重建底栏按钮，避免打断 mousedown -> click
        if (bound.renderedPacksSignature !== signature) {
            bound.renderedPacksSignature = signature;
            bound.renderedOverlayPackId = 0;

            const tabFrag = document.createDocumentFragment();
            for (const pack of packs) {
                const tabWrap = document.createElement("div");
                tabWrap.className = "sitools-native-tab-wrap";

                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "sitools-native-tab";
                btn.dataset.packId = String(pack.id);
                btn.title = `${pack.name}（本地）`;
                btn.setAttribute("aria-label", pack.name);

                const cover = document.createElement("img");
                cover.loading = "lazy";
                cover.decoding = "async";
                cover.referrerPolicy = "no-referrer";
                cover.alt = pack.name;
                cover.src = pack.coverUrl;
                btn.append(cover);

                const activate = (ev: Event): void => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    cancelPendingNativeReveal(bound);
                    bound.activePackId = pack.id;
                    this.updateActiveState(bound);
                };
                btn.addEventListener("pointerdown", activate);
                btn.addEventListener("mousedown", ev => {
                    ev.preventDefault();
                    ev.stopPropagation();
                });
                btn.addEventListener("click", activate);

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "sitools-native-tab-del";
                delBtn.title = `移除「${pack.name}」`;
                delBtn.setAttribute("aria-label", `移除 ${pack.name}`);
                delBtn.innerHTML = REMOVE_MINI_SVG;
                delBtn.addEventListener("pointerdown", ev => {
                    ev.preventDefault();
                    ev.stopPropagation();
                });
                delBtn.addEventListener("mousedown", ev => {
                    ev.preventDefault();
                    ev.stopPropagation();
                });
                delBtn.addEventListener("click", ev => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    void siToolsApi
                        .removeLocalMarketEmoji({ itemId: pack.id })
                        .catch(err => {
                            rendererLog.error(`removeLocalMarketEmoji(${pack.id}) failed: ${String(err)}`);
                            ui.toast("移除本地表情包失败", "error");
                        });
                });

                tabWrap.append(btn, delBtn);
                tabFrag.append(tabWrap);
            }
            bound.tabsWrap.replaceChildren(tabFrag);
        }

        this.updateActiveState(bound);
    }

    private updateActiveState(bound: BoundNativePanel): void {
        for (const btn of bound.tabsWrap.querySelectorAll<HTMLButtonElement>(".sitools-native-tab")) {
            const id = Number(btn.dataset.packId || 0);
            btn.classList.toggle("is-active", id === bound.activePackId && id > 0);
        }

        const activePack = this.packs.find(p => p.id === bound.activePackId);
        const isLocalActive = Boolean(activePack);
        bound.footerScopeEl.classList.toggle("sitools-native-local-active", isLocalActive);
        bound.tabBarEl.classList.toggle("sitools-native-tabbar-local-active", isLocalActive);

        if (!activePack) {
            restoreHiddenNativeContent(bound);
            bound.overlayEl.hidden = true;
            if (bound.renderedOverlayPackId !== 0 || bound.bodyEl.childElementCount > 0) {
                for (const img of bound.bodyEl.querySelectorAll("img")) {
                    img.removeAttribute("src");
                }
                bound.bodyEl.replaceChildren();
                bound.renderedOverlayPackId = 0;
            }
            return;
        }

        // 临时隐藏原生表情内容区，防止透出底层原生贴纸，并让叠层直接透明复用 QQ 原生半透磨砂背景
        restoreHiddenNativeContent(bound);
        const nativeContentNodes = collectNativeContentNodes(
            bound.panelEl,
            bound.footerScopeEl,
            bound.overlayEl,
        );
        for (const node of nativeContentNodes) {
            node.classList.add("sitools-native-hidden-content");
            bound.hiddenContentNodes.add(node);
        }
        const useTransparentSurface
            = nativeContentNodes.length > 0 && hasOuterPanelSurface(bound.panelEl);
        bound.overlayEl.classList.toggle("is-fallback-surface", !useTransparentSurface);

        const footerHasBorder
            = hasVisibleTopBorder(bound.footerScopeEl) || hasVisibleTopBorder(bound.tabBarEl);
        bound.overlayEl.classList.toggle("has-divider", !footerHasBorder);

        const panelRect = bound.panelEl.getBoundingClientRect();
        const footerRect = bound.footerScopeEl.getBoundingClientRect();
        const bottomInset = Math.max(48, Math.round(panelRect.bottom - footerRect.top));
        bound.overlayEl.style.bottom = `${bottomInset}px`;
        bound.overlayEl.hidden = false;

        if (bound.renderedOverlayPackId !== activePack.id) {
            bound.renderedOverlayPackId = activePack.id;
            const handleSent = (): void => {
                cancelPendingNativeReveal(bound);
                dismissNativeEmojiPopover(bound.panelEl);
                const resetIfClosed = (): void => {
                    if (
                        bound.panelEl.isConnected
                        && this.boundPanels.get(bound.panelEl) === bound
                        && !isPanelStillVisible(bound.panelEl)
                        && bound.activePackId !== 0
                    ) {
                        bound.activePackId = 0;
                        this.updateActiveState(bound);
                    }
                };
                this.scheduleRaf(() => this.scheduleRaf(resetIfClosed));
                this.scheduleTimeout(resetIfClosed, 150);
            };
            const grid = document.createElement("div");
            grid.className = "sitools-native-overlay__grid";
            const frag = document.createDocumentFragment();
            for (const item of activePack.imgs) {
                frag.append(createOverlayStickerTile(activePack, item, handleSent));
            }
            for (const img of bound.bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            grid.append(frag);
            bound.bodyEl.replaceChildren(grid);
        }
    }
}
