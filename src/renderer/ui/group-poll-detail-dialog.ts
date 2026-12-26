import type { CloverStyleHandle } from "clover:renderer";
import type { GroupPollDetail, GroupPollVoterItem } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";
import {
    buildPollRuleLabels,
    fetchPollDetailLive,
    formatPollTimestamp,
    makePollReqKey,
    publishPollDetail,
    subscribePollDetail,
} from "./group-poll-store";

const STYLE_ID = "clovernt-sitools-group-poll-detail-styles";

const ICON_POLL = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9.5" width="3.6" height="7" rx="1"/><rect x="8.2" y="3.5" width="3.6" height="13" rx="1"/><rect x="13.4" y="6.8" width="3.6" height="9.7" rx="1"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3M13.2 2.8V5.6H10.4"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.4 6.2L5 8.8L9.6 3.5"/></svg>`;

function buildQqAvatarUrl(uin: string): string {
    return `https://q1.qlogo.cn/g?b=qq&nk=${encodeURIComponent(uin)}&s=100`;
}

function visibilityLabel(v: number): string {
    if (v === 1) return "始终可见";
    if (v === 2) return "投票后可见";
    if (v === 3) return "结束后可见";
    if (v === 4) return "仅发起人可见";
    return "";
}

const POLL_TOP_BG_URL = "https://static-res.qq.com/static-res/group/poll/poll_top_bg.png";

