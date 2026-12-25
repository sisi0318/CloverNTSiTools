import type { CloverStyleHandle } from "clover:renderer";

import { dom } from "clover:renderer";
import { SITOOLS_CONTEXT_MENU_ITEMS } from "../../shared";

const STYLE_ID = "clovernt-sitools-context-menu-styles";

const SUBMENU_CLOVER_ICON_SVG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10 3C11.7 3 13 4.3 13 6C13 7.5 11.9 8.8 10.5 9.1C10.8 7.7 12.1 6.6 13.6 6.6C15.3 6.6 16.6 7.9 16.6 9.6C16.6 11.3 15.3 12.6 13.6 12.6C12.1 12.6 10.8 11.5 10.5 10.1C11.9 10.4 13 11.7 13 13.2C13 14.9 11.7 16.2 10 16.2C8.3 16.2 7 14.9 7 13.2C7 11.7 8.1 10.4 9.5 10.1C9.2 11.5 7.9 12.6 6.4 12.6C4.7 12.6 3.4 11.3 3.4 9.6C3.4 7.9 4.7 6.6 6.4 6.6C7.9 6.6 9.2 7.7 9.5 9.1C8.1 8.8 7 7.5 7 6C7 4.3 8.3 3 10 3Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><circle cx="10" cy="9.6" r="1.4" fill="currentColor"/></svg>`;
const SUBMENU_CHEVRON_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 3.5 10.5 8 6 12.5"/></svg>`;

const MENU_ITEM_ORDER = new Map<string, number>(
    SITOOLS_CONTEXT_MENU_ITEMS.map(item => [item.id, item.order]),
);
const TAIL_GROUP_IDS = new Set<string>(
    SITOOLS_CONTEXT_MENU_ITEMS.filter(item => item.tail).map(item => item.id),
);
const DANGER_ITEM_IDS = new Set<string>(
    SITOOLS_CONTEXT_MENU_ITEMS.filter(item => item.danger).map(item => item.id),
);

export interface ContextMenuOrganizerOptions {
    foldSubmenu: boolean;
    pinned: Record<string, boolean>;
}

