import type {
    SynthIdC2paGenAiStatus,
    SynthIdC2paInfo,
    SynthIdC2paStatus,
    SynthIdConfidence,
    SynthIdDetectionData,
    SynthIdHeatmap,
    SynthIdHeatmapLabel,
    SynthIdModality,
    SynthIdQuotaError,
    SynthIdTimeSegment,
} from "../../shared";

import { Buffer } from "node:buffer";
import * as path from "node:path";

export const DEFAULT_FIREBASE_API_KEY = "AIzaSyCjADz3UffE3DF5HZ--7MgVEXrbt6Bgcck";
export const DEFAULT_PUSH_ID = "feeds/szvztmw263lqqp";
export const DEFAULT_SCOTTY_BASIC_AUTH = "Basic amI5dChNbS0qNjFlczJJVzpyZyRHNUp1QENpV29OJVNS";
export const DEFAULT_SYNTHID_UA
    = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";

export const SCOTTY_UPLOAD_URL = "https://content-push.googleapis.com/upload/";
export const BATCHEXECUTE_URL = "https://synthid.com/_/WatermarkApp/data/batchexecute";
export const SYNTHID_RPC_ID = "vZ4jac";
export const SECURETOKEN_URL = "https://securetoken.googleapis.com/v1/token";
export const DROPZONE_PREFIX = "/synthid-demo-drop-zone/ttl_1d/";
export const MAX_SYNTHID_FILE_BYTES = 104_857_600; // 100 MB

export const EXTENSION_MIME_MAP: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".bmp": "image/bmp",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".heic": "image/heic",
    ".heif": "image/heif",
    ".tiff": "image/tiff",
    ".tif": "image/tiff",
    ".gif": "image/gif",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
    ".aac": "audio/aac",
    ".m4a": "audio/mp4",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
};

const ABSTENTION_REASONS: Record<number, [string, string]> = {
    0: ["abstention", "信息不足，无法判定是否包含 SynthID 水印"],
    1: ["empty", "上传的媒体文件为空"],
    2: ["low_resolution", "媒体分辨率过低，无法可靠检测"],
    3: ["not_enough_detail", "画面或内容细节不足，无法承载或检测水印"],
    4: ["low_fps", "视频帧率低于 10 FPS，无法检测"],
    5: ["low_quality", "媒体压缩损耗过大或质量过低"],
    6: ["possible_tampering", "疑似经过篡改/重编辑，或仅局部区域使用了 AI 生成"],
    7: ["media_too_long", "媒体时长超出检测上限"],
    8: ["media_too_short", "媒体时长过短，无法可靠检测"],
};

const CONFIDENCE_ENUM_MAP: Record<number, string> = {
    6: "Very High",
    5: "High",
    4: "Mid",
};

const QUOTA_TYPE_MAP: Record<number, string> = {
    1: "image",
    2: "image_similar",
    3: "audio",
    4: "audio_similar",
    5: "video",
    6: "video_similar",
};

export interface DecodedJwtClaims {
    exp?: number;
    user_id?: string;
    sub?: string;
    email?: string;
}

export function decodeJwtPayload(jwtToken: string): DecodedJwtClaims {
    if (!jwtToken) {
        return {};
    }
    try {
        const parts = jwtToken.split(".");
        if (parts.length < 2) {
            return {};
        }
        const b64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
        const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed as DecodedJwtClaims;
        }
    }
    catch {}
    return {};
}

export function getJwtExpiresAtMs(jwtToken: string): number | undefined {
    const exp = decodeJwtPayload(jwtToken).exp;
    return typeof exp === "number" && Number.isFinite(exp) && exp > 0
        ? Math.trunc(exp * 1000)
        : undefined;
}

export function isJwtExpired(jwtToken: string, skewSeconds = 180): boolean {
    if (!jwtToken) {
        return true;
    }
    const exp = decodeJwtPayload(jwtToken).exp;
    if (typeof exp !== "number" || !Number.isFinite(exp)) {
        return true;
    }
    return Date.now() / 1000 + skewSeconds >= exp;
}

