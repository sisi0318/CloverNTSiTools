import type { CloverStyleHandle } from "clover:renderer";
import type { InspectMessageRequest, InspectMessageResult } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import {
    acquireCopyCommandHandler,
    COPY_CONTROL_CSS,
    createCopyControl,
} from "./copy-control";
import { createDockableWindow } from "./dockable-dialog";
import { openMarketEmojiDetailDialog } from "./market-emoji-dialog";

const STYLE_ID = "clovernt-sitools-message-inspector-dialog-styles";

const CLOSE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.75 3.75L12.25 12.25M12.25 3.75L3.75 12.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;
const INSPECTOR_DOCK_ICON_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4.5 2.5 8l3 3.5M10.5 4.5l3 3.5-3 3.5M9 3.2 7 12.8"/></svg>`;

const IMAGE_PLACEHOLDER_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke="currentColor" stroke-width="1.5"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor"/><path d="M4.5 17.5L9.5 12.5L13 15.8L15.8 13.2L19.5 17.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const INSPECTOR_CSS = `
${COPY_CONTROL_CSS}

dialog.sitools-inspector-dialog {
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    max-width: min(640px, calc(100vw - 32px));
    width: 100%;
    max-height: calc(100vh - 48px);
    overflow: visible;
}

dialog.sitools-inspector-dialog[open] {
    display: block;
}

dialog.sitools-inspector-dialog:modal {
    overscroll-behavior: contain;
}

dialog.sitools-inspector-dialog::backdrop {
    background: var(--overlay_mask_standard, rgba(0, 0, 0, 0.45));
    overflow: hidden;
    overscroll-behavior: contain;
}

.sitools-inspector__card {
    position: relative;
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 48px);
    border-radius: 10px;
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.06));
    box-shadow: var(
        --shadow_bg_middle_primary,
        0 18px 44px rgba(0, 0, 0, 0.16),
        0 2px 12px rgba(0, 0, 0, 0.08)
    );
    overflow: hidden;
    box-sizing: border-box;
    font-family: inherit;
}

body[q-theme="dark"] .sitools-inspector__card {
    background: var(--bg_top_light, #2b2b2b);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: var(--border_primary, rgba(255, 255, 255, 0.12));
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.52), 0 2px 14px rgba(0, 0, 0, 0.32);
}

.sitools-inspector__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 24px 10px;
    flex-shrink: 0;
}

.sitools-inspector__title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
}

.sitools-inspector__close {
    position: absolute;
    top: 12px;
    right: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_primary, rgba(0, 0, 0, 0.72));
    cursor: pointer;
    transition: background-color 0.14s ease;
}

.sitools-inspector__close:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-inspector__close {
    color: var(--icon_primary, rgba(255, 255, 255, 0.78));
}

body[q-theme="dark"] .sitools-inspector__close:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-inspector__close svg {
    width: 15px;
    height: 15px;
    display: block;
}

.sitools-inspector__body {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 24%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 6px 24px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

.sitools-inspector__section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.sitools-inspector__sec-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text_secondary, rgba(0, 0, 0, 0.56));
    letter-spacing: 0.02em;
}

body[q-theme="dark"] .sitools-inspector__sec-title {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-inspector__kv-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.sitools-inspector__kv {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--fill_light_primary, #f5f5f7);
    border: 1px solid rgba(0, 0, 0, 0.05);
    min-width: 0;
}

.sitools-inspector__kv--full {
    grid-column: 1 / -1;
}

body[q-theme="dark"] .sitools-inspector__kv {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.08);
}

.sitools-inspector__kv-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 auto;
}

.sitools-inspector__kv-label {
    font-size: 11px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.5));
}

body[q-theme="dark"] .sitools-inspector__kv-label {
    color: rgba(255, 255, 255, 0.52);
}

.sitools-inspector__kv-val {
    font-size: 12.5px;
    line-height: 18px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: text;
}

.sitools-inspector__media-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.sitools-inspector__media-card {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 9px;
    background: var(--fill_light_primary, #f5f5f7);
    border: 1px solid rgba(0, 0, 0, 0.06);
}

body[q-theme="dark"] .sitools-inspector__media-card {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.08);
}

.sitools-inspector__thumb-wrap {
    width: 60px;
    height: 60px;
    border-radius: 7px;
    background: rgba(0, 0, 0, 0.045);
    color: var(--text_secondary, rgba(0, 0, 0, 0.32));
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-inspector__thumb-wrap {
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.34);
}

.sitools-inspector__thumb {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
}

.sitools-inspector__hydrating {
    font-size: 12px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.5));
    padding: 2px 2px 0;
}

body[q-theme="dark"] .sitools-inspector__hydrating {
    color: rgba(255, 255, 255, 0.52);
}

.sitools-inspector__media-info {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.sitools-inspector__media-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
}

.sitools-inspector__media-key {
    font-size: 11px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.52));
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-inspector__media-key {
    color: rgba(255, 255, 255, 0.54);
}

.sitools-inspector__media-val {
    font-size: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1 1 auto;
    min-width: 0;
    user-select: text;
}

:where(.sitools-inspector__link-btn) {
    border: none;
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 500;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    cursor: pointer;
}

.sitools-inspector__link-btn {
    align-self: flex-start;
}

.sitools-inspector__elem-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.sitools-inspector__elem-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 6px 10px;
    border-radius: 7px;
    background: var(--fill_light_primary, #f5f5f7);
    font-size: 12px;
    line-height: 1.45;
}

body[q-theme="dark"] .sitools-inspector__elem-row {
    background: rgba(255, 255, 255, 0.05);
}

.sitools-inspector__badge {
    padding: 1px 6px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 500;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
    color: var(--brand_standard, #0099ff);
    flex-shrink: 0;
}

.sitools-inspector__elem-summary {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    flex: 1 1 auto;
    user-select: text;
}

.sitools-inspector__accordion {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.sitools-inspector__details {
    border-radius: 9px;
    border: 1px solid rgba(0, 0, 0, 0.08);
    background: var(--fill_light_primary, #f5f5f7);
    overflow: hidden;
}

body[q-theme="dark"] .sitools-inspector__details {
    border-color: rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.04);
}

.sitools-inspector__summary {
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 12px;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    user-select: none;
}

.sitools-inspector__summary::-webkit-details-marker {
    display: none;
}

.sitools-inspector__summary-lead {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.sitools-inspector__summary-lead::before {
    content: "";
    inline-size: 10px;
    block-size: 10px;
    flex-shrink: 0;
    border-inline-end: 1.6px solid currentColor;
    border-block-end: 1.6px solid currentColor;
    box-sizing: border-box;
    transform: translateY(-1px) rotate(-45deg) scale(0.65);
    transition: transform 0.2s ease;
}

.sitools-inspector__details[open] > .sitools-inspector__summary .sitools-inspector__summary-lead::before {
    transform: translateY(-2px) rotate(45deg) scale(0.65);
}

.sitools-inspector__details::details-content {
    interpolate-size: allow-keywords;
    overflow: clip;
    contain: layout;
}

.sitools-inspector__details:not([open])::details-content {
    block-size: 0;
}

@media (prefers-reduced-motion: no-preference) {
    .sitools-inspector__details::details-content {
        transition: block-size 0.22s ease, content-visibility 0.22s ease allow-discrete;
    }
}

.sitools-inspector__code-bar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding: 0 12px 6px;
}

.sitools-inspector__code-wrap {
    padding: 0 12px 12px;
}

.sitools-inspector__pre {
    margin: 0;
    padding: 10px 12px;
    border-radius: 7px;
    background: rgba(0, 0, 0, 0.045);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    line-height: 1.5;
    max-height: 260px;
    overflow: auto;
    white-space: pre;
    user-select: text;
}

body[q-theme="dark"] .sitools-inspector__pre {
    background: rgba(0, 0, 0, 0.34);
}

.sitools-inspector__loading {
    padding: 36px 12px;
    text-align: center;
    font-size: 13px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.54));
}

body[q-theme="dark"] .sitools-inspector__loading {
    color: rgba(255, 255, 255, 0.56);
}
`;

