import * as fs from "node:fs/promises";
import * as path from "node:path";

export const SUPPORTED_SHORT_VIDEO_EXTS = new Set([".mp4", ".m4v"]);

const COMPATIBLE_MP4_BRANDS = new Set([
    "isom",
    "iso2",
    "iso3",
    "iso4",
    "iso5",
    "iso6",
    "mp41",
    "mp42",
    "avc1",
    "m4v ",
    "msnv",
    "f4v ",
    "dash",
    "3gp4",
    "3gp5",
    "3gp6",
    "mp71",
    "qt  ",
]);

const COMPATIBLE_VIDEO_CODECS = new Set([
    "avc1",
    "avc3",
    "hvc1",
    "hev1",
]);

const MAX_MOOV_BYTES = 16 * 1024 * 1024;
const MAX_TOP_LEVEL_BOXES = 256;

export interface Mp4VideoMeta {
    eligible: true;
    size: number;
    durationSec: number;
    width: number;
    height: number;
    codec: string;
}

export interface Mp4VideoRejected {
    eligible: false;
    reason: string;
}

export type Mp4VideoInspectResult = Mp4VideoMeta | Mp4VideoRejected;

interface BoxSlice {
    type: string;
    start: number;
    end: number;
    payloadStart: number;
}

function readAscii4(buf: Buffer, offset: number): string {
    if (offset < 0 || offset + 4 > buf.length) {
        return "";
    }
    return buf.subarray(offset, offset + 4).toString("ascii");
}

function iterateChildBoxes(buf: Buffer, start: number, end: number): BoxSlice[] {
    const out: BoxSlice[] = [];
    let pos = start;
    while (pos + 8 <= end) {
        const size32 = buf.readUInt32BE(pos);
        const type = readAscii4(buf, pos + 4);
        let boxSize = size32;
        let headerSize = 8;
        if (size32 === 1) {
            if (pos + 16 > end) {
                break;
            }
            const bigSize = buf.readBigUInt64BE(pos + 8);
            if (bigSize > BigInt(end - pos)) {
                break;
            }
            boxSize = Number(bigSize);
            headerSize = 16;
        }
        else if (size32 === 0) {
            boxSize = end - pos;
        }
        if (boxSize < headerSize || pos + boxSize > end) {
            break;
        }
        out.push({
            type,
            start: pos,
            end: pos + boxSize,
            payloadStart: pos + headerSize,
        });
        pos += boxSize;
    }
    return out;
}

function parseMvhdDurationSec(buf: Buffer, start: number, end: number): number {
    if (start + 4 > end) {
        return 0;
    }
    const version = buf[start];
    if (version === 0) {
        if (start + 20 > end) {
            return 0;
        }
        const timescale = buf.readUInt32BE(start + 12);
        const duration = buf.readUInt32BE(start + 16);
        return timescale > 0 ? duration / timescale : 0;
    }
    if (version === 1) {
        if (start + 32 > end) {
            return 0;
        }
        const timescale = buf.readUInt32BE(start + 20);
        const duration = Number(buf.readBigUInt64BE(start + 24));
        return timescale > 0 && Number.isFinite(duration) ? duration / timescale : 0;
    }
    return 0;
}

function parseTkhdDimensions(
    buf: Buffer,
    start: number,
    end: number,
): { width: number; height: number } {
    if (start + 4 > end) {
        return { width: 0, height: 0 };
    }
    const version = buf[start];
    const matrixOffset = version === 1 ? start + 52 : start + 40;
    const widthOffset = version === 1 ? start + 88 : start + 76;
    if (widthOffset + 8 > end) {
        return { width: 0, height: 0 };
    }
    const rawWidth = Math.round(buf.readUInt32BE(widthOffset) / 65536);
    const rawHeight = Math.round(buf.readUInt32BE(widthOffset + 4) / 65536);

    // 检测 90° / 270° 旋转矩阵（竖拍手机视频）
    const a = buf.readInt32BE(matrixOffset);
    const b = buf.readInt32BE(matrixOffset + 4);
    const rotated = a === 0 && b !== 0;
    return rotated
        ? { width: rawHeight, height: rawWidth }
        : { width: rawWidth, height: rawHeight };
}

function parseStsdFirstCodec(buf: Buffer, start: number, end: number): string {
    // FullBox: version(1) + flags(3) + entry_count(4) + SampleEntry(size(4) + format(4))
    if (start + 16 > end) {
        return "";
    }
    const entryCount = buf.readUInt32BE(start + 4);
    if (entryCount < 1) {
        return "";
    }
    return readAscii4(buf, start + 12).toLowerCase();
}

function parseMoovVideoInfo(moov: Buffer): {
    durationSec: number;
    width: number;
    height: number;
    codec: string;
} {
    const children = iterateChildBoxes(moov, 0, moov.length);
    let durationSec = 0;
    let width = 0;
    let height = 0;
    let codec = "";

    for (const child of children) {
        if (child.type === "mvhd") {
            durationSec = parseMvhdDurationSec(moov, child.payloadStart, child.end);
            continue;
        }
        if (child.type !== "trak") {
            continue;
        }
        const trakBoxes = iterateChildBoxes(moov, child.payloadStart, child.end);
        const tkhd = trakBoxes.find(b => b.type === "tkhd");
        const mdia = trakBoxes.find(b => b.type === "mdia");
        if (!mdia) {
            continue;
        }
        const mdiaBoxes = iterateChildBoxes(moov, mdia.payloadStart, mdia.end);
        const hdlr = mdiaBoxes.find(b => b.type === "hdlr");
        if (!hdlr || hdlr.payloadStart + 12 > hdlr.end) {
            continue;
        }
        const handlerType = readAscii4(moov, hdlr.payloadStart + 8);
        if (handlerType !== "vide") {
            continue;
        }
        const minf = mdiaBoxes.find(b => b.type === "minf");
        if (minf) {
            const stbl = iterateChildBoxes(moov, minf.payloadStart, minf.end)
                .find(b => b.type === "stbl");
            if (stbl) {
                const stsd = iterateChildBoxes(moov, stbl.payloadStart, stbl.end)
                    .find(b => b.type === "stsd");
                if (stsd) {
                    const foundCodec = parseStsdFirstCodec(moov, stsd.payloadStart, stsd.end);
                    if (foundCodec) {
                        codec = foundCodec;
                    }
                }
            }
        }
        if (tkhd) {
            const dims = parseTkhdDimensions(moov, tkhd.payloadStart, tkhd.end);
            if (dims.width > 0 && dims.height > 0) {
                width = dims.width;
                height = dims.height;
            }
        }
        if (codec) {
            break;
        }
    }

    return { durationSec, width, height, codec };
}

