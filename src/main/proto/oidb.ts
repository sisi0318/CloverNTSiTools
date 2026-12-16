import type { AiVoiceCategory, AiVoiceCharacter, AiVoiceChatType } from "../../shared";

import { Buffer } from "node:buffer";

export interface ProtoField {
    field: number;
    wire: number;
    varint?: bigint;
    fixed32?: number;
    fixed64?: bigint;
    bytes?: Uint8Array;
}

export function encodeVarint(value: number | bigint): number[] {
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

export function writeVarintField(
    buf: number[],
    field: number,
    value: number | bigint,
): void {
    buf.push(...encodeVarint((field << 3) | 0));
    buf.push(...encodeVarint(value));
}

export function writeBytesField(
    buf: number[],
    field: number,
    bytes: Uint8Array,
): void {
    buf.push(...encodeVarint((field << 3) | 2));
    buf.push(...encodeVarint(bytes.length));
    for (let i = 0; i < bytes.length; i += 1) {
        buf.push(bytes[i]!);
    }
}

export function writeStringField(
    buf: number[],
    field: number,
    text: string,
): void {
    writeBytesField(buf, field, Buffer.from(text, "utf8"));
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

export function parseProtoFields(buf: Uint8Array): ProtoField[] | null {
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
            let val = 0n;
            for (let b = 0; b < 8; b += 1) {
                val |= BigInt(buf[i + b]!) << BigInt(b * 8);
            }
            i += 8;
            fields.push({ field, wire, fixed64: val });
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
                = (buf[i]!
                    | (buf[i + 1]! << 8)
                    | (buf[i + 2]! << 16)
                    | (buf[i + 3]! << 24)) >>> 0;
            i += 4;
            fields.push({ field, wire, fixed32 });
        }
        else {
            return null;
        }
    }

    return fields;
}

function bytesToUtf8(bytes: Uint8Array | undefined): string {
    return bytes ? Buffer.from(bytes).toString("utf8") : "";
}

export function oidbCommandName(cmd: number, subCmd: number): string {
    return `OidbSvcTrpcTcp.0x${cmd.toString(16)}_${subCmd}`;
}

export interface EncodeOidbOptions {
    isUid?: boolean;
    clientVer?: string;
}

/**
 * 编码通用 OidbSvcTrpcTcpBase<T> 封包（对齐 Lagrange.Core-Sign）。
 * field 1 = Command, field 2 = SubCommand, field 4 = Body,
 * field 6 = ClientVer (optional), field 12 = Reserved (1 when isUid).
 */
export function encodeOidbPkg(
    cmd: number,
    subCmd: number,
    body: Uint8Array,
    options?: EncodeOidbOptions,
): Uint8Array {
    const out: number[] = [];
    writeVarintField(out, 1, cmd);
    writeVarintField(out, 2, subCmd);
    writeBytesField(out, 4, body);
    if (options?.clientVer) {
        writeStringField(out, 6, options.clientVer);
    }
    if (options?.isUid) {
        writeVarintField(out, 12, 1);
    }
    return Uint8Array.from(out);
}

export interface DecodedOidbPkg {
    command: number;
    subCommand: number;
    errorCode: number;
    errorMsg: string;
    body: Uint8Array;
}

export function decodeOidbPkg(data: Uint8Array): DecodedOidbPkg | null {
    if (!data || data.length === 0) {
        return null;
    }
    const fields = parseProtoFields(data);
    if (!fields) {
        return null;
    }

    let command = 0;
    let subCommand = 0;
    let errorCode = 0;
    let errorMsg = "";
    let body: Uint8Array = new Uint8Array(0);

    for (const f of fields) {
        if (f.field === 1 && f.varint !== undefined) {
            command = Number(f.varint);
        }
        else if (f.field === 2 && f.varint !== undefined) {
            subCommand = Number(f.varint);
        }
        else if (f.field === 3 && f.varint !== undefined) {
            errorCode = Number(BigInt.asIntN(32, f.varint));
        }
        else if (f.field === 4 && f.bytes) {
            body = f.bytes;
        }
        else if (f.field === 5 && f.bytes) {
            errorMsg = bytesToUtf8(f.bytes).trim();
        }
    }

    return { command, subCommand, errorCode, errorMsg, body };
}

