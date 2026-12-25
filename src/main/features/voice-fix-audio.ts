import * as fs from "node:fs/promises";

/**
 * AudioFoundation.node `NodeIAudioRender.Init(filePath, fileType)` 枚举：
 * - `0`: WAV (AudioFoundation.dll r8d = 1，原生支持 PCM / IEEE_FLOAT 及 JUNK/LIST 等附加块)
 * - `1`: SILK_V3 (AudioFoundation.dll r8d = 2，原生限制文件体积 < 2 MB)
 */
export type AudioSdkFileType = 0 | 1;

export type AudioProbeKind =
    | "tencent-silk"
    | "bare-silk"
    | "wav-direct"
    | "wav-repack"
    | "wav-transcode"
    | "mp3"
    | "ogg"
    | "flac"
    | "mp4"
    | "webm"
    | "aiff"
    | "aac-adts"
    | "amr"
    | "non-audio"
    | "unknown";

export interface WavChunkInfo {
    formatTag: number;
    effectiveFormatTag: number;
    channels: number;
    sampleRate: number;
    byteRate: number;
    blockAlign: number;
    bitsPerSample: number;
    dataOffset: number;
    dataSize: number;
    hasOddChunkBeforeData: boolean;
    fmtBeforeData: boolean;
    isRf64: boolean;
}

export interface AudioProbeResult {
    kind: AudioProbeKind;
    fileSize: number;
    ext: string;
    wav?: WavChunkInfo;
    /** 部分服务端/机器人透传的 MP3 头部会多出 1~16 字节空白/换行（如 `\nID3`），解码前需跳过 */
    trimLeadingBytes?: number;
}

/** AudioFoundation.dll SILK 解析器硬编码上限（0x200000 = 2 MB） */
export const AF_SILK_MAX_BYTES = 2 * 1024 * 1024;
/** 允许介入修复的最大语音文件体积（防止异常超大文件阻塞内存） */
export const VOICE_FIX_MAX_BYTES = 48 * 1024 * 1024;

const TENCENT_SILK_HEADER = Buffer.from([0x02, 0x23, 0x21, 0x53, 0x49, 0x4C, 0x4B, 0x5F, 0x56, 0x33]); // \x02#!SILK_V3
const BARE_SILK_HEADER = Buffer.from("#!SILK_V3", "ascii");
const AMR_NB_HEADER = Buffer.from("#!AMR\n", "ascii");
const AMR_WB_HEADER = Buffer.from("#!AMR-WB\n", "ascii");

// KSDATAFORMAT_SUBTYPE_PCM / IEEE_FLOAT（用于 WAVE_FORMAT_EXTENSIBLE 0xFFFE）
const GUID_PCM_TAIL = Buffer.from([0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xAA, 0x00, 0x38, 0x9B, 0x71]);

function hasPrefix(buf: Buffer, prefix: Buffer): boolean {
    if (buf.length < prefix.length) {
        return false;
    }
    return buf.subarray(0, prefix.length).equals(prefix);
}

/**
 * 校验前 4 字节是否构成合法的 MPEG Audio (MP3/MP2/MP1) 帧头，避免普通二进制误判。
 */
function isValidMpegFrameHeader(buf: Buffer, offset = 0): boolean {
    if (buf.length < offset + 4) {
        return false;
    }
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const b2 = buf[offset + 2];
    if (b0 !== 0xFF || (b1 & 0xE0) !== 0xE0) {
        return false;
    }
    const versionBits = (b1 >> 3) & 0x03; // 01 = reserved
    const layerBits = (b1 >> 1) & 0x03; // 00 = reserved
    const bitrateIdx = (b2 >> 4) & 0x0F; // 1111 = bad, 0000 = free
    const sampleRateIdx = (b2 >> 2) & 0x03; // 11 = reserved
    if (versionBits === 1 || layerBits === 0 || bitrateIdx === 0x0F || bitrateIdx === 0 || sampleRateIdx === 3) {
        return false;
    }
    return true;
}