export function isShortVideoCandidatePath(filePath: string): boolean {
    const ext = path.extname(filePath).toLowerCase();
    return SUPPORTED_SHORT_VIDEO_EXTS.has(ext);
}

/**
 * 纯 TypeScript 流式解析本地 MP4 / M4V 容器头（跳过 `mdat` 媒体体），
 * 在毫秒级校验容器、视频编码（H.264 / HEVC）、时长与分辨率，无需 ffmpeg。
 */
export async function inspectMp4Video(
    filePath: string,
    maxBytes: number,
): Promise<Mp4VideoInspectResult> {
    if (!isShortVideoCandidatePath(filePath)) {
        return { eligible: false, reason: "unsupported-ext" };
    }

    let stat: Awaited<ReturnType<typeof fs.stat>>;
    try {
        stat = await fs.stat(filePath);
    }
    catch {
        return { eligible: false, reason: "stat-failed" };
    }

    if (!stat.isFile() || stat.size <= 32) {
        return { eligible: false, reason: "not-valid-file" };
    }
    if (stat.size > maxBytes) {
        return { eligible: false, reason: "exceeds-size-limit" };
    }

    const handle = await fs.open(filePath, "r");
    try {
        const headerBuf = Buffer.allocUnsafe(16);
        let offset = 0;
        let hasCompatibleFtyp = false;
        let moovPayloadOffset = -1;
        let moovPayloadLength = 0;

        for (let i = 0; i < MAX_TOP_LEVEL_BOXES && offset + 8 <= stat.size; i += 1) {
            const readLen = Math.min(16, stat.size - offset);
            const { bytesRead } = await handle.read(headerBuf, 0, readLen, offset);
            if (bytesRead < 8) {
                break;
            }
            const size32 = headerBuf.readUInt32BE(0);
            const type = readAscii4(headerBuf, 4);
            let boxSize = size32;
            let headerSize = 8;

            if (size32 === 1) {
                if (bytesRead < 16) {
                    break;
                }
                const bigSize = headerBuf.readBigUInt64BE(8);
                if (bigSize > BigInt(stat.size - offset)) {
                    break;
                }
                boxSize = Number(bigSize);
                headerSize = 16;
            }
            else if (size32 === 0) {
                boxSize = stat.size - offset;
            }

            if (boxSize < headerSize || offset + boxSize > stat.size) {
                break;
            }

            if (type === "ftyp" && !hasCompatibleFtyp) {
                const payloadLen = Math.min(boxSize - headerSize, 256);
                if (payloadLen >= 4) {
                    const ftypBuf = Buffer.alloc(payloadLen);
                    const ftypRead = await handle.read(ftypBuf, 0, payloadLen, offset + headerSize);
                    if (ftypRead.bytesRead >= 4) {
                        const majorBrand = readAscii4(ftypBuf, 0).toLowerCase();
                        if (COMPATIBLE_MP4_BRANDS.has(majorBrand)) {
                            hasCompatibleFtyp = true;
                        }
                        else {
                            for (let b = 8; b + 4 <= ftypRead.bytesRead; b += 4) {
                                const compat = readAscii4(ftypBuf, b).toLowerCase();
                                if (COMPATIBLE_MP4_BRANDS.has(compat)) {
                                    hasCompatibleFtyp = true;
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            else if (type === "moov" && moovPayloadOffset < 0) {
                moovPayloadOffset = offset + headerSize;
                moovPayloadLength = boxSize - headerSize;
                if (hasCompatibleFtyp) {
                    break;
                }
            }

            offset += boxSize;
        }

        if (!hasCompatibleFtyp) {
            return { eligible: false, reason: "invalid-ftyp" };
        }
        if (moovPayloadOffset < 0 || moovPayloadLength <= 0 || moovPayloadLength > MAX_MOOV_BYTES) {
            return { eligible: false, reason: "missing-or-oversized-moov" };
        }

        const moovBuf = Buffer.allocUnsafe(moovPayloadLength);
        const { bytesRead } = await handle.read(moovBuf, 0, moovPayloadLength, moovPayloadOffset);
        if (bytesRead < moovPayloadLength) {
            return { eligible: false, reason: "truncated-moov" };
        }

        const parsed = parseMoovVideoInfo(moovBuf);
        if (!parsed.codec) {
            return { eligible: false, reason: "no-video-track" };
        }
        if (!COMPATIBLE_VIDEO_CODECS.has(parsed.codec)) {
            return { eligible: false, reason: `unsupported-codec:${parsed.codec}` };
        }

        return {
            eligible: true,
            size: stat.size,
            durationSec: parsed.durationSec,
            width: parsed.width,
            height: parsed.height,
            codec: parsed.codec,
        };
    }
    finally {
        await handle.close();
    }
}