const POLL_DETAIL_CSS = `
dialog.sitools-poll-detail-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    width: min(440px, calc(100vw - 32px));
    max-width: min(440px, calc(100vw - 32px));
    height: auto;
    max-height: min(640px, calc(100vh - 52px));
    overflow: hidden;
}

dialog.sitools-poll-detail-dialog[open] {
    display: flex;
}

dialog.sitools-poll-detail-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.36));
}

.sitools-poll-detail-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: auto;
    max-height: min(640px, calc(100vh - 52px));
    border-radius: 16px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1a1b20);
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.08));
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.16), 0 2px 12px rgba(0, 0, 0, 0.08);
    overflow: hidden;
    font-family: inherit;
}

.sitools-poll-detail-shell,
.sitools-poll-detail-shell * {
    box-sizing: border-box;
}

body[q-theme="dark"] .sitools-poll-detail-shell,
body.q-theme-tokens-dark .sitools-poll-detail-shell {
    background: var(--bg_top_light, #242428);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.1);
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.56);
}

.sitools-poll-detail__wm {
    position: absolute;
    top: -12px;
    right: -10px;
    width: 168px;
    height: 168px;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
    opacity: 0.95;
    z-index: 0;
}

body[q-theme="dark"] .sitools-poll-detail__wm,
body.q-theme-tokens-dark .sitools-poll-detail__wm {
    opacity: 0.38;
}

.sitools-poll-detail__topbar {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 16px 6px;
    flex-shrink: 0;
}

.sitools-poll-detail__title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
}

.sitools-poll-detail__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    color: var(--text_primary, #1a1b20);
    flex-shrink: 0;
}

.sitools-poll-detail__title {
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.01em;
}

.sitools-poll-detail__status {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 999px;
    font-weight: 500;
}

.sitools-poll-detail__status.is-active {
    background: rgba(0, 153, 255, 0.12);
    color: #0080e0;
}

.sitools-poll-detail__status.is-ended {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_secondary, #7a808b);
}

body[q-theme="dark"] .sitools-poll-detail__status.is-active,
body.q-theme-tokens-dark .sitools-poll-detail__status.is-active {
    background: rgba(0, 153, 255, 0.22);
    color: #7ccdff;
}

body[q-theme="dark"] .sitools-poll-detail__status.is-ended,
body.q-theme-tokens-dark .sitools-poll-detail__status.is-ended {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.62);
}

.sitools-poll-detail__top-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-poll-detail__icon-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.045);
    color: var(--text_secondary, #6e737d);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-poll-detail__icon-btn:hover {
    background: rgba(0, 0, 0, 0.09);
    color: var(--text_primary, #111);
}

body[q-theme="dark"] .sitools-poll-detail__icon-btn,
body.q-theme-tokens-dark .sitools-poll-detail__icon-btn {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.72);
}

body[q-theme="dark"] .sitools-poll-detail__icon-btn:hover,
body.q-theme-tokens-dark .sitools-poll-detail__icon-btn:hover {
    background: rgba(255, 255, 255, 0.15);
    color: #fff;
}

.sitools-poll-detail__body {
    position: relative;
    z-index: 1;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 10px 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    scrollbar-width: thin;
}

.sitools-poll-detail__head-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.sitools-poll-detail__poll-title {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    word-break: break-word;
    user-select: text;
}

.sitools-poll-detail__poll-desc {
    font-size: 13px;
    color: var(--text_secondary, #6e737d);
    line-height: 1.48;
    word-break: break-word;
    user-select: text;
}

.sitools-poll-detail__inline-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    color: var(--text_secondary, #808691);
    line-height: 1.5;
}

.sitools-poll-detail__tag {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.055);
    color: var(--text_secondary, #7a808b);
    font-size: 11.5px;
    line-height: 1.5;
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-poll-detail__tag,
body.q-theme-tokens-dark .sitools-poll-detail__tag {
    background: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.68);
}

.sitools-poll-detail__meta-text {
    color: var(--text_secondary, #7d838e);
    font-size: 12.5px;
}

/* 选项列表：完全自包含，还原手机 QQ 胶囊进度条样式 */
.sitools-poll-detail__options {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 2px;
}

.sitools-poll-detail__opt {
    position: relative;
    width: 100%;
    min-height: 46px;
    padding: 10px 16px;
    border-radius: 999px;
    border: 1px solid rgba(0, 0, 0, 0.08);
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1a1b20);
    font-family: inherit;
    font-size: 14.5px;
    line-height: 1.35;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: left;
    overflow: hidden;
    cursor: default;
    transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.1s ease;
    appearance: none;
    -webkit-appearance: none;
}

body[q-theme="dark"] .sitools-poll-detail__opt,
body.q-theme-tokens-dark .sitools-poll-detail__opt {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.92);
}

.sitools-poll-detail__opt.is-clickable {
    cursor: pointer;
    background: rgba(0, 0, 0, 0.035);
    border-color: transparent;
}

.sitools-poll-detail__opt.is-clickable:hover {
    background: rgba(0, 0, 0, 0.06);
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-clickable,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-clickable {
    background: rgba(255, 255, 255, 0.07);
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-clickable:hover,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-clickable:hover {
    background: rgba(255, 255, 255, 0.11);
}

.sitools-poll-detail__opt.is-draft {
    border-color: #0099ff;
    background: rgba(0, 153, 255, 0.08);
    color: #0080e0;
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-draft,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-draft {
    border-color: #29a8ff;
    background: rgba(0, 153, 255, 0.16);
    color: #7ccdff;
}

.sitools-poll-detail__opt.is-checked {
    border-color: rgba(0, 153, 255, 0.14);
    background: rgba(0, 153, 255, 0.075);
    color: #0086e0;
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-checked:not(.is-pk-red),
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-checked:not(.is-pk-red) {
    border-color: rgba(41, 168, 255, 0.24);
    background: rgba(0, 153, 255, 0.12);
    color: #7ccdff;
}

.sitools-poll-detail__opt.is-checked.is-pk-red {
    border-color: rgba(253, 94, 91, 0.2);
    background: rgba(253, 94, 91, 0.08);
    color: #e24744;
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-checked.is-pk-red,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-checked.is-pk-red {
    border-color: rgba(253, 94, 91, 0.3);
    background: rgba(253, 94, 91, 0.14);
    color: #ff8a88;
}

.sitools-poll-detail__opt__bar {
    position: absolute;
    inset: 0 auto 0 0;
    pointer-events: none;
    z-index: 0;
    background: rgba(0, 0, 0, 0.05);
    transition: width 0.26s ease;
}

body[q-theme="dark"] .sitools-poll-detail__opt__bar,
body.q-theme-tokens-dark .sitools-poll-detail__opt__bar {
    background: rgba(255, 255, 255, 0.08);
}

.sitools-poll-detail__opt.is-checked .sitools-poll-detail__opt__bar {
    background: rgba(0, 153, 255, 0.18);
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-checked:not(.is-pk-red) .sitools-poll-detail__opt__bar,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-checked:not(.is-pk-red) .sitools-poll-detail__opt__bar {
    background: rgba(0, 153, 255, 0.28);
}

.sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__bar {
    background: rgba(253, 94, 91, 0.22);
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__bar,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__bar {
    background: rgba(253, 94, 91, 0.3);
}

.sitools-poll-detail__opt__left {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1 1 auto;
}

.sitools-poll-detail__opt__indicator {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 1.5px solid rgba(0, 0, 0, 0.22);
    background: transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #ffffff;
    transition: background-color 0.14s ease, border-color 0.14s ease;
}

body[q-theme="dark"] .sitools-poll-detail__opt__indicator,
body.q-theme-tokens-dark .sitools-poll-detail__opt__indicator {
    border-color: rgba(255, 255, 255, 0.28);
}

.sitools-poll-detail__opt.is-draft .sitools-poll-detail__opt__indicator,
.sitools-poll-detail__opt.is-checked .sitools-poll-detail__opt__indicator {
    border-color: #0099ff;
    background: #0099ff;
}

.sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__indicator {
    border-color: #fd5e5b;
    background: #fd5e5b;
}

.sitools-poll-detail__opt__text {
    min-width: 0;
    word-break: break-word;
    font-weight: 500;
}

.sitools-poll-detail__opt__stat {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: var(--text_secondary, #868b94);
}

.sitools-poll-detail__opt.is-checked .sitools-poll-detail__opt__stat {
    color: #0086e0;
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-checked:not(.is-pk-red) .sitools-poll-detail__opt__stat,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-checked:not(.is-pk-red) .sitools-poll-detail__opt__stat {
    color: #7ccdff;
}

.sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__stat {
    color: #e24744;
}

body[q-theme="dark"] .sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__stat,
body.q-theme-tokens-dark .sitools-poll-detail__opt.is-checked.is-pk-red .sitools-poll-detail__opt__stat {
    color: #ff8a88;
}

.sitools-poll-detail__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 2px;
}

.sitools-poll-detail__btn {
    border: none;
    border-radius: 10px;
    padding: 8px 16px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.14s ease, filter 0.14s ease;
}

.sitools-poll-detail__btn--primary {
    flex: 1 1 auto;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

.sitools-poll-detail__btn--secondary {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_primary, #222);
}

body[q-theme="dark"] .sitools-poll-detail__btn--secondary,
body.q-theme-tokens-dark .sitools-poll-detail__btn--secondary {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.9);
}

.sitools-poll-detail__btn--danger {
    background: rgba(229, 72, 77, 0.12);
    color: #e5484d;
}

.sitools-poll-detail__btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
}

.sitools-poll-detail__note {
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.03);
    font-size: 12px;
    line-height: 1.5;
    color: var(--text_secondary, #868b94);
    text-align: center;
}

body[q-theme="dark"] .sitools-poll-detail__note,
body.q-theme-tokens-dark .sitools-poll-detail__note {
    background: rgba(255, 255, 255, 0.045);
    color: rgba(255, 255, 255, 0.56);
}

.sitools-poll-detail__section {
    padding: 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.03);
    border: 1px solid rgba(0, 0, 0, 0.06);
    display: flex;
    flex-direction: column;
    gap: 10px;
}

body[q-theme="dark"] .sitools-poll-detail__section,
body.q-theme-tokens-dark .sitools-poll-detail__section {
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(255, 255, 255, 0.08);
}

.sitools-poll-detail__sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
    font-weight: 600;
}

.sitools-poll-detail__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.sitools-poll-detail__filter {
    border: 1px solid rgba(0, 0, 0, 0.1);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 11.5px;
    background: transparent;
    color: var(--text_secondary, #666);
    cursor: pointer;
    max-width: 180px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-poll-detail__filter.is-active {
    border-color: var(--brand_standard, #0099ff);
    background: rgba(0, 153, 255, 0.12);
    color: var(--brand_standard, #0099ff);
    font-weight: 500;
}

body[q-theme="dark"] .sitools-poll-detail__filter:not(.is-active),
body.q-theme-tokens-dark .sitools-poll-detail__filter:not(.is-active) {
    border-color: rgba(255, 255, 255, 0.14);
    color: rgba(255, 255, 255, 0.68);
}

.sitools-poll-detail__voters {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.sitools-poll-detail__voter {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 6px 8px;
    border-radius: 8px;
    background: var(--bg_top_light, #ffffff);
    border: 1px solid rgba(0, 0, 0, 0.05);
}

body[q-theme="dark"] .sitools-poll-detail__voter,
body.q-theme-tokens-dark .sitools-poll-detail__voter {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.06);
}

.sitools-poll-detail__avatar {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    object-fit: cover;
    background: rgba(0, 0, 0, 0.08);
    flex-shrink: 0;
}

.sitools-poll-detail__voter-meta {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.sitools-poll-detail__voter-name {
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-poll-detail__voter-sub {
    font-size: 11px;
    color: var(--text_secondary, #868b94);
    font-variant-numeric: tabular-nums;
}

.sitools-poll-detail__voter-opt {
    flex: 0 0 auto;
    max-width: 130px;
    padding: 2px 8px;
    border-radius: 6px;
    background: rgba(0, 153, 255, 0.1);
    color: #0077cc;
    font-size: 11.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

body[q-theme="dark"] .sitools-poll-detail__voter-opt,
body.q-theme-tokens-dark .sitools-poll-detail__voter-opt {
    background: rgba(0, 153, 255, 0.22);
    color: #82d0ff;
}

.sitools-poll-detail__empty {
    padding: 18px 8px;
    text-align: center;
    font-size: 12.5px;
    color: var(--text_secondary, #868b94);
}
`;

