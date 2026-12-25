import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { SiToolsConfig } from "../../shared";
import type {
    QzoneDialogWindowState,
    QzoneMainTab,
    QzoneQuickSubView,
} from "../ui/qzone-recom-dialog";
import type { RendererFeature } from "./types";

import { chat } from "clover:renderer";
import { normalizeNumericId } from "../../shared";
import { siToolsApi } from "../bridge-client";
import {
    extractAvatarTargetFromMemberElement,
    extractAvatarTargetFromMessage,
} from "../ui/avatar-target";
import {
    ICON_GUESTBOOK,
    ICON_HASH_TAG,
    ICON_INTIMATE_HEART,
    ICON_MEMORY_CLOCK,
} from "../ui/qzone-ext-styles";
import { QzoneRecomDialog } from "../ui/qzone-recom-dialog";

const SIDEBAR_NAV_SELECTOR = ".sidebar .nav.sidebar__nav, .sidebar .nav";
const AVATAR_MENU_ITEM_ID = "clovernt-sitools:qzone-user-space";

const QZONE_RECOM_NAV_SVG = `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.45 5.15 5.68.78-4.12 3.98.99 5.65L12 16.05l-5 2.71.99-5.65-4.12-3.98 5.68-.78L12 3.2z"/></svg>`;
const AVATAR_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.1l1.65 3.45 3.8.52-2.76 2.66.66 3.77L8 10.7l-3.35 1.8.66-3.77-2.76-2.66 3.8-.52L8 2.1z"/></svg>`;
const ICON_TILE_PUBLIC = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3l2.05 4.25 4.7.65-3.42 3.3.82 4.68L10 13.65l-4.15 2.23.82-4.68-3.42-3.3 4.7-.65L10 3z"/></svg>`;
const ICON_TILE_FRIEND = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.8" cy="7.2" r="2.7"/><path d="M3 16c.75-2.35 2.55-3.55 4.8-3.55s4.05 1.2 4.8 3.55"/><circle cx="14.2" cy="8.2" r="2"/><path d="M13.8 12.6c1.5.2 2.75 1.15 3.2 2.9"/></svg>`;
const ICON_ENTRY_COMPOSE = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.8 3.6l2.6 2.6-8.7 8.7-3.4.8.8-3.4 8.7-8.7z"/><path d="M11.7 5.7l2.6 2.6"/></svg>`;
const ICON_ENTRY_CONTRIB = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3.2h9a1.5 1.5 0 0 1 1.5 1.5v10.6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.3V4.7a1.5 1.5 0 0 1 1.5-1.5z"/><line x1="7.2" y1="7.4" x2="12.8" y2="7.4"/><line x1="7.2" y1="10.6" x2="12.8" y2="10.6"/><path d="M7.2 13.6h3.2"/></svg>`;
const ICON_ENTRY_FOLLOWS = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="7" r="2.8"/><path d="M3.2 15.8c.7-2.4 2.5-3.6 4.8-3.6s4.1 1.2 4.8 3.6"/><path d="M14.8 6.8v4.4M12.6 9h4.4"/></svg>`;
const ICON_ENTRY_MINIMIZE = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="4.5" y1="10" x2="15.5" y2="10"/></svg>`;
const ICON_ENTRY_RESTORE = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="12" height="10" rx="2"/><polyline points="8.5 10 10 8.5 11.5 10"/><line x1="10" y1="8.5" x2="10" y2="12.5"/></svg>`;
const ICON_ENTRY_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;
const ICON_ENTRY_EXTERNAL = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4h5v5"/><path d="M16 4l-7.5 7.5"/><path d="M14 11.5V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5"/></svg>`;
const ICON_ENTRY_CHEVRON = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 3.5 10.5 8 6 12.5"/></svg>`;

interface NativeNavItemRef {
    item: HTMLElement;
    activator: HTMLElement;
}

interface VueNavItemElement extends HTMLElement {
    __vueParentComponent?: {
        props?: {
            item?: {
                iconType?: string;
                icon?: string;
                label?: string;
            };
        };
    };
}

