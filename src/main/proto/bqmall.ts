import type { OwnedMarketEmojiTab } from "../../shared";

import { Buffer } from "node:buffer";

export interface DecodedTabOpRsp {
    subcmd: number;
    result: number;
    timestamp: number;
    hasMore: boolean;
    nextSegment: number;
    tabs: OwnedMarketEmojiTab[];
}

export interface DecodedFetchFaceKeysRsp {
    subcmd: number;
    result: number;
    keys: string[];
}

export interface DecodedDelTabRsp {
    subcmd: number;
    result: number;
    fetchFlag: number;
}

function encodeVarint(value: number | bigint): number[] {
    let v = typeof value === "bigint" ? value : BigInt(value);
    if (v < 0n) {
        v = BigInt.asUintN(64, v);
    }
    const out: number[] = [];
    while (v >= 0x80n) {
        out.push(Number((v & 0x7fn) | 0x80n));
        v >>= 7n;
    }
    out.push(Number(v));
    return out;
}

function writeVarintField(buf: number[], field: number, value: number | bigint): void {
    buf.push(...encodeVarint((field << 3) | 0));
    buf.push(...encodeVarint(value));
}

function writeBytesField(buf: number[], field: number, bytes: Uint8Array): void {
    buf.push(...encodeVarint((field << 3) | 2));
    buf.push(...encodeVarint(bytes.length));
    for (let i = 0; i < bytes.length; i += 1) {
        buf.push(bytes[i]!);
    }
}

function writeStringField(buf: number[], field: number, text: string): void {
    writeBytesField(buf, field, Buffer.from(text, "utf8"));
}

/**
 * 编码 PC QQNT 拉取商城表情包列表的 BQMallSvc.TabOpReq (subcmd = 2)。
 * 对应线上抓包:
 * 08 02 10 <uin> 22 04 08 <timestamp> 10 <segment> 30 80 08 3a <len> <osVer> a0 01 00 a8 01 01
 */
export function encodePcTabOpReq(
    uin: bigint,
    osVersion: string,
    segmentFlag = 0,
): Uint8Array {
    const subReq: number[] = [];
    writeVarintField(subReq, 1, 0);
    writeVarintField(subReq, 2, segmentFlag);

    const body: number[] = [];
    writeVarintField(body, 1, 2); // subcmd = 2 (FetchTab)
    writeVarintField(body, 2, uin); // uint64_uin
    writeBytesField(body, 4, Uint8Array.from(subReq)); // msg_subcmd0x2_req_fetchtab
    writeVarintField(body, 6, 1024); // int32_plat_id = 1024 (PC QQNT)
    writeStringField(body, 7, osVersion || "10.0.26300"); // str_app_version
    writeVarintField(body, 20, 0); // business_id = 0
    writeVarintField(body, 21, 1); // request_flag = 1
    return Uint8Array.from(body);
}

interface ProtoField {
    field: number;
    wire: number;
    varint?: bigint;
    fixed32?: number;
    bytes?: Uint8Array;
}

function readVarintAt(
    buf: Uint8Array,
    offset: number,
): { value: bigint; next: number } | null {
    let val = 0n;
    let shift = 0n;
    let i = offset;
    while (i < buf.length && shift <= 63n) {
        const b = BigInt(buf[i]!);
        i += 1;
        val |= (b & 0x7fn) << shift;
        if ((b & 0x80n) === 0n) {
            return { value: val, next: i };
        }
        shift += 7n;
    }
    return null;
}

function parseProtoFields(buf: Uint8Array): ProtoField[] | null {
    const fields: ProtoField[] = [];
    let i = 0;

    while (i < buf.length) {
        const tag = readVarintAt(buf, i);
        if (!tag) {
            return null;
        }
        i = tag.next;
        const field = Number(tag.value >> 3n);
        const wire = Number(tag.value & 7n);
        if (field <= 0) {
            return null;
        }

        if (wire === 0) {
            const v = readVarintAt(buf, i);
            if (!v) {
                return null;
            }
            i = v.next;
            fields.push({ field, wire, varint: v.value });
        }
        else if (wire === 1) {
            if (i + 8 > buf.length) {
                return null;
            }
            i += 8;
            fields.push({ field, wire });
        }
        else if (wire === 2) {
            const lenVar = readVarintAt(buf, i);
            if (!lenVar) {
                return null;
            }
            const len = Number(lenVar.value);
            i = lenVar.next;
            if (!Number.isSafeInteger(len) || len < 0 || i + len > buf.length) {
                return null;
            }
            const bytes = buf.subarray(i, i + len);
            i += len;
            fields.push({ field, wire, bytes });
        }
        else if (wire === 5) {
            if (i + 4 > buf.length) {
                return null;
            }
            const fixed32
                = (buf[i]! | (buf[i + 1]! << 8) | (buf[i + 2]! << 16) | (buf[i + 3]! << 24)) >>> 0;
            i += 4;
            fields.push({ field, wire, fixed32 });
        }
        else {
            return null;
        }
    }

    return fields;
}