/* ==================== AI 语音：OidbSvcTrpcTcp.0x929d_0 / 0x929b_0 ==================== */

export function encodeFetchAiCharactersReq(
    groupUin: bigint,
    chatType: AiVoiceChatType = 1,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupUin);
    writeVarintField(body, 2, chatType);
    return encodeOidbPkg(0x929d, 0, Uint8Array.from(body));
}

export function decodeFetchAiCharactersRsp(
    body: Uint8Array,
): AiVoiceCategory[] {
    if (!body || body.length === 0) {
        return [];
    }
    const root = parseProtoFields(body);
    if (!root) {
        return [];
    }

    const categories: AiVoiceCategory[] = [];
    for (const f of root) {
        if (f.field !== 1 || !f.bytes) {
            continue;
        }
        const catFields = parseProtoFields(f.bytes);
        if (!catFields) {
            continue;
        }
        let type = "";
        const characters: AiVoiceCharacter[] = [];
        for (const cf of catFields) {
            if (cf.field === 1 && cf.bytes) {
                type = bytesToUtf8(cf.bytes).trim();
            }
            else if (cf.field === 2 && cf.bytes) {
                const charFields = parseProtoFields(cf.bytes);
                if (!charFields) {
                    continue;
                }
                let id = "";
                let name = "";
                let previewUrl = "";
                for (const pf of charFields) {
                    if (pf.field === 1 && pf.bytes) {
                        id = bytesToUtf8(pf.bytes).trim();
                    }
                    else if (pf.field === 2 && pf.bytes) {
                        name = bytesToUtf8(pf.bytes).trim();
                    }
                    else if (pf.field === 3 && pf.bytes) {
                        previewUrl = bytesToUtf8(pf.bytes).trim();
                    }
                }
                if (id) {
                    characters.push({
                        id,
                        name: name || id,
                        previewUrl,
                    });
                }
            }
        }
        if (characters.length > 0) {
            categories.push({
                type: type || "默认",
                characters,
            });
        }
    }
    return categories;
}

export function encodeGroupAiRecordReq(
    groupUin: bigint,
    voiceId: string,
    text: string,
    chatType: AiVoiceChatType,
    msgRandom: number,
): Uint8Array {
    const clientMsgInfo: number[] = [];
    writeVarintField(clientMsgInfo, 1, msgRandom >>> 0);

    const body: number[] = [];
    writeVarintField(body, 1, groupUin);
    writeStringField(body, 2, voiceId);
    writeStringField(body, 3, text);
    writeVarintField(body, 4, chatType);
    writeBytesField(body, 5, Uint8Array.from(clientMsgInfo));
    return encodeOidbPkg(0x929b, 0, Uint8Array.from(body));
}

export interface DecodedGroupAiRecordRsp {
    status: number;
    msgInfoBytes: Uint8Array | null;
}

export function decodeGroupAiRecordRsp(
    body: Uint8Array,
): DecodedGroupAiRecordRsp {
    if (!body || body.length === 0) {
        return { status: 0, msgInfoBytes: null };
    }
    const fields = parseProtoFields(body);
    if (!fields) {
        return { status: 0, msgInfoBytes: null };
    }

    let status = 0;
    let msgInfoBytes: Uint8Array | null = null;
    for (const f of fields) {
        if (f.field === 1 && f.varint !== undefined) {
            status = Number(f.varint);
        }
        else if (f.field === 4 && f.bytes && f.bytes.length > 0) {
            msgInfoBytes = f.bytes;
        }
    }
    return { status, msgInfoBytes };
}

/* ==================== 资料卡点赞：OidbSvcTrpcTcp.0x7e5_104 ==================== */

export function encodeFriendLikeReq(
    targetUin: bigint,
    count: number,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 11, targetUin);
    writeVarintField(body, 12, 71);
    writeVarintField(body, 13, Math.max(1, Math.min(20, Math.trunc(count))));
    return encodeOidbPkg(0x7e5, 104, Uint8Array.from(body), { isUid: true });
}

/* ==================== 群打卡：OidbSvcTrpcTcp.0xeb7_1 ==================== */