/**
 * 校验前 7 字节是否构成合法的 AAC ADTS 帧头。
 */
function isValidAdtsHeader(buf: Buffer, offset = 0): boolean {
    if (buf.length < offset + 7) {
        return false;
    }
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const b2 = buf[offset + 2];
    if (b0 !== 0xFF || (b1 & 0xF6) !== 0xF0) {
        return false;
    }
    const sampleRateIdx = (b2 >> 2) & 0x0F;
    if (sampleRateIdx >= 13) {
        return false;
    }
    const frameLen = ((buf[offset + 3] & 0x03) << 11) | (buf[offset + 4] << 3) | ((buf[offset + 5] >> 5) & 0x07);
    return frameLen >= 7;
}

/**
 * 按 RIFF/RF64 规范流式遍历 WAV 子块（支持 JUNK / LIST / bext / fact / id3 等附加块），
 * 同时检查是否完全兼容 AudioFoundation.dll 的原生 WAV 解析器。
 */
export async function parseWavStructure(
    fh: fs.FileHandle,
    fileSize: number,
): Promise<WavChunkInfo | null> {
    if (fileSize < 20) {
        return null;
    }
    const top = Buffer.alloc(12);
    const topRead = await fh.read(top, 0, 12, 0);
    if (topRead.bytesRead < 12) {
        return null;
    }
    const riffTag = top.toString("ascii", 0, 4);
    const waveTag = top.toString("ascii", 8, 12);
    if ((riffTag !== "RIFF" && riffTag !== "RF64") || waveTag !== "WAVE") {
        return null;
    }
    const isRf64 = riffTag === "RF64";

    let offset = 12;
    let foundFmt = false;
    let foundData = false;
    let fmtBeforeData = false;
    let hasOddChunkBeforeData = false;
    let formatTag = 0;
    let effectiveFormatTag = 0;
    let channels = 0;
    let sampleRate = 0;
    let byteRate = 0;
    let blockAlign = 0;
    let bitsPerSample = 0;
    let dataOffset = 0;
    let dataSize = 0;
    let ds64DataSize = 0;

    const chunkHeader = Buffer.alloc(8);
    // 最多扫描 64 个子块，防止畸形文件死循环
    for (let i = 0; i < 64 && offset + 8 <= fileSize; i += 1) {
        const res = await fh.read(chunkHeader, 0, 8, offset);
        if (res.bytesRead < 8) {
            break;
        }
        const id = chunkHeader.toString("ascii", 0, 4);
        let size = chunkHeader.readUInt32LE(4);
        const payloadStart = offset + 8;

        if (id === "ds64" && isRf64 && size >= 24 && payloadStart + 24 <= fileSize) {
            const ds64Buf = Buffer.alloc(24);
            const dsRead = await fh.read(ds64Buf, 0, 24, payloadStart);
            if (dsRead.bytesRead >= 24) {
                const low = ds64Buf.readUInt32LE(8);
                const high = ds64Buf.readUInt32LE(12);
                const combined = high * 0x100000000 + low;
                if (Number.isSafeInteger(combined) && combined > 0) {
                    ds64DataSize = combined;
                }
            }
        }
        else if (id === "fmt " && size >= 16 && payloadStart + 16 <= fileSize) {
            const toRead = Math.min(size, 40);
            const fmtBuf = Buffer.alloc(toRead);
            const fmtRead = await fh.read(fmtBuf, 0, toRead, payloadStart);
            if (fmtRead.bytesRead >= 16) {
                foundFmt = true;
                if (!foundData) {
                    fmtBeforeData = true;
                }
                formatTag = fmtBuf.readUInt16LE(0);
                effectiveFormatTag = formatTag;
                channels = fmtBuf.readUInt16LE(2);
                sampleRate = fmtBuf.readUInt32LE(4);
                byteRate = fmtBuf.readUInt32LE(8);
                blockAlign = fmtBuf.readUInt16LE(12);
                bitsPerSample = fmtBuf.readUInt16LE(14);
                if (formatTag === 0xFFFE && fmtRead.bytesRead >= 40) {
                    const subTag = fmtBuf.readUInt16LE(24);
                    const subTail = fmtBuf.subarray(28, 40);
                    if (subTail.equals(GUID_PCM_TAIL) && (subTag === 1 || subTag === 3)) {
                        effectiveFormatTag = subTag;
                    }
                }
            }
        }
        else if (id === "data") {
            foundData = true;
            dataOffset = payloadStart;
            const rawSize = (size === 0xFFFFFFFF && ds64DataSize > 0) ? ds64DataSize : size;
            dataSize = Math.max(0, Math.min(rawSize, fileSize - payloadStart));
            if (foundFmt) {
                break;
            }
        }

        if (!foundData && (size & 1) === 1) {
            hasOddChunkBeforeData = true;
        }
        // 按标准 RIFF 规则对齐到偶数字节（最后一个块允许越界到 EOF）
        const paddedSize = size + (size & 1);
        if (paddedSize <= 0 && size > 0) {
            break;
        }
        const nextOffset = payloadStart + paddedSize;
        if (nextOffset <= offset || nextOffset > fileSize) {
            break;
        }
        offset = nextOffset;
    }

    if (!foundFmt || !foundData || channels <= 0 || sampleRate <= 0 || blockAlign <= 0) {
        return null;
    }

    return {
        formatTag,
        effectiveFormatTag,
        channels,
        sampleRate,
        byteRate,
        blockAlign,
        bitsPerSample,
        dataOffset,
        dataSize,
        hasOddChunkBeforeData,
        fmtBeforeData,
        isRf64,
    };
}