export function normalizePushFilename(value: string): string {
    let cleaned = value.trim();
    if (cleaned.startsWith(DROPZONE_PREFIX)) {
        cleaned = cleaned.slice(DROPZONE_PREFIX.length);
    }
    return cleaned.replace(/^\/+/, "");
}

export function normalizeBgToken(value: unknown): { bgToken: string; extractedIdToken?: string } {
    if (Array.isArray(value)) {
        const extractedIdToken = typeof value[0] === "string" ? value[0].trim() : undefined;
        const bgToken = typeof value[5] === "string" ? value[5].trim() : "";
        return { bgToken, extractedIdToken: extractedIdToken || undefined };
    }
    if (typeof value !== "string") {
        return { bgToken: "" };
    }
    const cleaned = value.trim();
    if (cleaned.startsWith("[")) {
        try {
            const arr = JSON.parse(cleaned);
            if (Array.isArray(arr)) {
                const extractedIdToken = typeof arr[0] === "string" ? arr[0].trim() : undefined;
                const bgToken = typeof arr[5] === "string" ? arr[5].trim() : "";
                return { bgToken, extractedIdToken: extractedIdToken || undefined };
            }
        }
        catch {}
    }
    return { bgToken: cleaned };
}

export function maskPushFilename(pushFilename: string): string {
    if (!pushFilename) {
        return "";
    }
    const parts = pushFilename.split("/");
    if (parts.length >= 4 && parts[0] === "users" && parts[2] === "files") {
        const uid = parts[1] ?? "";
        const fid = parts[3] ?? "";
        const uidShort = uid.length > 8 ? `${uid.slice(0, 4)}…${uid.slice(-4)}` : uid;
        const fidShort = fid.length > 10 ? `${fid.slice(0, 6)}…${fid.slice(-4)}` : fid;
        return `users/${uidShort}/files/${fidShort}`;
    }
    return pushFilename.length > 28
        ? `${pushFilename.slice(0, 14)}…${pushFilename.slice(-10)}`
        : pushFilename;
}

/**
 * 结合魔数头与扩展名推断 MIME，兼容 QQNT 无后缀或错误后缀的缓存图片/视频/音频文件
 */
export function sniffSynthIdMimeType(fileName: string, data: Buffer): string {
    if (data.length >= 12) {
        if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
            return "image/jpeg";
        }
        if (
            data[0] === 0x89
            && data[1] === 0x50
            && data[2] === 0x4e
            && data[3] === 0x47
            && data[4] === 0x0d
            && data[5] === 0x0a
            && data[6] === 0x1a
            && data[7] === 0x0a
        ) {
            return "image/png";
        }
        const ascii4 = data.subarray(0, 4).toString("ascii");
        const ascii8To12 = data.subarray(8, 12).toString("ascii");
        if (ascii4 === "RIFF" && ascii8To12 === "WEBP") {
            return "image/webp";
        }
        if (ascii4 === "RIFF" && ascii8To12 === "WAVE") {
            return "audio/wav";
        }
        if (ascii4 === "GIF8") {
            return "image/gif";
        }
        if (data[0] === 0x42 && data[1] === 0x4d) {
            return "image/bmp";
        }
        if (
            (data[0] === 0x49 && data[1] === 0x49 && data[2] === 0x2a && data[3] === 0x00)
            || (data[0] === 0x4d && data[1] === 0x4d && data[2] === 0x00 && data[3] === 0x2a)
        ) {
            return "image/tiff";
        }
        if (ascii4 === "OggS") {
            return "audio/ogg";
        }
        if (ascii4 === "fLaC") {
            return "audio/flac";
        }
        if (data[0] === 0x1a && data[1] === 0x45 && data[2] === 0xdf && data[3] === 0xa3) {
            return "video/webm";
        }
        if (data.subarray(4, 8).toString("ascii") === "ftyp") {
            const brand = data.subarray(8, 12).toString("ascii").toLowerCase();
            if (brand.startsWith("avif") || brand === "avis") {
                return "image/avif";
            }
            if (brand.startsWith("hei") || brand.startsWith("mif") || brand === "msf1") {
                return "image/heic";
            }
            if (brand === "qt  ") {
                return "video/quicktime";
            }
            const extLower = path.extname(fileName).toLowerCase();
            const ftypBoxLen = Math.min(data.length, data.readUInt32BE(0) || 32);
            const compatBrands = data.subarray(16, Math.min(ftypBoxLen, 64)).toString("ascii").toLowerCase();
            if (
                brand === "m4a "
                || brand === "m4b "
                || extLower === ".m4a"
                || compatBrands.includes("m4a ")
            ) {
                return "audio/mp4";
            }
            return "video/mp4";
        }
        if (
            data.subarray(0, 3).toString("ascii") === "ID3"
            || (data[0] === 0xff && (data[1]! & 0xe0) === 0xe0)
        ) {
            // MP3 vs AAC ADTS
            if ((data[0] === 0xff) && ((data[1]! & 0xf6) === 0xf0)) {
                return "audio/aac";
            }
            return "audio/mpeg";
        }
    }

    const ext = path.extname(fileName).toLowerCase();
    return EXTENSION_MIME_MAP[ext] ?? "";
}