export function encodeGroupClockInReq(
    selfUin: string,
    groupUin: string,
    appVersion: string,
): Uint8Array {
    const inner: number[] = [];
    writeStringField(inner, 1, selfUin);
    writeStringField(inner, 2, groupUin);
    if (appVersion) {
        writeStringField(inner, 3, appVersion);
    }
    const body: number[] = [];
    writeBytesField(body, 2, Uint8Array.from(inner));
    return encodeOidbPkg(0xeb7, 1, Uint8Array.from(body));
}

export interface DecodedGroupClockInRsp {
    title: string;
    keepDayText: string;
    groupRankText: string;
    detailUrl: string;
}

export function decodeGroupClockInRsp(
    body: Uint8Array,
): DecodedGroupClockInRsp | null {
    if (!body || body.length === 0) {
        return null;
    }
    const root = parseProtoFields(body);
    const outerBodyBytes = root?.find(f => f.field === 2 && f.bytes)?.bytes;
    if (!outerBodyBytes) {
        return null;
    }
    const mid = parseProtoFields(outerBodyBytes);
    const resultBytes = mid?.find(f => f.field === 2 && f.bytes)?.bytes;
    if (!resultBytes) {
        return null;
    }
    const resFields = parseProtoFields(resultBytes);
    if (!resFields) {
        return null;
    }

    let title = "";
    let keepDayText = "";
    const clockInInfo1: string[] = [];
    let detailUrl = "";

    for (const f of resFields) {
        if (f.field === 1 && f.bytes) {
            title = bytesToUtf8(f.bytes).trim();
        }
        else if (f.field === 2 && f.bytes) {
            keepDayText = bytesToUtf8(f.bytes).trim();
        }
        else if (f.field === 3 && f.bytes) {
            clockInInfo1.push(bytesToUtf8(f.bytes).trim());
        }
        else if (f.field === 4 && f.bytes) {
            detailUrl = bytesToUtf8(f.bytes).trim();
        }
    }

    return {
        title,
        keepDayText,
        groupRankText: clockInInfo1[0] || "",
        detailUrl,
    };
}

/* ==================== 群待办：OidbSvcTrpcTcp.0xf8e_1 / 0xf90_{1,2,3} ==================== */

export function encodeGroupGetTodoReq(groupUin: bigint): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupUin);
    return encodeOidbPkg(0xf8e, 1, Uint8Array.from(body));
}

export interface DecodedGroupTodoRsp {
    groupUin: number;
    sequence: number;
    preview: string;
    rawFieldsSummary?: string;
}

export function decodeGroupGetTodoRsp(
    body: Uint8Array,
): DecodedGroupTodoRsp | null {
    if (!body || body.length === 0) {
        return null;
    }
    const root = parseProtoFields(body);
    const innerBytes = root?.find(f => f.field === 1 && f.bytes)?.bytes;
    if (!innerBytes) {
        return null;
    }
    const fields = parseProtoFields(innerBytes);
    if (!fields) {
        return null;
    }

    let groupUin = 0;
    let sequence = 0;
    let preview = "";

    for (const f of fields) {
        if (f.field === 1 && f.varint !== undefined) {
            groupUin = Number(f.varint);
        }
        else if (f.field === 2 && f.varint !== undefined) {
            sequence = Number(f.varint);
        }
        else if (f.field === 6 && f.bytes) {
            preview = bytesToUtf8(f.bytes).trim();
        }
    }

    const rawFieldsSummary = fields
        .map(f =>
            f.varint !== undefined
                ? `${f.field}:v=${f.varint.toString()}`
                : f.bytes
                    ? `${f.field}:b(${f.bytes.length})`
                    : `${f.field}:w${f.wire}`,
        )
        .join(",");

    return { groupUin, sequence, preview, rawFieldsSummary };
}

export function encodeGroupTodoMutationReq(
    subCmd: 1 | 2 | 3,
    groupUin: bigint,
    sequence?: number,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupUin);
    if (subCmd === 1 && sequence !== undefined && Number.isSafeInteger(sequence) && sequence > 0) {
        writeVarintField(body, 2, sequence);
    }
    return encodeOidbPkg(0xf90, subCmd, Uint8Array.from(body));
}

/* ==================== 群管理 JSAPI JSON OIDB（0x9f7e_0 / 0x9f83_0） ==================== */

