import type {
    SuperQQShow2DItem,
    SuperQQShow2DProfile,
} from "../../shared";

import { Buffer } from "node:buffer";
import {
    encodeOidbPkg,
    parseProtoFields,
    writeBytesField,
    writeStringField,
    writeVarintField,
} from "./oidb";

export const CMD_QQSHOW_2D_GET = "OidbSvcTrpcTcp.0x9572_0";
export const CMD_QQSHOW_2D_SWITCH_FE1 = "OidbSvcTrpcTcp.0xfe1_8";

function utf8(bytes: Uint8Array | undefined): string {
    return bytes ? Buffer.from(bytes).toString("utf8") : "";
}

function decodeBigEndianUint(bytes: Uint8Array): number | undefined {
    if (!bytes || bytes.length === 0 || bytes.length > 8) {
        return undefined;
    }
    let acc = 0n;
    for (let i = 0; i < bytes.length; i += 1) {
        acc = (acc << 8n) | BigInt(bytes[i]!);
    }
    if (acc > BigInt(Number.MAX_SAFE_INTEGER)) {
        return undefined;
    }
    return Number(acc);
}

function encodeQQShow2DCommonHeader(): Uint8Array {
    const gMsg: number[] = [];
    writeStringField(gMsg, 1, "9.3.95");
    writeVarintField(gMsg, 3, 109);

    const hMsg: number[] = [];
    writeBytesField(hMsg, 1, Uint8Array.from(gMsg));
    writeVarintField(hMsg, 3, 2);
    return Uint8Array.from(hMsg);
}

/* ==================== 2D 新版 QQ 秀 / AI 形象 (OIDB 0x9572_0) ==================== */

export function encodeGet2DQQShowReq(uins: bigint[]): Uint8Array {
    const body: number[] = [];
    writeBytesField(body, 1, encodeQQShow2DCommonHeader());
    for (const uin of uins) {
        writeVarintField(body, 2, uin);
    }
    return encodeOidbPkg(0x9572, 0, Uint8Array.from(body));
}

function parseSingle2DQQShowEntry(bytes: Uint8Array): SuperQQShow2DProfile | null {
    const entry = parseProtoFields(bytes);
    if (!entry) {
        return null;
    }

    let uin = "";
    let characterType: number | undefined;
    let dressKey = "";
    let updateTime = 0;
    let actionId = "";
    let firstFrameIcon = "";
    let hdImage = "";
    const iconMap = new Map<number, string>();
    const items: SuperQQShow2DItem[] = [];

    for (const ef of entry) {
        if (ef.field === 1 && ef.varint !== undefined) {
            uin = ef.varint.toString();
        }
        else if (ef.field === 2 && ef.bytes) {
            const charFields = parseProtoFields(ef.bytes) ?? [];
            for (const cf of charFields) {
                if (cf.field !== 1 || !cf.bytes) {
                    continue;
                }
                const itemFields = parseProtoFields(cf.bytes) ?? [];
                let partType = 0;
                let itemId = "";
                let aigcId = "";
                const occupiedParts: number[] = [];
                for (const itf of itemFields) {
                    if (itf.field === 1 && itf.varint !== undefined) {
                        partType = Number(itf.varint);
                    }
                    else if (itf.field === 2 && itf.bytes) {
                        itemId = utf8(itf.bytes).trim();
                    }
                    else if (itf.field === 3 && itf.bytes) {
                        aigcId = utf8(itf.bytes).trim();
                    }
                    else if (itf.field === 4 && itf.varint !== undefined) {
                        occupiedParts.push(Number(itf.varint));
                    }
                }
                if (itemId) {
                    items.push({
                        partType,
                        itemId,
                        aigcId,
                        occupiedParts,
                    });
                }
            }
        }
        else if (ef.field === 3 && ef.varint !== undefined) {
            characterType = Number(ef.varint);
        }
        else if (ef.field === 4 && ef.bytes) {
            dressKey = utf8(ef.bytes).trim();
        }
        else if (ef.field === 5 && ef.varint !== undefined) {
            updateTime = Number(ef.varint);
        }
        else if (ef.field === 6 && ef.bytes) {
            firstFrameIcon = utf8(ef.bytes).trim();
        }
        else if (ef.field === 7 && ef.bytes) {
            actionId = utf8(ef.bytes).trim();
        }
        else if (ef.field === 8 && ef.bytes) {
            hdImage = utf8(ef.bytes).trim();
        }
        else if (ef.field === 9 && ef.bytes) {
            const mapFields = parseProtoFields(ef.bytes) ?? [];
            let k = -1;
            let v = "";
            for (const mf of mapFields) {
                if (mf.field === 1 && mf.varint !== undefined) {
                    k = Number(mf.varint);
                }
                else if (mf.field === 2 && mf.bytes) {
                    v = utf8(mf.bytes).trim();
                }
            }
            if (k >= 0 && v) {
                iconMap.set(k, v);
            }
        }
    }

    if (!firstFrameIcon) {
        firstFrameIcon = iconMap.get(2) ?? iconMap.get(0) ?? "";
    }

    if (!uin) {
        return null;
    }

    const available = items.length > 0 || Boolean(hdImage || firstFrameIcon);
    return {
        available,
        uin,
        dressKey,
        updateTime,
        actionId: actionId || "2000000086",
        firstFrameIcon,
        hdImage,
        items,
        characterType,
    };
}

