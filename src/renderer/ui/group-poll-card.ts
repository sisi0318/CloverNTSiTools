import type { GroupPollDetail } from "../../shared";
import type { PollArkSeed } from "./group-poll-store";

import { ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import {
    buildInitialDetailFromSeed,
    buildPollRuleLabels,
    fetchPollDetailLive,
    getCachedPollDetail,
    publishPollDetail,
    subscribePollDetail,
} from "./group-poll-store";

const MAX_COLLAPSED_OPTIONS = 6;

const ICON_CHECK = `<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.4 6.2L5 8.8L9.6 3.5"/></svg>`;

const ICON_REFRESH = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3M13.2 2.8V5.6H10.4"/></svg>`;

const ICON_FOOTER_POLL = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="7.5" width="3.1" height="6.2" rx="0.8"/><rect x="6.45" y="2.8" width="3.1" height="10.9" rx="0.8"/><rect x="10.7" y="5.6" width="3.1" height="8.1" rx="0.8"/></svg>`;

let pollWatermarkSeq = 0;

function createWatermarkSvg(): string {
    const gradId = `sitools-poll-wm-grad-${++pollWatermarkSeq}`;
    return `<svg viewBox="0 0 74 68" width="74" height="68" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#86CCFF" stop-opacity="0.34"/><stop offset="100%" stop-color="#86CCFF" stop-opacity="0.02"/></linearGradient></defs><rect x="2" y="14" width="18" height="52" rx="5" fill="url(#${gradId})"/><rect x="28" y="2" width="18" height="64" rx="5" fill="url(#${gradId})"/><rect x="54" y="24" width="18" height="42" rx="5" fill="url(#${gradId})"/></svg>`;
}