export function qunJsapiOidbCommandName(cmd: number, subCmd: number): string {
    return `MQUpdateSvc_com_qq_qun.web.OidbSvcTrpcJsapiTcp.0x${cmd.toString(16)}_${subCmd}`;
}

/**
 * 编码 MQUpdateSvc_com_qq_qun.web.OidbSvcTrpcJsapiTcp 请求包。
 * field 2 = 0 (varint), field 3 = UTF-8 JSON 字符串。
 */
export function encodeJsapiOidbJsonReq(payload: Record<string, unknown>): Uint8Array {
    const out: number[] = [];
    writeVarintField(out, 2, 0);
    writeStringField(out, 3, JSON.stringify(payload));
    return Uint8Array.from(out);
}

export interface DecodedJsapiOidbJsonRsp {
    errorCode: number;
    subErrorCode: number;
    errorMsg: string;
    jsonText: string;
    json: unknown;
}

/**
 * 解码 MQUpdateSvc_com_qq_qun.web.OidbSvcTrpcJsapiTcp 响应包。
 * field 1 = errCode, field 2 = subErr, field 3 = flag, field 4 = UTF-8 JSON body, field 5 = error/meta bytes。
 */
export function decodeJsapiOidbJsonRsp(data: Uint8Array): DecodedJsapiOidbJsonRsp | null {
    if (!data || data.length === 0) {
        return null;
    }
    const fields = parseProtoFields(data);
    if (!fields) {
        return null;
    }

    let errorCode = 0;
    let subErrorCode = 0;
    let errorMsg = "";
    let jsonText = "";

    for (const f of fields) {
        if (f.field === 1 && f.varint !== undefined) {
            errorCode = Number(BigInt.asIntN(32, f.varint));
        }
        else if (f.field === 2 && f.varint !== undefined) {
            subErrorCode = Number(BigInt.asIntN(32, f.varint));
        }
        else if (f.field === 3 && f.varint !== undefined && errorCode === 0) {
            const code3 = Number(BigInt.asIntN(32, f.varint));
            if (code3 !== 0) {
                errorCode = code3;
            }
        }
        else if (f.field === 4 && f.bytes) {
            jsonText = bytesToUtf8(f.bytes).trim();
        }
        else if (f.field === 5 && f.bytes && f.bytes.length > 0) {
            const sub = parseProtoFields(f.bytes);
            if (sub) {
                const subCode = sub.find(sf => sf.field === 1 && sf.varint !== undefined)?.varint;
                const subMsg = sub.find(sf => sf.field === 2 && sf.bytes)?.bytes;
                if (subCode !== undefined && subCode !== 0n && errorCode === 0) {
                    errorCode = Number(BigInt.asIntN(32, subCode));
                }
                if (subMsg && subMsg.length > 0) {
                    errorMsg = bytesToUtf8(subMsg).trim();
                }
            }
            else {
                const text = bytesToUtf8(f.bytes).trim();
                if (/^[\x20-\x7e\u4e00-\u9fff\p{P}\s]+$/u.test(text)) {
                    errorMsg = text;
                }
            }
        }
    }

    let json: unknown = null;
    if (jsonText) {
        try {
            json = JSON.parse(jsonText);
        }
        catch {
            json = null;
        }
    }

    return { errorCode, subErrorCode, errorMsg, jsonText, json };
}

/* ==================== 群黑名单与通用黑名单（0x924d_1 / 0x9e95_1 / 0x924e_1 / 0x9ec4_0） ==================== */

/** scope: 0 = 本群黑名单，1 = 通用黑名单 */
export type GroupBlacklistScopeCode = 0 | 1;

/**
 * 编码拉取群黑名单 / 通用黑名单列表请求：OidbSvcTrpcTcp.0x924d_1
 * body: f1 = groupCode (通用为 0 或群号), f2 = limit (默认 500), f3 = offset, f10 = scope (0=本群, 1=通用)
 * outer: f12 = 1 (isUid: true)
 */
export function encodeGroupBlacklistListReq(
    groupCode: bigint,
    scope: GroupBlacklistScopeCode,
    limit = 500,
    offset = 0,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    writeVarintField(body, 2, Math.max(1, Math.min(500, Math.trunc(limit))));
    writeVarintField(body, 3, Math.max(0, Math.trunc(offset)));
    writeVarintField(body, 10, scope);
    return encodeOidbPkg(0x924d, 1, Uint8Array.from(body), { isUid: true });
}