interface ParsedTabInfo {
    id: number;
    tabType: number;
    name: string;
}

function parseTabInfo(bytes: Uint8Array): ParsedTabInfo | null {
    const fields = parseProtoFields(bytes);
    if (!fields) {
        return null;
    }

    let id = 0;
    let tabType = 0;
    let name = "";

    for (const f of fields) {
        if (f.field === 1 && f.varint !== undefined) {
            id = Number(f.varint);
        }
        else if (f.field === 5 && f.varint !== undefined) {
            tabType = Number(f.varint);
        }
        else if (f.field === 6 && f.bytes) {
            name = Buffer.from(f.bytes).toString("utf8").trim();
        }
    }

    if (!Number.isSafeInteger(id) || id <= 0) {
        return null;
    }
    return { id, tabType, name };
}

function parsePackedVarints(bytes: Uint8Array): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < bytes.length) {
        const v = readVarintAt(bytes, i);
        if (!v) {
            break;
        }
        i = v.next;
        const n = Number(v.value);
        if (Number.isSafeInteger(n) && n > 0) {
            out.push(n);
        }
    }
    return out;
}

function isTerminalSegmentFlag(val: bigint): boolean {
    return (
        val === 0n
        || val === 0xffffffffn
        || val === 0xffffffffffffffffn
        || BigInt.asIntN(32, val) < 0n
    );
}

/**
 * 解码 BQMallSvc.TabOpReq 的 EmosmPb.RspBody (subcmd = 2)。
 */
export function decodeTabOpRsp(data: Uint8Array): DecodedTabOpRsp | null {
    if (!data || data.length === 0) {
        return null;
    }
    const root = parseProtoFields(data);
    if (!root) {
        return null;
    }

    let subcmd = 0;
    let result = 0;
    let fetchTabBytes: Uint8Array | null = null;

    for (const f of root) {
        if (f.field === 1 && f.varint !== undefined) {
            subcmd = Number(f.varint);
        }
        else if (f.field === 2 && f.varint !== undefined) {
            result = Number(BigInt.asIntN(32, f.varint));
        }
        else if (f.field === 4 && f.bytes) {
            fetchTabBytes = f.bytes;
        }
    }

    if (subcmd !== 2) {
        return null;
    }

    const tabMap = new Map<number, string>();
    let timestamp = 0;
    let hasMore = false;
    let nextSegment = 0;

    if (fetchTabBytes && fetchTabBytes.length > 0) {
        const sub = parseProtoFields(fetchTabBytes);
        if (!sub) {
            return null;
        }

        const recordTab = (id: number, name: string): void => {
            if (!Number.isSafeInteger(id) || id <= 0) {
                return;
            }
            const prev = tabMap.get(id);
            if (prev === undefined || (!prev && name)) {
                tabMap.set(id, name);
            }
        };

        for (const f of sub) {
            if (f.field === 1 && f.fixed32 !== undefined) {
                timestamp = f.fixed32;
            }
            else if (f.field === 2 && f.varint !== undefined) {
                if (!isTerminalSegmentFlag(f.varint)) {
                    const seg = Number(BigInt.asIntN(32, f.varint));
                    if (seg > 0) {
                        hasMore = true;
                        nextSegment = seg;
                    }
                }
            }
            else if (f.field === 3 && f.bytes) {
                // rpt_msg_tabinfo: 已拥有的商城表情包列表
                const info = parseTabInfo(f.bytes);
                if (info && info.tabType !== 6) {
                    recordTab(info.id, info.name);
                }
            }
            else if (f.field === 6) {
                // rpt_uint32_tab_id (unpacked 或 packed)
                if (f.varint !== undefined) {
                    recordTab(Number(f.varint), "");
                }
                else if (f.bytes) {
                    for (const id of parsePackedVarints(f.bytes)) {
                        recordTab(id, "");
                    }
                }
            }
            else if (f.field === 7 && f.bytes) {
                // 全量 tab 列表（包含 tabType=6 的系统标签 2~8，过滤掉系统标签）
                const info = parseTabInfo(f.bytes);
                if (info && info.tabType !== 6 && info.id >= 100) {
                    recordTab(info.id, info.name);
                }
            }
        }
    }

    const tabs: OwnedMarketEmojiTab[] = [];
    for (const [id, name] of tabMap.entries()) {
        tabs.push({ id, name });
    }

    return {
        subcmd,
        result,
        timestamp,
        hasMore,
        nextSegment,
        tabs,
    };
}