export function getModalityFromMime(mimeType: string): SynthIdModality | null {
    const prefix = mimeType.split("/")[0]?.toLowerCase();
    if (prefix === "image" || prefix === "audio" || prefix === "video") {
        return prefix;
    }
    return null;
}

function parseQuotaError(payload: unknown[]): SynthIdQuotaError | undefined {
    const container = payload[6];
    if (!Array.isArray(container) || container.length === 0) {
        return undefined;
    }
    const info = container[0];
    if (!Array.isArray(info)) {
        return undefined;
    }
    const typeCode = typeof info[2] === "number" ? info[2] : undefined;
    const dur = Array.isArray(info[3]) ? info[3] : [];
    const retryAfterSeconds = typeof dur[0] === "number" && Number.isFinite(dur[0])
        ? Math.max(0, Math.trunc(dur[0]))
        : 0;
    return {
        typeCode,
        mediaType: (typeCode !== undefined ? QUOTA_TYPE_MAP[typeCode] : undefined) ?? "unknown",
        retryAfterSeconds,
    };
}

function parseConfidence(entry: unknown[]): SynthIdConfidence | undefined {
    const rawFpRate = typeof entry[3] === "number" && Number.isFinite(entry[3])
        ? entry[3]
        : undefined;
    const enumCode = typeof entry[12] === "number" && Number.isFinite(entry[12])
        ? entry[12]
        : undefined;
    if (rawFpRate === undefined && enumCode === undefined) {
        return undefined;
    }
    let level = enumCode !== undefined ? CONFIDENCE_ENUM_MAP[enumCode] : undefined;
    let scorePercent: number | undefined;
    if (rawFpRate !== undefined) {
        scorePercent = 100 - rawFpRate;
        if (!level) {
            if (scorePercent >= 99.999) {
                level = "Very High";
            }
            else if (scorePercent >= 99.9) {
                level = "High";
            }
            else if (scorePercent >= 99.7) {
                level = "Mid";
            }
        }
    }
    return {
        level,
        scorePercent,
        rawFpRate,
        enumCode,
    };
}

