import type { CloverStyleHandle } from "clover:renderer";
import type {
    GetGroupInactiveMembersResult,
    GroupInactiveMemberItem,
} from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-group-inactive-styles";
const WHITELIST_STORAGE_KEY = "sitools:group-inactive-whitelist:v1";

const ICON_INACTIVE = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 4.8V8l2.2 1.4"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;
const ICON_SEARCH = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M10.7 10.7L13.8 13.8"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 1 1-1.4-3.5M13 2.8v2.7h-2.7"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 6.2L4.8 8.8L9.8 3.4"/></svg>`;

const INACTIVE_CSS = `
dialog.sitools-inactive-dialog {
    padding: 0;
    border: 0;
    border-radius: 18px;
    background: transparent;
    color: var(--text_primary, #1f2329);
    width: min(588px, 94vw);
    max-height: min(690px, 86vh);
    overflow: visible;
    box-shadow: 0 18px 46px rgba(0, 0, 0, 0.16);
}
.sitools-inactive-shell {
    display: flex;
    flex-direction: column;
    max-height: min(690px, 86vh);
    border-radius: 18px;
    overflow: hidden;
    background: var(--bg_bottom_light, #f7f8fa);
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.08));
}
body[q-theme="dark"] .sitools-inactive-shell,
body.q-theme-tokens-dark .sitools-inactive-shell {
    background: var(--bg_bottom_light, #1e1f22);
    border-color: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.92);
}
.sitools-inactive__topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 14px 10px 16px;
    border-bottom: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.06));
    background: var(--bg_top_light, #ffffff);
}
body[q-theme="dark"] .sitools-inactive__topbar,
body.q-theme-tokens-dark .sitools-inactive__topbar {
    background: var(--bg_top_light, #26272b);
    border-bottom-color: rgba(255, 255, 255, 0.07);
}
.sitools-inactive__title-wrap {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
}
.sitools-inactive__title {
    font-size: 14.5px;
    font-weight: 600;
    flex-shrink: 0;
}
.sitools-inactive__sub {
    font-size: 12px;
    color: var(--text_secondary, #8c8c8c);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-inactive__top-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}
.sitools-inactive__controls {
    padding: 10px 14px 11px;
    background: var(--bg_top_light, #ffffff);
    border-bottom: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.06));
    display: flex;
    flex-direction: column;
    gap: 9px;
}
body[q-theme="dark"] .sitools-inactive__controls,
body.q-theme-tokens-dark .sitools-inactive__controls {
    background: var(--bg_top_light, #26272b);
    border-bottom-color: rgba(255, 255, 255, 0.07);
}
.sitools-inactive__row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}
.sitools-inactive__presets {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.045);
}
body[q-theme="dark"] .sitools-inactive__presets,
body.q-theme-tokens-dark .sitools-inactive__presets {
    background: rgba(255, 255, 255, 0.06);
}
.sitools-inactive__pill {
    border: 0;
    background: transparent;
    color: var(--text_secondary, #595959);
    border-radius: 999px;
    padding: 4px 11px;
    font-size: 12px;
    font-weight: 500;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}
.sitools-inactive__pill:hover:not(.is-active) {
    color: var(--text_primary, #1f2329);
    background: rgba(0, 0, 0, 0.04);
}
body[q-theme="dark"] .sitools-inactive__pill,
body.q-theme-tokens-dark .sitools-inactive__pill {
    color: rgba(255, 255, 255, 0.68);
}
body[q-theme="dark"] .sitools-inactive__pill:hover:not(.is-active),
body.q-theme-tokens-dark .sitools-inactive__pill:hover:not(.is-active) {
    color: rgba(255, 255, 255, 0.92);
    background: rgba(255, 255, 255, 0.07);
}
.sitools-inactive__pill.is-active {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    box-shadow: 0 2px 6px color-mix(in srgb, var(--brand_standard, #0099ff) 32%, transparent);
}
.sitools-inactive__num-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 10px;
    border-radius: 999px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: rgba(0, 0, 0, 0.035);
    color: var(--text_secondary, #666);
    font-size: 12px;
    box-sizing: border-box;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}
.sitools-inactive__num-chip:focus-within,
.sitools-inactive__num-chip.is-active {
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 60%, transparent);
    background: var(--bg_top_light, #ffffff);
}
body[q-theme="dark"] .sitools-inactive__num-chip,
body.q-theme-tokens-dark .sitools-inactive__num-chip {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.72);
}
.sitools-inactive__num-chip--right {
    margin-left: auto;
}
.sitools-inactive__num-input {
    width: 38px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--text_primary, #1f2329);
    font-size: 12px;
    font-weight: 600;
    font-family: inherit;
    text-align: center;
    font-variant-numeric: tabular-nums;
}
body[q-theme="dark"] .sitools-inactive__num-input,
body.q-theme-tokens-dark .sitools-inactive__num-input {
    color: rgba(255, 255, 255, 0.94);
}
.sitools-inactive__num-input::-webkit-inner-spin-button,
.sitools-inactive__num-input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
.sitools-inactive__search-wrap {
    flex: 1 1 100%;
    display: flex;
    align-items: center;
    gap: 7px;
    height: 32px;
    padding: 0 11px;
    border-radius: 16px;
    background: rgba(0, 0, 0, 0.045);
    border: 1px solid rgba(0, 0, 0, 0.08);
    color: var(--text_secondary, #8c8c8c);
    box-sizing: border-box;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}
.sitools-inactive__search-wrap:focus-within {
    background: var(--bg_top_light, #ffffff);
    border-color: var(--brand_standard, #0099ff);
    color: var(--brand_standard, #0099ff);
}
body[q-theme="dark"] .sitools-inactive__search-wrap,
body.q-theme-tokens-dark .sitools-inactive__search-wrap {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.09);
}
.sitools-inactive__search-input {
    flex: 1 1 auto;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--text_primary, #1f2329);
    font-size: 12.5px;
    font-family: inherit;
}
body[q-theme="dark"] .sitools-inactive__search-input,
body.q-theme-tokens-dark .sitools-inactive__search-input {
    color: rgba(255, 255, 255, 0.92);
}
.sitools-inactive__search-clear {
    border: 0;
    background: transparent;
    color: var(--text_secondary, #8c8c8c);
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    padding: 0 2px;
}
.sitools-inactive__search-clear[hidden] { display: none; }
.sitools-inactive__toggle-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px 0 7px;
    border-radius: 999px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: rgba(0, 0, 0, 0.035);
    color: var(--text_secondary, #595959);
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.sitools-inactive__toggle-chip:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    color: var(--text_primary, #1f2329);
}
.sitools-inactive__toggle-chip.is-on {
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 45%, transparent);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, transparent);
    color: var(--brand_standard, #0099ff);
    font-weight: 500;
}
body[q-theme="dark"] .sitools-inactive__toggle-chip,
body.q-theme-tokens-dark .sitools-inactive__toggle-chip {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.72);
}
body[q-theme="dark"] .sitools-inactive__toggle-chip.is-on,
body.q-theme-tokens-dark .sitools-inactive__toggle-chip.is-on {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 20%, transparent);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 55%, transparent);
    color: #8cc8ff;
}
.sitools-inactive__check-box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    border-radius: 4px;
    border: 1.5px solid rgba(0, 0, 0, 0.26);
    background: var(--bg_top_light, #ffffff);
    color: transparent;
    box-sizing: border-box;
    flex-shrink: 0;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
body[q-theme="dark"] .sitools-inactive__check-box,
body.q-theme-tokens-dark .sitools-inactive__check-box {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.28);
}
.sitools-inactive__toggle-chip.is-on .sitools-inactive__check-box {
    border-color: var(--brand_standard, #0099ff);
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}
.sitools-inactive__summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 14px;
    font-size: 12px;
    color: var(--text_secondary, #666);
    background: transparent;
    flex-wrap: wrap;
}
.sitools-inactive__stats {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-variant-numeric: tabular-nums;
}
.sitools-inactive__stats strong {
    color: var(--brand_standard, #0099ff);
    font-weight: 600;
}
.sitools-inactive__body {
    flex: 1;
    overflow-y: auto;
    padding: 2px 14px 12px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-height: 240px;
}
.sitools-inactive__item {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 9px 12px;
    border-radius: 12px;
    border: 1px solid rgba(0, 0, 0, 0.07);
    background: var(--bg_top_light, #ffffff);
    transition: border-color 0.14s ease, box-shadow 0.14s ease;
}
.sitools-inactive__item:hover {
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 32%, transparent);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
}
body[q-theme="dark"] .sitools-inactive__item,
body.q-theme-tokens-dark .sitools-inactive__item {
    background: var(--bg_top_light, #26272b);
    border-color: rgba(255, 255, 255, 0.07);
}
.sitools-inactive__avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.06));
}
.sitools-inactive__info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.sitools-inactive__name-line {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    min-width: 0;
}
.sitools-inactive__name {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-inactive__tag {
    font-size: 10.5px;
    line-height: 16px;
    padding: 0 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    color: var(--brand_standard, #0099ff);
    font-weight: 500;
    flex-shrink: 0;
}
.sitools-inactive__tag--warn {
    background: rgba(250, 173, 20, 0.16);
    color: #ad6800;
}
.sitools-inactive__tag--ok {
    background: rgba(22, 163, 74, 0.14);
    color: #15803d;
}
body[q-theme="dark"] .sitools-inactive__tag--warn,
body.q-theme-tokens-dark .sitools-inactive__tag--warn {
    background: rgba(250, 173, 20, 0.22);
    color: #ffd666;
}
body[q-theme="dark"] .sitools-inactive__tag--ok,
body.q-theme-tokens-dark .sitools-inactive__tag--ok {
    background: rgba(22, 163, 74, 0.22);
    color: #86efac;
}
.sitools-inactive__meta {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--text_secondary, #7a808a);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-inactive__uin-copy {
    border: 0;
    padding: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
}
.sitools-inactive__uin-copy:hover {
    color: var(--brand_standard, #0099ff);
    text-decoration: underline;
}
.sitools-inactive__actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}
.sitools-inactive__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px;
    border: 1px solid rgba(0, 0, 0, 0.12);
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1f2329);
    border-radius: 999px;
    font-size: 11.5px;
    font-family: inherit;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.sitools-inactive__btn:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    border-color: var(--border_primary, rgba(0, 0, 0, 0.2));
}
.sitools-inactive__btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
body[q-theme="dark"] .sitools-inactive__btn,
body.q-theme-tokens-dark .sitools-inactive__btn {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.88);
}
.sitools-inactive__btn--danger {
    color: #cf1322;
    border-color: rgba(245, 34, 45, 0.32);
}
.sitools-inactive__btn--danger:hover:not(:disabled) {
    background: rgba(245, 34, 45, 0.08);
    border-color: rgba(245, 34, 45, 0.5);
}
.sitools-inactive__btn--danger.is-armed {
    background: #cf1322;
    color: #ffffff;
    border-color: #cf1322;
}
.sitools-inactive__empty {
    margin: auto;
    padding: 36px 16px;
    text-align: center;
    color: var(--text_secondary, #8c8c8c);
    font-size: 13px;
}
.sitools-inactive__icon-btn {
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

function loadWhitelists(): Record<string, string[]> {
    try {
        const raw = localStorage.getItem(WHITELIST_STORAGE_KEY);
        if (!raw)
            return {};
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed as Record<string, string[]>;
        }
    }
    catch {}
    return {};
}

function saveWhitelists(map: Record<string, string[]>): void {
    try {
        const entries = Object.entries(map).filter(([, list]) => list.length > 0).slice(-60);
        localStorage.setItem(WHITELIST_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    }
    catch {}
}

function formatDateYmd(sec: number): string {
    if (!sec || sec <= 0)
        return "未知";
    const d = new Date(sec * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysSince(sec: number, nowSec: number): number {
    if (!sec || sec <= 0)
        return 99999;
    return Math.max(0, Math.floor((nowSec - sec) / 86_400));
}

export class GroupInactiveDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private subEl: HTMLElement | null = null;
    private summaryEl: HTMLElement | null = null;
    private bodyEl: HTMLElement | null = null;
    private controlsEl: HTMLElement | null = null;

    private groupId = "";
    private data: GetGroupInactiveMembersResult | null = null;
    private loading = false;
    private loadSeq = 0;
    private disposed = false;
    private searchDebounceTimer = 0;

    // Filter state
    private mode: "days" | "never" = "days";
    private inactiveDays = 30;
    private minJoinDays = 7;
    private maxLevel = 0;
    private excludeAdmins = true;
    private showWhitelisted = false;
    private searchText = "";
    private armedKickUin = "";
    private kickingUins = new Set<string>();
    private whitelists = loadWhitelists();

    open(groupId: string): void {
        if (!groupId) {
            ui.toast("请先打开一个群聊窗口", "info");
            return;
        }
        this.groupId = groupId;
        this.armedKickUin = "";
        this.ensureMounted();
        this.renderControls();
        this.dockHandle?.open();
        void this.loadMembers(true);
    }

    private resetClosedState(): void {
        this.loadSeq += 1;
        if (this.searchDebounceTimer) {
            window.clearTimeout(this.searchDebounceTimer);
            this.searchDebounceTimer = 0;
        }
        this.armedKickUin = "";
        this.kickingUins.clear();
        this.data = null;
        this.summaryEl?.replaceChildren();
        if (this.bodyEl) {
            for (const img of this.bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            this.bodyEl.replaceChildren();
        }
    }

    close(): void {
        this.resetClosedState();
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
        this.subEl = null;
        this.summaryEl = null;
        this.bodyEl = null;
        this.controlsEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private getGroupWhitelist(): Set<string> {
        return new Set(this.whitelists[this.groupId] ?? []);
    }

    private toggleWhitelist(uin: string): void {
        const set = this.getGroupWhitelist();
        if (set.has(uin)) {
            set.delete(uin);
        }
        else {
            set.add(uin);
        }
        this.whitelists[this.groupId] = [...set];
        saveWhitelists(this.whitelists);
        this.renderControls();
        this.renderList();
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(INACTIVE_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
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
        dialog.className = "sitools-inactive-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-inactive-shell";

        const topbar = document.createElement("div");
        topbar.className = "sitools-inactive__topbar";
        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-inactive__title-wrap";
        const title = document.createElement("span");
        title.className = "sitools-inactive__title";
        title.textContent = "潜水成员排查";
        const sub = document.createElement("span");
        sub.className = "sitools-inactive__sub";
        this.subEl = sub;
        titleWrap.append(title, sub);

        const topActions = document.createElement("div");
        topActions.className = "sitools-inactive__top-actions";
        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-inactive__btn";
        refreshBtn.innerHTML = `${ICON_REFRESH}<span>刷新</span>`;
        refreshBtn.addEventListener("click", () => {
            void this.loadMembers(true);
        });
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-inactive__icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());
        topActions.append(refreshBtn, closeBtn);
        topbar.append(titleWrap, topActions);

        const controls = document.createElement("div");
        controls.className = "sitools-inactive__controls";
        this.controlsEl = controls;

        const summary = document.createElement("div");
        summary.className = "sitools-inactive__summary";
        this.summaryEl = summary;

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-inactive__body";
        this.bodyEl = bodyEl;

        shell.append(topbar, controls, summary, bodyEl);
        dialog.append(shell);
        dialog.addEventListener("close", () => {
            this.resetClosedState();
            this.dockHandle?.notifyClosed();
        });

        document.body.append(dialog);
        this.dialogEl = dialog;
        this.dockHandle = createDockableWindow({
            id: "group-inactive-audit",
            title: "潜水排查",
            iconSvg: ICON_INACTIVE,
            element: dialog,
            sideWidth: "560px",
            cornerWidth: "500px",
            onClose: () => this.close(),
            onMinimizedChange: minimized => {
                if (minimized && this.bodyEl) {
                    for (const img of this.bodyEl.querySelectorAll("img")) {
                        img.removeAttribute("src");
                    }
                    this.bodyEl.replaceChildren();
                }
                else if (!minimized && !this.disposed && this.dialogEl?.open) {
                    this.renderList();
                }
            },
        });
        this.dockHandle.mountControls({
            container: topActions,
            closeButton: closeBtn,
            dragHandle: topbar,
        });

        this.renderControls();
    }

    private renderControls(): void {
        if (!this.controlsEl)
            return;
        this.controlsEl.replaceChildren();

        const wlCount = this.getGroupWhitelist().size;

        // Row 1: 分段式时间预设 + 右侧「自定义 N 天」
        const presetRow = document.createElement("div");
        presetRow.className = "sitools-inactive__row";

        const presetGroup = document.createElement("div");
        presetGroup.className = "sitools-inactive__presets";
        const presets: Array<{ label: string; mode: "days" | "never"; days: number }> = [
            { label: "7 天", mode: "days", days: 7 },
            { label: "30 天", mode: "days", days: 30 },
            { label: "90 天", mode: "days", days: 90 },
            { label: "180 天", mode: "days", days: 180 },
            { label: "从未发言", mode: "never", days: 0 },
        ];
        let matchedPreset = false;
        for (const p of presets) {
            const btn = document.createElement("button");
            btn.type = "button";
            const active = this.mode === p.mode && (p.mode === "never" || this.inactiveDays === p.days);
            if (active)
                matchedPreset = true;
            btn.className = active ? "sitools-inactive__pill is-active" : "sitools-inactive__pill";
            btn.textContent = p.label;
            btn.addEventListener("click", () => {
                this.mode = p.mode;
                if (p.mode === "days")
                    this.inactiveDays = p.days;
                this.renderControls();
                this.renderList();
            });
            presetGroup.append(btn);
        }

        const customChip = document.createElement("label");
        customChip.className = this.mode === "days" && !matchedPreset
            ? "sitools-inactive__num-chip sitools-inactive__num-chip--right is-active"
            : "sitools-inactive__num-chip sitools-inactive__num-chip--right";
        customChip.title = "自定义未发言天数阈值";
        const customInput = document.createElement("input");
        customInput.type = "number";
        customInput.min = "1";
        customInput.max = "3650";
        customInput.className = "sitools-inactive__num-input";
        customInput.value = String(this.inactiveDays);
        customInput.addEventListener("change", () => {
            const val = Math.max(1, Math.min(3650, Math.trunc(Number(customInput.value) || 30)));
            this.mode = "days";
            this.inactiveDays = val;
            this.renderControls();
            this.renderList();
        });
        customChip.append(document.createTextNode("自定义"), customInput, document.createTextNode("天"));
        presetRow.append(presetGroup, customChip);

        // Row 2: 独立全宽圆角搜索栏（带一键清空，不截断占位符）
        const searchRow = document.createElement("div");
        searchRow.className = "sitools-inactive__row";

        const searchWrap = document.createElement("div");
        searchWrap.className = "sitools-inactive__search-wrap";
        const searchIcon = document.createElement("span");
        searchIcon.style.cssText = "display:inline-flex;align-items:center;flex-shrink:0";
        searchIcon.innerHTML = ICON_SEARCH;

        const searchInput = document.createElement("input");
        searchInput.type = "text";
        searchInput.className = "sitools-inactive__search-input";
        searchInput.placeholder = "搜索昵称、群名片或 QQ 号…";
        searchInput.value = this.searchText;

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "sitools-inactive__search-clear";
        clearBtn.textContent = "×";
        clearBtn.title = "清空搜索";
        clearBtn.hidden = !this.searchText;
        clearBtn.addEventListener("click", () => {
            if (this.searchDebounceTimer) {
                window.clearTimeout(this.searchDebounceTimer);
                this.searchDebounceTimer = 0;
            }
            this.searchText = "";
            searchInput.value = "";
            clearBtn.hidden = true;
            searchInput.focus();
            this.renderList();
        });

        searchInput.addEventListener("input", () => {
            this.searchText = searchInput.value.trim().toLowerCase();
            clearBtn.hidden = !searchInput.value;
            if (this.searchDebounceTimer) {
                window.clearTimeout(this.searchDebounceTimer);
            }
            this.searchDebounceTimer = window.setTimeout(() => {
                this.searchDebounceTimer = 0;
                if (!this.disposed && this.dialogEl?.open && !this.dockHandle?.isMinimized()) {
                    this.renderList();
                }
            }, 150);
        });
        searchWrap.append(searchIcon, searchInput, clearBtn);
        searchRow.append(searchWrap);

        // Row 3: 保护期 / 等级上限 + 自绘开关芯片（不再使用被 QQ 全局重置隐身的原生 checkbox）
        const filterRow = document.createElement("div");
        filterRow.className = "sitools-inactive__row";

        const joinChip = document.createElement("label");
        joinChip.className = this.minJoinDays > 0
            ? "sitools-inactive__num-chip is-active"
            : "sitools-inactive__num-chip";
        joinChip.title = "新人保护期：仅筛选入群不少于该天数的成员（0 表示不限）";
        const joinInput = document.createElement("input");
        joinInput.type = "number";
        joinInput.min = "0";
        joinInput.max = "3650";
        joinInput.placeholder = "0";
        joinInput.className = "sitools-inactive__num-input";
        joinInput.value = this.minJoinDays > 0 ? String(this.minJoinDays) : "";
        joinInput.addEventListener("change", () => {
            this.minJoinDays = Math.max(0, Math.min(3650, Math.trunc(Number(joinInput.value) || 0)));
            joinChip.classList.toggle("is-active", this.minJoinDays > 0);
            joinInput.value = this.minJoinDays > 0 ? String(this.minJoinDays) : "";
            this.renderList();
        });
        joinChip.append(document.createTextNode("入群≥"), joinInput, document.createTextNode("天"));

        const lvlChip = document.createElement("label");
        lvlChip.className = this.maxLevel > 0
            ? "sitools-inactive__num-chip is-active"
            : "sitools-inactive__num-chip";
        lvlChip.title = "仅筛选群等级不高于该值的成员（留空或 0 表示不限）";
        const lvlInput = document.createElement("input");
        lvlInput.type = "number";
        lvlInput.min = "0";
        lvlInput.max = "100";
        lvlInput.placeholder = "不限";
        lvlInput.className = "sitools-inactive__num-input";
        lvlInput.value = this.maxLevel > 0 ? String(this.maxLevel) : "";
        lvlInput.addEventListener("change", () => {
            this.maxLevel = Math.max(0, Math.min(100, Math.trunc(Number(lvlInput.value) || 0)));
            lvlChip.classList.toggle("is-active", this.maxLevel > 0);
            lvlInput.value = this.maxLevel > 0 ? String(this.maxLevel) : "";
            this.renderList();
        });
        lvlChip.append(document.createTextNode("等级≤"), lvlInput);

        const buildToggleChip = (
            label: string,
            checked: boolean,
            onToggle: () => void,
        ): HTMLButtonElement => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.setAttribute("aria-pressed", String(checked));
            btn.className = checked
                ? "sitools-inactive__toggle-chip is-on"
                : "sitools-inactive__toggle-chip";
            const box = document.createElement("span");
            box.className = "sitools-inactive__check-box";
            box.innerHTML = ICON_CHECK;
            const txt = document.createElement("span");
            txt.textContent = label;
            btn.append(box, txt);
            btn.addEventListener("click", onToggle);
            return btn;
        };

        const adminChip = buildToggleChip("排除群主/管理", this.excludeAdmins, () => {
            this.excludeAdmins = !this.excludeAdmins;
            this.renderControls();
            this.renderList();
        });

        const wlChip = buildToggleChip(
            wlCount > 0 ? `显示白名单 (${wlCount})` : "显示白名单",
            this.showWhitelisted,
            () => {
                this.showWhitelisted = !this.showWhitelisted;
                this.renderControls();
                this.renderList();
            },
        );

        filterRow.append(joinChip, lvlChip, adminChip, wlChip);
        this.controlsEl.append(presetRow, searchRow, filterRow);
    }

    private async loadMembers(forceRefresh: boolean): Promise<void> {
        const token = ++this.loadSeq;
        this.loading = true;
        this.renderList();
        try {
            const res = await siToolsApi.getGroupInactiveMembers({
                groupId: this.groupId,
                forceRefresh,
            });
            if (token !== this.loadSeq)
                return;
            this.data = res;
        }
        catch (err) {
            if (token !== this.loadSeq)
                return;
            this.data = {
                ok: false,
                groupId: this.groupId,
                groupName: this.groupId,
                selfUin: "",
                selfRole: "member",
                totalCount: 0,
                members: [],
                error: err instanceof Error ? err.message : String(err),
            };
        }
        finally {
            if (token === this.loadSeq) {
                this.loading = false;
                this.renderList();
            }
        }
    }

    private getFilteredMembers(): GroupInactiveMemberItem[] {
        if (!this.data?.ok)
            return [];
        const nowSec = Math.floor(Date.now() / 1000);
        const wl = this.getGroupWhitelist();

        const list = this.data.members.filter(m => {
            if (m.uin === this.data!.selfUin)
                return false;
            if (this.excludeAdmins && (m.role === "owner" || m.role === "admin"))
                return false;
            if (!this.showWhitelisted && wl.has(m.uin))
                return false;
            if (this.minJoinDays > 0 && m.joinTime > 0 && daysSince(m.joinTime, nowSec) < this.minJoinDays)
                return false;
            if (this.maxLevel > 0 && m.level > this.maxLevel)
                return false;

            if (this.mode === "never") {
                if (!m.neverSpoke)
                    return false;
            }
            else {
                const silentDays = m.neverSpoke
                    ? (m.joinTime > 0 ? daysSince(m.joinTime, nowSec) : 99999)
                    : daysSince(m.lastSpeakTime, nowSec);
                if (silentDays < this.inactiveDays)
                    return false;
            }

            if (this.searchText) {
                const hay = `${m.card} ${m.nickname} ${m.uin}`.toLowerCase();
                if (!hay.includes(this.searchText))
                    return false;
            }
            return true;
        });

        // 按最久未发言排序（从未发言靠前，其次按 lastSpeakTime 升序）
        list.sort((a, b) => {
            if (a.neverSpoke !== b.neverSpoke)
                return a.neverSpoke ? -1 : 1;
            const ta = a.neverSpoke ? a.joinTime : a.lastSpeakTime;
            const tb = b.neverSpoke ? b.joinTime : b.lastSpeakTime;
            return ta - tb;
        });
        return list;
    }

    private canKickMember(m: GroupInactiveMemberItem): boolean {
        if (!this.data?.ok)
            return false;
        if (m.uin === this.data.selfUin)
            return false;
        if (this.data.selfRole === "owner")
            return m.role !== "owner";
        if (this.data.selfRole === "admin")
            return m.role !== "owner" && m.role !== "admin";
        return false;
    }

    private renderList(): void {
        if (!this.bodyEl || !this.summaryEl)
            return;
        for (const img of this.bodyEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }

        if (this.subEl) {
            this.subEl.textContent = this.data?.groupName
                ? `${this.data.groupName} (${this.groupId})`
                : `群 ${this.groupId}`;
        }

        if (this.loading) {
            this.summaryEl.replaceChildren();
            const loading = document.createElement("div");
            loading.className = "sitools-inactive__empty";
            loading.textContent = "正在拉取群成员活跃数据…";
            this.bodyEl.replaceChildren(loading);
            return;
        }

        if (!this.data?.ok) {
            this.summaryEl.replaceChildren();
            const err = document.createElement("div");
            err.className = "sitools-inactive__empty";
            err.textContent = this.data?.error || "获取群成员失败";
            this.bodyEl.replaceChildren(err);
            return;
        }

        const filtered = this.getFilteredMembers();
        const wl = this.getGroupWhitelist();
        const nowSec = Math.floor(Date.now() / 1000);

        this.summaryEl.replaceChildren();
        const statsSpan = document.createElement("span");
        statsSpan.className = "sitools-inactive__stats";
        statsSpan.innerHTML = `总成员 ${this.data.totalCount} · 命中潜水 <strong>${filtered.length}</strong> 人 · 白名单 ${wl.size} 人`;

        const exportWrap = document.createElement("div");
        exportWrap.className = "sitools-inactive__actions";

        const copyTxtBtn = document.createElement("button");
        copyTxtBtn.type = "button";
        copyTxtBtn.className = "sitools-inactive__btn";
        copyTxtBtn.textContent = "复制名单";
        copyTxtBtn.disabled = filtered.length === 0;
        copyTxtBtn.addEventListener("click", () => {
            const current = this.getFilteredMembers();
            if (current.length === 0) {
                return;
            }
            const lines = current.map(m => {
                const name = m.card || m.nickname;
                const speak = m.neverSpoke ? "从未发言" : `最后发言 ${formatDateYmd(m.lastSpeakTime)}`;
                return `${name} (${m.uin}) · Lv.${m.level} · 入群 ${formatDateYmd(m.joinTime)} · ${speak}`;
            });
            void navigator.clipboard.writeText(lines.join("\n")).then(
                () => ui.toast(`已复制 ${current.length} 条潜水成员名单`, "success"),
                () => ui.toast("复制失败", "error"),
            );
        });

        const copyCsvBtn = document.createElement("button");
        copyCsvBtn.type = "button";
        copyCsvBtn.className = "sitools-inactive__btn";
        copyCsvBtn.textContent = "复制 CSV";
        copyCsvBtn.disabled = filtered.length === 0;
        copyCsvBtn.addEventListener("click", () => {
            const current = this.getFilteredMembers();
            if (current.length === 0) {
                return;
            }
            const tsNowSec = Math.floor(Date.now() / 1000);
            const esc = (s: string): string => `"${s.replace(/"/g, "\"\"")}"`;
            const rows = [
                "QQ号,群名片,昵称,等级,入群日期,最后发言日期,状态",
                ...current.map(m => [
                    m.uin,
                    esc(m.card),
                    esc(m.nickname),
                    String(m.level),
                    formatDateYmd(m.joinTime),
                    m.neverSpoke ? "" : formatDateYmd(m.lastSpeakTime),
                    m.neverSpoke ? "从未发言" : `${daysSince(m.lastSpeakTime, tsNowSec)}天未发言`,
                ].join(",")),
            ];
            void navigator.clipboard.writeText(rows.join("\n")).then(
                () => ui.toast(`已复制 CSV（${current.length} 行）`, "success"),
                () => ui.toast("复制失败", "error"),
            );
        });

        exportWrap.append(copyTxtBtn, copyCsvBtn);
        this.summaryEl.append(statsSpan, exportWrap);

        if (filtered.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-inactive__empty";
            empty.textContent = "当前筛选条件下没有命中潜水成员";
            this.bodyEl.replaceChildren(empty);
            return;
        }

        const frag = document.createDocumentFragment();
        const visibleSlice = filtered.slice(0, 200);
        for (const m of visibleSlice) {
            const row = document.createElement("div");
            row.className = "sitools-inactive__item";

            const avatar = document.createElement("img");
            avatar.className = "sitools-inactive__avatar";
            avatar.loading = "lazy";
            avatar.decoding = "async";
            avatar.referrerPolicy = "no-referrer";
            avatar.alt = "";
            avatar.src = m.avatarUrl;

            const info = document.createElement("div");
            info.className = "sitools-inactive__info";

            const nameLine = document.createElement("div");
            nameLine.className = "sitools-inactive__name-line";
            const nameEl = document.createElement("span");
            nameEl.className = "sitools-inactive__name";
            nameEl.textContent = m.card ? `${m.card} (${m.nickname})` : m.nickname;
            nameEl.title = `${m.card || m.nickname} · ${m.uin}`;
            nameLine.append(nameEl);

            if (m.role === "owner" || m.role === "admin") {
                const roleTag = document.createElement("span");
                roleTag.className = "sitools-inactive__tag";
                roleTag.textContent = m.role === "owner" ? "群主" : "管理";
                nameLine.append(roleTag);
            }
            if (m.level > 0) {
                const lvlTag = document.createElement("span");
                lvlTag.className = "sitools-inactive__tag";
                lvlTag.textContent = `Lv.${m.level}`;
                nameLine.append(lvlTag);
            }
            if (m.neverSpoke) {
                const neverTag = document.createElement("span");
                neverTag.className = "sitools-inactive__tag sitools-inactive__tag--warn";
                neverTag.textContent = "从未发言";
                nameLine.append(neverTag);
            }
            const isWl = wl.has(m.uin);
            if (isWl) {
                const wlTag = document.createElement("span");
                wlTag.className = "sitools-inactive__tag sitools-inactive__tag--ok";
                wlTag.textContent = "白名单";
                nameLine.append(wlTag);
            }

            const metaEl = document.createElement("div");
            metaEl.className = "sitools-inactive__meta";
            const uinBtn = document.createElement("button");
            uinBtn.type = "button";
            uinBtn.className = "sitools-inactive__uin-copy";
            uinBtn.textContent = `QQ ${m.uin}`;
            uinBtn.title = "点击复制 QQ 号";
            uinBtn.addEventListener("click", () => {
                void navigator.clipboard.writeText(m.uin).then(
                    () => ui.toast(`已复制 QQ ${m.uin}`, "success"),
                    () => {},
                );
            });
            const speakText = m.neverSpoke
                ? "未发过言"
                : `${daysSince(m.lastSpeakTime, nowSec)} 天未发言（${formatDateYmd(m.lastSpeakTime)}）`;
            metaEl.append(
                uinBtn,
                document.createTextNode(` · 入群 ${formatDateYmd(m.joinTime)} · ${speakText}`),
            );

            info.append(nameLine, metaEl);

            const actions = document.createElement("div");
            actions.className = "sitools-inactive__actions";

            const wlBtn = document.createElement("button");
            wlBtn.type = "button";
            wlBtn.className = "sitools-inactive__btn";
            wlBtn.textContent = isWl ? "移出白名单" : "加白名单";
            wlBtn.addEventListener("click", () => this.toggleWhitelist(m.uin));
            actions.append(wlBtn);

            if (this.canKickMember(m)) {
                const kickBtn = document.createElement("button");
                kickBtn.type = "button";
                const armed = this.armedKickUin === m.uin;
                kickBtn.className = armed
                    ? "sitools-inactive__btn sitools-inactive__btn--danger is-armed"
                    : "sitools-inactive__btn sitools-inactive__btn--danger";
                kickBtn.disabled = this.kickingUins.has(m.uin);
                kickBtn.textContent = this.kickingUins.has(m.uin)
                    ? "移出中…"
                    : armed
                        ? "确认移出"
                        : "移出";
                kickBtn.addEventListener("click", () => {
                    if (this.armedKickUin !== m.uin) {
                        this.armedKickUin = m.uin;
                        this.renderList();
                        return;
                    }
                    this.armedKickUin = "";
                    void this.runKick(m);
                });
                actions.append(kickBtn);
            }

            row.append(avatar, info, actions);
            frag.append(row);
        }

        if (filtered.length > visibleSlice.length) {
            const more = document.createElement("div");
            more.className = "sitools-inactive__empty";
            more.textContent = `已展示前 ${visibleSlice.length} / ${filtered.length} 人（可通过搜索框或复制名单查看全部）`;
            frag.append(more);
        }

        this.bodyEl.replaceChildren(frag);
    }

    private async runKick(member: GroupInactiveMemberItem): Promise<void> {
        if (this.disposed || this.kickingUins.has(member.uin))
            return;
        const targetGroupId = this.groupId;
        const token = this.loadSeq;
        this.kickingUins.add(member.uin);
        this.renderList();
        try {
            const res = await siToolsApi.groupAdminKick({
                groupId: targetGroupId,
                targetUin: member.uin,
            });
            if (this.disposed) {
                return;
            }
            if (res.ok) {
                ui.toast(res.message || `已移出 ${member.card || member.nickname}`, "success");
                if (token === this.loadSeq && this.groupId === targetGroupId && this.data?.ok) {
                    this.data.members = this.data.members.filter(m => m.uin !== member.uin);
                    this.data.totalCount = this.data.members.length;
                }
            }
            else {
                ui.toast(res.error || "移出失败", "error");
            }
        }
        catch (err) {
            if (!this.disposed) {
                ui.toast(`移出失败：${err instanceof Error ? err.message : String(err)}`, "error");
            }
        }
        finally {
            this.kickingUins.delete(member.uin);
            if (!this.disposed && token === this.loadSeq && this.groupId === targetGroupId && this.dialogEl?.open && !this.dockHandle?.isMinimized()) {
                this.renderList();
            }
        }
    }
}