export class GroupPollDetailDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private statusBadgeEl: HTMLElement | null = null;
    private bodyEl: HTMLElement | null = null;

    private detail: GroupPollDetail | null = null;
    private voters: GroupPollVoterItem[] = [];
    private votersIsEnd = true;
    private votersNextCookie = "";
    private votersLoading = false;
    private votersError = "";
    private filterOptionId = 0; // 0 = all
    private mutating = false;
    private confirmCloseArmed = false;
    private confirmCloseTimer: ReturnType<typeof setTimeout> | null = null;
    private unsubPoll: (() => void) | null = null;
    private loadSeq = 0;

    private readonly draftSelected = new Set<number>();

    open(initialDetail: GroupPollDetail): void {
        this.ensureMounted();
        this.clearCloseArm();
        this.unsubPoll?.();
        this.unsubPoll = null;
        this.loadSeq += 1;
        this.mutating = false;

        this.detail = initialDetail;
        this.draftSelected.clear();
        this.voters = [];
        this.votersIsEnd = true;
        this.votersNextCookie = "";
        this.votersError = "";
        this.filterOptionId = 0;

        const reqKey = makePollReqKey(initialDetail.groupId, initialDetail.pollId);
        this.unsubPoll = subscribePollDetail(reqKey, next => {
            this.detail = next;
            if (!next.canVote) {
                this.draftSelected.clear();
            }
            this.render();
        });

        this.render();
        this.dockHandle?.open();
        void this.refreshAll(true);
    }

    close(): void {
        this.loadSeq += 1;
        this.mutating = false;
        this.clearCloseArm();
        this.unsubPoll?.();
        this.unsubPoll = null;
        if (this.bodyEl) {
            for (const img of this.bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            for (const img of this.bodyEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        this.bodyEl.replaceChildren();
        }
        this.detail = null;
        this.voters = [];
        this.draftSelected.clear();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.loadSeq += 1;
        this.mutating = false;
        this.clearCloseArm();
        this.unsubPoll?.();
        this.unsubPoll = null;
        if (this.bodyEl) {
            for (const img of this.bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            for (const img of this.bodyEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        this.bodyEl.replaceChildren();
        }
        this.detail = null;
        this.voters = [];
        this.draftSelected.clear();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.bodyEl = null;
        this.statusBadgeEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private clearCloseArm(): void {
        this.confirmCloseArmed = false;
        if (this.confirmCloseTimer) {
            clearTimeout(this.confirmCloseTimer);
            this.confirmCloseTimer = null;
        }
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(POLL_DETAIL_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record"],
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
        this.dialogEl = null;

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-poll-detail-dialog";

        const shell = document.createElement("div");
        shell.className = "sitools-poll-detail-shell";

        const wm = document.createElement("img");
        wm.className = "sitools-poll-detail__wm";
        wm.src = POLL_TOP_BG_URL;
        wm.alt = "";
        wm.referrerPolicy = "no-referrer";

        const topbar = document.createElement("div");
        topbar.className = "sitools-poll-detail__topbar";

        const titleWrap = document.createElement("div");
        titleWrap.className = "sitools-poll-detail__title-wrap";
        const icon = document.createElement("span");
        icon.className = "sitools-poll-detail__icon";
        icon.innerHTML = ICON_POLL;
        const title = document.createElement("span");
        title.className = "sitools-poll-detail__title";
        title.textContent = "投票PK";
        const badge = document.createElement("span");
        badge.className = "sitools-poll-detail__status";
        this.statusBadgeEl = badge;
        titleWrap.append(icon, title, badge);

        const topActions = document.createElement("div");
        topActions.className = "sitools-poll-detail__top-actions";

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-poll-detail__icon-btn";
        refreshBtn.title = "刷新投票详情与参与者";
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", () => {
            void this.refreshAll(true);
        });

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-poll-detail__icon-btn";
        closeBtn.title = "关闭";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());

        topActions.append(refreshBtn, closeBtn);
        topbar.append(titleWrap, topActions);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-poll-detail__body";
        this.bodyEl = bodyEl;

        shell.append(wm, topbar, bodyEl);
        dialog.append(shell);
        dialog.addEventListener("close", () => {
            if (this.detail || this.unsubPoll || this.bodyEl?.childElementCount) {
                this.close();
            }
            else {
                this.dockHandle?.notifyClosed();
            }
        });

        document.body.append(dialog);
        this.dialogEl = dialog;

        this.dockHandle = createDockableWindow({
            id: "group-poll-detail",
            title: "投票PK",
            iconSvg: ICON_POLL,
            element: dialog,
            onClose: () => this.close(),
            sideWidth: "440px",
            cornerWidth: "420px",
            compact: true,
        });
        this.dockHandle.mountControls({
            container: topActions,
            before: closeBtn,
            dragHandle: topbar,
        });
    }

    private async refreshAll(resetVoters: boolean): Promise<void> {
        const cur = this.detail;
        if (!cur) {
            return;
        }
        const token = ++this.loadSeq;
        this.votersLoading = true;
        this.votersError = "";
        if (resetVoters) {
            this.voters = [];
            this.votersNextCookie = "";
            this.votersIsEnd = true;
        }
        this.render();

        try {
            const [detailRes, votersRes] = await Promise.all([
                fetchPollDetailLive(cur.groupId, cur.pollId, { force: true }),
                siToolsApi.getGroupPollVoters({
                    groupId: cur.groupId,
                    pollId: cur.pollId,
                    pageSize: 50,
                }),
            ]);
            if (token !== this.loadSeq) {
                return;
            }
            if (detailRes.ok && detailRes.detail) {
                this.detail = detailRes.detail;
            }
            if (votersRes.ok) {
                this.voters = votersRes.voters;
                this.votersIsEnd = votersRes.isEnd;
                this.votersNextCookie = votersRes.nextCookieBase64;
                this.votersError = "";
            }
            else {
                this.votersError = votersRes.error || "获取参与者列表失败";
            }
        }
        catch (err) {
            rendererLog.debug(`GroupPollDetailDialog refreshAll failed: ${String(err)}`);
            if (token === this.loadSeq) {
                this.votersError = "获取参与者列表失败";
            }
        }
        finally {
            if (token === this.loadSeq) {
                this.votersLoading = false;
                this.render();
            }
        }
    }

    private async loadMoreVoters(): Promise<void> {
        const cur = this.detail;
        if (!cur || this.votersLoading || this.votersIsEnd || !this.votersNextCookie) {
            return;
        }
        const token = this.loadSeq;
        this.votersLoading = true;
        this.render();
        try {
            const res = await siToolsApi.getGroupPollVoters({
                groupId: cur.groupId,
                pollId: cur.pollId,
                pageSize: 50,
                cookieBase64: this.votersNextCookie,
            });
            if (token !== this.loadSeq) {
                return;
            }
            if (res.ok) {
                this.voters = [...this.voters, ...res.voters];
                this.votersIsEnd = res.isEnd;
                this.votersNextCookie = res.nextCookieBase64;
            }
            else {
                ui.toast(res.error || "加载更多失败", "error");
            }
        }
        catch {
            if (token === this.loadSeq) {
                ui.toast("加载更多失败", "error");
            }
        }
        finally {
            if (token === this.loadSeq) {
                this.votersLoading = false;
                this.render();
            }
        }
    }

    private toggleDraftOption(optionId: number): void {
        const d = this.detail;
        if (!d || !d.canVote || this.mutating) {
            return;
        }
        if (!d.isMultiple) {
            if (this.draftSelected.has(optionId)) {
                this.draftSelected.clear();
            }
            else {
                this.draftSelected.clear();
                this.draftSelected.add(optionId);
            }
            this.render();
            return;
        }
        if (this.draftSelected.has(optionId)) {
            this.draftSelected.delete(optionId);
            this.render();
            return;
        }
        if (this.draftSelected.size >= d.maxChoices) {
            ui.toast(`最多可选择 ${d.maxChoices} 项`, "info");
            return;
        }
        this.draftSelected.add(optionId);
        this.render();
    }

    private async handleVote(): Promise<void> {
        const d = this.detail;
        if (!d || this.mutating || this.draftSelected.size === 0) {
            return;
        }
        const token = this.loadSeq;
        this.mutating = true;
        this.render();
        try {
            const res = await siToolsApi.submitGroupPollVote({
                groupId: d.groupId,
                pollId: d.pollId,
                optionIds: [...this.draftSelected],
            });
            if (res.ok) {
                if (res.detail) {
                    publishPollDetail(res.detail);
                }
                if (token !== this.loadSeq || !this.dialogEl?.open) {
                    return;
                }
                this.draftSelected.clear();
                if (res.detail) {
                    this.detail = res.detail;
                }
                ui.toast("投票成功", "success");
                void this.refreshAll(true);
            }
            else if (token === this.loadSeq) {
                ui.toast(res.error || "投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`submitGroupPollVote threw: ${String(err)}`);
            if (token === this.loadSeq) {
                ui.toast("投票失败", "error");
            }
        }
        finally {
            if (token === this.loadSeq) {
                this.mutating = false;
                this.render();
            }
        }
    }

    private async handleRevoke(): Promise<void> {
        const d = this.detail;
        if (!d || this.mutating) {
            return;
        }
        const token = this.loadSeq;
        this.mutating = true;
        this.render();
        try {
            const res = await siToolsApi.revokeGroupPollVote({
                groupId: d.groupId,
                pollId: d.pollId,
            });
            if (res.ok) {
                if (res.detail) {
                    publishPollDetail(res.detail);
                }
                if (token !== this.loadSeq || !this.dialogEl?.open) {
                    return;
                }
                this.draftSelected.clear();
                if (res.detail) {
                    this.detail = res.detail;
                }
                ui.toast("已撤销投票，可重新选择", "success");
                void this.refreshAll(true);
            }
            else if (token === this.loadSeq) {
                ui.toast(res.error || "撤销投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`revokeGroupPollVote threw: ${String(err)}`);
            if (token === this.loadSeq) {
                ui.toast("撤销投票失败", "error");
            }
        }
        finally {
            if (token === this.loadSeq) {
                this.mutating = false;
                this.render();
            }
        }
    }

    private async handleClosePoll(): Promise<void> {
        const d = this.detail;
        if (!d || this.mutating) {
            return;
        }
        if (!this.confirmCloseArmed) {
            this.confirmCloseArmed = true;
            this.confirmCloseTimer = setTimeout(() => {
                this.confirmCloseArmed = false;
                this.confirmCloseTimer = null;
                this.render();
            }, 4_000);
            this.render();
            return;
        }
        this.clearCloseArm();
        const token = this.loadSeq;
        this.mutating = true;
        this.render();
        try {
            const res = await siToolsApi.closeGroupPoll({
                groupId: d.groupId,
                pollId: d.pollId,
            });
            if (res.ok) {
                if (res.detail) {
                    publishPollDetail(res.detail);
                }
                if (token !== this.loadSeq || !this.dialogEl?.open) {
                    return;
                }
                if (res.detail) {
                    this.detail = res.detail;
                }
                ui.toast("投票已结束", "success");
                void this.refreshAll(true);
            }
            else if (token === this.loadSeq) {
                ui.toast(res.error || "结束投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`closeGroupPoll threw: ${String(err)}`);
            if (token === this.loadSeq) {
                ui.toast("结束投票失败", "error");
            }
        }
        finally {
            if (token === this.loadSeq) {
                this.mutating = false;
                this.render();
            }
        }
    }

    private render(): void {
        const d = this.detail;
        if (!d || !this.bodyEl) {
            return;
        }
        const prevScroll = this.bodyEl.scrollTop;

        if (this.statusBadgeEl) {
            this.statusBadgeEl.textContent = d.isEnded
                ? (d.status === 3 ? "已截止" : "已结束")
                : "进行中";
            this.statusBadgeEl.className = d.isEnded
                ? "sitools-poll-detail__status is-ended"
                : "sitools-poll-detail__status is-active";
        }
        this.dockHandle?.setTitle(`投票：${d.title.slice(0, 14)}`);

        for (const img of this.bodyEl.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        this.bodyEl.replaceChildren();

        // Header summary
        const headBox = document.createElement("div");
        headBox.className = "sitools-poll-detail__head-box";

        const pollTitle = document.createElement("div");
        pollTitle.className = "sitools-poll-detail__poll-title";
        pollTitle.textContent = d.title;
        headBox.append(pollTitle);

        if (d.description) {
            const pollDesc = document.createElement("div");
            pollDesc.className = "sitools-poll-detail__poll-desc";
            pollDesc.textContent = d.description;
            headBox.append(pollDesc);
        }

        const inlineMeta = document.createElement("div");
        inlineMeta.className = "sitools-poll-detail__inline-meta";

        const tags = [
            ...buildPollRuleLabels(d),
            ...(d.dataSource === "oidb"
                ? [visibilityLabel(d.visibility), d.canUpdateVote === 2 ? "允许改投" : "不可改投"]
                : []),
        ].filter(Boolean);
        for (const t of tags) {
            const chip = document.createElement("span");
            chip.className = "sitools-poll-detail__tag";
            chip.textContent = t;
            inlineMeta.append(chip);
        }

        const metaParts = [
            d.creator.nick || d.creator.uin ? `${d.creator.nick || d.creator.uin} 发起` : "",
            d.createdAt > 0 ? formatPollTimestamp(d.createdAt) : "",
            d.deadline > 0 && !d.isEnded ? `${formatPollTimestamp(d.deadline)} 截止` : "",
            d.showResult ? `${d.totalVoters}人已投` : "",
            d.isEnded ? (d.status === 3 ? "投票已截止" : "投票已结束") : "",
        ].filter(Boolean);
        if (metaParts.length > 0) {
            const metaText = document.createElement("span");
            metaText.className = "sitools-poll-detail__meta-text";
            metaText.textContent = metaParts.join(" · ");
            inlineMeta.append(metaText);
        }
        headBox.append(inlineMeta);
        this.bodyEl.append(headBox);

        // 选项列表（完全自包含的手机 QQ 胶囊进度条样式）
        const optsWrap = document.createElement("div");
        optsWrap.className = "sitools-poll-detail__options";
        for (const opt of d.options) {
            const isDraft = d.canVote && this.draftSelected.has(opt.id);
            const isChecked = !d.canVote && opt.isChecked;

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sitools-poll-detail__opt";
            if (d.canVote && !this.mutating) {
                btn.classList.add("is-clickable");
            }
            if (isDraft) {
                btn.classList.add("is-draft");
            }
            if (isChecked) {
                btn.classList.add("is-checked");
            }
            if (d.pollType === 3 && opt.isPositive) {
                btn.classList.add("is-pk-red");
            }

            if (d.showResult && opt.percent > 0) {
                const bar = document.createElement("span");
                bar.className = "sitools-poll-detail__opt__bar";
                bar.style.width = `${Math.max(0, Math.min(100, opt.percent))}%`;
                btn.append(bar);
            }

            const left = document.createElement("span");
            left.className = "sitools-poll-detail__opt__left";
            if (d.canVote || isChecked) {
                const indicator = document.createElement("span");
                indicator.className = "sitools-poll-detail__opt__indicator";
                if (isDraft || isChecked) {
                    indicator.innerHTML = ICON_CHECK;
                }
                left.append(indicator);
            }
            const textSpan = document.createElement("span");
            textSpan.className = "sitools-poll-detail__opt__text";
            textSpan.textContent = opt.text;
            left.append(textSpan);
            btn.append(left);

            if (d.showResult) {
                const statSpan = document.createElement("span");
                statSpan.className = "sitools-poll-detail__opt__stat";
                statSpan.textContent = opt.resultText || `${opt.count}票 ${opt.percent}%`;
                btn.append(statSpan);
            }
            else if (isChecked) {
                const statSpan = document.createElement("span");
                statSpan.className = "sitools-poll-detail__opt__stat";
                statSpan.textContent = "已投";
                btn.append(statSpan);
            }

            if (d.canVote) {
                btn.addEventListener("click", () => this.toggleDraftOption(opt.id));
            }
            optsWrap.append(btn);
        }
        this.bodyEl.append(optsWrap);

        // Action buttons
        const hasActions = (d.canVote && this.draftSelected.size > 0)
            || d.canRevoke
            || (d.canManage && !d.isEnded);
        if (hasActions) {
            const actRow = document.createElement("div");
            actRow.className = "sitools-poll-detail__actions";

            if (d.canVote && this.draftSelected.size > 0) {
                const voteBtn = document.createElement("button");
                voteBtn.type = "button";
                voteBtn.className = "sitools-poll-detail__btn sitools-poll-detail__btn--primary";
                voteBtn.disabled = this.mutating;
                voteBtn.textContent = this.mutating ? "提交中…" : "确认投票";
                voteBtn.addEventListener("click", () => {
                    void this.handleVote();
                });
                actRow.append(voteBtn);
            }

            if (d.canRevoke) {
                const revokeBtn = document.createElement("button");
                revokeBtn.type = "button";
                revokeBtn.className = "sitools-poll-detail__btn sitools-poll-detail__btn--secondary";
                revokeBtn.disabled = this.mutating;
                revokeBtn.textContent = this.mutating ? "撤销中…" : "撤销投票";
                revokeBtn.addEventListener("click", () => {
                    void this.handleRevoke();
                });
                actRow.append(revokeBtn);
            }

            if (d.canManage && !d.isEnded) {
                const closeBtn = document.createElement("button");
                closeBtn.type = "button";
                closeBtn.className = "sitools-poll-detail__btn sitools-poll-detail__btn--danger";
                closeBtn.disabled = this.mutating;
                closeBtn.textContent = this.confirmCloseArmed ? "再次点击确认结束" : "结束投票";
                closeBtn.addEventListener("click", () => {
                    void this.handleClosePoll();
                });
                actRow.append(closeBtn);
            }

            this.bodyEl.append(actRow);
        }

        // 参与记录区域：OIDB 319 受限或匿名无明细时用轻量紧凑提示，避免大片空框
        if (d.oidbRestricted && this.voters.length === 0 && !this.votersLoading) {
            const note = document.createElement("div");
            note.className = "sitools-poll-detail__note";
            note.textContent = "已通过 Ark 实时同步最新票数与状态（PC 端暂受 OIDB 319 限制，参与者明细与投票操作请在手机 QQ 进行）";
            this.bodyEl.append(note);
            this.bodyEl.scrollTop = prevScroll;
            return;
        }

        if (d.isAnonymous && this.voters.length === 0 && !this.votersLoading) {
            const note = document.createElement("div");
            note.className = "sitools-poll-detail__note";
            note.textContent = "匿名投票，不公开具体参与者身份";
            this.bodyEl.append(note);
            this.bodyEl.scrollTop = prevScroll;
            return;
        }

        const votersSec = document.createElement("div");
        votersSec.className = "sitools-poll-detail__section";

        const secHead = document.createElement("div");
        secHead.className = "sitools-poll-detail__sec-head";
        const secTitle = document.createElement("span");
        secTitle.textContent = "参与记录";
        const secCount = document.createElement("span");
        secCount.style.fontSize = "12px";
        secCount.style.fontWeight = "400";
        secCount.style.opacity = "0.7";
        secCount.textContent = `${this.voters.length} 条记录`;
        secHead.append(secTitle, secCount);
        votersSec.append(secHead);

        if (this.votersError && this.voters.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-poll-detail__empty";
            empty.textContent = this.votersError;
            votersSec.append(empty);
        }
        else if (this.votersLoading && this.voters.length === 0) {
            const empty = document.createElement("div");
            empty.className = "sitools-poll-detail__empty";
            empty.textContent = "正在加载参与名单…";
            votersSec.append(empty);
        }
        else {
            const optTextMap = new Map<number, string>();
            for (const o of d.options) {
                optTextMap.set(o.id, o.text);
            }

            if (this.voters.length > 0 && d.options.length > 1) {
                const filters = document.createElement("div");
                filters.className = "sitools-poll-detail__filters";

                const allBtn = document.createElement("button");
                allBtn.type = "button";
                allBtn.className = this.filterOptionId === 0
                    ? "sitools-poll-detail__filter is-active"
                    : "sitools-poll-detail__filter";
                allBtn.textContent = `全部 (${this.voters.length})`;
                allBtn.addEventListener("click", () => {
                    this.filterOptionId = 0;
                    this.render();
                });
                filters.append(allBtn);

                for (const opt of d.options) {
                    const cnt = this.voters.filter(v => v.optionId === opt.id).length;
                    const fb = document.createElement("button");
                    fb.type = "button";
                    fb.className = this.filterOptionId === opt.id
                        ? "sitools-poll-detail__filter is-active"
                        : "sitools-poll-detail__filter";
                    fb.textContent = `${opt.text} (${cnt})`;
                    fb.title = opt.text;
                    fb.addEventListener("click", () => {
                        this.filterOptionId = opt.id;
                        this.render();
                    });
                    filters.append(fb);
                }
                votersSec.append(filters);
            }

            const filtered = this.filterOptionId === 0
                ? this.voters
                : this.voters.filter(v => v.optionId === this.filterOptionId);

            if (filtered.length === 0) {
                const empty = document.createElement("div");
                empty.className = "sitools-poll-detail__empty";
                empty.textContent = d.showResult ? "暂无投票记录" : "当前阶段暂不可查看参与名单";
                votersSec.append(empty);
            }
            else {
                const list = document.createElement("div");
                list.className = "sitools-poll-detail__voters";
                for (const voter of filtered) {
                    const row = document.createElement("div");
                    row.className = "sitools-poll-detail__voter";

                    if (voter.uin) {
                        const avatar = document.createElement("img");
                        avatar.className = "sitools-poll-detail__avatar";
                        avatar.src = buildQqAvatarUrl(voter.uin);
                        avatar.alt = "";
                        avatar.loading = "lazy";
                        row.append(avatar);
                    }

                    const meta = document.createElement("div");
                    meta.className = "sitools-poll-detail__voter-meta";
                    const name = document.createElement("span");
                    name.className = "sitools-poll-detail__voter-name";
                    name.textContent = voter.nick || voter.uin || "匿名成员";
                    const sub = document.createElement("span");
                    sub.className = "sitools-poll-detail__voter-sub";
                    sub.textContent = [
                        voter.uin ? `QQ ${voter.uin}` : "",
                        voter.votedAt > 0 ? formatPollTimestamp(voter.votedAt) : "",
                    ].filter(Boolean).join(" · ");
                    meta.append(name, sub);
                    row.append(meta);

                    const optLabel = optTextMap.get(voter.optionId);
                    if (optLabel) {
                        const pill = document.createElement("span");
                        pill.className = "sitools-poll-detail__voter-opt";
                        pill.textContent = optLabel;
                        pill.title = optLabel;
                        row.append(pill);
                    }

                    list.append(row);
                }
                votersSec.append(list);

                if (!this.votersIsEnd && this.votersNextCookie) {
                    const moreBtn = document.createElement("button");
                    moreBtn.type = "button";
                    moreBtn.className = "sitools-poll-detail__btn sitools-poll-detail__btn--secondary";
                    moreBtn.style.alignSelf = "center";
                    moreBtn.disabled = this.votersLoading;
                    moreBtn.textContent = this.votersLoading ? "加载中…" : "加载更多";
                    moreBtn.addEventListener("click", () => {
                        void this.loadMoreVoters();
                    });
                    votersSec.append(moreBtn);
                }
            }
        }

        this.bodyEl.append(votersSec);
        this.bodyEl.scrollTop = prevScroll;
    }
}