/**
 * 判断 WAV 是否可直接交给 AudioFoundation.dll `InitFromFile(path, 1)` 零转码播放。
 */
export function isDirectPlayableWav(wav: WavChunkInfo): boolean {
    if (wav.isRf64 || !wav.fmtBeforeData || wav.hasOddChunkBeforeData) {
        return false;
    }
    const isPcm16 = wav.formatTag === 1 && wav.bitsPerSample === 16;
    const isFloat32 = wav.formatTag === 3 && wav.bitsPerSample === 32;
    if (!isPcm16 && !isFloat32) {
        return false;
    }
    if (wav.channels !== 1 && wav.channels !== 2) {
        return false;
    }
    // AudioFoundation.dll 以 floor(sampleRate / 100) 计算 10ms 块，仅对整百采样率完全无漂移
    if (wav.sampleRate < 8000 || wav.sampleRate > 192000 || wav.sampleRate % 100 !== 0) {
        return false;
    }
    const expectedAlign = wav.channels * (wav.bitsPerSample / 8);
    if (wav.blockAlign !== expectedAlign) {
        return false;
    }
    const bytesPer10ms = (wav.sampleRate / 100) * wav.blockAlign;
    return wav.dataSize >= bytesPer10ms;
}

/**
 * 判断 WAV 是否可用纯 Node 零依赖直接重打包为标准 44 字节 16-bit PCM WAV
 * （无需拉起 Chromium 解码器，速度 < 2ms）。
 */
export function isPureNodeRepackableWav(wav: WavChunkInfo): boolean {
    const isPcm = wav.effectiveFormatTag === 1 && (
        wav.bitsPerSample === 8
        || wav.bitsPerSample === 16
        || wav.bitsPerSample === 24
        || wav.bitsPerSample === 32
    );
    const isFloat = wav.effectiveFormatTag === 3 && wav.bitsPerSample === 32;
    if (!isPcm && !isFloat) {
        return false;
    }
    if (wav.channels < 1 || wav.channels > 8) {
        return false;
    }
    if (wav.sampleRate < 8000 || wav.sampleRate > 192000 || wav.sampleRate % 100 !== 0) {
        return false;
    }
    const expectedAlign = wav.channels * (wav.bitsPerSample / 8);
    return wav.blockAlign === expectedAlign && wav.dataSize >= wav.blockAlign;
}

/**
 * 读取文件头并识别真实音频容器格式。
 */