let copyIdSeq = 1;

function nextCopyTargetId(): string {
    return `sitools-copy-val-${copyIdSeq++}`;
}

function formatChatTypeLabel(chatType: number): string {
    if (chatType === 1) return "私聊 (1)";
    if (chatType === 2) return "群聊 (2)";
    if (chatType === 4) return "频道 (4)";
    if (chatType === 100) return "临时会话 (100)";
    return `会话 (${chatType})`;
}

function formatTimestamp(sec: number): string {
    if (!Number.isFinite(sec) || sec <= 0) {
        return "—";
    }
    const ms = sec > 1e12 ? sec : sec * 1000;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) {
        return String(sec);
    }
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatByteSize(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return "";
    }
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createKvCell(
    label: string,
    value: string,
    options?: { full?: boolean; copyable?: boolean },
): HTMLElement {
    const cell = document.createElement("div");
    cell.className = options?.full
        ? "sitools-inspector__kv sitools-inspector__kv--full"
        : "sitools-inspector__kv";

    const meta = document.createElement("div");
    meta.className = "sitools-inspector__kv-meta";

    const lbl = document.createElement("span");
    lbl.className = "sitools-inspector__kv-label";
    lbl.textContent = label;

    const val = document.createElement("span");
    val.className = "sitools-inspector__kv-val";
    const displayVal = value || "—";
    val.textContent = displayVal;
    val.title = displayVal;

    meta.append(lbl, val);
    cell.append(meta);

    if (options?.copyable && value) {
        const targetId = nextCopyTargetId();
        val.id = targetId;
        val.dataset.copyValue = value;
        cell.append(createCopyControl(targetId, { ariaLabel: `复制 ${label}` }));
    }

    return cell;
}