export interface DecodedGroupBlacklistItem {
    uin: string;
    nickname: string;
    addedAt: number;
    operatorUin: string;
    sourceType?: number;
}

export interface DecodedGroupBlacklistListRsp {
    items: DecodedGroupBlacklistItem[];
    nextOffset: number;
    isEnd: boolean;
}

export function decodeGroupBlacklistListRsp(
    body: Uint8Array,
): DecodedGroupBlacklistListRsp {
    if (!body || body.length === 0) {
        return { items: [], nextOffset: 0, isEnd: true };
    }
    const root = parseProtoFields(body);
    if (!root) {
        return { items: [], nextOffset: 0, isEnd: true };
    }

    const items: DecodedGroupBlacklistItem[] = [];
    let nextOffset = 0;
    let isEnd = true;

    for (const f of root) {
        if (f.field === 2 && f.bytes) {
            const sub = parseProtoFields(f.bytes);
            if (!sub) {
                continue;
            }
            let uin = "";
            let nickname = "";
            let addedAt = 0;
            let operatorUin = "";
            let sourceType: number | undefined;
            for (const sf of sub) {
                if (sf.field === 1 && sf.varint !== undefined) {
                    uin = sf.varint.toString();
                }
                else if (sf.field === 2 && sf.bytes) {
                    nickname = bytesToUtf8(sf.bytes).trim();
                }
                else if (sf.field === 3 && sf.varint !== undefined) {
                    addedAt = Number(sf.varint);
                }
                else if (sf.field === 4 && sf.varint !== undefined) {
                    operatorUin = sf.varint.toString();
                }
                else if (sf.field === 5 && sf.varint !== undefined) {
                    sourceType = Number(sf.varint);
                }
            }
            if (uin && uin !== "0") {
                items.push({
                    uin,
                    nickname: nickname || uin,
                    addedAt: Number.isFinite(addedAt) ? addedAt : 0,
                    operatorUin,
                    sourceType,
                });
            }
        }
        else if (f.field === 3 && f.varint !== undefined) {
            nextOffset = Number(f.varint);
        }
        else if (f.field === 4 && f.varint !== undefined) {
            isEnd = f.varint !== 0n;
        }
    }

    return { items, nextOffset, isEnd };
}

/**
 * 编码添加群黑名单 / 通用黑名单请求：OidbSvcTrpcTcp.0x9e95_1
 * body: f1 = groupCode (通用为 0 或群号), repeated f2 = targetUin, f10 = scope (0=本群, 1=通用)
 */
export function encodeGroupBlacklistAddReq(
    groupCode: bigint,
    targetUins: bigint[],
    scope: GroupBlacklistScopeCode,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    for (const uin of targetUins) {
        writeVarintField(body, 2, uin);
    }
    writeVarintField(body, 10, scope);
    return encodeOidbPkg(0x9e95, 1, Uint8Array.from(body), { isUid: true });
}

/**
 * 编码移出群黑名单 / 通用黑名单请求：OidbSvcTrpcTcp.0x924e_1
 * body: f1 = groupCode (通用为 0 或群号), repeated f2 = targetUin, f10 = scope (0=本群, 1=通用)
 */
export function encodeGroupBlacklistRemoveReq(
    groupCode: bigint,
    targetUins: bigint[],
    scope: GroupBlacklistScopeCode,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    for (const uin of targetUins) {
        writeVarintField(body, 2, uin);
    }
    writeVarintField(body, 10, scope);
    return encodeOidbPkg(0x924e, 1, Uint8Array.from(body), { isUid: true });
}

/**
 * 编码黑名单联动同步包：OidbSvcTrpcTcp.0x9ec4_0
 * f1 = op (1=本群黑名单同步, 2=通用黑名单同步), f2 = targetUin, f3 = groupCode (通用可为 0 或来源群号)
 */
export function encodeGroupBlacklistSyncReq(
    op: 1 | 2,
    targetUin: bigint,
    groupCode: bigint,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, op);
    writeVarintField(body, 2, targetUin);
    writeVarintField(body, 3, groupCode);
    return encodeOidbPkg(0x9ec4, 0, Uint8Array.from(body), { isUid: true });
}
