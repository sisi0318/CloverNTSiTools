import type { MessageRecord, MessageSegment } from "@clovernt/sdk";
import type {
    InspectedElementSummary,
    InspectedImageElement,
    InspectedMarketFaceElement,
    InspectMessageEnrichResult,
    InspectMessageRequest,
    InspectMessageResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { BRIDGE_RPC, normalizeNumericId, normalizeUid } from "../../shared";

const NT_LOOKUP_TIMEOUT_MS = 2_500;
const MAX_JSON_OUTPUT_CHARS = 180_000;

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

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    return new Promise(resolve => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(fallback);
            }
        }, ms);

        promise
            .then(val => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    resolve(val);
                }
            })
            .catch(() => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    resolve(fallback);
                }
            });
    });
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

function buildMarketFacePreviewUrl(emojiId: string): string {
    if (emojiId.length < 2) {
        return "";
    }
    const prefix = emojiId.slice(0, 2);
    return `https://gxh.vip.qq.com/club/item/parcel/item/${prefix}/${emojiId}/raw300.gif`;
}

function formatJsonSafe(value: unknown): string {
    try {
        const text = JSON.stringify(
            value,
            (_key, v) => (typeof v === "bigint" ? v.toString() : v),
            2,
        );
        if (!text) {
            return "{}";
        }
        return text.length > MAX_JSON_OUTPUT_CHARS
            ? `${text.slice(0, MAX_JSON_OUTPUT_CHARS)}\n... (已截断)`
            : text;
    }
    catch (err) {
        return `/* 序列化失败: ${String(err)} */`;
    }
}

function extractKeyFromKernelJson(rawJson: string, emojiId: string): string {
    try {
        const parsed: unknown = JSON.parse(rawJson);
        if (!isRecord(parsed)) {
            return "";
        }
        const rawMap = parsed.encryptKeyMap ?? parsed.keyMap ?? parsed;
        if (!isRecord(rawMap)) {
            return "";
        }
        const source = isRecord(rawMap.$map) ? rawMap.$map : rawMap;
        const val = source[emojiId];
        return typeof val === "string" ? val.trim() : "";
    }
    catch {
        return "";
    }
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

function summarizeRawElement(el: Record<string, unknown>, elementType: number): string {
    if (elementType === 1 && isRecord(el.textElement)) {
        const content = asStr(el.textElement.content);
        return content.length > 100 ? `${content.slice(0, 100)}…` : (content || "(空文本)");
    }
    if (elementType === 2 && isRecord(el.picElement)) {
        const pe = el.picElement;
        const w = asInt(pe.picWidth);
        const h = asInt(pe.picHeight);
        return `${asStr(pe.fileName) || "图片"}${w && h ? ` (${w}×${h})` : ""}`;
    }
    if (elementType === 3 && isRecord(el.fileElement)) {
        return `${asStr(el.fileElement.fileName) || "文件"} (${asInt(el.fileElement.fileSize)} B)`;
    }
    if (elementType === 4 && isRecord(el.pttElement)) {
        const ptt = el.pttElement;
        const txt = asStr(ptt.text);
        const base = `语音 ${asInt(ptt.duration)}s · ${asStr(ptt.fileName || ptt.fileUuid || ptt.filePath)}`;
        return txt ? `${base} · 「${txt.slice(0, 40)}」` : base;
    }
    if (elementType === 5 && isRecord(el.videoElement)) {
        return `视频 ${asInt(el.videoElement.fileTime)}s · ${asStr(el.videoElement.fileName)}`;
    }
    if (elementType === 6 && isRecord(el.faceElement)) {
        return `faceIndex=${asInt(el.faceElement.faceIndex)} ${asStr(el.faceElement.faceText)}`.trim();
    }
    if (elementType === 7 && isRecord(el.replyElement)) {
        return `回复 seq=${asStr(el.replyElement.replayMsgSeq || el.replyElement.replyMsgSeq)}`;
    }
    if (elementType === 11 && isRecord(el.marketFaceElement)) {
        const mf = el.marketFaceElement;
        return `${asStr(mf.faceName) || "商城表情"} · pack=${asInt(mf.emojiPackageId)} · id=${asStr(mf.emojiId)}`;
    }
    if (elementType === 16 && isRecord(el.multiForwardMsgElement)) {
        return `resId=${asStr(el.multiForwardMsgElement.resId) || "(无)"}`;
    }
    return `elementType=${elementType}`;
}

function buildResultFromRawNtMsg(raw: Record<string, unknown>): InspectMessageResult {
    const chatType = asInt(raw.chatType);
    const peerUid = asStr(raw.peerUid || raw.peerUin);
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
            summary: summarizeRawElement(entry, elementType),
        });

        if (isRecord(entry.picElement)) {
            const pe = entry.picElement;
            const originUrl = normalizeImageOriginUrl(asStr(pe.originImageUrl));
            images.push({
                index: idx,
                elementId,
                fileName: asStr(pe.fileName),
                md5: asStr(pe.md5HexStr),
                fileUuid: asStr(pe.fileUuid),
                width: asInt(pe.picWidth),
                height: asInt(pe.picHeight),
                fileSize: asInt(pe.fileSize),
                sourcePath: extractLocalPicPath(pe),
                url: originUrl,
                originUrl,
            });
        }

        if (isRecord(entry.marketFaceElement)) {
            const mf = entry.marketFaceElement;
            const itemId = asInt(mf.emojiPackageId ?? mf.epId ?? mf.packageId);
            const emojiId = asStr(mf.emojiId);
            marketFaces.push({
                index: idx,
                elementId,
                itemId,
                emojiId,
                faceName: asStr(mf.faceName || mf.summary),
                key: asStr(mf.key),
                previewUrl: buildMarketFacePreviewUrl(emojiId),
            });
        }
    }

    return {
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
    };
}

