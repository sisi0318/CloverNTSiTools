import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type {
    InspectedElementSummary,
    InspectedImageElement,
    InspectedMarketFaceElement,
    InspectMessageImageQuery,
    InspectMessageMarketFaceQuery,
    InspectMessageRequest,
    InspectMessageResult,
    MessageInspectorConfig,
    SiToolsConfig,
} from "../../shared";
import type { RendererFeature } from "./types";

import { chat } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId, normalizeUid } from "../../shared";
import { resolveCurrentChatPeer } from "../ui/current-peer";
import {
    disposeMessageInspectorDialogHost,
    openMessageInspectorDialog,
} from "../ui/message-inspector-dialog";
import {
    acquireMessageContextTargetTracker,
    getRawContextTarget,
    isActualMessageBubbleTarget,
    resolveFullMessageRecord,
} from "../ui/message-target";

const MENU_ITEM_ID = "clovernt-sitools:inspect-message";
const MAX_SANITIZE_NODES = 1_500;
const MAX_SANITIZE_DEPTH = 7;
const MAX_ARRAY_ITEMS = 80;
const MAX_OBJECT_KEYS = 80;
const MAX_STRING_LEN = 8_000;
const MAX_JSON_OUTPUT_CHARS = 180_000;

const INSPECT_MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M5.4 4.4L2.2 8L5.4 11.6M10.6 4.4L13.8 8L10.6 11.6M9.1 3.1L6.9 12.9" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const ELEMENT_TYPE_LABELS: Record<number, string> = {
    1: "文本 / @",
    2: "图片",
    3: "文件",
    4: "语音",
    5: "视频",
    6: "系统表情",
    7: "引用回复",
    8: "灰条提示",
    9: "红包 / 钱包",
    10: "Ark 卡片",
    11: "商城表情",
    14: "Markdown",
    16: "合并转发",
    21: "应用消息",
    26: "动态表情",
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asStr(value: unknown): string {
    if (typeof value === "string") {
        return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    if (typeof value === "bigint") {
        return value.toString();
    }
    return "";
}

function asInt(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function unwrapVueRaw<T>(val: T): T {
    let cur: unknown = val;
    for (let guard = 0; guard < 8 && cur && typeof cur === "object"; guard += 1) {
        if (!("__v_raw" in cur)) {
            break;
        }
        const next = (cur as { __v_raw?: unknown }).__v_raw;
        if (!next || next === cur) {
            break;
        }
        cur = next;
    }
    return cur as T;
}

function bytesToHexPreview(bytes: Uint8Array): string {
    const limit = Math.min(bytes.length, 48);
    let hex = "";
    for (let i = 0; i < limit; i += 1) {
        hex += bytes[i]!.toString(16).padStart(2, "0");
    }
    return bytes.length > limit
        ? `Uint8Array(${bytes.length})[${hex}…]`
        : `Uint8Array(${bytes.length})[${hex}]`;
}

function isHostOrFrameworkInternal(obj: object): boolean {
    if (obj === window || obj === document) {
        return true;
    }
    if (typeof Node !== "undefined" && obj instanceof Node) {
        return true;
    }
    if (typeof EventTarget !== "undefined" && obj instanceof EventTarget) {
        return true;
    }
    if ("vnode" in obj && "subTree" in obj) {
        return true;
    }
    return false;
}

function sanitizeValue(
    value: unknown,
    depth: number,
    seen: WeakSet<object>,
    budget: { remaining: number },
): unknown {
    if (value === null || value === undefined) {
        return value;
    }
    const type = typeof value;
    if (type === "string") {
        const s = value as string;
        return s.length > MAX_STRING_LEN
            ? `${s.slice(0, MAX_STRING_LEN)}… (${s.length} chars)`
            : s;
    }
    if (type === "number" || type === "boolean") {
        return value;
    }
    if (type === "bigint") {
        return value.toString();
    }
    if (type === "function" || type === "symbol") {
        return undefined;
    }

    if (budget.remaining <= 0) {
        return "[Truncated]";
    }
    budget.remaining -= 1;

    const raw = unwrapVueRaw(value);
    if (!raw || typeof raw !== "object") {
        return raw;
    }
    if (isHostOrFrameworkInternal(raw)) {
        return "[HostObject]";
    }
    if (raw instanceof Uint8Array) {
        return bytesToHexPreview(raw);
    }
    if (ArrayBuffer.isView(raw)) {
        return bytesToHexPreview(
            new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength),
        );
    }
    if (raw instanceof ArrayBuffer) {
        return bytesToHexPreview(new Uint8Array(raw));
    }
    if (raw instanceof Date) {
        return raw.toISOString();
    }
    if (depth >= MAX_SANITIZE_DEPTH) {
        return Array.isArray(raw) ? `[Array(${raw.length})]` : "[Object]";
    }
    if (seen.has(raw)) {
        return "[Circular]";
    }
    seen.add(raw);

    if (raw instanceof Map) {
        const obj: Record<string, unknown> = {};
        let count = 0;
        for (const [k, v] of raw.entries()) {
            if (count >= MAX_OBJECT_KEYS || budget.remaining <= 0) {
                obj.__truncated__ = `Map(${raw.size})`;
                break;
            }
            const clean = sanitizeValue(v, depth + 1, seen, budget);
            if (clean !== undefined) {
                obj[String(k)] = clean;
                count += 1;
            }
        }
        return obj;
    }

    if (raw instanceof Set) {
        const out: unknown[] = [];
        let count = 0;
        for (const item of raw) {
            if (count >= MAX_ARRAY_ITEMS || budget.remaining <= 0) {
                out.push(`… (+${raw.size - count} items)`);
                break;
            }
            out.push(sanitizeValue(item, depth + 1, seen, budget));
            count += 1;
        }
        return out;
    }

    if (Array.isArray(raw)) {
        const limit = Math.min(raw.length, MAX_ARRAY_ITEMS);
        const out: unknown[] = [];
        for (let i = 0; i < limit; i += 1) {
            if (budget.remaining <= 0) {
                out.push(`… (+${raw.length - i} items)`);
                break;
            }
            out.push(sanitizeValue(raw[i], depth + 1, seen, budget));
        }
        if (raw.length > limit && budget.remaining > 0) {
            out.push(`… (+${raw.length - limit} items)`);
        }
        return out;
    }

    const out: Record<string, unknown> = {};
    const keys = Object.keys(raw as Record<string, unknown>);
    const limit = Math.min(keys.length, MAX_OBJECT_KEYS);
    for (let i = 0; i < limit; i += 1) {
        if (budget.remaining <= 0) {
            out.__truncated__ = `${keys.length - i} more keys`;
            break;
        }
        const key = keys[i]!;
        if (key.startsWith("__v_") || key.startsWith("_")) {
            continue;
        }
        let val: unknown;
        try {
            val = (raw as Record<string, unknown>)[key];
        }
        catch {
            continue;
        }
        const clean = sanitizeValue(val, depth + 1, seen, budget);
        if (clean !== undefined) {
            out[key] = clean;
        }
    }
    return out;
}

function normalizeImageOriginUrl(raw: string): string {
    const s = raw.trim();
    if (!s) {
        return "";
    }
    if (s.startsWith("http://") || s.startsWith("https://")) {
        return s;
    }
    if (s.startsWith("/download?")) {
        return `https://multimedia.nt.qq.com.cn${s}`;
    }
    if (s.startsWith("/")) {
        return `https://gchat.qpic.cn${s}`;
    }
    return s;
}

function extractLocalPicPath(pe: Record<string, unknown>): string {
    const direct = asStr(pe.sourcePath);
    if (direct) {
        return direct;
    }
    const thumb = pe.thumbPath;
    if (thumb instanceof Map) {
        for (const v of thumb.values()) {
            const p = asStr(v);
            if (p) {
                return p;
            }
        }
    }
    else if (isRecord(thumb)) {
        for (const key of ["720", "198", "0", ...Object.keys(thumb)]) {
            const p = asStr(thumb[key]);
            if (p) {
                return p;
            }
        }
    }
    return "";
}

function collectBubbleImagePreviews(el: HTMLElement | null): string[] {
    const rawTarget = getRawContextTarget(el);
    const row = (rawTarget ?? el)?.closest(".ml-item, .message-container");
    if (!row) {
        return [];
    }
    const urls: string[] = [];
    const seen = new Set<string>();
    const imgs = row.querySelectorAll<HTMLImageElement>(
        ".pic-element img, .image-content img, img.image-content",
    );
    for (const img of imgs) {
        if (img.closest(".avatar-span, .q-avatar, .message-container__avatar, [class*=\"market-face\"], .face-element")) {
            continue;
        }
        const src = (img.currentSrc || img.src || "").trim();
        if (!src || seen.has(src)) {
            continue;
        }
        if (img.complete && img.naturalWidth > 0) {
            seen.add(src);
            urls.push(src);
        }
    }
    return urls;
}

function formatJsonSafe(value: unknown): string {
    try {
        const text = JSON.stringify(value, null, 2);
        if (!text) {
            return "{}";
        }
        if (text.length > MAX_JSON_OUTPUT_CHARS) {
            return `${text.slice(0, MAX_JSON_OUTPUT_CHARS)}\n... (已截断，总长度 ${text.length} 字符)`;
        }
        return text;
    }
    catch (err) {
        return `/* 序列化失败: ${String(err)} */`;
    }
}

function summarizeElement(el: Record<string, unknown>, elementType: number): string {
    if (elementType === 1 && isRecord(el.textElement)) {
        const te = el.textElement;
        const atType = asInt(te.atType);
        const content = asStr(te.content);
        if (atType > 0) {
            const atUid = asStr(te.atNtUid || te.atUid);
            return `${content || "@"} (atType=${atType}${atUid ? `, target=${atUid}` : ""})`;
        }
        return content.length > 100 ? `${content.slice(0, 100)}…` : (content || "(空文本)");
    }
    if (elementType === 2 && isRecord(el.picElement)) {
        const pe = el.picElement;
        const w = asInt(pe.picWidth);
        const h = asInt(pe.picHeight);
        const md5 = asStr(pe.md5HexStr);
        return `${asStr(pe.fileName) || "图片"}${w && h ? ` (${w}×${h})` : ""}${md5 ? ` · ${md5.slice(0, 12)}…` : ""}`;
    }
    if (elementType === 3 && isRecord(el.fileElement)) {
        const fe = el.fileElement;
        return `${asStr(fe.fileName) || "文件"} (${asInt(fe.fileSize)} B)`;
    }
    if (elementType === 4 && isRecord(el.pttElement)) {
        const ptt = el.pttElement;
        const txt = asStr(ptt.text);
        const base = `语音 ${asInt(ptt.duration)}s · ${asStr(ptt.fileName || ptt.fileUuid || ptt.filePath)}`;
        return txt ? `${base} · 「${txt.slice(0, 40)}」` : base;
    }
    if (elementType === 5 && isRecord(el.videoElement)) {
        const ve = el.videoElement;
        return `视频 ${asInt(ve.fileTime)}s · ${asStr(ve.fileName || ve.fileUuid)}`;
    }
    if (elementType === 6 && isRecord(el.faceElement)) {
        const fe = el.faceElement;
        return `faceIndex=${asInt(fe.faceIndex)}${asStr(fe.faceText) ? ` ${asStr(fe.faceText)}` : ""}`;
    }
    if (elementType === 7 && isRecord(el.replyElement)) {
        const re = el.replyElement;
        return `回复 seq=${asStr(re.replayMsgSeq || re.replyMsgSeq)} sender=${asStr(re.senderUidStr || re.senderUid)}`;
    }
    if (elementType === 10 && isRecord(el.arkElement)) {
        const raw = asStr(el.arkElement.bytesData);
        return raw.length > 90 ? `${raw.slice(0, 90)}…` : (raw || "Ark JSON");
    }
    if (elementType === 11 && isRecord(el.marketFaceElement)) {
        const mf = el.marketFaceElement;
        return `${asStr(mf.faceName) || "商城表情"} · pack=${asInt(mf.emojiPackageId)} · id=${asStr(mf.emojiId)}`;
    }
    if (elementType === 16 && isRecord(el.multiForwardMsgElement)) {
        const mf = el.multiForwardMsgElement;
        return `resId=${asStr(mf.resId) || "(无)"}`;
    }
    if (elementType === 14 && isRecord(el.markdownElement)) {
        const md = asStr(el.markdownElement.content);
        return md.length > 90 ? `${md.slice(0, 90)}…` : (md || "Markdown");
    }
    return `elementType=${elementType}`;
}

function buildMarketFacePreviewUrl(emojiId: string): string {
    if (emojiId.length < 2) {
        return "";
    }
    const prefix = emojiId.slice(0, 2);
    return `https://gxh.vip.qq.com/club/item/parcel/item/${prefix}/${emojiId}/raw300.gif`;
}

function buildLocalInspectData(
    targetMsg: unknown,
    domPreviewUrls: string[],
): {
    initial: InspectMessageResult;
    enrichReq: InspectMessageRequest | null;
} {
    const safe = sanitizeValue(targetMsg, 0, new WeakSet<object>(), {
        remaining: MAX_SANITIZE_NODES,
    });
    const raw = isRecord(safe) ? safe : {};

    const fallbackPeer = resolveCurrentChatPeer();
    const chatType = asInt(raw.chatType) || fallbackPeer?.chatType || 0;
    const peerUid = asStr(raw.peerUid || raw.peerUin) || fallbackPeer?.peerUid || "";
    const guildId = asStr(raw.guildId) || fallbackPeer?.guildId || "";
    const peerName = asStr(raw.peerName);
    const msgId = asStr(raw.msgId);
    const msgSeq = asStr(raw.msgSeq);
    const msgRandom = asStr(raw.msgRandom);
    const msgTime = asInt(raw.msgTime);
    const senderUin = normalizeNumericId(raw.senderUin);
    const senderUid = normalizeUid(raw.senderUid);
    const senderName = asStr(raw.sendMemberName || raw.sendNickName || senderUin);

    const rawElements = Array.isArray(raw.elements) ? raw.elements : [];
    const images: InspectedImageElement[] = [];
    const marketFaces: InspectedMarketFaceElement[] = [];
    const elements: InspectedElementSummary[] = [];

    const imageQueries: InspectMessageImageQuery[] = [];
    const mfQueries: InspectMessageMarketFaceQuery[] = [];

    for (let idx = 0; idx < rawElements.length; idx += 1) {
        const entry = rawElements[idx];
        if (!isRecord(entry)) {
            continue;
        }
        const elementId = asStr(entry.elementId);
        const elementType = asInt(entry.elementType);
        elements.push({
            index: idx,
            elementId,
            elementType,
            typeLabel: ELEMENT_TYPE_LABELS[elementType] || `类型 ${elementType}`,
            summary: summarizeElement(entry, elementType),
        });

        if (isRecord(entry.picElement)) {
            const pe = entry.picElement;
            const md5 = asStr(pe.md5HexStr);
            const fileUuid = asStr(pe.fileUuid);
            const originUrl = normalizeImageOriginUrl(asStr(pe.originImageUrl));
            const sourcePath = extractLocalPicPath(pe);
            const domPreview = domPreviewUrls[images.length] || "";
            images.push({
                index: idx,
                elementId,
                fileName: asStr(pe.fileName),
                md5,
                fileUuid,
                width: asInt(pe.picWidth),
                height: asInt(pe.picHeight),
                fileSize: asInt(pe.fileSize),
                sourcePath,
                url: originUrl,
                originUrl,
                previewUrl: domPreview || undefined,
            });
            if (fileUuid || md5 || sourcePath) {
                imageQueries.push({
                    index: idx,
                    fileUuid,
                    md5,
                    originUrl,
                    sourcePath: sourcePath || undefined,
                    hasDomPreview: Boolean(domPreview),
                });
            }
        }

        if (isRecord(entry.marketFaceElement)) {
            const mf = entry.marketFaceElement;
            const itemId = asInt(mf.emojiPackageId ?? mf.epId ?? mf.packageId);
            const emojiId = asStr(mf.emojiId);
            const key = asStr(mf.key);
            marketFaces.push({
                index: idx,
                elementId,
                itemId,
                emojiId,
                faceName: asStr(mf.faceName || mf.summary),
                key,
                previewUrl: buildMarketFacePreviewUrl(emojiId),
            });
            if (!key && itemId > 0 && emojiId) {
                mfQueries.push({ index: idx, itemId, emojiId });
            }
        }
    }

    const needsFullRecord = Boolean(
        msgId && (rawElements.length === 0 || !msgSeq || (!senderUin && !senderUid)),
    );

    const needEnrich
        = needsFullRecord
            || (!senderUin && Boolean(senderUid))
            || (!senderUid && Boolean(senderUin))
            || imageQueries.length > 0
            || mfQueries.length > 0;

    return {
        initial: {
            ok: true,
            msgId,
            msgSeq,
            msgRandom,
            msgTime,
            chatType,
            peerUid,
            peerName,
            senderUin,
            senderUid,
            senderName,
            images,
            marketFaces,
            elements,
            elementsJson: formatJsonSafe(rawElements),
            rawJson: formatJsonSafe(raw),
        },
        enrichReq: needEnrich
            ? {
                    chatType,
                    peerUid,
                    guildId: guildId || undefined,
                    msgId: msgId || undefined,
                    needsFullRecord: needsFullRecord || undefined,
                    senderUin: senderUin || undefined,
                    senderUid: senderUid || undefined,
                    images: imageQueries.length > 0 ? imageQueries : undefined,
                    marketFaces: mfQueries.length > 0 ? mfQueries : undefined,
                }
            : null,
    };
}

export class MessageInspectorRendererFeature implements RendererFeature {
    readonly id = "message-inspector-menu";

    private config: MessageInspectorConfig = structuredClone(
        DEFAULT_CONFIG.messageInspector,
    );

    private stopMsgMenu: Cleanup | null = null;
    private releaseContextTracker: (() => void) | null = null;

    init(config: SiToolsConfig): void {
        this.config = config.messageInspector;
        this.releaseContextTracker = acquireMessageContextTargetTracker();

        this.stopMsgMenu = chat.registerMenu(
            "message",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config.enabled) {
                    return null;
                }
                if (!isActualMessageBubbleTarget(el)) {
                    return null;
                }
                const targetMsg = resolveFullMessageRecord(el, message);
                if (!targetMsg) {
                    return null;
                }

                return {
                    id: MENU_ITEM_ID,
                    label: "查看原始信息",
                    icon: INSPECT_MENU_ICON_SVG,
                    onClick: () => {
                        const resolved = resolveFullMessageRecord(el, targetMsg) ?? targetMsg;
                        const domPreviewUrls = collectBubbleImagePreviews(el);
                        const { initial, enrichReq } = buildLocalInspectData(
                            resolved,
                            domPreviewUrls,
                        );
                        openMessageInspectorDialog(initial, enrichReq);
                    },
                };
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.messageInspector;
    }

    dispose(): void {
        this.stopMsgMenu?.();
        this.stopMsgMenu = null;
        this.releaseContextTracker?.();
        this.releaseContextTracker = null;
        disposeMessageInspectorDialogHost();
    }
}