export const GROUP_POLL_CARD_STYLES = `
[data-sitools-poll-hidden="1"] {
    display: none !important;
}

.sitools-poll-host {
    display: inline-block;
    max-width: 100%;
    vertical-align: top;
}

.sitools-poll-card {
    position: relative;
    box-sizing: border-box;
    width: 296px;
    max-width: min(312px, calc(100vw - 110px));
    border-radius: 12px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #1a1a1a);
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.055), 0 1px 2px rgba(0, 0, 0, 0.04);
    overflow: hidden;
    font-family: inherit;
    text-align: left;
    line-height: 1.4;
    user-select: none;
}

.sitools-poll-card,
.sitools-poll-card * {
    box-sizing: border-box;
}

body[q-theme="dark"] .sitools-poll-card,
body.q-theme-tokens-dark .sitools-poll-card {
    background: var(--bg_top_light, #26262a);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.09);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.34);
}

.sitools-poll-card__wm {
    position: absolute;
    top: 4px;
    right: 12px;
    pointer-events: none;
    z-index: 0;
    opacity: 0.9;
}

body[q-theme="dark"] .sitools-poll-card__wm,
body.q-theme-tokens-dark .sitools-poll-card__wm {
    opacity: 0.45;
}

.sitools-poll-card__body {
    position: relative;
    z-index: 1;
    padding: 13px 14px 12px;
}

.sitools-poll-card__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
}

.sitools-poll-card__sponsor {
    font-size: 12px;
    color: var(--text_secondary, #868b94);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
}

body[q-theme="dark"] .sitools-poll-card__sponsor,
body.q-theme-tokens-dark .sitools-poll-card__sponsor {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-poll-card__refresh {
    flex: 0 0 auto;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text_secondary, #8c919b);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-poll-card__refresh:hover {
    background: rgba(0, 0, 0, 0.06);
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-poll-card__refresh:hover,
body.q-theme-tokens-dark .sitools-poll-card__refresh:hover {
    background: rgba(255, 255, 255, 0.1);
}

.sitools-poll-card__refresh.is-spinning svg {
    animation: sitools-poll-spin 0.8s linear infinite;
}

@keyframes sitools-poll-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}

.sitools-poll-card__title {
    font-size: 16px;
    font-weight: 600;
    color: var(--text_primary, #17181c);
    line-height: 1.38;
    word-break: break-word;
    user-select: text;
}

body[q-theme="dark"] .sitools-poll-card__title,
body.q-theme-tokens-dark .sitools-poll-card__title {
    color: rgba(255, 255, 255, 0.95);
}

.sitools-poll-card__desc {
    margin-top: 3px;
    font-size: 12px;
    color: var(--text_secondary, #6e737d);
    line-height: 1.45;
    word-break: break-word;
    user-select: text;
}

body[q-theme="dark"] .sitools-poll-card__desc,
body.q-theme-tokens-dark .sitools-poll-card__desc {
    color: rgba(255, 255, 255, 0.62);
}

.sitools-poll-card__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 7px;
}

.sitools-poll-card__tag {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.05);
    color: var(--text_secondary, #767b85);
    font-size: 11px;
    line-height: 1.35;
}

body[q-theme="dark"] .sitools-poll-card__tag,
body.q-theme-tokens-dark .sitools-poll-card__tag {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.62);
}

.sitools-poll-card__options {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 12px;
}

.sitools-poll-opt {
    position: relative;
    width: 100%;
    min-height: 40px;
    padding: 9px 12px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: #f5f6f8;
    color: var(--text_primary, #1f2229);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    overflow: hidden;
    text-align: left;
    font: inherit;
    font-size: 13.5px;
    line-height: 1.35;
    cursor: default;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.08s ease;
}

body[q-theme="dark"] .sitools-poll-opt,
body.q-theme-tokens-dark .sitools-poll-opt {
    background: rgba(255, 255, 255, 0.065);
    color: rgba(255, 255, 255, 0.9);
}

.sitools-poll-opt.is-clickable {
    cursor: pointer;
}

.sitools-poll-opt.is-clickable:hover {
    background: #edf4fc;
    border-color: rgba(0, 153, 255, 0.25);
}

body[q-theme="dark"] .sitools-poll-opt.is-clickable:hover,
body.q-theme-tokens-dark .sitools-poll-opt.is-clickable:hover {
    background: rgba(0, 153, 255, 0.14);
    border-color: rgba(56, 174, 255, 0.34);
}

.sitools-poll-opt.is-draft {
    background: rgba(0, 153, 255, 0.12);
    border-color: rgba(0, 153, 255, 0.45);
}

body[q-theme="dark"] .sitools-poll-opt.is-draft,
body.q-theme-tokens-dark .sitools-poll-opt.is-draft {
    background: rgba(0, 153, 255, 0.22);
    border-color: rgba(56, 174, 255, 0.55);
}

.sitools-poll-opt__bar {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    border-radius: 10px;
    background: rgba(0, 153, 255, 0.12);
    pointer-events: none;
    z-index: 0;
    transition: width 0.26s ease;
}

.sitools-poll-opt.is-checked .sitools-poll-opt__bar {
    background: rgba(125, 206, 255, 0.56);
}

body[q-theme="dark"] .sitools-poll-opt__bar,
body.q-theme-tokens-dark .sitools-poll-opt__bar {
    background: rgba(255, 255, 255, 0.085);
}

body[q-theme="dark"] .sitools-poll-opt.is-checked .sitools-poll-opt__bar,
body.q-theme-tokens-dark .sitools-poll-opt.is-checked .sitools-poll-opt__bar {
    background: rgba(0, 153, 255, 0.34);
}

.sitools-poll-opt__left {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
}

.sitools-poll-opt__indicator {
    flex: 0 0 auto;
    width: 17px;
    height: 17px;
    border-radius: 50%;
    border: 1.5px solid #cfd4dc;
    background: transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
    transition: background-color 0.14s ease, border-color 0.14s ease;
}

.sitools-poll-opt__indicator.is-multi {
    border-radius: 5px;
}

body[q-theme="dark"] .sitools-poll-opt__indicator,
body.q-theme-tokens-dark .sitools-poll-opt__indicator {
    border-color: rgba(255, 255, 255, 0.32);
}

.sitools-poll-opt.is-draft .sitools-poll-opt__indicator,
.sitools-poll-opt.is-checked .sitools-poll-opt__indicator {
    border-color: #0099ff;
    background: #0099ff;
}

.sitools-poll-opt__text {
    word-break: break-word;
    flex: 1 1 auto;
    min-width: 0;
}

.sitools-poll-opt.is-checked .sitools-poll-opt__text {
    font-weight: 500;
    color: #0066b8;
}

body[q-theme="dark"] .sitools-poll-opt.is-checked .sitools-poll-opt__text,
body.q-theme-tokens-dark .sitools-poll-opt.is-checked .sitools-poll-opt__text {
    color: #8ad4ff;
}

.sitools-poll-opt__stat {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: var(--text_secondary, #868b94);
}

.sitools-poll-opt.is-checked .sitools-poll-opt__stat {
    color: #0080e0;
    font-weight: 500;
}

body[q-theme="dark"] .sitools-poll-opt__stat,
body.q-theme-tokens-dark .sitools-poll-opt__stat {
    color: rgba(255, 255, 255, 0.56);
}

body[q-theme="dark"] .sitools-poll-opt.is-checked .sitools-poll-opt__stat,
body.q-theme-tokens-dark .sitools-poll-opt.is-checked .sitools-poll-opt__stat {
    color: #7ccdff;
}

.sitools-poll-card__expand {
    margin-top: 6px;
    width: 100%;
    border: none;
    background: transparent;
    color: var(--brand_standard, #0099ff);
    font-size: 12px;
    padding: 4px 0;
    cursor: pointer;
    text-align: center;
}

.sitools-poll-card__expand:hover {
    text-decoration: underline;
}

.sitools-poll-card__submit {
    margin-top: 10px;
    width: 100%;
    height: 34px;
    border: none;
    border-radius: 9px;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.14s ease, filter 0.14s ease;
}

.sitools-poll-card__submit:hover:not(:disabled) {
    filter: brightness(1.06);
}

.sitools-poll-card__submit:disabled {
    opacity: 0.55;
    cursor: not-allowed;
}

.sitools-poll-card__hint {
    margin-top: 8px;
    padding: 5px 8px;
    border-radius: 6px;
    background: rgba(245, 158, 11, 0.1);
    color: #b45309;
    font-size: 11.5px;
    line-height: 1.35;
}

body[q-theme="dark"] .sitools-poll-card__hint,
body.q-theme-tokens-dark .sitools-poll-card__hint {
    background: rgba(245, 158, 11, 0.16);
    color: #fbbf24;
}

.sitools-poll-card__footer {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 14px;
    border-top: 1px solid rgba(0, 0, 0, 0.06);
    font-size: 11.5px;
    color: var(--text_secondary, #868b94);
}

body[q-theme="dark"] .sitools-poll-card__footer,
body.q-theme-tokens-dark .sitools-poll-card__footer {
    border-top-color: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.56);
}

.sitools-poll-card__brand {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-poll-card__brand svg {
    flex: 0 0 auto;
    opacity: 0.85;
}

.sitools-poll-card__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.sitools-poll-card__act {
    border: none;
    border-radius: 5px;
    padding: 2px 7px;
    background: transparent;
    color: var(--text_secondary, #6e737d);
    font-size: 11.5px;
    line-height: 1.5;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-poll-card__act:hover:not(:disabled) {
    background: rgba(0, 0, 0, 0.06);
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-poll-card__act,
body.q-theme-tokens-dark .sitools-poll-card__act {
    color: rgba(255, 255, 255, 0.65);
}

body[q-theme="dark"] .sitools-poll-card__act:hover:not(:disabled),
body.q-theme-tokens-dark .sitools-poll-card__act:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
    color: #66c2ff;
}

.sitools-poll-card__act--danger {
    color: #e5484d !important;
    background: rgba(229, 72, 77, 0.1) !important;
    font-weight: 500;
}

.sitools-poll-card__act:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}
`;