function createMediaFieldRow(label: string, value: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "sitools-inspector__media-row";

    const k = document.createElement("span");
    k.className = "sitools-inspector__media-key";
    k.textContent = label;

    const v = document.createElement("span");
    v.className = "sitools-inspector__media-val";
    v.textContent = value;
    v.title = value;

    const targetId = nextCopyTargetId();
    v.id = targetId;
    v.dataset.copyValue = value;

    row.append(
        k,
        v,
        createCopyControl(targetId, { ariaLabel: `复制 ${label}` }),
    );
    return row;
}

function toAppImgUrl(filePath: string): string {
    const trimmed = filePath.trim();
    if (!trimmed) {
        return "";
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
        return trimmed;
    }
    const normalized = trimmed.replace(/\\/g, "/");
    const encoded = normalized
        .split("/")
        .map((segment, idx) => (
            idx === 0 && /^[A-Za-z]:$/.test(segment)
                ? segment
                : encodeURIComponent(segment)
        ))
        .join("/");
    return `appimg://${encoded}`;
}

function createThumbnailNode(candidates: string[]): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "sitools-inspector__thumb-wrap";

    const list: string[] = [];
    const seen = new Set<string>();
    for (const raw of candidates) {
        const s = raw.trim();
        if (s && !seen.has(s)) {
            seen.add(s);
            list.push(s);
        }
    }

    const showPlaceholder = (): void => {
        wrap.innerHTML = IMAGE_PLACEHOLDER_SVG;
    };

    if (list.length === 0) {
        showPlaceholder();
        return wrap;
    }

    const img = document.createElement("img");
    img.className = "sitools-inspector__thumb";
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";

    let cursor = 0;
    img.addEventListener("error", () => {
        cursor += 1;
        if (cursor < list.length) {
            img.src = list[cursor]!;
        }
        else {
            img.remove();
            showPlaceholder();
        }
    });
    img.src = list[0]!;
    wrap.append(img);
    return wrap;
}