const CONTEXT_MENU_CSS = `
/* ── SiTools 右键菜单项与 QQNT 原生像素级对齐（图标 16px + 间距 8px） ── */
.q-context-menu-item[data-clovernt-menu-item^="clovernt-sitools:"],
.q-context-menu-item.sitools-ctx-submenu__trigger {
    justify-content: flex-start !important;
    align-items: center !important;
    gap: 8px !important;
    cursor: pointer;
}

.q-context-menu-item[data-clovernt-menu-item^="clovernt-sitools:"] .q-context-menu-item__icon,
.q-context-menu-item.sitools-ctx-submenu__trigger .sitools-ctx-submenu__icon {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    width: 16px !important;
    height: 16px !important;
    margin: 0 !important;
    flex-shrink: 0 !important;
}

.q-context-menu-item[data-clovernt-menu-item^="clovernt-sitools:"] .q-context-menu-item__text,
.q-context-menu-item.sitools-ctx-submenu__trigger .q-context-menu-item__text {
    flex: 1 1 auto !important;
    margin: 0 !important;
    text-align: left !important;
    white-space: nowrap !important;
}

/* 危险操作项（如加入黑名单）柔和警示色 */
.q-context-menu-item[data-sitools-danger="1"] {
    color: var(--feedback_error, #ef4444) !important;
}

.q-context-menu-item[data-sitools-danger="1"] .q-context-menu-item__icon {
    color: var(--feedback_error, #ef4444) !important;
}

.q-context-menu-item[data-sitools-danger="1"]:hover {
    background-color: color-mix(in srgb, var(--feedback_error, #ef4444) 10%, transparent) !important;
}

/* ── SiTools 原生风格二级折叠子菜单 ── */
.sitools-ctx-submenu {
    position: relative;
    width: 100%;
}

.sitools-ctx-submenu__trigger {
    padding: 4px 6px 4px 8px !important;
    width: 100%;
    box-sizing: border-box;
    text-decoration: none;
}

.sitools-ctx-submenu__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_secondary, #8c95a3);
    font-size: 11px;
    font-weight: 500;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-ctx-submenu__count,
body.q-theme-tokens-dark .sitools-ctx-submenu__count {
    background: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.56);
}

.sitools-ctx-submenu__arrow {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    width: 16px !important;
    height: 16px !important;
    margin: 0 !important;
    color: var(--icon_secondary, var(--text_secondary, #8c95a3));
    flex-shrink: 0 !important;
    transition: transform 0.14s ease, color 0.14s ease;
}

.sitools-ctx-submenu__trigger.on .sitools-ctx-submenu__arrow,
.sitools-ctx-submenu__trigger:hover .sitools-ctx-submenu__arrow {
    color: var(--text_primary, inherit);
}

.sitools-ctx-submenu__panel {
    position: fixed !important;
    z-index: 10050 !important;
    min-width: 0 !important;
    width: max-content !important;
    display: none !important;
    flex-direction: column;
    overflow: visible !important;
    pointer-events: auto !important;
    transform-origin: top left;
}

.sitools-ctx-submenu__panel::before {
    border-radius: inherit;
}

.sitools-ctx-submenu__panel.is-open {
    display: flex !important;
    animation: sitools-ctx-sub-in 0.12s cubic-bezier(0.2, 0.85, 0.3, 1);
}

.sitools-ctx-submenu__panel[data-side="left"] {
    transform-origin: top right;
}

.sitools-ctx-submenu__panel[data-side="left"].is-open {
    animation: sitools-ctx-sub-in-left 0.12s cubic-bezier(0.2, 0.85, 0.3, 1);
}

/* 隐形悬停过渡桥，防止鼠标从触发行斜移向子菜单时意外失焦关闭 */
.sitools-ctx-submenu__panel::after {
    content: "";
    position: absolute;
    top: -12px;
    bottom: -12px;
    width: 14px;
    left: -14px;
    pointer-events: auto;
}

.sitools-ctx-submenu__panel[data-side="left"]::after {
    left: auto;
    right: -14px;
}

@keyframes sitools-ctx-sub-in {
    from {
        opacity: 0;
        transform: translateX(-3px) scale(0.98);
    }
    to {
        opacity: 1;
        transform: translateX(0) scale(1);
    }
}

@keyframes sitools-ctx-sub-in-left {
    from {
        opacity: 0;
        transform: translateX(3px) scale(0.98);
    }
    to {
        opacity: 1;
        transform: translateX(0) scale(1);
    }
}

.sitools-ctx-submenu__panel .q-context-menu-item {
    position: relative;
    z-index: 1;
    width: 100%;
    box-sizing: border-box;
    padding: 4px 12px 4px 8px;
}

.sitools-ctx-submenu__panel .q-context-menu-item .q-context-menu-item__text {
    flex: 0 1 auto !important;
}

.sitools-ctx-submenu__panel .q-context-menu-separator {
    position: relative;
    z-index: 1;
}
`;

function getOrderForItem(el: HTMLElement): number {
    const id = el.getAttribute("data-clovernt-menu-item") || "";
    return MENU_ITEM_ORDER.get(id) ?? 80;
}

function isSiToolsMenuItem(el: Element): el is HTMLElement {
    const id = el.getAttribute("data-clovernt-menu-item");
    return Boolean(id && id.startsWith("clovernt-sitools:"));
}

interface SubmenuRuntime {
    wrapper: HTMLDivElement;
    trigger: HTMLAnchorElement;
    countEl: HTMLSpanElement;
    panel: HTMLDivElement;
    openTimer: number;
    closeTimer: number;
    isOpen: boolean;
    cleanup: () => void;
}

const MAX_ORGANIZE_PER_MENU = 8;

export class ContextMenuOrganizer {
    private styleHandle: CloverStyleHandle | null = null;
    private observer: MutationObserver | null = null;
    private foldSubmenu = true;
    private pinned: Record<string, boolean> = {};
    private reorganizing = new WeakSet<HTMLElement>();
    private clampedMenus = new WeakSet<HTMLElement>();
    private organizeCount = new WeakMap<HTMLElement, number>();
    private runtimes = new WeakMap<HTMLElement, SubmenuRuntime>();