function buildResultFromSdkRecord(rec: MessageRecord): InspectMessageResult {
    const segs: MessageSegment[] = Array.isArray(rec.segments) ? rec.segments : [];
    const images: InspectedImageElement[] = [];
    const marketFaces: InspectedMarketFaceElement[] = [];
    const elements: InspectedElementSummary[] = [];

    for (let idx = 0; idx < segs.length; idx += 1) {
        const s = segs[idx]!;
        const extra = s.extra || {};
        const t = (s.type || "").toLowerCase();

        if (t === "image" || t === "pic") {
            const url = normalizeImageOriginUrl(s.url || "");
            images.push({
                index: idx,
                elementId: extra.elementId || "",
                fileName: s.name || extra.fileName || "",
                md5: s.md5 || extra.md5 || "",
                fileUuid: s.id || extra.fileUuid || "",
                width: Number(s.width) || 0,
                height: Number(s.height) || 0,
                fileSize: Number(s.size) || 0,
                sourcePath: s.file || "",
                url,
                originUrl: url,
            });
            elements.push({
                index: idx,
                elementId: extra.elementId || "",
                elementType: 2,
                typeLabel: "图片",
                summary: `${s.name || "图片"}${s.width && s.height ? ` (${s.width}×${s.height})` : ""}`,
            });
        }
        else if (t === "marketface" || t === "market_face" || t === "mface") {
            const itemId = asInt(
                extra.emojiPackageId
                || extra.packageId
                || extra.epId
                || s.width
                || s.subType,
            );
            const emojiId = (s.id || extra.emojiId || "").trim();
            const key = (extra.key || s.md5 || "").trim();
            const faceName = (s.summary || s.name || extra.faceName || "").trim();
            marketFaces.push({
                index: idx,
                elementId: extra.elementId || "",
                itemId,
                emojiId,
                faceName,
                key,
                previewUrl: buildMarketFacePreviewUrl(emojiId),
            });
            elements.push({
                index: idx,
                elementId: extra.elementId || "",
                elementType: 11,
                typeLabel: "商城表情",
                summary: `${faceName || "商城表情"} · pack=${itemId} · id=${emojiId}`,
            });
        }
        else if (t === "record" || t === "ptt" || t === "voice") {
            elements.push({
                index: idx,
                elementId: extra.elementId || "",
                elementType: 4,
                typeLabel: "语音",
                summary: `语音 ${Number(s.duration) || 0}s · ${s.name || s.id || s.file || ""}`,
            });
        }
        else if (t === "file") {
            elements.push({
                index: idx,
                elementId: extra.elementId || "",
                elementType: 3,
                typeLabel: "文件",
                summary: `${s.name || "文件"} (${Number(s.size) || 0} B)`,
            });
        }
        else {
            elements.push({
                index: idx,
                elementId: extra.elementId || "",
                elementType: 0,
                typeLabel: s.type || "要素",
                summary: s.text || s.summary || s.name || s.id || s.type || "",
            });
        }
    }

    return {
        ok: true,
        msgId: rec.msgId || "",
        msgSeq: rec.msgSeq ? rec.msgSeq.toString() : "",
        msgRandom: rec.msgRandom ? rec.msgRandom.toString() : "",
        msgTime: Number(rec.timestamp) || 0,
        chatType: Number(rec.chatType) || 0,
        peerUid: rec.peerUid || normalizeNumericId(rec.groupId || rec.peerUin),
        peerName: rec.groupName || "",
        senderUin: normalizeNumericId(rec.senderUin),
        senderUid: normalizeUid(rec.senderUid),
        senderName: (rec.senderCard || rec.senderName || normalizeNumericId(rec.senderUin)).trim(),
        images,
        marketFaces,
        elements,
        elementsJson: formatJsonSafe(segs),
        rawJson: formatJsonSafe(rec),
    };
}