class MessageInspectorDialogHost {
    private styleHandle: CloverStyleHandle | null = null;
    private releaseCopyHandler: (() => void) | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private bodyEl: HTMLElement | null = null;
    private loadSeq = 0;

    open(
        initial: InspectMessageResult,
        enrichReq: InspectMessageRequest | null,
    ): void {
        this.ensureMounted();
        const dialog = this.dialogEl!;

        const token = ++this.loadSeq;
        const isHydrating = Boolean(
            enrichReq?.needsFullRecord && initial.elements.length === 0,
        );
        this.renderResult(initial, undefined, isHydrating);

        this.dockHandle?.open();

        if (!enrichReq) {
            return;
        }

        // 后台非阻塞补全（完整记录、UIN/UID、图片直链与本地缩略图、商城表情 key），绝不卡住弹窗打开
        void siToolsApi
            .inspectMessage(enrichReq)
            .then(enriched => {
                if (token !== this.loadSeq || !dialog.open) {
                    return;
                }
                const openStates = [...(this.bodyEl?.querySelectorAll("details") ?? [])].map(
                    d => d.open,
                );
                if (!enriched?.ok) {
                    if (isHydrating) {
                        this.renderResult(initial, openStates, false);
                    }
                    return;
                }

                let changed = isHydrating;
                const baseRecord = enriched.fullRecord?.ok ? enriched.fullRecord : initial;
                if (enriched.fullRecord?.ok) {
                    changed = true;
                }

                const initialPreviews = new Map<number, string>();
                for (const img of initial.images) {
                    if (img.previewUrl) {
                        initialPreviews.set(img.index, img.previewUrl);
                    }
                }

                const merged: InspectMessageResult = {
                    ...baseRecord,
                    images: baseRecord.images.map(img => ({
                        ...img,
                        previewUrl: img.previewUrl || initialPreviews.get(img.index),
                    })),
                    marketFaces: baseRecord.marketFaces.map(mf => ({ ...mf })),
                };

                if (enriched.senderUin && !merged.senderUin) {
                    merged.senderUin = enriched.senderUin;
                    changed = true;
                }
                if (enriched.senderUid && !merged.senderUid) {
                    merged.senderUid = enriched.senderUid;
                    changed = true;
                }
                if (enriched.imageUrls) {
                    for (const img of merged.images) {
                        const liveUrl = enriched.imageUrls[img.index];
                        if (liveUrl && liveUrl !== img.url) {
                            img.url = liveUrl;
                            changed = true;
                        }
                    }
                }
                if (enriched.imageThumbUrls) {
                    for (const img of merged.images) {
                        const thumbUrl = enriched.imageThumbUrls[img.index];
                        if (
                            thumbUrl
                            && (!img.previewUrl || img.previewUrl === img.originUrl)
                        ) {
                            img.previewUrl = thumbUrl;
                            changed = true;
                        }
                    }
                }
                if (enriched.marketFaceKeys) {
                    for (const mf of merged.marketFaces) {
                        const liveKey = enriched.marketFaceKeys[mf.index];
                        if (liveKey && liveKey !== mf.key) {
                            mf.key = liveKey;
                            changed = true;
                        }
                    }
                }
                if (changed) {
                    this.renderResult(merged, openStates, false);
                }
            })
            .catch(err => {
                rendererLog.debug(`inspectMessage enrich skipped: ${String(err)}`);
                if (isHydrating && token === this.loadSeq && dialog.open) {
                    const openStates = [...(this.bodyEl?.querySelectorAll("details") ?? [])].map(
                        d => d.open,
                    );
                    this.renderResult(initial, openStates, false);
                }
            });
    }