export function decodeBatch2DQQShowRsp(
    body: Uint8Array,
): Map<string, SuperQQShow2DProfile> {
    const out = new Map<string, SuperQQShow2DProfile>();
    if (!body || body.length === 0) {
        return out;
    }
    const root = parseProtoFields(body);
    if (!root) {
        return out;
    }
    for (const f of root) {
        if (f.field !== 2 || !f.bytes) {
            continue;
        }
        const parsed = parseSingle2DQQShowEntry(f.bytes);
        if (parsed && parsed.uin) {
            out.set(parsed.uin, parsed);
        }
    }
    return out;
}

export function decodeGet2DQQShowRsp(
    body: Uint8Array,
    targetUin: string,
): SuperQQShow2DProfile {
    const empty: SuperQQShow2DProfile = {
        available: false,
        uin: targetUin,
        dressKey: "",
        updateTime: 0,
        actionId: "",
        firstFrameIcon: "",
        hdImage: "",
        items: [],
    };
    const batch = decodeBatch2DQQShowRsp(body);
    if (targetUin && batch.has(targetUin)) {
        return batch.get(targetUin)!;
    }
    if (!targetUin) {
        const first = batch.values().next().value;
        if (first) {
            return first;
        }
    }
    return empty;
}

/* ==================== 批量查询 2D QQ 秀存在标识与场景开关 (OIDB 0xfe1_8) ==================== */

export interface QQShow2DExtSwitchEntry {
    uin: string;
    /** key 47233: QQ 秀标识 / v1 封面图 URL，非空表示用户存在 2D QQ 秀 */
    qqShowFlag?: string;
    /** key 47237 (scene 1): 总开关 (0=默认开, 1=开, 2=关) */
    globalSwitch?: number;
    /** key 47257 (scene 4): 聊天 AIO 开关 (0=默认开, 1=开, 2=关) */
    aioSwitch?: number;
}

/**
 * OIDB 0xfe1_8：field 1 为 repeated uint64 uin，field 3 为 keys 子消息，外层需带 isUid: true (f12=1)。
 * 单包可批量查询最多 40 个 QQ 号的 47233 (存在标识)、47237 (总开关)、47257 (聊天展示开关)。
 */
export function encodeGet2DSwitchByUinReq(uins: bigint[]): Uint8Array {
    const keysMsg: number[] = [];
    writeVarintField(keysMsg, 1, 47233);
    writeVarintField(keysMsg, 1, 47237);
    writeVarintField(keysMsg, 1, 47257);

    const reqBody: number[] = [];
    for (const uin of uins) {
        writeVarintField(reqBody, 1, uin);
    }
    writeBytesField(reqBody, 3, Uint8Array.from(keysMsg));
    return encodeOidbPkg(0xfe1, 8, Uint8Array.from(reqBody), { isUid: true });
}

export function decodeGet2DSwitchByUinRsp(
    body: Uint8Array,
): Map<string, QQShow2DExtSwitchEntry> {
    const out = new Map<string, QQShow2DExtSwitchEntry>();
    if (!body || body.length === 0) {
        return out;
    }
    const root = parseProtoFields(body);
    if (!root) {
        return out;
    }
    for (const pf of root) {
        if (pf.field !== 1 || !pf.bytes) {
            continue;
        }
        const pFields = parseProtoFields(pf.bytes) ?? [];
        let uin = "";
        let bizBytes: Uint8Array | null = null;
        for (const x of pFields) {
            if (x.field === 1 && x.varint !== undefined) {
                uin = x.varint.toString();
            }
            else if (x.field === 2 && x.bytes) {
                bizBytes = x.bytes;
            }
            else if (x.field === 3 && x.varint !== undefined && !uin) {
                uin = x.varint.toString();
            }
        }
        if (!bizBytes || !uin) {
            continue;
        }

        const item: QQShow2DExtSwitchEntry = { uin };
        for (const bf of parseProtoFields(bizBytes) ?? []) {
            if (bf.field === 1 && bf.bytes) {
                let k = 0;
                let v: number | undefined;
                for (const mf of parseProtoFields(bf.bytes) ?? []) {
                    if (mf.field === 1 && mf.varint !== undefined) {
                        k = Number(mf.varint);
                    }
                    else if (mf.field === 2 && mf.varint !== undefined) {
                        v = Number(mf.varint);
                    }
                }
                if (v !== undefined) {
                    if (k === 47237) {
                        item.globalSwitch = v;
                    }
                    else if (k === 47257) {
                        item.aioSwitch = v;
                    }
                }
            }
            else if (bf.field === 2 && bf.bytes) {
                let k = 0;
                let val: Uint8Array | null = null;
                for (const mf of parseProtoFields(bf.bytes) ?? []) {
                    if (mf.field === 1 && mf.varint !== undefined) {
                        k = Number(mf.varint);
                    }
                    else if (mf.field === 2 && mf.bytes) {
                        val = mf.bytes;
                    }
                }
                if (!val) {
                    continue;
                }
                if (k === 47233) {
                    item.qqShowFlag = utf8(val).trim();
                }
                else if (k === 47237 && item.globalSwitch === undefined) {
                    item.globalSwitch = decodeBigEndianUint(val);
                }
                else if (k === 47257 && item.aioSwitch === undefined) {
                    item.aioSwitch = decodeBigEndianUint(val);
                }
            }
        }
        out.set(uin, item);
    }
    return out;
}