function isAllowedLocalThumbPath(rawPath: string, dataDir: string): boolean {
    if (!rawPath || !path.isAbsolute(rawPath)) {
        return false;
    }
    const resolved = path.resolve(rawPath);
    const lower = resolved.toLowerCase();
    const tmpLower = path.resolve(os.tmpdir()).toLowerCase();
    const dataLower = dataDir ? path.resolve(dataDir).toLowerCase() : "";
    return (
        lower.startsWith(`${tmpLower}${path.sep}`)
        || (Boolean(dataLower) && lower.startsWith(`${dataLower}${path.sep}`))
        || /[\\/](?:tencent files|nt_qq|qq|nt_data|pic|image|thumb|cache)[\\/]/i.test(resolved)
    );
}

async function buildLocalImageThumbDataUrl(filePath: string): Promise<string> {
    if (!filePath) {
        return "";
    }
    try {
        const st = await fs.promises.stat(filePath);
        if (!st.isFile() || st.size <= 0 || st.size > 32 * 1024 * 1024) {
            return "";
        }
        const electronMod = await import("electron");
        const img = electronMod.nativeImage.createFromPath(filePath);
        if (img.isEmpty()) {
            return "";
        }
        const size = img.getSize();
        const maxSide = 128;
        const resized = size.width > maxSide || size.height > maxSide
            ? img.resize(
                    size.width >= size.height
                        ? { width: maxSide }
                        : { height: maxSide },
                )
            : img;
        return resized.toDataURL();
    }
    catch {
        return "";
    }
}

export class MessageInspectorFeature implements MainFeature {
    readonly id = "message-inspector";

    private env!: MainFeatureEnv;

    init(env: MainFeatureEnv): void {
        this.env = env;

        env.ctx.bridge.handle(
            BRIDGE_RPC.INSPECT_MESSAGE,
            async (req: InspectMessageRequest): Promise<InspectMessageEnrichResult> =>
                this.enrichMessage(req),
            { exposure: "renderer" },
        );
    }