function findNativeQzoneNavItem(nav: HTMLElement): NativeNavItemRef | null {
    const navItems = nav.querySelectorAll<HTMLElement>(".nav-item");
    for (const item of navItems) {
        if (item.classList.contains("nav-item-more")) {
            continue;
        }
        const activator = item.querySelector<HTMLElement>(".nav-item-activator") ?? item;
        const aria = (
            activator.getAttribute("aria-label")
            || item.getAttribute("aria-label")
            || ""
        ).trim();
        const hasQzoneAria = aria === "空间" || aria.startsWith("空间 ");
        const hasQzoneIcon = Boolean(
            item.querySelector('use[xlink\\:href*="nav_qq_zone"], use[href*="nav_qq_zone"]'),
        );
        const vueItem = (item as VueNavItemElement).__vueParentComponent?.props?.item;
        const hasQzoneVue = vueItem?.iconType === "qzone"
            || vueItem?.icon === "nav_qq_zone_normal"
            || vueItem?.label === "空间";
        if (hasQzoneIcon || hasQzoneAria || hasQzoneVue) {
            return { item, activator };
        }
    }
    return null;
}

export class QzoneRecomRendererFeature implements RendererFeature {
    readonly id = "qzone-recom";

    private config!: SiToolsConfig;
    private dialog: QzoneRecomDialog | null = null;
    private navBtn: HTMLButtonElement | null = null;
    private nativeNavRef: NativeNavItemRef | null = null;
    private stopAvatarMenu: Cleanup | null = null;
    private selfUin = "";
    private selfUinFetchPromise: Promise<void> | null = null;
    private entryMenuEl: HTMLDivElement | null = null;
    private entryMenuAnchor: HTMLElement | null = null;
    private entryMenuBound = false;
    private bypassNativeOnce = false;
    private observer: MutationObserver | null = null;
    private observedTarget: HTMLElement | null = null;
    private rafId = 0;
    private disposed = false;