export interface GroupPollCardOptions {
    seed: PollArkSeed;
    onOpenDetail: (detail: GroupPollDetail) => void;
}

export interface GroupPollCardHandle {
    element: HTMLElement;
    refreshLive: (force?: boolean) => void;
    dispose: () => void;
}

export function createGroupPollCard(
    options: GroupPollCardOptions,
): GroupPollCardHandle {
    const { seed, onOpenDetail } = options;

    const card = document.createElement("div");
    card.className = "sitools-poll-card";
    card.dataset.sitoolsPollKey = seed.reqKey;

    const wm = document.createElement("div");
    wm.className = "sitools-poll-card__wm";
    wm.innerHTML = createWatermarkSvg();

    const bodyEl = document.createElement("div");
    bodyEl.className = "sitools-poll-card__body";

    const footerEl = document.createElement("div");
    footerEl.className = "sitools-poll-card__footer";

    card.append(wm, bodyEl, footerEl);

    let detail: GroupPollDetail
        = getCachedPollDetail(seed.reqKey) ?? buildInitialDetailFromSeed(seed);
    let syncedFromServer = Boolean(getCachedPollDetail(seed.reqKey));
    let loading = false;
    let mutating = false;
    let expandedAll = false;
    let packetLockedHint = "";
    let confirmCloseArmed = false;
    let confirmCloseTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const draftSelected = new Set<number>();

    const clearCloseArm = (): void => {
        confirmCloseArmed = false;
        if (confirmCloseTimer) {
            clearTimeout(confirmCloseTimer);
            confirmCloseTimer = null;
        }
    };

    const toggleDraftOption = (optionId: number): void => {
        if (!detail.canVote || mutating) {
            return;
        }
        if (!detail.isMultiple) {
            if (draftSelected.has(optionId)) {
                draftSelected.clear();
            }
            else {
                draftSelected.clear();
                draftSelected.add(optionId);
            }
            render();
            return;
        }
        if (draftSelected.has(optionId)) {
            draftSelected.delete(optionId);
            render();
            return;
        }
        if (draftSelected.size >= detail.maxChoices) {
            ui.toast(`最多可选择 ${detail.maxChoices} 项`, "info");
            return;
        }
        draftSelected.add(optionId);
        render();
    };

    const doRefresh = async (force = false): Promise<void> => {
        if (disposed || loading) {
            return;
        }
        loading = true;
        render();
        try {
            const res = await fetchPollDetailLive(seed.groupId, seed.pollId, { force });
            if (disposed) {
                return;
            }
            if (res.ok && res.detail) {
                detail = res.detail;
                syncedFromServer = true;
                packetLockedHint = "";
                if (!detail.canVote) {
                    draftSelected.clear();
                }
            }
            else if (res.packetLocked) {
                packetLockedHint = "需解锁 Packet 接口以同步实时票数与投票";
            }
            else if (force && res.error) {
                ui.toast(res.error, "error");
            }
        }
        catch (err) {
            rendererLog.debug(`poll refresh(${seed.reqKey}) failed: ${String(err)}`);
            if (force) {
                ui.toast("刷新投票状态失败", "error");
            }
        }
        finally {
            if (!disposed) {
                loading = false;
                render();
            }
        }
    };

    const doSubmitVote = async (): Promise<void> => {
        if (disposed || mutating || draftSelected.size === 0) {
            return;
        }
        mutating = true;
        render();
        try {
            const res = await siToolsApi.submitGroupPollVote({
                groupId: seed.groupId,
                pollId: seed.pollId,
                optionIds: [...draftSelected],
            });
            if (disposed) {
                return;
            }
            if (res.ok) {
                draftSelected.clear();
                packetLockedHint = "";
                if (res.detail) {
                    detail = res.detail;
                    syncedFromServer = true;
                    publishPollDetail(res.detail);
                }
                else {
                    void doRefresh(true);
                }
                ui.toast(res.message || "投票成功", "success");
            }
            else {
                if (res.packetLocked) {
                    packetLockedHint = res.error || "请先解锁 Packet 接口";
                }
                ui.toast(res.error || "投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`submitGroupPollVote(${seed.reqKey}) threw: ${String(err)}`);
            ui.toast("提交投票失败", "error");
        }
        finally {
            if (!disposed) {
                mutating = false;
                render();
            }
        }
    };

    const doRevokeVote = async (): Promise<void> => {
        if (disposed || mutating) {
            return;
        }
        mutating = true;
        render();
        try {
            const res = await siToolsApi.revokeGroupPollVote({
                groupId: seed.groupId,
                pollId: seed.pollId,
            });
            if (disposed) {
                return;
            }
            if (res.ok) {
                draftSelected.clear();
                if (res.detail) {
                    detail = res.detail;
                    syncedFromServer = true;
                    publishPollDetail(res.detail);
                }
                else {
                    void doRefresh(true);
                }
                ui.toast("已撤销投票，可重新选择", "success");
            }
            else {
                ui.toast(res.error || "撤销投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`revokeGroupPollVote(${seed.reqKey}) threw: ${String(err)}`);
            ui.toast("撤销投票失败", "error");
        }
        finally {
            if (!disposed) {
                mutating = false;
                render();
            }
        }
    };

    const doClosePoll = async (): Promise<void> => {
        if (disposed || mutating) {
            return;
        }
        if (!confirmCloseArmed) {
            confirmCloseArmed = true;
            confirmCloseTimer = setTimeout(() => {
                confirmCloseArmed = false;
                confirmCloseTimer = null;
                if (!disposed) {
                    render();
                }
            }, 4_000);
            render();
            return;
        }
        clearCloseArm();
        mutating = true;
        render();
        try {
            const res = await siToolsApi.closeGroupPoll({
                groupId: seed.groupId,
                pollId: seed.pollId,
            });
            if (disposed) {
                return;
            }
            if (res.ok) {
                draftSelected.clear();
                if (res.detail) {
                    detail = res.detail;
                    syncedFromServer = true;
                    publishPollDetail(res.detail);
                }
                else {
                    void doRefresh(true);
                }
                ui.toast("投票已结束", "success");
            }
            else {
                ui.toast(res.error || "结束投票失败", "error");
            }
        }
        catch (err) {
            rendererLog.error(`closeGroupPoll(${seed.reqKey}) threw: ${String(err)}`);
            ui.toast("结束投票失败", "error");
        }
        finally {
            if (!disposed) {
                mutating = false;
                render();
            }
        }
    };

    const render = (): void => {
        bodyEl.replaceChildren();
        footerEl.replaceChildren();

        // Top row: sponsor / status + refresh button
        const topRow = document.createElement("div");
        topRow.className = "sitools-poll-card__top";

        const sponsorEl = document.createElement("span");
        sponsorEl.className = "sitools-poll-card__sponsor";
        if (detail.isEnded) {
            sponsorEl.textContent = detail.status === 3 ? "投票已截止" : "投票已结束";
        }
        else {
            const nick = detail.creator.nick || seed.sponsorName || detail.creator.uin;
            sponsorEl.textContent = nick ? `${nick} 发起了投票` : seed.sponsorText;
        }

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = loading
            ? "sitools-poll-card__refresh is-spinning"
            : "sitools-poll-card__refresh";
        refreshBtn.title = "刷新实时票数";
        refreshBtn.setAttribute("aria-label", "刷新实时票数");
        refreshBtn.disabled = loading || mutating;
        refreshBtn.innerHTML = ICON_REFRESH;
        refreshBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            void doRefresh(true);
        });

        topRow.append(sponsorEl, refreshBtn);
        bodyEl.append(topRow);

        // Title
        const titleEl = document.createElement("div");
        titleEl.className = "sitools-poll-card__title";
        titleEl.textContent = detail.title || seed.title;
        bodyEl.append(titleEl);

        // Optional description
        if (detail.description) {
            const descEl = document.createElement("div");
            descEl.className = "sitools-poll-card__desc";
            descEl.textContent = detail.description;
            bodyEl.append(descEl);
        }

        // Rule tags
        const tags = buildPollRuleLabels(detail, seed.labels);
        if (tags.length > 0) {
            const tagsRow = document.createElement("div");
            tagsRow.className = "sitools-poll-card__tags";
            for (const text of tags) {
                const chip = document.createElement("span");
                chip.className = "sitools-poll-card__tag";
                chip.textContent = text;
                tagsRow.append(chip);
            }
            bodyEl.append(tagsRow);
        }

        // Options list
        const optsWrap = document.createElement("div");
        optsWrap.className = "sitools-poll-card__options";

        const allOptions = detail.options;
        const visibleOptions = expandedAll || allOptions.length <= MAX_COLLAPSED_OPTIONS
            ? allOptions
            : allOptions.slice(0, MAX_COLLAPSED_OPTIONS);

        const interactiveVoteMode = detail.canVote;
        const showBarMode = detail.showResult && (syncedFromServer || detail.hasVoted || detail.isEnded);

        for (const opt of visibleOptions) {
            const isDraft = interactiveVoteMode && draftSelected.has(opt.id);
            const isChecked = !interactiveVoteMode && opt.isChecked;

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sitools-poll-opt";
            if (interactiveVoteMode && !mutating) {
                btn.classList.add("is-clickable");
            }
            if (isDraft) {
                btn.classList.add("is-draft");
            }
            if (isChecked) {
                btn.classList.add("is-checked");
            }

            if (showBarMode) {
                const bar = document.createElement("span");
                bar.className = "sitools-poll-opt__bar";
                bar.style.width = `${Math.max(0, Math.min(100, opt.percent))}%`;
                btn.append(bar);
            }

            const left = document.createElement("span");
            left.className = "sitools-poll-opt__left";

            if (interactiveVoteMode || isChecked) {
                const indicator = document.createElement("span");
                indicator.className = detail.isMultiple && interactiveVoteMode
                    ? "sitools-poll-opt__indicator is-multi"
                    : "sitools-poll-opt__indicator";
                if (isDraft || isChecked) {
                    indicator.innerHTML = ICON_CHECK;
                }
                left.append(indicator);
            }

            const textSpan = document.createElement("span");
            textSpan.className = "sitools-poll-opt__text";
            textSpan.textContent = opt.text;
            left.append(textSpan);
            btn.append(left);

            if (showBarMode) {
                const statSpan = document.createElement("span");
                statSpan.className = "sitools-poll-opt__stat";
                statSpan.textContent = opt.resultText || `${opt.count}票 ${opt.percent}%`;
                btn.append(statSpan);
            }
            else if (isChecked) {
                const statSpan = document.createElement("span");
                statSpan.className = "sitools-poll-opt__stat";
                statSpan.textContent = "已投";
                btn.append(statSpan);
            }

            if (interactiveVoteMode) {
                btn.addEventListener("click", ev => {
                    ev.stopPropagation();
                    toggleDraftOption(opt.id);
                });
            }
            else {
                btn.addEventListener("click", ev => {
                    ev.stopPropagation();
                    onOpenDetail(detail);
                });
            }

            optsWrap.append(btn);
        }

        bodyEl.append(optsWrap);

        if (allOptions.length > MAX_COLLAPSED_OPTIONS) {
            const expandBtn = document.createElement("button");
            expandBtn.type = "button";
            expandBtn.className = "sitools-poll-card__expand";
            expandBtn.textContent = expandedAll
                ? "收起选项"
                : `展开全部 ${allOptions.length} 个选项`;
            expandBtn.addEventListener("click", ev => {
                ev.stopPropagation();
                expandedAll = !expandedAll;
                render();
            });
            bodyEl.append(expandBtn);
        }

        if (interactiveVoteMode && draftSelected.size > 0) {
            const submitBtn = document.createElement("button");
            submitBtn.type = "button";
            submitBtn.className = "sitools-poll-card__submit";
            submitBtn.disabled = mutating;
            submitBtn.textContent = mutating
                ? "正在提交…"
                : detail.isMultiple
                    ? `确认投票 (${draftSelected.size}/${detail.maxChoices})`
                    : "确认投票";
            submitBtn.addEventListener("click", ev => {
                ev.stopPropagation();
                void doSubmitVote();
            });
            bodyEl.append(submitBtn);
        }

        if (packetLockedHint) {
            const hintEl = document.createElement("div");
            hintEl.className = "sitools-poll-card__hint";
            hintEl.textContent = packetLockedHint;
            bodyEl.append(hintEl);
        }

        // Footer
        const brandEl = document.createElement("span");
        brandEl.className = "sitools-poll-card__brand";
        const brandIcon = document.createElement("span");
        brandIcon.innerHTML = ICON_FOOTER_POLL;
        brandIcon.style.display = "inline-flex";
        const brandText = document.createElement("span");
        const participantSuffix
            = showBarMode && detail.totalVoters > 0
                ? ` · ${detail.totalVoters}人`
                : "";
        brandText.textContent = `${seed.tag || "投票PK"}${participantSuffix}`;
        brandEl.append(brandIcon, brandText);

        const actionsEl = document.createElement("div");
        actionsEl.className = "sitools-poll-card__actions";

        if (detail.canRevoke) {
            const revokeBtn = document.createElement("button");
            revokeBtn.type = "button";
            revokeBtn.className = "sitools-poll-card__act";
            revokeBtn.textContent = mutating ? "撤销中…" : "撤销";
            revokeBtn.title = "撤销当前投票并重新选择";
            revokeBtn.disabled = mutating;
            revokeBtn.addEventListener("click", ev => {
                ev.stopPropagation();
                void doRevokeVote();
            });
            actionsEl.append(revokeBtn);
        }

        const detailBtn = document.createElement("button");
        detailBtn.type = "button";
        detailBtn.className = "sitools-poll-card__act";
        detailBtn.textContent = "详情";
        detailBtn.title = "查看投票结果与参与名单";
        detailBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            onOpenDetail(detail);
        });
        actionsEl.append(detailBtn);

        if (detail.canManage && !detail.isEnded) {
            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.className = confirmCloseArmed
                ? "sitools-poll-card__act sitools-poll-card__act--danger"
                : "sitools-poll-card__act";
            closeBtn.textContent = confirmCloseArmed ? "确认结束?" : "结束";
            closeBtn.title = confirmCloseArmed ? "再次点击立即结束投票" : "提前结束该投票";
            closeBtn.disabled = mutating;
            closeBtn.addEventListener("click", ev => {
                ev.stopPropagation();
                void doClosePoll();
            });
            actionsEl.append(closeBtn);
        }

        footerEl.append(brandEl, actionsEl);
    };

    const unsub = subscribePollDetail(seed.reqKey, nextDetail => {
        if (disposed) {
            return;
        }
        detail = nextDetail;
        syncedFromServer = true;
        packetLockedHint = "";
        if (!detail.canVote) {
            draftSelected.clear();
        }
        render();
    });

    render();

    return {
        element: card,
        refreshLive(force = false) {
            void doRefresh(force);
        },
        dispose() {
            disposed = true;
            clearCloseArm();
            unsub();
        },
    };
}