    private async fetchFullRecordFromMain(
        chatType: number,
        peerUid: string,
        guildId: string,
        msgId: string,
    ): Promise<InspectMessageResult | null> {
        const { ctx } = this.env;
        if (!msgId) {
            return null;
        }

        // 1. 优先用内核 MsgService.getMsgsByMsgId 拉取最完整的原始 NT msgRecord
        if (peerUid && chatType > 0) {
            const rawJson = await withTimeout(
                ctx.nt.invokeKernel(
                    "MsgService",
                    "getMsgsByMsgId",
                    JSON.stringify([{ chatType, peerUid, guildId }, [msgId]]),
                ),
                NT_LOOKUP_TIMEOUT_MS,
                "",
            );
            if (rawJson) {
                try {
                    const parsed: unknown = JSON.parse(rawJson);
                    const msgList = isRecord(parsed) && Array.isArray(parsed.msgList)
                        ? parsed.msgList
                        : Array.isArray(parsed)
                            ? parsed
                            : [];
                    const first = msgList[0];
                    if (isRecord(first) && (Array.isArray(first.elements) || first.msgSeq)) {
                        return buildResultFromRawNtMsg(first);
                    }
                }
                catch {}
            }
        }

        // 2. 回退到 SDK nt.msg.getMessage / getMessageByRawId
        if (peerUid && chatType > 0) {
            const rec = await withTimeout<MessageRecord | null>(
                ctx.nt.msg.getMessage({ chatType, peerUid, guildId }, msgId),
                NT_LOOKUP_TIMEOUT_MS,
                null,
            );
            if (rec && rec.msgId) {
                return buildResultFromSdkRecord(rec);
            }
        }

        const byRaw = await withTimeout<MessageRecord | null>(
            ctx.nt.msg.getMessageByRawId(msgId),
            NT_LOOKUP_TIMEOUT_MS,
            null,
        );
        if (byRaw && byRaw.msgId) {
            return buildResultFromSdkRecord(byRaw);
        }

        return null;
    }

    private async resolveImageUrlAndThumb(
        fileUuid: string,
        md5: string,
        isGroup: boolean,
        originUrl: string,
        sourcePath: string,
        needThumb: boolean,
    ): Promise<{ url: string; thumbUrl: string }> {
        const { ctx } = this.env;
        let url = originUrl;
        let localPath = sourcePath;

        const keys = [fileUuid, md5].filter(Boolean);
        for (const key of keys) {
            const liveUrl = await withTimeout(
                ctx.nt.file.getImageUrl(key, isGroup),
                NT_LOOKUP_TIMEOUT_MS,
                "",
            );
            if (typeof liveUrl === "string" && liveUrl.trim().startsWith("http")) {
                url = liveUrl.trim();
                break;
            }
        }

        if (!localPath || !url.includes("rkey=")) {
            for (const key of keys) {
                const info = await withTimeout(
                    ctx.nt.file.getImageInfo(key),
                    NT_LOOKUP_TIMEOUT_MS,
                    null,
                );
                if (info) {
                    if (info.url && info.url.startsWith("http")) {
                        url = info.url;
                    }
                    if (!localPath && info.path) {
                        localPath = info.path;
                    }
                    break;
                }
            }
        }

        const thumbUrl = needThumb && localPath
            ? await buildLocalImageThumbDataUrl(localPath)
            : "";

        return { url, thumbUrl };
    }

    private async resolveMarketFaceKey(itemId: number, emojiId: string): Promise<string> {
        if (itemId <= 0 || !emojiId) {
            return "";
        }
        const rawJson = await withTimeout(
            this.env.ctx.nt.invokeKernel(
                "MsgService",
                "getMarketEmoticonEncryptKeys",
                JSON.stringify([itemId, [emojiId]]),
            ),
            NT_LOOKUP_TIMEOUT_MS,
            "",
        );
        return rawJson ? extractKeyFromKernelJson(rawJson, emojiId) : "";
    }