/**
 * 编码 BQMallSvc.TabOpReq (subcmd = 3) 批量获取商城表情发送密钥 (key)。
 * 对齐 Lagrange.Core-Sign `FetchMarketFaceKeyService` / `MarketFaceKeyRequest`:
 *   field 1 = 3
 *   field 5 = { field 3 = repeated faceId }
 */
export function encodeFetchFaceKeysReq(
    faceIds: readonly string[],
    tabId?: number,
): Uint8Array {
    const info: number[] = [];
    if (tabId !== undefined && Number.isSafeInteger(tabId) && tabId > 0) {
        writeVarintField(info, 2, tabId);
    }
    for (const faceId of faceIds) {
        const trimmed = faceId.trim();
        if (trimmed) {
            writeStringField(info, 3, trimmed);
        }
    }

    const body: number[] = [];
    writeVarintField(body, 1, 3);
    writeBytesField(body, 5, Uint8Array.from(info));
    return Uint8Array.from(body);
}

/**
 * 解码 BQMallSvc.TabOpReq (subcmd = 3) 的密钥响应。
 * 对齐 Lagrange.Core-Sign `MarketFaceKeyResponse`:
 *   field 1 = 3
 *   field 2 = result
 *   field 5 = { field 1 = repeated key }
 */
export function decodeFetchFaceKeysRsp(
    data: Uint8Array,
): DecodedFetchFaceKeysRsp | null {
    if (!data || data.length === 0) {
        return null;
    }
    const root = parseProtoFields(data);
    if (!root) {
        return null;
    }

    let subcmd = 0;
    let result = 0;
    let infoBytes: Uint8Array | null = null;

    for (const f of root) {
        if (f.field === 1 && f.varint !== undefined) {
            subcmd = Number(f.varint);
        }
        else if (f.field === 2 && f.varint !== undefined) {
            result = Number(BigInt.asIntN(32, f.varint));
        }
        else if (f.field === 5 && f.bytes) {
            infoBytes = f.bytes;
        }
    }

    if (subcmd !== 3 && !infoBytes) {
        return null;
    }

    const keys: string[] = [];
    if (infoBytes && infoBytes.length > 0) {
        const sub = parseProtoFields(infoBytes);
        if (!sub) {
            return null;
        }
        for (const f of sub) {
            if (f.field === 1 && f.bytes) {
                keys.push(Buffer.from(f.bytes).toString("utf8").trim());
            }
        }
    }

    return {
        subcmd: subcmd || 3,
        result,
        keys,
    };
}

/**
 * 编码 BQMallSvc.TabOpReq (subcmd = 1) 删除云端商城表情包。
 * 对应抓包 (platId = 109):
 * 08 01 10 <uin> 1a <len> 10 <tabId> 30 6d 3a 00 a0 01 00 a8 01 01
 */
export function encodeDelTabReq(
    uin: bigint,
    tabId: number,
    platId = 109,
): Uint8Array {
    const subReq: number[] = [];
    writeVarintField(subReq, 2, tabId);

    const body: number[] = [];
    writeVarintField(body, 1, 1); // subcmd = 1 (DelTab)
    writeVarintField(body, 2, uin); // uint64_uin
    writeBytesField(body, 3, Uint8Array.from(subReq)); // msg_subcmd0x1_req_deltab
    writeVarintField(body, 6, platId); // int32_plat_id (109 = Android/Win, 110 = iOS/Mac)
    writeStringField(body, 7, ""); // str_app_version
    writeVarintField(body, 20, 0); // business_id = 0
    writeVarintField(body, 21, 1); // request_flag = 1
    return Uint8Array.from(body);
}

/**
 * 解码 BQMallSvc.TabOpReq (subcmd = 1) 删除响应。
 */
export function decodeDelTabRsp(data: Uint8Array): DecodedDelTabRsp | null {
    if (!data || data.length === 0) {
        return null;
    }
    const root = parseProtoFields(data);
    if (!root) {
        return null;
    }

    let subcmd = 0;
    let result = 0;
    let fetchFlag = 0;

    for (const f of root) {
        if (f.field === 1 && f.varint !== undefined) {
            subcmd = Number(f.varint);
        }
        else if (f.field === 2 && f.varint !== undefined) {
            result = Number(BigInt.asIntN(32, f.varint));
        }
        else if (f.field === 3 && f.bytes) {
            const sub = parseProtoFields(f.bytes);
            if (sub) {
                for (const sf of sub) {
                    if (sf.field === 1 && sf.varint !== undefined) {
                        fetchFlag = Number(BigInt.asIntN(32, sf.varint));
                    }
                }
            }
        }
    }

    if (subcmd !== 1) {
        return null;
    }

    return {
        subcmd,
        result,
        fetchFlag,
    };
}