export async function probeAudioFile(filePath: string): Promise<AudioProbeResult | null> {
    let fh: fs.FileHandle | null = null;
    try {
        fh = await fs.open(filePath, "r");
        const st = await fh.stat();
        if (!st.isFile() || st.size < 4 || st.size > VOICE_FIX_MAX_BYTES) {
            return null;
        }
        const headLen = Math.min(64, st.size);
        const head = Buffer.alloc(headLen);
        const { bytesRead } = await fh.read(head, 0, headLen, 0);
        if (bytesRead < 4) {
            return null;
        }
        const slice = head.subarray(0, bytesRead);

        // 1. 标准腾讯 SILK (\x02#!SILK_V3)
        if (hasPrefix(slice, TENCENT_SILK_HEADER)) {
            return { kind: "tencent-silk", fileSize: st.size, ext: ".silk" };
        }

        // 2. 其他单字节前缀 SILK（如真实群语音中常见的 \x03#!SILK_V3）或裸 #!SILK_V3：
        // AudioFoundation.dll 会自动向后扫描 #!SILK_V3 并原生解码
        if (
            hasPrefix(slice, BARE_SILK_HEADER)
            || (bytesRead >= 10 && slice.subarray(1, 10).equals(BARE_SILK_HEADER))
        ) {
            return { kind: "bare-silk", fileSize: st.size, ext: ".silk" };
        }

        // 3. 明确的非音频文件头（如有人把 WEBP/PNG/JPG/GIF/ZIP/PDF 伪装成语音上传），直接拒绝避免无效解码
        const magic4 = slice.toString("ascii", 0, 4);
        if (
            (magic4 === "RIFF" && bytesRead >= 12 && slice.toString("ascii", 8, 12) === "WEBP")
            || (slice[0] === 0x89 && slice[1] === 0x50 && slice[2] === 0x4E && slice[3] === 0x47) // PNG
            || (slice[0] === 0xFF && slice[1] === 0xD8 && slice[2] === 0xFF) // JPEG
            || magic4 === "GIF8"
            || (slice[0] === 0x50 && slice[1] === 0x4B && (slice[2] === 0x03 || slice[2] === 0x05)) // ZIP
            || magic4 === "%PDF"
        ) {
            return { kind: "non-audio", fileSize: st.size, ext: "" };
        }

        // 4. WAV (RIFF....WAVE / RF64....WAVE)
        if ((magic4 === "RIFF" || magic4 === "RF64") && bytesRead >= 12 && slice.toString("ascii", 8, 12) === "WAVE") {
            const wav = await parseWavStructure(fh, st.size);
            if (!wav) {
                return { kind: "wav-transcode", fileSize: st.size, ext: ".wav" };
            }
            if (isDirectPlayableWav(wav)) {
                return { kind: "wav-direct", fileSize: st.size, ext: ".wav", wav };
            }
            if (isPureNodeRepackableWav(wav)) {
                return { kind: "wav-repack", fileSize: st.size, ext: ".wav", wav };
            }
            return { kind: "wav-transcode", fileSize: st.size, ext: ".wav", wav };
        }

        // 5. OGG (Vorbis / Opus)
        if (magic4 === "OggS") {
            return { kind: "ogg", fileSize: st.size, ext: ".ogg" };
        }

        // 6. FLAC
        if (magic4 === "fLaC") {
            return { kind: "flac", fileSize: st.size, ext: ".flac" };
        }

        // 7. MP4 / M4A / 3GP (ISO BMFF ftyp)
        if (bytesRead >= 12 && slice.toString("ascii", 4, 8) === "ftyp") {
            return { kind: "mp4", fileSize: st.size, ext: ".m4a" };
        }

        // 8. WebM / Matroska (EBML)
        if (slice[0] === 0x1A && slice[1] === 0x45 && slice[2] === 0xDF && slice[3] === 0xA3) {
            return { kind: "webm", fileSize: st.size, ext: ".webm" };
        }

        // 9. AIFF / AIFC
        if (magic4 === "FORM" && bytesRead >= 12) {
            const sub = slice.toString("ascii", 8, 12);
            if (sub === "AIFF" || sub === "AIFC") {
                return { kind: "aiff", fileSize: st.size, ext: ".aiff" };
            }
        }

        // 10. AMR-NB / AMR-WB
        if (hasPrefix(slice, AMR_NB_HEADER) || hasPrefix(slice, AMR_WB_HEADER)) {
            return { kind: "amr", fileSize: st.size, ext: ".amr" };
        }

        // 11. MP3 (ID3v2 标签，兼容头部夹带 1~16 字节空白/换行/NUL 如 `\nID3`，或裸 MPEG 帧头)
        if (slice[0] === 0x49 && slice[1] === 0x44 && slice[2] === 0x33) {
            return { kind: "mp3", fileSize: st.size, ext: ".mp3" };
        }
        let wsOff = 0;
        const maxLead = Math.min(16, bytesRead - 3);
        while (
            wsOff < maxLead
            && (slice[wsOff] === 0x00 || slice[wsOff] === 0x09 || slice[wsOff] === 0x0A || slice[wsOff] === 0x0D || slice[wsOff] === 0x20)
        ) {
            wsOff += 1;
        }
        if (wsOff > 0 && wsOff + 3 <= bytesRead && slice[wsOff] === 0x49 && slice[wsOff + 1] === 0x44 && slice[wsOff + 2] === 0x33) {
            return { kind: "mp3", fileSize: st.size, ext: ".mp3", trimLeadingBytes: wsOff };
        }
        if (isValidMpegFrameHeader(slice, 0)) {
            return { kind: "mp3", fileSize: st.size, ext: ".mp3" };
        }

        // 12. AAC ADTS 裸流
        if (isValidAdtsHeader(slice, 0)) {
            return { kind: "aac-adts", fileSize: st.size, ext: ".aac" };
        }

        return { kind: "unknown", fileSize: st.size, ext: "" };
    }
    catch {
        return null;
    }
    finally {
        await fh?.close().catch(() => undefined);
    }
}