    private async enrichMessage(
        req: InspectMessageRequest,
    ): Promise<InspectMessageEnrichResult> {
        const { ctx } = this.env;
        const chatType = asInt(req?.chatType);
        const peerUid = asStr(req?.peerUid);
        const guildId = asStr(req?.guildId);
        const msgId = asStr(req?.msgId);
        const isGroup = chatType === 2;

        let fullRecord: InspectMessageResult | undefined;
        if (req?.needsFullRecord && msgId) {
            const fetched = await this.fetchFullRecordFromMain(
                chatType,
                peerUid,
                guildId,
                msgId,
            );
            if (fetched) {
                fullRecord = fetched;
            }
        }

        let senderUin = normalizeNumericId(fullRecord?.senderUin || req?.senderUin);
        let senderUid = normalizeUid(fullRecord?.senderUid || req?.senderUid);

        const tasks: Promise<void>[] = [];

        if (!senderUin && senderUid) {
            try {
                senderUin = normalizeNumericId(ctx.nt.user.getCachedUin(senderUid));
            }
            catch {}
            if (!senderUin) {
                tasks.push(
                    withTimeout(ctx.nt.user.resolveUin(senderUid), NT_LOOKUP_TIMEOUT_MS, 0n)
                        .then(val => {
                            const resolved = normalizeNumericId(val);
                            if (resolved) {
                                senderUin = resolved;
                            }
                        }),
                );
            }
        }

        if (!senderUid && senderUin) {
            try {
                senderUid = normalizeUid(ctx.nt.user.getCachedUid(senderUin));
            }
            catch {}
            if (!senderUid) {
                tasks.push(
                    withTimeout(ctx.nt.user.resolveUid(senderUin), NT_LOOKUP_TIMEOUT_MS, "")
                        .then(val => {
                            const resolved = normalizeUid(val);
                            if (resolved) {
                                senderUid = resolved;
                            }
                        }),
                );
            }
        }

        const imageUrls: Record<number, string> = {};
        const imageThumbUrls: Record<number, string> = {};
        const imgQueries = fullRecord
            ? fullRecord.images.map(img => ({
                    index: img.index,
                    fileUuid: img.fileUuid,
                    md5: img.md5,
                    originUrl: img.originUrl,
                    sourcePath: img.sourcePath,
                    hasDomPreview: Boolean(img.previewUrl),
                }))
            : (Array.isArray(req?.images) ? req.images : []);

        const fromTrustedRecord = Boolean(fullRecord);
        for (const item of imgQueries.slice(0, 12)) {
            const rawSourcePath = item.sourcePath || "";
            const safeSourcePath = fromTrustedRecord || isAllowedLocalThumbPath(rawSourcePath, ctx.dataDir)
                ? rawSourcePath
                : "";
            tasks.push(
                this.resolveImageUrlAndThumb(
                    item.fileUuid || "",
                    item.md5 || "",
                    isGroup,
                    item.originUrl || "",
                    safeSourcePath,
                    !item.hasDomPreview,
                ).then(({ url, thumbUrl }) => {
                    if (url) {
                        imageUrls[item.index] = url;
                    }
                    if (thumbUrl) {
                        imageThumbUrls[item.index] = thumbUrl;
                    }
                }),
            );
        }

        const marketFaceKeys: Record<number, string> = {};
        const mfQueries = fullRecord
            ? fullRecord.marketFaces
                    .filter(mf => !mf.key && mf.itemId > 0 && mf.emojiId)
                    .map(mf => ({ index: mf.index, itemId: mf.itemId, emojiId: mf.emojiId }))
            : (Array.isArray(req?.marketFaces) ? req.marketFaces : []);

        for (const mf of mfQueries.slice(0, 12)) {
            if (mf.itemId > 0 && mf.emojiId) {
                tasks.push(
                    this.resolveMarketFaceKey(mf.itemId, mf.emojiId).then(key => {
                        if (key) {
                            marketFaceKeys[mf.index] = key;
                        }
                    }),
                );
            }
        }

        await Promise.all(tasks);

        if (fullRecord) {
            if (senderUin && !fullRecord.senderUin) {
                fullRecord.senderUin = senderUin;
            }
            if (senderUid && !fullRecord.senderUid) {
                fullRecord.senderUid = senderUid;
            }
            for (const img of fullRecord.images) {
                if (imageUrls[img.index]) {
                    img.url = imageUrls[img.index]!;
                }
                if (imageThumbUrls[img.index] && !img.previewUrl) {
                    img.previewUrl = imageThumbUrls[img.index]!;
                }
            }
            for (const mf of fullRecord.marketFaces) {
                if (marketFaceKeys[mf.index] && !mf.key) {
                    mf.key = marketFaceKeys[mf.index]!;
                }
            }
        }

        return {
            ok: true,
            fullRecord,
            senderUin: senderUin || undefined,
            senderUid: senderUid || undefined,
            imageUrls: Object.keys(imageUrls).length > 0 ? imageUrls : undefined,
            imageThumbUrls: Object.keys(imageThumbUrls).length > 0 ? imageThumbUrls : undefined,
            marketFaceKeys: Object.keys(marketFaceKeys).length > 0 ? marketFaceKeys : undefined,
        };
    }
}