function parseHeatmap(entry: unknown[]): SynthIdHeatmap | undefined {
    const logits = entry[6];
    if (!Array.isArray(logits) || logits.length === 0) {
        return undefined;
    }
    const n = logits.length;
    const gridSize = Math.floor(Math.sqrt(n));
    const probsFlat = logits.map(v => {
        const x = typeof v === "number" && Number.isFinite(v) ? v : 0;
        return 1 / (1 + Math.exp(-x));
    });
    const labelsFlat: SynthIdHeatmapLabel[] = probsFlat.map(p =>
        p > 0.8 ? "detected" : p < 0.2 ? "not_detected" : "uncertain",
    );

    const probabilities: number[][] = [];
    const labels: SynthIdHeatmapLabel[][] = [];
    if (gridSize * gridSize === n && gridSize > 0) {
        for (let r = 0; r < gridSize; r += 1) {
            probabilities.push(probsFlat.slice(r * gridSize, (r + 1) * gridSize));
            labels.push(labelsFlat.slice(r * gridSize, (r + 1) * gridSize));
        }
    }
    else {
        probabilities.push(probsFlat);
        labels.push(labelsFlat);
    }

    return { gridSize, probabilities, labels };
}

function parseSegments(raw: unknown): SynthIdTimeSegment[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const out: SynthIdTimeSegment[] = [];
    for (const seg of raw) {
        if (!Array.isArray(seg)) {
            continue;
        }
        const startSec = typeof seg[0] === "number" && Number.isFinite(seg[0]) ? seg[0] : 0;
        const endSec = typeof seg[1] === "number" && Number.isFinite(seg[1]) ? seg[1] : 0;
        out.push({ startSec, endSec });
    }
    return out;
}

function parseC2paInfo(raw: unknown): SynthIdC2paInfo | undefined {
    if (!Array.isArray(raw) || raw.length === 0) {
        return undefined;
    }
    const statusMap: Record<number, SynthIdC2paStatus> = {
        1: "detected",
        2: "not_detected",
        3: "invalid",
        0: "error",
    };
    const statusCode = typeof raw[0] === "number" ? raw[0] : -1;
    const status = statusMap[statusCode];
    if (!status) {
        return undefined;
    }
    const company = typeof raw[1] === "string" && raw[1].trim() ? raw[1].trim() : undefined;
    const system = typeof raw[2] === "string" && raw[2].trim() ? raw[2].trim() : undefined;
    const genAiMap: Record<number, SynthIdC2paGenAiStatus> = {
        0: "unknown",
        1: "no",
        2: "created",
        3: "altered",
    };
    const genAiStatus = typeof raw[4] === "number" ? genAiMap[raw[4]] : undefined;
    let timestamp: string | undefined;
    if (Array.isArray(raw[5]) && typeof raw[5][0] === "number" && raw[5][0] > 0) {
        const ms = raw[5][0] * 1000 + (typeof raw[5][1] === "number" ? Math.trunc(raw[5][1] / 1e6) : 0);
        const dt = new Date(ms);
        if (Number.isFinite(dt.getTime())) {
            timestamp = dt.toISOString();
        }
    }
    return {
        status,
        company,
        system,
        genAiStatus,
        timestamp,
    };
}

export class SynthIdRpcError extends Error {
    constructor(
        message: string,
        public readonly grpcCode?: number,
    ) {
        super(message);
        this.name = "SynthIdRpcError";
    }
}