    private readonly onKeyDown = (e: KeyboardEvent): void => {
        if (!this.config?.qzoneRecom.enabled) {
            return;
        }
        if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === "q") {
            const active = document.activeElement;
            if (
                active instanceof HTMLInputElement
                || active instanceof HTMLTextAreaElement
                || (active instanceof HTMLElement && active.isContentEditable)
            ) {
                return;
            }
            e.preventDefault();
            this.closeEntryMenu();
            this.dialog?.toggle();
        }
    };

    private readonly onEntryMenuDismissMouseDown = (e: MouseEvent): void => {
        if (
            this.entryMenuEl
            && e.target instanceof Node
            && !this.entryMenuEl.contains(e.target)
            && !(this.entryMenuAnchor && this.entryMenuAnchor.contains(e.target) && e.button === 2)
        ) {
            this.closeEntryMenu();
        }
    };

    private readonly onEntryMenuDismissKeyDown = (e: KeyboardEvent): void => {
        if (e.key === "Escape" && this.entryMenuEl) {
            e.preventDefault();
            e.stopPropagation();
            this.closeEntryMenu();
        }
    };

    private readonly onEntryMenuDismissPassive = (): void => {
        this.closeEntryMenu();
    };

    private readonly onNativeQzoneClick = (e: MouseEvent): void => {
        if (!this.config?.qzoneRecom.enabled || !this.config?.qzoneRecom.replaceNativeEntry) {
            return;
        }
        if (this.bypassNativeOnce) {
            this.bypassNativeOnce = false;
            return;
        }
        if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.closeEntryMenu();
        this.dialog?.toggle();
    };

    private readonly onNativeQzoneMouseDown = (e: MouseEvent): void => {
        if (!this.config?.qzoneRecom.enabled || !this.config?.qzoneRecom.replaceNativeEntry) {
            return;
        }
        if (e.button === 1) {
            e.preventDefault();
            e.stopPropagation();
        }
    };

    private readonly onNativeQzoneAuxClick = (e: MouseEvent): void => {
        if (!this.config?.qzoneRecom.enabled || !this.config?.qzoneRecom.replaceNativeEntry) {
            return;
        }
        if (e.button !== 1) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.closeEntryMenu();
        this.openNativeQzone();
    };

    private readonly onNativeQzoneContextMenu = (e: MouseEvent): void => {
        if (!this.config?.qzoneRecom.enabled || !this.config?.qzoneRecom.replaceNativeEntry) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const anchor = this.nativeNavRef?.item ?? (e.currentTarget as HTMLElement | null);
        if (anchor) {
            this.toggleEntryMenu(anchor);
        }
    };

    private readonly onNativeQzoneKeyDown = (e: KeyboardEvent): void => {
        if (!this.config?.qzoneRecom.enabled || !this.config?.qzoneRecom.replaceNativeEntry) {
            return;
        }
        if ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu") {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (this.nativeNavRef?.item) {
                this.toggleEntryMenu(this.nativeNavRef.item);
            }
            return;
        }
        if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
            return;
        }
        if (e.key !== "Enter" && e.key !== " ") {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.closeEntryMenu();
        this.dialog?.toggle();
    };

    private refreshSelfUinIfNeeded(): void {
        if (this.selfUin || this.selfUinFetchPromise || this.disposed) {
            return;
        }
        this.selfUinFetchPromise = siToolsApi
            .getStatus()
            .then(st => {
                if (!this.disposed) {
                    const uin = normalizeNumericId(st.selfUin);
                    if (uin) {
                        this.selfUin = uin;
                    }
                }
            })
            .catch(() => {})
            .finally(() => {
                this.selfUinFetchPromise = null;
            });
    }

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = config;
        this.dialog = new QzoneRecomDialog(
            config.qzoneRecom,
            state => {
                this.syncNavState(state);
            },
            () => {
                this.openNativeQzone();
            },
        );
        this.dialog.ensureStyle();

        this.refreshSelfUinIfNeeded();

        this.stopAvatarMenu = chat.registerMenu(
            "avatar",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config?.qzoneRecom.enabled || !this.config?.qzoneRecom.avatarContextMenu) {
                    return null;
                }
                if (!this.selfUin) {
                    this.refreshSelfUinIfNeeded();
                }
                let target = extractAvatarTargetFromMessage(message, {
                    groupOnly: false,
                });
                if (!target) {
                    target = extractAvatarTargetFromMemberElement(el);
                }
                const targetUin = normalizeNumericId(target?.targetUin);
                if (!targetUin) {
                    return null;
                }
                const displayName = target?.displayName || targetUin;
                const isSelf = Boolean(this.selfUin && targetUin === this.selfUin);
                return {
                    id: AVATAR_MENU_ITEM_ID,
                    label: isSelf ? "我的 QQ 空间" : "查看 TA 的空间",
                    icon: AVATAR_MENU_ICON_SVG,
                    onClick: () => {
                        this.closeEntryMenu();
                        this.dialog?.openUserSpace({
                            uin: targetUin,
                            nickname: displayName,
                        });
                    },
                };
            },
        );

        window.addEventListener("keydown", this.onKeyDown, true);
        if (config.qzoneRecom.enabled) {
            this.startObserver();
        }
        this.syncSidebarEntry();
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next;
        this.dialog?.updateConfig(next.qzoneRecom);
        if (!next.qzoneRecom.enabled) {
            this.stopObserver();
            this.closeEntryMenu();
            this.dialog?.close();
        }
        else {
            this.refreshSelfUinIfNeeded();
            this.startObserver();
        }
        this.syncSidebarEntry();
    }

    open(): void {
        if (!this.config?.qzoneRecom.enabled) {
            return;
        }
        this.closeEntryMenu();
        this.dialog?.open();
    }

    dispose(): void {
        this.disposed = true;
        this.stopObserver();
        this.closeEntryMenu();
        this.stopAvatarMenu?.();
        this.stopAvatarMenu = null;
        window.removeEventListener("keydown", this.onKeyDown, true);
        this.unbindNativeQzone();
        this.navBtn?.remove();
        this.navBtn = null;
        this.dialog?.dispose();
        this.dialog = null;
    }

    private closeEntryMenu(): void {
        this.entryMenuEl?.remove();
        this.entryMenuEl = null;
        this.entryMenuAnchor = null;
        if (this.entryMenuBound) {
            document.removeEventListener("mousedown", this.onEntryMenuDismissMouseDown, true);
            window.removeEventListener("keydown", this.onEntryMenuDismissKeyDown, true);
            window.removeEventListener("blur", this.onEntryMenuDismissPassive);
            window.removeEventListener("resize", this.onEntryMenuDismissPassive);
            this.entryMenuBound = false;
        }
    }

    private toggleEntryMenu(anchor: HTMLElement): void {
        if (this.entryMenuEl && this.entryMenuAnchor === anchor) {
            this.closeEntryMenu();
            return;
        }
        this.openEntryMenu(anchor);
    }

    private openEntryMenu(anchor: HTMLElement): void {
        this.closeEntryMenu();
        this.dialog?.ensureStyle();

        const winState = this.dialog?.getWindowState() ?? "closed";
        const curTab = this.dialog?.getActiveTab() ?? "public";

        const menu = document.createElement("div");
        menu.className = "sitools-qz-entry-menu";
        menu.setAttribute("role", "menu");
        menu.dataset.sitoolsQzoneEntryMenu = "1";

        const head = document.createElement("div");
        head.className = "sitools-qz-entry-menu__head";
        const headTitle = document.createElement("span");
        headTitle.textContent = "QQ 空间快捷入口";
        const headKbd = document.createElement("span");
        headKbd.className = "sitools-qz-entry-kbd";
        headKbd.textContent = "Alt+Q";
        head.append(headTitle, headKbd);
        menu.append(head);

        const tileGrid = document.createElement("div");
        tileGrid.className = "sitools-qz-entry-grid";
        const tiles: Array<{ tab: QzoneMainTab; label: string; icon: string }> = [
            { tab: "public", label: "空友爱看", icon: ICON_TILE_PUBLIC },
            { tab: "friend", label: "好友动态", icon: ICON_TILE_FRIEND },
            { tab: "memory", label: "空间回忆", icon: ICON_MEMORY_CLOCK },
            { tab: "intimate", label: "亲密空间", icon: ICON_INTIMATE_HEART },
        ];
        for (const t of tiles) {
            const btn = document.createElement("button");
            btn.type = "button";
            const isActive = winState !== "closed" && curTab === t.tab;
            btn.className = isActive ? "sitools-qz-entry-tile is-active" : "sitools-qz-entry-tile";
            const iconSpan = document.createElement("span");
            iconSpan.className = "sitools-qz-entry-tile__icon";
            iconSpan.innerHTML = t.icon;
            const labelSpan = document.createElement("span");
            labelSpan.className = "sitools-qz-entry-tile__label";
            labelSpan.textContent = t.label;
            btn.append(iconSpan, labelSpan);
            btn.addEventListener("click", () => {
                this.closeEntryMenu();
                this.dialog?.openToTab(t.tab);
            });
            tileGrid.append(btn);
        }
        menu.append(tileGrid);

        const appendSep = (): void => {
            const sep = document.createElement("div");
            sep.className = "sitools-qz-entry-menu__sep";
            menu.append(sep);
        };

        const appendAction = (opts: {
            icon: string;
            label: string;
            kbd?: string;
            chevron?: boolean;
            danger?: boolean;
            onClick: () => void;
        }): void => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = opts.danger
                ? "sitools-qz-entry-item sitools-qz-entry-item--danger"
                : "sitools-qz-entry-item";
            const iconSpan = document.createElement("span");
            iconSpan.className = "sitools-qz-entry-item__icon";
            iconSpan.innerHTML = opts.icon;
            const labelSpan = document.createElement("span");
            labelSpan.className = "sitools-qz-entry-item__label";
            labelSpan.textContent = opts.label;
            btn.append(iconSpan, labelSpan);

            if (opts.kbd || opts.chevron) {
                const tail = document.createElement("span");
                tail.className = "sitools-qz-entry-item__tail";
                if (opts.kbd) {
                    const kbd = document.createElement("span");
                    kbd.className = "sitools-qz-entry-kbd";
                    kbd.textContent = opts.kbd;
                    tail.append(kbd);
                }
                if (opts.chevron) {
                    const ch = document.createElement("span");
                    ch.style.display = "inline-flex";
                    ch.innerHTML = ICON_ENTRY_CHEVRON;
                    tail.append(ch);
                }
                btn.append(tail);
            }

            btn.addEventListener("click", () => {
                this.closeEntryMenu();
                opts.onClick();
            });
            menu.append(btn);
        };

        appendSep();

        const subItems: Array<{ target: QzoneQuickSubView; icon: string; label: string; kbd?: string; chevron?: boolean }> = [
            { target: "publish", icon: ICON_ENTRY_COMPOSE, label: "发表说说 / 投稿", kbd: "Alt+N" },
            { target: "tag", icon: ICON_HASH_TAG, label: "话题广场", chevron: true },
            { target: "guestbook", icon: ICON_GUESTBOOK, label: "留言板与贴贴", chevron: true },
            { target: "contribute", icon: ICON_ENTRY_CONTRIB, label: "投稿管理", chevron: true },
            { target: "follows", icon: ICON_ENTRY_FOLLOWS, label: "蹲住与粉丝", chevron: true },
        ];
        for (const item of subItems) {
            appendAction({
                icon: item.icon,
                label: item.label,
                kbd: item.kbd,
                chevron: item.chevron,
                onClick: () => {
                    this.dialog?.openToSubView(item.target);
                },
            });
        }

        appendSep();

        if (winState === "open") {
            appendAction({
                icon: ICON_ENTRY_MINIMIZE,
                label: "收折为悬浮胶囊",
                onClick: () => {
                    this.dialog?.minimize();
                },
            });
        }
        else if (winState === "minimized") {
            appendAction({
                icon: ICON_ENTRY_RESTORE,
                label: "还原空间窗口",
                onClick: () => {
                    this.dialog?.toggle();
                },
            });
        }
        if (winState !== "closed") {
            appendAction({
                icon: ICON_ENTRY_CLOSE,
                label: "关闭空间窗口",
                danger: true,
                onClick: () => {
                    this.dialog?.close();
                },
            });
        }

        appendAction({
            icon: ICON_ENTRY_EXTERNAL,
            label: "打开原版 QQ 空间",
            kbd: "中键",
            onClick: () => {
                this.openNativeQzone();
            },
        });

        document.body.append(menu);
        const anchorRect = anchor.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        const left = Math.max(
            8,
            Math.min(window.innerWidth - menuRect.width - 10, anchorRect.right + 10),
        );
        const top = Math.max(
            10,
            Math.min(window.innerHeight - menuRect.height - 10, anchorRect.top - 6),
        );
        menu.style.left = `${Math.round(left)}px`;
        menu.style.top = `${Math.round(top)}px`;

        this.entryMenuEl = menu;
        this.entryMenuAnchor = anchor;
        if (!this.entryMenuBound) {
            document.addEventListener("mousedown", this.onEntryMenuDismissMouseDown, true);
            window.addEventListener("keydown", this.onEntryMenuDismissKeyDown, true);
            window.addEventListener("blur", this.onEntryMenuDismissPassive);
            window.addEventListener("resize", this.onEntryMenuDismissPassive);
            this.entryMenuBound = true;
        }
    }

    private openNativeQzone(): void {
        const ref = this.nativeNavRef;
        if (ref && ref.activator.isConnected) {
            this.bypassNativeOnce = true;
            try {
                ref.activator.click();
            }
            catch {}
            finally {
                this.bypassNativeOnce = false;
            }
            return;
        }
        void siToolsApi.openExternalUrl("https://user.qzone.qq.com/");
    }

    private bindNativeQzone(ref: NativeNavItemRef): void {
        if (this.nativeNavRef?.item === ref.item && this.nativeNavRef.activator === ref.activator) {
            ref.item.dataset.sitoolsQzoneNative = "1";
            return;
        }
        this.unbindNativeQzone();
        ref.item.addEventListener("click", this.onNativeQzoneClick, true);
        ref.item.addEventListener("mousedown", this.onNativeQzoneMouseDown, true);
        ref.item.addEventListener("auxclick", this.onNativeQzoneAuxClick, true);
        ref.item.addEventListener("contextmenu", this.onNativeQzoneContextMenu, true);
        ref.item.addEventListener("keydown", this.onNativeQzoneKeyDown, true);
        ref.item.dataset.sitoolsQzoneNative = "1";
        this.nativeNavRef = ref;
    }

    private unbindNativeQzone(): void {
        if (!this.nativeNavRef) {
            return;
        }
        const { item } = this.nativeNavRef;
        item.removeEventListener("click", this.onNativeQzoneClick, true);
        item.removeEventListener("mousedown", this.onNativeQzoneMouseDown, true);
        item.removeEventListener("auxclick", this.onNativeQzoneAuxClick, true);
        item.removeEventListener("contextmenu", this.onNativeQzoneContextMenu, true);
        item.removeEventListener("keydown", this.onNativeQzoneKeyDown, true);
        delete item.dataset.sitoolsQzoneNative;
        delete item.dataset.sitoolsQzoneActive;
        delete item.dataset.sitoolsQzoneState;
        this.nativeNavRef = null;
    }

    private syncNavState(state: QzoneDialogWindowState): void {
        if (this.nativeNavRef?.item.isConnected) {
            if (state === "open") {
                this.nativeNavRef.item.dataset.sitoolsQzoneActive = "1";
                this.nativeNavRef.item.dataset.sitoolsQzoneState = "open";
            }
            else if (state === "minimized") {
                delete this.nativeNavRef.item.dataset.sitoolsQzoneActive;
                this.nativeNavRef.item.dataset.sitoolsQzoneState = "minimized";
            }
            else {
                delete this.nativeNavRef.item.dataset.sitoolsQzoneActive;
                delete this.nativeNavRef.item.dataset.sitoolsQzoneState;
            }
        }
        if (this.navBtn) {
            if (state === "open") {
                this.navBtn.dataset.folderActive = "true";
                this.navBtn.dataset.sitoolsQzoneState = "open";
            }
            else if (state === "minimized") {
                delete this.navBtn.dataset.folderActive;
                this.navBtn.dataset.sitoolsQzoneState = "minimized";
            }
            else {
                delete this.navBtn.dataset.folderActive;
                delete this.navBtn.dataset.sitoolsQzoneState;
            }
        }
    }

    private stopObserver(): void {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.observer?.disconnect();
        this.observer = null;
        this.observedTarget = null;
    }

    private startObserver(preferredTarget?: HTMLElement | null): void {
        if (this.disposed || !this.config?.qzoneRecom.enabled || !document.body) {
            return;
        }
        const target = (preferredTarget && preferredTarget.isConnected)
            ? preferredTarget
            : (document.querySelector<HTMLElement>(".sidebar") ?? document.body);
        if (this.observer && this.observedTarget === target && target.isConnected) {
            return;
        }
        this.observer?.disconnect();
        this.observer = new MutationObserver(() => {
            if (this.disposed || this.rafId) {
                return;
            }
            const enabled = Boolean(this.config?.qzoneRecom.enabled);
            const wantNative = enabled && Boolean(this.config?.qzoneRecom.replaceNativeEntry);
            const wantFallbackBtn = enabled && Boolean(this.config?.qzoneRecom.sidebarButton);

            if (!enabled && !this.navBtn && !this.nativeNavRef) {
                return;
            }
            if (wantNative && this.nativeNavRef?.item.isConnected && !this.navBtn) {
                return;
            }
            if (!wantNative && !this.nativeNavRef && wantFallbackBtn && this.navBtn?.isConnected) {
                return;
            }
            if (!wantNative && !this.nativeNavRef && !wantFallbackBtn && !this.navBtn) {
                return;
            }
            this.rafId = requestAnimationFrame(() => {
                this.rafId = 0;
                if (!this.disposed) {
                    this.syncSidebarEntry();
                }
            });
        });
        this.observer.observe(target, { childList: true, subtree: true });
        this.observedTarget = target;
    }

    private syncSidebarEntry(): void {
        const enabled = Boolean(this.config?.qzoneRecom.enabled);
        if (!enabled) {
            this.stopObserver();
            this.closeEntryMenu();
            this.unbindNativeQzone();
            this.navBtn?.remove();
            this.navBtn = null;
            return;
        }

        const nav = document.querySelector<HTMLElement>(SIDEBAR_NAV_SELECTOR);
        if (!nav) {
            this.startObserver(document.body);
            return;
        }
        const sidebarRoot = nav.closest<HTMLElement>(".sidebar") ?? nav;
        if (this.observedTarget !== sidebarRoot) {
            this.startObserver(sidebarRoot);
        }

        const curState = this.dialog?.getWindowState() ?? "closed";
        const wantNative = Boolean(this.config.qzoneRecom.replaceNativeEntry);
        if (wantNative) {
            const nativeRef = findNativeQzoneNavItem(nav);
            if (nativeRef) {
                this.bindNativeQzone(nativeRef);
                // 已接管原版「空间」图标，移除多余的独立按钮，保持侧边栏清爽
                this.navBtn?.remove();
                this.navBtn = null;
                this.syncNavState(curState);
                return;
            }
        }

        this.unbindNativeQzone();

        const shouldMountFallback = Boolean(this.config.qzoneRecom.sidebarButton);
        if (!shouldMountFallback) {
            this.navBtn?.remove();
            this.navBtn = null;
            return;
        }

        if (this.navBtn && this.navBtn.isConnected && nav.contains(this.navBtn)) {
            this.syncNavState(curState);
            return;
        }

        this.navBtn?.remove();
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sitools-qzone-nav-btn";
        btn.dataset.cloverFolderItem = "1";
        btn.dataset.sitoolsQzoneEntry = "1";
        btn.title = "QQ 空间 / 空友爱看 (Alt+Q)\n左键：打开或还原 · 右键：快捷入口 · 中键：原版空间";
        btn.setAttribute("aria-label", "空友爱看");

        const iconSpan = document.createElement("span");
        iconSpan.className = "sitools-qzone-nav-btn__icon";
        iconSpan.innerHTML = QZONE_RECOM_NAV_SVG;

        const labelSpan = document.createElement("span");
        labelSpan.className = "sitools-qzone-nav-btn__label";
        labelSpan.textContent = "空友爱看";

        btn.append(iconSpan, labelSpan);
        btn.addEventListener("click", e => {
            e.preventDefault();
            e.stopPropagation();
            this.closeEntryMenu();
            if (e.shiftKey) {
                this.openNativeQzone();
                return;
            }
            this.dialog?.toggle();
        });
        btn.addEventListener("mousedown", e => {
            if (e.button === 1) {
                e.preventDefault();
                e.stopPropagation();
            }
        });
        btn.addEventListener("auxclick", e => {
            if (e.button === 1) {
                e.preventDefault();
                e.stopPropagation();
                this.closeEntryMenu();
                this.openNativeQzone();
            }
        });
        btn.addEventListener("contextmenu", e => {
            e.preventDefault();
            e.stopPropagation();
            this.toggleEntryMenu(btn);
        });

        nav.append(btn);
        this.navBtn = btn;
        this.syncNavState(curState);
    }
}