    start(opts: ContextMenuOrganizerOptions): void {
        this.foldSubmenu = opts.foldSubmenu;
        this.pinned = { ...opts.pinned };
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(CONTEXT_MENU_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record"],
            });
        }
        if (this.observer || !document.body) {
            return;
        }
        this.observer = new MutationObserver(mutations => {
            const touched = new Set<HTMLElement>();
            for (const m of mutations) {
                if (m.target instanceof Element) {
                    if (m.target.closest("[data-sitools-submenu='1']")) {
                        continue;
                    }
                    if (m.target.classList.contains("q-context-menu")) {
                        const menu = m.target as HTMLElement;
                        if (!this.reorganizing.has(menu)) {
                            touched.add(menu);
                        }
                        continue;
                    }
                }
                for (const node of m.addedNodes) {
                    if (!(node instanceof Element)) {
                        continue;
                    }
                    if (node.hasAttribute("data-sitools-submenu") || node.closest("[data-sitools-submenu='1']")) {
                        continue;
                    }
                    if (node.classList.contains("q-context-menu")) {
                        touched.add(node as HTMLElement);
                    }
                    else if (node.classList.contains("q-context-menu__overlay")) {
                        const inner = node.querySelector<HTMLElement>(".q-context-menu");
                        if (inner) {
                            touched.add(inner);
                        }
                    }
                    else if (isSiToolsMenuItem(node)) {
                        const menu = node.closest<HTMLElement>(".q-context-menu");
                        if (menu && !this.reorganizing.has(menu)) {
                            touched.add(menu);
                        }
                    }
                }
            }
            if (touched.size === 0) {
                return;
            }
            for (const menu of touched) {
                if (menu.isConnected && !this.reorganizing.has(menu)) {
                    this.organizeMenu(menu);
                }
            }
        });
        this.observer.observe(document.body, { childList: true, subtree: true });
    }

    updateOptions(opts: ContextMenuOrganizerOptions): void {
        this.foldSubmenu = opts.foldSubmenu;
        this.pinned = { ...opts.pinned };
        for (const menu of document.querySelectorAll<HTMLElement>(".q-context-menu")) {
            this.organizeCount.delete(menu);
            this.organizeMenu(menu);
        }
    }

    dispose(): void {
        this.observer?.disconnect();
        this.observer = null;
        for (const menu of document.querySelectorAll<HTMLElement>(".q-context-menu")) {
            const rt = this.runtimes.get(menu);
            if (rt) {
                const items = Array.from(rt.panel.children).filter(isSiToolsMenuItem);
                for (const item of items) {
                    delete item.dataset.sitoolsDanger;
                    if (menu.contains(rt.wrapper)) {
                        menu.insertBefore(item, rt.wrapper);
                    }
                    else {
                        menu.append(item);
                    }
                }
                rt.cleanup();
                rt.wrapper.remove();
                this.runtimes.delete(menu);
            }
            for (const item of menu.querySelectorAll<HTMLElement>("[data-sitools-danger='1']")) {
                delete item.dataset.sitoolsDanger;
            }
        }
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private createSubmenuRuntime(menu: HTMLElement): SubmenuRuntime {
        const wrapper = document.createElement("div");
        wrapper.className = "q-context-sub-menu sitools-ctx-submenu";
        wrapper.dataset.sitoolsSubmenu = "1";

        const trigger = document.createElement("a");
        trigger.className = "q-context-menu-item q-context-menu-item--normal q-context-menu-item--show-next-icon sitools-ctx-submenu__trigger";
        trigger.setAttribute("role", "menuitem");
        trigger.setAttribute("aria-haspopup", "menu");
        trigger.setAttribute("aria-expanded", "false");

        const iconEl = document.createElement("div");
        iconEl.className = "q-context-menu-item__head q-context-menu-item__icon sitools-ctx-submenu__icon";
        iconEl.innerHTML = SUBMENU_CLOVER_ICON_SVG;

        const textEl = document.createElement("span");
        textEl.className = "q-context-menu-item__text";
        textEl.textContent = "SiTools";

        const countEl = document.createElement("span");
        countEl.className = "sitools-ctx-submenu__count";

        const arrowEl = document.createElement("div");
        arrowEl.className = "q-context-menu-item__icon icon_next sitools-ctx-submenu__arrow";
        arrowEl.innerHTML = SUBMENU_CHEVRON_SVG;

        trigger.append(iconEl, textEl, countEl, arrowEl);

        const panel = document.createElement("div");
        panel.className = "q-context-sub-menu__container sitools-ctx-submenu__panel";
        panel.setAttribute("role", "menu");

        wrapper.append(trigger, panel);

        const rt: SubmenuRuntime = {
            wrapper,
            trigger,
            countEl,
            panel,
            openTimer: 0,
            closeTimer: 0,
            isOpen: false,
            cleanup: () => {},
        };

        const clearTimers = (): void => {
            if (rt.openTimer) {
                window.clearTimeout(rt.openTimer);
                rt.openTimer = 0;
            }
            if (rt.closeTimer) {
                window.clearTimeout(rt.closeTimer);
                rt.closeTimer = 0;
            }
        };

        const positionPanel = (): void => {
            const menuRect = menu.getBoundingClientRect();
            const trigRect = trigger.getBoundingClientRect();
            // 临时显示测量真实尺寸
            panel.style.visibility = "hidden";
            panel.classList.add("is-open");
            const panelRect = panel.getBoundingClientRect();
            const pw = panelRect.width || 180;
            const ph = panelRect.height || 160;
            const vw = window.innerWidth;
            const vh = window.innerHeight;

            const spaceRight = vw - menuRect.right - 8;
            const spaceLeft = menuRect.left - 8;
            const openLeft = spaceRight < pw + 4 && spaceLeft > spaceRight;
            const left = openLeft
                ? Math.max(8, menuRect.left - pw - 4)
                : Math.min(vw - pw - 8, menuRect.right + 4);

            let top = trigRect.top - 4;
            if (top + ph > vh - 8) {
                top = Math.max(8, vh - ph - 8);
            }
            if (top < 8) {
                top = 8;
            }

            panel.dataset.side = openLeft ? "left" : "right";
            panel.style.left = `${Math.round(left)}px`;
            panel.style.top = `${Math.round(top)}px`;
            panel.style.visibility = "";
        };

        const openPanel = (): void => {
            clearTimers();
            if (!menu.isConnected) {
                return;
            }
            rt.isOpen = true;
            trigger.classList.add("on");
            trigger.setAttribute("aria-expanded", "true");
            positionPanel();
        };

        const closePanel = (): void => {
            clearTimers();
            rt.isOpen = false;
            trigger.classList.remove("on");
            trigger.setAttribute("aria-expanded", "false");
            panel.classList.remove("is-open");
        };

        const scheduleOpen = (): void => {
            if (rt.closeTimer) {
                window.clearTimeout(rt.closeTimer);
                rt.closeTimer = 0;
            }
            if (rt.isOpen) {
                return;
            }
            if (rt.openTimer) {
                return;
            }
            rt.openTimer = window.setTimeout(() => {
                rt.openTimer = 0;
                openPanel();
            }, 35);
        };

        const scheduleClose = (): void => {
            if (rt.openTimer) {
                window.clearTimeout(rt.openTimer);
                rt.openTimer = 0;
            }
            if (!rt.isOpen || rt.closeTimer) {
                return;
            }
            rt.closeTimer = window.setTimeout(() => {
                rt.closeTimer = 0;
                closePanel();
            }, 180);
        };

        const onTriggerClick = (e: MouseEvent): void => {
            e.preventDefault();
            e.stopPropagation();
            if (rt.isOpen) {
                closePanel();
            }
            else {
                openPanel();
            }
        };

        const onMenuMouseOver = (e: MouseEvent): void => {
            if (!rt.isOpen) {
                return;
            }
            const target = e.target instanceof Element ? e.target : null;
            if (!target || wrapper.contains(target)) {
                return;
            }
            if (target.closest(".q-context-menu-item, .q-context-sub-menu")) {
                closePanel();
            }
        };

        const onPanelMouseEnter = (): void => {
            clearTimers();
            if (!rt.isOpen) {
                openPanel();
            }
        };

        trigger.addEventListener("mouseenter", scheduleOpen);
        trigger.addEventListener("mouseleave", scheduleClose);
        trigger.addEventListener("click", onTriggerClick);
        panel.addEventListener("mouseenter", onPanelMouseEnter);
        panel.addEventListener("mouseleave", scheduleClose);
        menu.addEventListener("mouseover", onMenuMouseOver);

        rt.cleanup = () => {
            clearTimers();
            trigger.removeEventListener("mouseenter", scheduleOpen);
            trigger.removeEventListener("mouseleave", scheduleClose);
            trigger.removeEventListener("click", onTriggerClick);
            panel.removeEventListener("mouseenter", onPanelMouseEnter);
            panel.removeEventListener("mouseleave", scheduleClose);
            menu.removeEventListener("mouseover", onMenuMouseOver);
        };

        return rt;
    }

    private organizeMenu(menu: HTMLElement): void {
        const count = this.organizeCount.get(menu) ?? 0;
        if (count >= MAX_ORGANIZE_PER_MENU) {
            return;
        }
        const directItems = Array.from(menu.children).filter(isSiToolsMenuItem);
        const existingRt = this.runtimes.get(menu);
        const panelItems = existingRt && menu.contains(existingRt.wrapper)
            ? Array.from(existingRt.panel.children).filter(isSiToolsMenuItem)
            : [];

        const allItems: HTMLElement[] = [];
        const seenEl = new Set<HTMLElement>();
        const seenId = new Set<string>();
        const duplicates: HTMLElement[] = [];
        for (const el of [...panelItems, ...directItems]) {
            if (seenEl.has(el)) {
                continue;
            }
            seenEl.add(el);
            const id = el.getAttribute("data-clovernt-menu-item") || "";
            if (id && seenId.has(id)) {
                duplicates.push(el);
                continue;
            }
            if (id) {
                seenId.add(id);
            }
            allItems.push(el);
        }

        if (allItems.length === 0) {
            if (existingRt) {
                this.reorganizing.add(menu);
                try {
                    existingRt.cleanup();
                    existingRt.wrapper.remove();
                    this.runtimes.delete(menu);
                }
                finally {
                    this.observer?.takeRecords();
                    this.reorganizing.delete(menu);
                }
            }
            return;
        }

        // 为危险项标记语义样式
        for (const item of allItems) {
            const id = item.getAttribute("data-clovernt-menu-item") || "";
            if (DANGER_ITEM_IDS.has(id) && item.dataset.sitoolsDanger !== "1") {
                item.dataset.sitoolsDanger = "1";
            }
        }

        // 按语义与频率排序（保留稳定顺序）
        const sorted = [...allItems].sort((a, b) => getOrderForItem(a) - getOrderForItem(b));

        // 区分外层平铺项与二级菜单收折项：
        // - 全局关闭折叠时全部平铺
        // - 全局开启折叠时：用户设为「平铺」的留在主菜单，其余进入二级菜单；
        //   若主菜单无平铺项且仅有 1 个可折叠项（如纯文本消息仅「查看原始信息」），自动单行平铺不套多余子菜单
        let desiredFlat: HTMLElement[];
        let desiredFolded: HTMLElement[];
        if (!this.foldSubmenu) {
            desiredFlat = sorted;
            desiredFolded = [];
        }
        else {
            const pinnedItems: HTMLElement[] = [];
            const foldedItems: HTMLElement[] = [];
            for (const item of sorted) {
                const id = item.getAttribute("data-clovernt-menu-item") || "";
                if (id && this.pinned[id] === true) {
                    pinnedItems.push(item);
                }
                else {
                    foldedItems.push(item);
                }
            }
            if (pinnedItems.length === 0 && foldedItems.length < 2) {
                desiredFlat = sorted;
                desiredFolded = [];
            }
            else {
                desiredFlat = pinnedItems;
                desiredFolded = foldedItems;
            }
        }

        // 幂等短路：如果当前状态已与目标一致，不触碰子项 DOM（仅确保未超出视口）
        if (duplicates.length === 0) {
            if (desiredFolded.length > 0) {
                if (
                    existingRt
                    && menu.contains(existingRt.wrapper)
                    && directItems.length === desiredFlat.length
                    && directItems.every((el, i) => el === desiredFlat[i])
                    && panelItems.length === desiredFolded.length
                    && panelItems.every((el, i) => el === desiredFolded[i])
                    && existingRt.countEl.textContent === String(desiredFolded.length)
                ) {
                    if (!this.clampedMenus.has(menu)) {
                        this.clampedMenus.add(menu);
                        this.scheduleClampParentMenu(menu);
                    }
                    return;
                }
            }
            else if (
                !existingRt
                && directItems.length === desiredFlat.length
                && directItems.every((el, i) => el === desiredFlat[i])
            ) {
                if (!this.clampedMenus.has(menu)) {
                    this.clampedMenus.add(menu);
                    this.scheduleClampParentMenu(menu);
                }
                return;
            }
        }

        this.organizeCount.set(menu, count + 1);
        this.reorganizing.add(menu);
        try {
            for (const dup of duplicates) {
                dup.remove();
            }

            // 找到 SiTools 区域首个锚点，确保平铺项与子菜单紧贴原始注入位不乱飘
            const firstDirect = directItems.find(el => el.parentElement === menu) ?? null;
            const anchor: HTMLElement | null = (existingRt && menu.contains(existingRt.wrapper))
                ? existingRt.wrapper
                : firstDirect;

            if (desiredFolded.length === 0) {
                if (anchor) {
                    const marker = document.createComment("sitools-flat-anchor");
                    menu.insertBefore(marker, anchor);
                    for (const item of desiredFlat) {
                        menu.insertBefore(item, marker);
                    }
                    marker.remove();
                }
                else {
                    for (const item of desiredFlat) {
                        menu.append(item);
                    }
                }
                if (existingRt) {
                    existingRt.cleanup();
                    existingRt.wrapper.remove();
                    this.runtimes.delete(menu);
                }
                this.clampedMenus.add(menu);
                this.scheduleClampParentMenu(menu);
                return;
            }

            let rt = existingRt;
            if (!rt) {
                rt = this.createSubmenuRuntime(menu);
                this.runtimes.set(menu, rt);
            }

            if (!menu.contains(rt.wrapper)) {
                if (firstDirect) {
                    menu.insertBefore(rt.wrapper, firstDirect);
                }
                else {
                    menu.append(rt.wrapper);
                }
            }

            // 1. 将用户指定平铺的项排在二级菜单入口之前
            for (const item of desiredFlat) {
                menu.insertBefore(item, rt.wrapper);
            }

            // 2. 清理子菜单旧分隔线后重新按主分组 + 尾部分组填充收折项
            for (const sep of Array.from(rt.panel.querySelectorAll(".q-context-menu-separator[data-sitools-sep='1']"))) {
                sep.remove();
            }

            const primaryItems = desiredFolded.filter(
                el => !TAIL_GROUP_IDS.has(el.getAttribute("data-clovernt-menu-item") || ""),
            );
            const tailItems = desiredFolded.filter(
                el => TAIL_GROUP_IDS.has(el.getAttribute("data-clovernt-menu-item") || ""),
            );

            for (const item of primaryItems) {
                rt.panel.append(item);
            }
            if (primaryItems.length > 0 && tailItems.length > 0) {
                const sep = document.createElement("div");
                sep.className = "q-context-menu-separator";
                sep.dataset.sitoolsSep = "1";
                rt.panel.append(sep);
            }
            for (const item of tailItems) {
                rt.panel.append(item);
            }

            rt.countEl.textContent = String(desiredFolded.length);
            this.clampedMenus.add(menu);
            this.scheduleClampParentMenu(menu);
        }
        finally {
            // 丢弃本次内部 DOM 整理产生的自激变更，彻底杜绝微任务重入循环
            this.observer?.takeRecords();
            this.reorganizing.delete(menu);
        }
    }

    private scheduleClampParentMenu(menu: HTMLElement): void {
        const apply = (): void => {
            if (!menu.isConnected) {
                return;
            }
            this.clampParentMenuIntoViewport(menu);
        };
        apply();
        window.requestAnimationFrame(() => {
            apply();
            window.requestAnimationFrame(apply);
        });
        window.setTimeout(apply, 45);
    }

    private clampParentMenuIntoViewport(menu: HTMLElement): void {
        const rect = menu.getBoundingClientRect();
        if (rect.height <= 0 || rect.width <= 0) {
            return;
        }
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        if (rect.bottom > vh - 8) {
            const nextTop = Math.max(8, vh - rect.height - 8);
            menu.style.top = `${Math.round(nextTop)}px`;
        }
        else if (rect.top < 8) {
            menu.style.top = "8px";
        }
        if (rect.right > vw - 8) {
            const nextLeft = Math.max(8, vw - rect.width - 8);
            menu.style.left = `${Math.round(nextLeft)}px`;
        }
    }
}