export function parseBatchExecuteResponse(
    rawText: string,
    meta: {
        modality: SynthIdModality;
        mimeType: string;
        fileName: string;
        fileSize: number;
    },
): SynthIdDetectionData {
    let cleaned = rawText.trimStart();
    if (cleaned.startsWith(")]}'")) {
        cleaned = cleaned.slice(4).trimStart();
    }

    let wrbEntry: unknown[] | null = null;
    for (const rawLine of cleaned.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line.startsWith("[")) {
            continue;
        }
        try {
            const parsedLine = JSON.parse(line);
            if (Array.isArray(parsedLine)) {
                for (const item of parsedLine) {
                    if (
                        Array.isArray(item)
                        && item.length >= 3
                        && item[0] === "wrb.fr"
                        && (item[1] === SYNTHID_RPC_ID || item[1] === "TZRKo")
                    ) {
                        wrbEntry = item;
                        break;
                    }
                }
            }
            if (wrbEntry) {
                break;
            }
        }
        catch {}
    }

    if (!wrbEntry) {
        throw new SynthIdRpcError(`未在 SynthID 响应中找到 ${SYNTHID_RPC_ID} 结果帧`);
    }

    const payloadStr = wrbEntry[2];
    const errorExt = wrbEntry.length > 5 ? wrbEntry[5] : null;
    if (typeof payloadStr !== "string") {
        const grpcCode = Array.isArray(errorExt) && typeof errorExt[0] === "number"
            ? errorExt[0]
            : undefined;
        const hintMap: Record<number, string> = {
            3: "请求参数无效或缺失 bg_token",
            7: "bg_token 签名与 push_filename 不匹配，请重新从浏览器提取配置",
            13: "临时上传文件已失效或服务端内部错误，请重试",
            16: "Firebase id_token 无效或已过期",
        };
        const detail = grpcCode !== undefined && hintMap[grpcCode]
            ? hintMap[grpcCode]
            : `SynthID RPC 错误：${JSON.stringify(errorExt)}`;
        throw new SynthIdRpcError(detail, grpcCode);
    }

    const rawPayload: unknown = JSON.parse(payloadStr);
    if (!Array.isArray(rawPayload)) {
        throw new SynthIdRpcError("SynthID 响应体格式异常");
    }

    // vZ4jac 将原检测结果包裹在 rawPayload[0]，并在 rawPayload[1] 附带 C2PA 内容凭证
    const isWrappedV2 = Array.isArray(rawPayload[0]);
    const payload: unknown[] = isWrappedV2 ? (rawPayload[0] as unknown[]) : rawPayload;
    const c2pa = isWrappedV2 ? parseC2paInfo(rawPayload[1]) : undefined;

    const result: SynthIdDetectionData = {
        modality: meta.modality,
        mimeType: meta.mimeType,
        fileName: meta.fileName,
        fileSize: meta.fileSize,
        status: "unknown",
        detected: false,
        audioSegments: [],
        videoSegments: [],
        ...(c2pa ? { c2pa } : {}),
    };

    const quotaError = parseQuotaError(payload);
    if (quotaError) {
        result.status = "quota_exceeded";
        result.quotaError = quotaError;
        return result;
    }

    const resultsList = Array.isArray(payload[4]) ? payload[4] : [];
    const entry = Array.isArray(resultsList[0]) ? resultsList[0] : null;
    if (!entry) {
        return result;
    }

    const statusCode = typeof entry[0] === "number" ? entry[0] : undefined;
    result.statusCode = statusCode;

    if (statusCode === 3) {
        result.status = "detected";
        result.detected = true;
        const provType = entry[10];
        const partnerName = typeof entry[11] === "string" && entry[11].trim()
            ? entry[11].trim()
            : undefined;
        if (provType === 2) {
            result.providerType = "partner";
            result.partner = partnerName ?? "partner";
        }
        else {
            result.providerType = "google";
            result.partner = partnerName ?? "google";
        }
    }
    else if (statusCode === 2) {
        result.status = "not_detected";
    }
    else if (statusCode === 1) {
        result.status = "uncertain";
        const absCode = typeof entry[9] === "number" ? entry[9] : 0;
        const [reasonKeyRaw, reasonMsg] = ABSTENTION_REASONS[absCode] ?? ABSTENTION_REASONS[0]!;
        const reasonKey = absCode === 7 ? `${meta.modality}_too_long` : reasonKeyRaw;
        result.abstentionCode = absCode;
        result.abstentionReason = reasonKey;
        result.abstentionMessage = reasonMsg;
    }

    result.confidence = parseConfidence(entry);
    result.heatmap = parseHeatmap(entry);

    if (Array.isArray(entry[1])) {
        result.audioSegments = parseSegments(entry[1]);
    }

    if (Array.isArray(entry[7])) {
        result.audioSegments = parseSegments(entry[7][0]);
        result.videoSegments = parseSegments(entry[7][1]);
        result.hasAudioTrack = Boolean(entry[7][2]);
    }

    return result;
}