    dispose(): void {
        this.loadSeq += 1;
        if (this.bodyEl) {
            for (const img of this.bodyEl.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            this.bodyEl.replaceChildren();
        }
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.close();
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.bodyEl = null;
        this.releaseCopyHandler?.();
        this.releaseCopyHandler = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(INSPECTOR_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "record"],
            });
        }
        if (!this.releaseCopyHandler) {
            this.releaseCopyHandler = acquireCopyCommandHandler();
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
        this.bodyEl = null;

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-inspector-dialog";
        dialog.setAttribute("closedby", "any");
        const titleId = "sitools-inspector-dialog-title";
        dialog.setAttribute("aria-labelledby", titleId);

        const card = document.createElement("div");
        card.className = "sitools-inspector__card";

        const head = document.createElement("div");
        head.className = "sitools-inspector__head";

        const title = document.createElement("h2");
        title.id = titleId;
        title.className = "sitools-inspector__title";
        title.textContent = "消息原始信息";

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-inspector__close";
        closeBtn.setAttribute("aria-label", "关闭");
        closeBtn.title = "关闭";
        closeBtn.innerHTML = CLOSE_ICON_SVG;
        closeBtn.addEventListener("click", () => dialog.close());

        head.append(title);

        const body = document.createElement("div");
        body.className = "sitools-inspector__body";

        card.append(closeBtn, head, body);
        dialog.append(card);

        // 兼容不支持 closedby 的浏览器实现点击遮罩关闭
        if (!("closedBy" in HTMLDialogElement.prototype)) {
            dialog.addEventListener("click", ev => {
                if (ev.target !== dialog) {
                    return;
                }
                const rect = dialog.getBoundingClientRect();
                const inside
                    = rect.top <= ev.clientY
                        && ev.clientY <= rect.top + rect.height
                        && rect.left <= ev.clientX
                        && ev.clientX <= rect.left + rect.width;
                if (!inside) {
                    dialog.close();
                }
            });
        }

        document.body.append(dialog);
        this.dialogEl = dialog;
        this.bodyEl = body;
        this.dockHandle = createDockableWindow({
            id: "message-inspector",
            title: "消息原始信息",
            iconSvg: INSPECTOR_DOCK_ICON_SVG,
            element: dialog,
            sideWidth: "520px",
            cornerWidth: "450px",
            onClose: () => dialog.close(),
        });
        this.dockHandle.mountControls({
            floatingIn: card,
            dragHandle: head,
            closeButton: closeBtn,
        });
        dialog.addEventListener("close", () => {
            this.loadSeq += 1;
            this.dockHandle?.notifyClosed();
            for (const img of body.querySelectorAll("img")) {
                img.removeAttribute("src");
            }
            body.replaceChildren();
        });
    }

    private renderResult(
        res: InspectMessageResult,
        detailsOpenStates?: boolean[],
        hydrating = false,
    ): void {
        const body = this.bodyEl;
        if (!body) {
            return;
        }
        body.replaceChildren();

        if (!res.ok) {
            const errEl = document.createElement("div");
            errEl.className = "sitools-inspector__loading";
            errEl.textContent = res.error || "解析消息失败";
            body.append(errEl);
            return;
        }

        // 1. 基础标识信息
        const basicSec = document.createElement("div");
        basicSec.className = "sitools-inspector__section";
        const basicTitle = document.createElement("div");
        basicTitle.className = "sitools-inspector__sec-title";
        basicTitle.textContent = "基础信息";

        const kvGrid = document.createElement("div");
        kvGrid.className = "sitools-inspector__kv-grid";
        kvGrid.append(
            createKvCell("msgId", res.msgId, { full: true, copyable: true }),
            createKvCell("msgSeq", res.msgSeq, { copyable: true }),
            createKvCell("msgRandom", res.msgRandom, { copyable: true }),
            createKvCell("发送者 UIN", res.senderUin, { copyable: true }),
            createKvCell("发送者 UID", res.senderUid, { copyable: true }),
            createKvCell("发送者昵称", res.senderName || "—"),
            createKvCell("发送时间", formatTimestamp(res.msgTime)),
            createKvCell("会话类型", formatChatTypeLabel(res.chatType)),
            createKvCell("会话标识 (peerUid)", res.peerUid, { copyable: true }),
        );
        basicSec.append(basicTitle, kvGrid);
        if (hydrating) {
            const note = document.createElement("div");
            note.className = "sitools-inspector__hydrating";
            note.textContent = "正在补全完整消息信息…";
            basicSec.append(note);
        }
        body.append(basicSec);

        // 2. 商城表情卡片（附带直达「表情详情」按钮）
        if (res.marketFaces.length > 0) {
            const mfSec = document.createElement("div");
            mfSec.className = "sitools-inspector__section";
            const mfTitle = document.createElement("div");
            mfTitle.className = "sitools-inspector__sec-title";
            mfTitle.textContent = `商城表情 (${res.marketFaces.length})`;

            const list = document.createElement("div");
            list.className = "sitools-inspector__media-list";

            for (const mf of res.marketFaces) {
                const card = document.createElement("div");
                card.className = "sitools-inspector__media-card";

                if (mf.previewUrl) {
                    card.append(createThumbnailNode([mf.previewUrl]));
                }

                const info = document.createElement("div");
                info.className = "sitools-inspector__media-info";
                if (mf.faceName) {
                    info.append(createMediaFieldRow("名称", mf.faceName));
                }
                if (mf.itemId > 0) {
                    info.append(createMediaFieldRow("itemId", String(mf.itemId)));
                }
                if (mf.emojiId) {
                    info.append(createMediaFieldRow("emojiId", mf.emojiId));
                }
                if (mf.key) {
                    info.append(createMediaFieldRow("key", mf.key));
                }
                if (mf.itemId > 0) {
                    const detailBtn = document.createElement("button");
                    detailBtn.type = "button";
                    detailBtn.className = "q-button q-button--primary q-button--small sitools-inspector__link-btn";
                    const detailSpan = document.createElement("span");
                    detailSpan.className = "q-button__slot-warp";
                    detailSpan.textContent = "打开表情详情";
                    detailBtn.append(detailSpan);
                    detailBtn.addEventListener("click", () => {
                        this.dialogEl?.close();
                        openMarketEmojiDetailDialog({
                            itemId: mf.itemId,
                            faceName: mf.faceName || undefined,
                        });
                    });
                    info.append(detailBtn);
                }

                card.append(info);
                list.append(card);
            }
            mfSec.append(mfTitle, list);
            body.append(mfSec);
        }

        // 3. 图片直链卡片
        if (res.images.length > 0) {
            const imgSec = document.createElement("div");
            imgSec.className = "sitools-inspector__section";
            const imgTitle = document.createElement("div");
            imgTitle.className = "sitools-inspector__sec-title";
            imgTitle.textContent = `图片 (${res.images.length})`;

            const list = document.createElement("div");
            list.className = "sitools-inspector__media-list";

            for (const item of res.images) {
                const card = document.createElement("div");
                card.className = "sitools-inspector__media-card";

                const thumbCandidates: string[] = [];
                if (item.previewUrl) {
                    thumbCandidates.push(item.previewUrl);
                }
                if (item.url && item.url.includes("rkey=")) {
                    thumbCandidates.push(item.url);
                }
                if (item.sourcePath) {
                    thumbCandidates.push(toAppImgUrl(item.sourcePath));
                }
                if (item.url) {
                    thumbCandidates.push(item.url);
                }
                card.append(createThumbnailNode(thumbCandidates));

                const info = document.createElement("div");
                info.className = "sitools-inspector__media-info";

                const specs = [
                    item.width && item.height ? `${item.width}×${item.height}` : "",
                    formatByteSize(item.fileSize),
                ]
                    .filter(Boolean)
                    .join(" · ");
                if (specs) {
                    info.append(createMediaFieldRow("规格", specs));
                }
                if (item.url) {
                    info.append(createMediaFieldRow("图片直链", item.url));
                }
                if (item.md5) {
                    info.append(createMediaFieldRow("MD5", item.md5));
                }
                if (item.fileUuid) {
                    info.append(createMediaFieldRow("fileUuid", item.fileUuid));
                }
                if (item.sourcePath) {
                    info.append(createMediaFieldRow("本地路径", item.sourcePath));
                }

                card.append(info);
                list.append(card);
            }
            imgSec.append(imgTitle, list);
            body.append(imgSec);
        }

        // 4. 要素摘要列表
        if (res.elements.length > 0) {
            const elemSec = document.createElement("div");
            elemSec.className = "sitools-inspector__section";
            const elemTitle = document.createElement("div");
            elemTitle.className = "sitools-inspector__sec-title";
            elemTitle.textContent = `消息要素 (${res.elements.length})`;

            const elemList = document.createElement("div");
            elemList.className = "sitools-inspector__elem-list";
            for (const el of res.elements) {
                const row = document.createElement("div");
                row.className = "sitools-inspector__elem-row";

                const badge = document.createElement("span");
                badge.className = "sitools-inspector__badge";
                badge.textContent = `#${el.index} ${el.typeLabel}`;

                const summary = document.createElement("span");
                summary.className = "sitools-inspector__elem-summary";
                summary.textContent = el.summary;
                summary.title = el.summary;

                row.append(badge, summary);
                elemList.append(row);
            }
            elemSec.append(elemTitle, elemList);
            body.append(elemSec);
        }

        // 5. 原生 <details> 折叠区：要素 JSON & 完整原始 JSON
        const accordion = document.createElement("div");
        accordion.className = "sitools-inspector__accordion";

        const buildJsonDetails = (
            label: string,
            jsonText: string,
            openByDefault: boolean,
        ): HTMLDetailsElement => {
            const details = document.createElement("details");
            details.className = "sitools-inspector__details";
            details.open = openByDefault;

            const summary = document.createElement("summary");
            summary.className = "sitools-inspector__summary";

            const lead = document.createElement("span");
            lead.className = "sitools-inspector__summary-lead";
            lead.textContent = label;
            summary.append(lead);

            const preId = nextCopyTargetId();
            const codeBar = document.createElement("div");
            codeBar.className = "sitools-inspector__code-bar";
            codeBar.append(
                createCopyControl(preId, {
                    ariaLabel: `复制 ${label}`,
                    visibleText: "复制 JSON",
                }),
            );

            const codeWrap = document.createElement("div");
            codeWrap.className = "sitools-inspector__code-wrap";
            const pre = document.createElement("pre");
            pre.id = preId;
            pre.className = "sitools-inspector__pre";
            pre.textContent = jsonText;
            codeWrap.append(pre);

            details.append(summary, codeBar, codeWrap);
            return details;
        };

        accordion.append(
            buildJsonDetails(
                "要素结构 (elements JSON)",
                res.elementsJson,
                detailsOpenStates?.[0] ?? false,
            ),
            buildJsonDetails(
                "完整原始消息 (msgRecord JSON)",
                res.rawJson,
                detailsOpenStates?.[1] ?? false,
            ),
        );
        body.append(accordion);
    }
}

let singletonHost: MessageInspectorDialogHost | null = null;

export function openMessageInspectorDialog(
    initial: InspectMessageResult,
    enrichReq: InspectMessageRequest | null,
): void {
    if (!singletonHost) {
        singletonHost = new MessageInspectorDialogHost();
    }
    singletonHost.open(initial, enrichReq);
}

export function disposeMessageInspectorDialogHost(): void {
    singletonHost?.dispose();
    singletonHost = null;
}
