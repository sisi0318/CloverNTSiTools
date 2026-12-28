import type { CloverStyleHandle } from "clover:renderer";
import type { KeywordAlertInboxItem, KeywordAlertInboxSnapshot } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui, vue } from "clover:renderer";
import { siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-alert-inbox-styles";

const ICON_BELL = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5.8a4 4 0 1 0-8 0c0 3.4-1.4 4.5-1.4 4.5h10.8S12 9.2 12 5.8Z"/><path d="M6.8 13a1.4 1.4 0 0 0 2.4 0"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;

const INBOX_CSS = `
dialog.sitools-alert-inbox-dialog {
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: transparent;
    color: var(--text_primary, #1f2329);
    width: min(460px, 92vw);
    max-height: min(640px, 84vh);
    overflow: visible;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
.sitools-alert-inbox-shell {
    display: flex;
    flex-direction: column;
    max-height: min(640px, 84vh);
    border-radius: 16px;
    overflow: hidden;
    background: var(--bg_bottom_light, #fff);
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.08));
}
.sitools-alert-inbox__topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
    background: var(--bg_top_light, rgba(255, 255, 255, 0.92));
}
.sitools-alert-inbox__title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}
.sitools-alert-inbox__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: rgba(250, 173, 20, 0.14);
    color: #d48806;
    flex-shrink: 0;
}
.sitools-alert-inbox__title {
    font-size: 14px;
    font-weight: 600;
}
.sitools-alert-inbox__badge {
    font-size: 11px;
    font-weight: 600;
    padding: 1px 7px;
    border-radius: 999px;
    background: rgba(245, 34, 45, 0.12);
    color: #cf1322;
}
.sitools-alert-inbox__badge[hidden] { display: none; }
.sitools-alert-inbox__top-actions {
    display: flex;
    align-items: center;
    gap: 6px;
}
.sitools-alert-inbox__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border_standard, rgba(0, 0, 0, 0.06));
    flex-wrap: wrap;
}
.sitools-alert-inbox__tabs {
    display: inline-flex;
    gap: 4px;
    background: var(--fill_light_secondary, rgba(0, 0, 0, 0.04));
    padding: 2px;
    border-radius: 8px;
}
.sitools-alert-inbox__tab {
    border: 0;
    background: transparent;
    color: var(--text_secondary, #666);
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 6px;
    cursor: pointer;
}
.sitools-alert-inbox__tab.is-active {
    background: var(--bg_bottom_light, #fff);
    color: var(--text_primary, #1f2329);
    font-weight: 600;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.sitools-alert-inbox__filters {
    display: flex;
    align-items: center;
    gap: 6px;
}
.sitools-alert-inbox__select {
    max-width: 130px;
    height: 26px;
    padding: 0 8px;
    border-radius: 6px;
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.12));
    background: var(--bg_bottom_light, #fff);
    color: inherit;
    font-size: 12px;
}
.sitools-alert-inbox__btn {
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.1));
    background: var(--bg_bottom_light, #fff);
    color: inherit;
    border-radius: 6px;
    padding: 4px 9px;
    font-size: 12px;
    cursor: pointer;
}
.sitools-alert-inbox__btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
}
.sitools-alert-inbox__btn--danger {
    color: #cf1322;
}
.sitools-alert-inbox__body {
    flex: 1;
    overflow-y: auto;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 220px;
}
.sitools-alert-inbox__empty {
    margin: auto;
    padding: 36px 16px;
    text-align: center;
    color: var(--text_secondary, #8c8c8c);
    font-size: 13px;
}
.sitools-alert-inbox__item {
    display: flex;
    gap: 10px;
    padding: 10px 11px;
    border-radius: 10px;
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.02));
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease;
    position: relative;
}
.sitools-alert-inbox__item:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    border-color: var(--brand_standard, rgba(0, 153, 255, 0.35));
}
.sitools-alert-inbox__item.is-unread {
    background: rgba(0, 153, 255, 0.05);
    border-color: rgba(0, 153, 255, 0.22);
}
.sitools-alert-inbox__avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
    background: rgba(0, 0, 0, 0.06);
}
.sitools-alert-inbox__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.sitools-alert-inbox__head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
.sitools-alert-inbox__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #1677ff;
    flex-shrink: 0;
}
.sitools-alert-inbox__group {
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-alert-inbox__rule {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(250, 173, 20, 0.15);
    color: #ad6800;
    white-space: nowrap;
    flex-shrink: 0;
}
.sitools-alert-inbox__time {
    margin-left: auto;
    font-size: 11px;
    color: var(--text_secondary, #8c8c8c);
    white-space: nowrap;
    flex-shrink: 0;
}
.sitools-alert-inbox__preview {
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--text_primary, #262626);
    word-break: break-word;
}
.sitools-alert-inbox__sender {
    font-weight: 600;
    margin-right: 4px;
}
.sitools-alert-inbox__icon-btn {
    border: 0;
    background: transparent;
    color: inherit;
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}
`;

function formatRelativeTime(ts: number): string {
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60)
        return "刚刚";
    if (diff < 3600)
        return `${Math.floor(diff / 60)} 分钟前`;
    if (diff < 86400)
        return `${Math.floor(diff / 3600)} 小时前`;
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * 尝试通过左侧最近会话列表定位并切换到指定群聊（纯只读 Vue/DOM 匹配，安全不崩溃）。
 */
function tryNavigateToGroup(groupId: string, groupName: string): boolean {
    if (!groupId || groupId === "0") {
        return false;
    }
    const items = document.querySelectorAll<HTMLElement>(
        ".recent-contact-item, .list-item[data-peer-uid], [class*=\"recent-contact\"] .list-item",
    );
    let nameFallback: HTMLElement | null = null;
    for (const item of items) {
        const attrUid = item.getAttribute("data-peer-uid") || item.dataset.peerUid || "";
        if (attrUid === groupId) {
            item.click();
            return true;
        }
        try {
            const inst = vue.getInstance(item, { closest: false });
            const props = (inst?.props ?? {}) as Record<string, unknown>;
            const contact = (props.contact ?? props.item ?? props.data ?? props) as Record<string, unknown>;
            const peerUid = String(contact?.peerUid ?? contact?.peerUin ?? "");
            if (peerUid === groupId) {
                item.click();
                return true;
            }
        }
        catch {}
        if (!nameFallback && groupName && (item.textContent || "").includes(groupName)) {
            nameFallback = item;
        }
    }
    if (nameFallback) {
        nameFallback.click();
        return true;
    }
    return false;
}

export class KeywordAlertInboxDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private badgeEl: HTMLElement | null = null;
    private bodyEl: HTMLElement | null = null;
    private groupSelectEl: HTMLSelectElement | null = null;
    private tabAllBtn: HTMLButtonElement | null = null;
    private tabUnreadBtn: HTMLButtonElement | null = null;

    private snapshot: KeywordAlertInboxSnapshot = { items: [], unreadCount: 0 };
    private filterMode: "all" | "unread" = "all";
    private selectedGroupId = "";
    private lastRenderSig = "";
    private disposed = false;

    private computeRenderSig(): string {
        const items = this.snapshot.items;
        const first = items[0];
        const last = items[items.length - 1];
        return `${this.filterMode}|${this.selectedGroupId}|${this.snapshot.unreadCount}|${items.length}|${first?.id ?? ""}:${first?.read ? 1 : 0}|${last?.id ?? ""}:${last?.read ? 1 : 0}`;
    }

    setSnapshot(next: KeywordAlertInboxSnapshot, options?: { notifyIncoming?: boolean }): void {
        if (this.disposed) {
            return;
        }
        this.snapshot = next;
        this.syncDockBadge();
        if (this.dialogEl?.open && !this.dockHandle?.isMinimized()) {
            const nextSig = this.computeRenderSig();
            if (nextSig !== this.lastRenderSig) {
                this.renderBody();
            }
        }
        if (options?.notifyIncoming && next.unreadCount > 0) {
            // 未打开时直接以停靠胶囊形式浮现，不打断当前聊天输入
            if (!this.dialogEl?.open && !this.dockHandle?.isMinimized()) {
                this.openAsCapsule();
            }
        }
    }

    open(): void {
        if (this.disposed) {
            return;
        }
        this.ensureMounted();
        const wasMinimized = Boolean(this.dockHandle?.isMinimized());
        this.dockHandle?.open();
        if (!wasMinimized || this.lastRenderSig === "") {
            this.renderBody();
        }
        this.syncDockBadge();
        void siToolsApi
            .getKeywordAlertInbox()
            .then(snap => {
                if (!this.disposed) {
                    this.setSnapshot(snap);
                }
            })
            .catch(() => {});
    }

    openAsCapsule(): void {
        if (this.disposed) {
            return;
        }
        this.ensureMounted();
        this.dockHandle?.open();
        this.dockHandle?.minimize();
        this.syncDockBadge();
    }

    close(): void {
        this.lastRenderSig = "";
        if (this.bodyEl) {
            for (const img of this.bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            this.bodyEl.replaceChildren();
        }
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.disposed = true;
        this.close();
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.bodyEl = null;
        this.badgeEl = null;
        this.groupSelectEl = null;
        this.tabAllBtn = null;
        this.tabUnreadBtn = null;
        this.styleHandle?.();
        this.styleHandle = null;
        this.snapshot = { items: [], unreadCount: 0 };
    }

    private syncDockBadge(): void {
        const unread = this.snapshot.unreadCount;
        if (this.badgeEl) {
            this.badgeEl.hidden = unread <= 0;
            this.badgeEl.textContent = `${unread} 未读`;
        }
        if (unread > 0) {
            this.dockHandle?.setBadge(`${unread} 条未读`, "warn");
        }
        else {
            this.dockHandle?.setBadge(`${this.snapshot.items.length} 条记录`, "idle");
        }
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(INBOX_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "setting"],
            });
        }
        if (this.dialogEl && this.dialogEl.isConnected) {
            return;
        }
        if (this.dockHandle) {
            this.dockHandle.destroy();
            this.dockHandle = null;
        }
        this.dialogEl?.remove();

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-alert-inbox-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-alert-inbox-shell";

        const topbar = document.createElement("div");
        topbar.className = "sitools-alert-inbox__topbar";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-alert-inbox__title-wrap";
        const icon = document.createElement("span");
        icon.className = "sitools-alert-inbox__icon";
        icon.innerHTML = ICON_BELL;
        const title = document.createElement("span");
        title.className = "sitools-alert-inbox__title";
        title.textContent = "提醒收件箱";
        const badge = document.createElement("span");
        badge.className = "sitools-alert-inbox__badge";
        badge.hidden = true;
        this.badgeEl = badge;
        titleWrap.append(icon, title, badge);

        const topActions = document.createElement("div");
        topActions.className = "sitools-alert-inbox__top-actions";
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-alert-inbox__icon-btn";
        closeBtn.title = "关闭";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());
        topActions.append(closeBtn);
        topbar.append(titleWrap, topActions);

        const toolbar = document.createElement("div");
        toolbar.className = "sitools-alert-inbox__toolbar";

        const tabs = document.createElement("div");
        tabs.className = "sitools-alert-inbox__tabs";
        const tabAll = document.createElement("button");
        tabAll.type = "button";
        tabAll.className = "sitools-alert-inbox__tab is-active";
        tabAll.textContent = "全部";
        tabAll.addEventListener("click", () => {
            this.filterMode = "all";
            this.renderBody();
        });
        const tabUnread = document.createElement("button");
        tabUnread.type = "button";
        tabUnread.className = "sitools-alert-inbox__tab";
        tabUnread.textContent = "未读";
        tabUnread.addEventListener("click", () => {
            this.filterMode = "unread";
            this.renderBody();
        });
        tabs.append(tabAll, tabUnread);
        this.tabAllBtn = tabAll;
        this.tabUnreadBtn = tabUnread;

        const filters = document.createElement("div");
        filters.className = "sitools-alert-inbox__filters";

        const groupSelect = document.createElement("select");
        groupSelect.className = "sitools-alert-inbox__select";
        groupSelect.title = "按群聊筛选";
        groupSelect.addEventListener("change", () => {
            this.selectedGroupId = groupSelect.value;
            this.renderBody();
        });
        this.groupSelectEl = groupSelect;

        const markAllBtn = document.createElement("button");
        markAllBtn.type = "button";
        markAllBtn.className = "sitools-alert-inbox__btn";
        markAllBtn.textContent = "全部已读";
        markAllBtn.addEventListener("click", () => {
            void siToolsApi.markKeywordAlertRead({ all: true })
                .then(snap => this.setSnapshot(snap))
                .catch(() => {});
        });

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "sitools-alert-inbox__btn sitools-alert-inbox__btn--danger";
        clearBtn.textContent = "清空";
        clearBtn.addEventListener("click", () => {
            void siToolsApi.clearKeywordAlertInbox()
                .then(snap => this.setSnapshot(snap))
                .catch(() => {});
        });

        filters.append(groupSelect, markAllBtn, clearBtn);
        toolbar.append(tabs, filters);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-alert-inbox__body";
        this.bodyEl = bodyEl;

        shell.append(topbar, toolbar, bodyEl);
        dialog.append(shell);
        dialog.addEventListener("close", () => {
            this.lastRenderSig = "";
            for (const img of bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            bodyEl.replaceChildren();
            this.dockHandle?.notifyClosed();
        });

        document.body.append(dialog);
        this.dialogEl = dialog;
        this.dockHandle = createDockableWindow({
            id: "keyword-alert-inbox",
            title: "提醒收件箱",
            iconSvg: ICON_BELL,
            element: dialog,
            sideWidth: "440px",
            cornerWidth: "420px",
            onClose: () => this.close(),
            onMinimizedChange: minimized => {
                if (minimized && this.bodyEl) {
                    this.lastRenderSig = "";
                    for (const img of this.bodyEl.querySelectorAll("img")) {
                        img.removeAttribute("src");
                    }
                    this.bodyEl.replaceChildren();
                }
                else if (!minimized && this.dialogEl?.open) {
                    this.renderBody();
                }
            },
        });
        this.dockHandle.mountControls({
            container: topActions,
            closeButton: closeBtn,
            dragHandle: topbar,
        });
    }

    private renderGroupSelect(): void {
        const select = this.groupSelectEl;
        if (!select) {
            return;
        }
        const groups = new Map<string, string>();
        for (const item of this.snapshot.items) {
            if (item.groupId && !groups.has(item.groupId)) {
                groups.set(item.groupId, item.groupName || item.groupId);
            }
        }
        if (this.selectedGroupId && !groups.has(this.selectedGroupId)) {
            this.selectedGroupId = "";
        }
        select.replaceChildren();
        const allOpt = document.createElement("option");
        allOpt.value = "";
        allOpt.textContent = "全部群聊";
        select.append(allOpt);
        for (const [gid, name] of groups) {
            const opt = document.createElement("option");
            opt.value = gid;
            opt.textContent = name;
            select.append(opt);
        }
        select.value = this.selectedGroupId;
    }

    private renderBody(): void {
        if (!this.bodyEl) {
            return;
        }
        this.renderGroupSelect();
        this.lastRenderSig = this.computeRenderSig();
        this.syncDockBadge();

        this.tabAllBtn?.classList.toggle("is-active", this.filterMode === "all");
        this.tabUnreadBtn?.classList.toggle("is-active", this.filterMode === "unread");
        if (this.tabUnreadBtn) {
            this.tabUnreadBtn.textContent = this.snapshot.unreadCount > 0
                ? `未读 (${this.snapshot.unreadCount})`
                : "未读";
        }

        for (const img of this.bodyEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }

        const filtered = this.snapshot.items.filter(item => {
            if (this.filterMode === "unread" && item.read) {
                return false;
            }
            if (this.selectedGroupId && item.groupId !== this.selectedGroupId) {
                return false;
            }
            return true;
        });

        if (filtered.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-alert-inbox__empty";
            empty.textContent = this.filterMode === "unread"
                ? "当前没有未读提醒"
                : "暂无免打扰群提醒记录";
            this.bodyEl.replaceChildren(empty);
            return;
        }

        const frag = document.createDocumentFragment();
        for (const item of filtered) {
            frag.append(this.createItemRow(item));
        }
        this.bodyEl.replaceChildren(frag);
    }

    private createItemRow(item: KeywordAlertInboxItem): HTMLElement {
        const row = document.createElement("div");
        row.className = item.read
            ? "sitools-alert-inbox__item"
            : "sitools-alert-inbox__item is-unread";

        const avatar = document.createElement("img");
        avatar.className = "sitools-alert-inbox__avatar";
        avatar.loading = "lazy";
        avatar.decoding = "async";
        avatar.referrerPolicy = "no-referrer";
        avatar.alt = "";
        if (item.senderUin && /^\d+$/.test(item.senderUin)) {
            avatar.src = `https://q1.qlogo.cn/g?b=qq&nk=${item.senderUin}&s=100`;
        }

        const content = document.createElement("div");
        content.className = "sitools-alert-inbox__content";

        const head = document.createElement("div");
        head.className = "sitools-alert-inbox__head";
        if (!item.read) {
            const dot = document.createElement("span");
            dot.className = "sitools-alert-inbox__dot";
            head.append(dot);
        }
        const groupEl = document.createElement("span");
        groupEl.className = "sitools-alert-inbox__group";
        groupEl.textContent = item.groupName || item.groupId;
        groupEl.title = `${item.groupName} (${item.groupId})`;

        const ruleEl = document.createElement("span");
        ruleEl.className = "sitools-alert-inbox__rule";
        ruleEl.textContent = item.matchedRule;

        const timeEl = document.createElement("span");
        timeEl.className = "sitools-alert-inbox__time";
        timeEl.textContent = formatRelativeTime(item.timestamp);

        head.append(groupEl, ruleEl, timeEl);

        const preview = document.createElement("div");
        preview.className = "sitools-alert-inbox__preview";
        const sender = document.createElement("span");
        sender.className = "sitools-alert-inbox__sender";
        sender.textContent = `${item.senderName || item.senderUin}:`;
        preview.append(sender, document.createTextNode(item.preview));

        content.append(head, preview);
        row.append(avatar, content);

        row.addEventListener("click", () => {
            if (!item.read) {
                void siToolsApi.markKeywordAlertRead({ id: item.id })
                    .then(snap => this.setSnapshot(snap))
                    .catch(() => {});
            }
            const jumped = tryNavigateToGroup(item.groupId, item.groupName);
            if (!jumped && item.groupId && item.groupId !== "0") {
                ui.toast(`未在当前可见会话列表找到「${item.groupName}」，群号 ${item.groupId}`, "info");
            }
        });

        return row;
    }
}