/**
 * 供“保存语音音频”等工具根据文件真实头部获取准确扩展名。
 */
export async function detectAudioExtensionFromFile(filePath: string): Promise<string> {
    const probed = await probeAudioFile(filePath);
    if (!probed || !probed.ext) {
        return "";
    }
    return probed.ext;
}

/**
 * 构造标准 44 字节 RIFF/WAVE 16-bit PCM 文件头（无 JUNK 块，AudioFoundation.dll 100% 兼容）。
 */
export function buildPcm16WavHeader(
    sampleRate: number,
    channels: number,
    pcmDataByteLength: number,
): Buffer {
    const bitsPerSample = 16;
    const blockAlign = channels * (bitsPerSample / 8);
    const byteRate = sampleRate * blockAlign;
    const header = Buffer.alloc(44);
    header.write("RIFF", 0, 4, "ascii");
    header.writeUInt32LE(Math.min(0xFFFFFFFF, 36 + pcmDataByteLength), 4);
    header.write("WAVE", 8, 4, "ascii");
    header.write("fmt ", 12, 4, "ascii");
    header.writeUInt32LE(16, 16); // PCM fmt chunk size
    header.writeUInt16LE(1, 20); // PCM format tag
    header.writeUInt16LE(channels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write("data", 36, 4, "ascii");
    header.writeUInt32LE(Math.min(0xFFFFFFFF, pcmDataByteLength), 40);
    return header;
}

function clampInt16(sample: number): number {
    if (sample >= 1) {
        return 32767;
    }
    if (sample <= -1) {
        return -32768;
    }
    return sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
}

/**
 * 纯 Node 将非标准 PCM/Float WAV（如含奇数长度 JUNK/LIST 块、8/24/32-bit PCM、
 * WAVE_FORMAT_EXTENSIBLE、RF64、多声道、超短音频）规整为标准 44 字节 16-bit PCM WAV。
 */
export async function repackWavToCleanPcm16(
    srcPath: string,
    wav: WavChunkInfo,
): Promise<Buffer> {
    const fh = await fs.open(srcPath, "r");
    try {
        const frameCount = Math.floor(wav.dataSize / wav.blockAlign);
        const bytesToRead = frameCount * wav.blockAlign;
        const raw = Buffer.alloc(bytesToRead);
        let readTotal = 0;
        while (readTotal < bytesToRead) {
            const r = await fh.read(raw, readTotal, bytesToRead - readTotal, wav.dataOffset + readTotal);
            if (r.bytesRead <= 0) {
                break;
            }
            readTotal += r.bytesRead;
        }
        const actualFrames = Math.floor(readTotal / wav.blockAlign);
        const outChannels = wav.channels >= 2 ? 2 : 1;
        // 确保至少 20ms，避免 AudioFoundation.dll 计算出 duration = 0
        const minFrames = Math.ceil((wav.sampleRate / 100) * 2);
        const outFrames = Math.max(actualFrames, minFrames);
        const pcmOut = Buffer.alloc(outFrames * outChannels * 2);

        if (wav.effectiveFormatTag === 1 && wav.bitsPerSample === 16 && wav.channels === outChannels) {
            raw.copy(pcmOut, 0, 0, actualFrames * outChannels * 2);
        }
        else {
            const bytesPerSample = wav.bitsPerSample / 8;
            const readSampleNorm = (byteOff: number): number => {
                if (wav.effectiveFormatTag === 3 && wav.bitsPerSample === 32) {
                    const v = raw.readFloatLE(byteOff);
                    return Number.isFinite(v) ? v : 0;
                }
                if (wav.bitsPerSample === 8) {
                    return (raw[byteOff] - 128) / 128;
                }
                if (wav.bitsPerSample === 16) {
                    return raw.readInt16LE(byteOff) / 32768;
                }
                if (wav.bitsPerSample === 24) {
                    const b0 = raw[byteOff];
                    const b1 = raw[byteOff + 1];
                    const b2 = raw[byteOff + 2];
                    let val = b0 | (b1 << 8) | (b2 << 16);
                    if (val & 0x800000) {
                        val |= ~0xFFFFFF;
                    }
                    return val / 8388608;
                }
                if (wav.bitsPerSample === 32) {
                    return raw.readInt32LE(byteOff) / 2147483648;
                }
                return 0;
            };

            for (let f = 0; f < actualFrames; f += 1) {
                const frameOff = f * wav.blockAlign;
                const outOff = f * outChannels * 2;
                if (outChannels === 1) {
                    pcmOut.writeInt16LE(clampInt16(readSampleNorm(frameOff)), outOff);
                }
                else if (wav.channels === 2) {
                    pcmOut.writeInt16LE(clampInt16(readSampleNorm(frameOff)), outOff);
                    pcmOut.writeInt16LE(clampInt16(readSampleNorm(frameOff + bytesPerSample)), outOff + 2);
                }
                else {
                    // 多声道 (>2) 简单均分混缩为双声道
                    let left = 0;
                    let right = 0;
                    let leftCnt = 0;
                    let rightCnt = 0;
                    for (let ch = 0; ch < wav.channels; ch += 1) {
                        const s = readSampleNorm(frameOff + ch * bytesPerSample);
                        if (ch % 2 === 0) {
                            left += s;
                            leftCnt += 1;
                        }
                        else {
                            right += s;
                            rightCnt += 1;
                        }
                    }
                    pcmOut.writeInt16LE(clampInt16(leftCnt > 0 ? left / leftCnt : 0), outOff);
                    pcmOut.writeInt16LE(clampInt16(rightCnt > 0 ? right / rightCnt : 0), outOff + 2);
                }
            }
        }

        const header = buildPcm16WavHeader(wav.sampleRate, outChannels, pcmOut.byteLength);
        return Buffer.concat([header, pcmOut]);
    }
    finally {
        await fh.close().catch(() => undefined);
    }
}
