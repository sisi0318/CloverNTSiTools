import type { GroupHonorInfo, UserVasInfo, VasVipUserData } from "@clovernt/sdk";
import type {
    BatchGetGroupMemberBadgesRequest,
    BatchGetGroupMemberBadgesResult,
    GroupBadgeIconItem,
    GroupMemberBadgeProfile,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    parseProtoFields,
    writeBytesField,
    writeStringField,
    writeVarintField,
} from "../proto/oidb";

const DEFAULT_NAMEPLATE_ID = 20712;
const HONOR_CACHE_TTL_MS = 15 * 60_000;
const VAS_CACHE_TTL_MS = 20 * 60_000;
const ASSET_CACHE_TTL_MS = 60 * 60_000;
const SWEEP_INTERVAL_MS = 10 * 60_000;

const MAX_HONOR_GROUPS = 24;
const MAX_HONOR_MEMBERS_PER_GROUP = 500;
const MAX_VAS_USERS = 400;
const MAX_ASSET_ENTRIES = 160;
const NEGATIVE_ASSET_TTL_MS = 45_000;
const VAS_CONCURRENCY = 6;
const KERNEL_CALL_TIMEOUT_MS = 6_000;
const FE7_CHUNK_SIZE = 60;
const FE1_CHUNK_SIZE = 60;
const KEY_VAS_DIALOGUE = 27375;
/** 手机 QQ `TroopInfo.isTroopHonorOpen()`: `dwGroupFlagExt3` bit 25 = 1 表示该群关闭了群荣誉展示 */
const GROUP_FLAG_EXT3_HONOR_DISABLED_BIT = 33_554_432; // 1 << 25 (0x02000000)
const GROUP_SWITCH_CACHE_TTL_MS = 10 * 60_000;
const GROUP_SWITCH_TIMEOUT_MS = 4_000;
const OIDB_TIMEOUT_MS = 8_000;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const safePromise = promise.catch(() => fallback);
    const timeoutPromise = new Promise<T>(resolve => {
        timer = setTimeout(() => resolve(fallback), ms);
        timer.unref?.();
    });
    return Promise.race([safePromise, timeoutPromise]).finally(() => {
        if (timer) {
            clearTimeout(timer);
        }
    });
}

/** 冒尖小春笋内置 SVG（避免缺失外部 PNG 时显示破图） */
const SPROUT_ICON_DATA_URL = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9.5" fill="#e8f8ee"/><path d="M10 15.5V9.2M10 10.2C9.8 7 7.4 5.2 4.8 5.6c.2 2.8 2 4.7 5.2 4.6ZM10 9.6c.2-3.2 2.6-5 5.2-4.6-.2 2.8-2 4.7-5.2 4.6Z" fill="#22c55e" stroke="#15803d" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}`;

interface HonorMetaDef {
    id: number;
    name: string;
    priority: number;
    normalUrl: string;
    richUrl?: string;
}

/** 对齐手机 QQ 9.3.95 `com.tencent.mobileqq.troop.honor.config.b` 官方 CDN 图标配置 */
const GROUP_HONOR_DEFS: Readonly<Record<number, HonorMetaDef>> = {
    1: {
        id: 1,
        name: "龙王",
        priority: 1,
        normalUrl: "https://qq-ecommerce.cdn-go.cn/url/latest/defaultmode/qqgroup/9165/qecommerce_group_dragonking_0_small.png",
        richUrl: "https://tianquan.gtimg.cn/shoal/vaclient/groupInteract-new-250808-dragon.png",
    },
    14: {
        id: 14,
        name: "善财福禄寿",
        priority: 2,
        normalUrl: "https://qq-ecommerce.cdn-go.cn/url/latest/defaultmode/qqgroup/9165/qecommerce_group_caishen_0_small.png",
    },
    3: {
        id: 3,
        name: "群聊炽焰",
        priority: 3,
        normalUrl: "https://qq-ecommerce.cdn-go.cn/url/latest/defaultmode/qqgroup/9165/qecommerce_group_groupflame2_0_small.png",
        richUrl: "https://tianquan.gtimg.cn/shoal/vaclient/groupInteract-new-250808-bigfire.png",
    },
    2: {
        id: 2,
        name: "群聊之火",
        priority: 4,
        normalUrl: "https://qq-ecommerce.cdn-go.cn/url/latest/defaultmode/qqgroup/9165/qecommerce_group_groupflame1_0_small.png",
        richUrl: "https://tianquan.gtimg.cn/shoal/vaclient/groupInteract-new-250808-smallfire.png",
    },
    4: {
        id: 4,
        name: "冒尖小春笋",
        priority: 5,
        normalUrl: SPROUT_ICON_DATA_URL,
    },
    6: {
        id: 6,
        name: "快乐源泉",
        priority: 6,
        normalUrl: "https://qq-ecommerce.cdn-go.cn/url/latest/defaultmode/qqgroup/9165/qecommerce_group_happysourse_0_small.png",
    },
    7: {
        id: 7,
        name: "学术新星",
        priority: 7,
        normalUrl: "https://sola.gtimg.cn/aoi/sola/20200515140645_j0X6gbuHNP.png",
    },
    8: {
        id: 8,
        name: "顶尖学霸",
        priority: 8,
        normalUrl: "https://sola.gtimg.cn/aoi/sola/20200515140639_0CtWOpfVzK.png",
    },
    9: {
        id: 9,
        name: "至尊学神",
        priority: 9,
        normalUrl: "https://sola.gtimg.cn/aoi/sola/20200515140628_P8UEYBjMBT.png",
    },
    10: {
        id: 10,
        name: "一笔当先",
        priority: 10,
        normalUrl: "https://sola.gtimg.cn/aoi/sola/20200515140654_4r94tSCdaB.png",
    },
    13: {
        id: 13,
        name: "壕礼皇冠",
        priority: 12,
        normalUrl: "https://sola.gtimg.cn/aoi/sola/20200930154050_juZOAMg7pt.png",
    },
};

const PRIVILEGE_TYPE_NAMES: Readonly<Record<number, string>> = {
    4: "腾讯视频 VIP",
    101: "红钻",
    102: "黄钻",
    103: "绿钻",
    105: "微云会员",
    107: "超级会员体育",
    108: "王卡俱乐部",
    109: "超级会员音乐",
    113: "大会员",
    115: "CF VIP",
    116: "腾讯文档会员",
    117: "个性装扮",
    118: "蓝钻",
    119: "情侣黄钻",
};

interface MemberHonorRecord {
    honorIds: number[];
    richFlag: number;
    dayCounts: Record<number, number>;
    descriptions: Record<number, string>;
}

interface GroupHonorSwitchInfo {
    honorOpen: boolean;
    groupFlagExt3: number;
    groupFlagExt4: number;
    flameSwitchState: number;
    expiresAt: number;
}

interface GroupHonorCacheEntry {
    byUin: Map<string, MemberHonorRecord>;
    queriedUins: Set<string>;
    honorInfoLoaded: boolean;
    expiresAt: number;
}

interface MemberDialogueFlags {
    /** field 1: nameplate_pendant_itemid（扩展铭牌挂饰 ID） */
    extendNameplateId: number;
    /** field 4: vipstar_flag（群聊会员铭牌展示/佩戴开关，1 = 佩戴） */
    vipStarFlag: number;
    /** field 5: diy_nameplate_ids */
    diyNameplateIds: number[];
    /** field 7: aio_badge_show_switch（0/2 = 展示扩展铭牌，1 = 全部隐藏，3 = 仅游戏铭牌/隐藏扩展铭牌） */
    aioBadgeShowSwitch: number;
}

interface CachedVasEntry {
    vas?: UserVasInfo;
    vip?: VasVipUserData;
    dialogue?: MemberDialogueFlags;
    expiresAt: number;
}

interface CachedAssetEntry {
    localPath: string;
    expiresAt: number;
}

interface MemberQueryItem {
    uin: string;
    uid: string;
}

function toAppImgUrl(localFilePath: string): string {
    const trimmed = localFilePath.trim();
    if (!trimmed) {
        return "";
    }
    if (/^(?:app|appimg|blob|data|https?):/i.test(trimmed)) {
        return trimmed;
    }
    return encodeURI(`appimg://${trimmed.replace(/\\/g, "/")}`);
}

async function fileExists(p: string): Promise<boolean> {
    try {
        const st = await fs.stat(p);
        return st.isFile();
    }
    catch {
        return false;
    }
}

function resolveNameplateVipType(
    vas?: UserVasInfo,
    vip?: VasVipUserData,
): { vipType: number; level: number; label: string; isSvipOrBigClub: boolean } {
    const validTypes = new Set([1, 2, 3, 257, 258, 259]);
    const hasActiveVip = Boolean(vas?.vipFlag || vas?.svipFlag || vas?.bigClub);
    const isGray = Boolean(vas && vas.grayNameplateFlag > 0 && !hasActiveVip);

    if (!vas && !vip) {
        return { vipType: 0, level: 0, label: "", isSvipOrBigClub: false };
    }
    if (isGray || !hasActiveVip) {
        return { vipType: 0, level: 0, label: "", isSvipOrBigClub: false };
    }

    let vipType = 0;
    const rawType = vip?.nameplate?.vipTypeId || vas?.nameplateVipType || 0;
    if (validTypes.has(rawType)) {
        vipType = rawType;
    }
    else if (vas?.bigClub) {
        vipType = vas.yearVipFlag ? 259 : 3;
    }
    else if (vas?.svipFlag) {
        vipType = vas.yearVipFlag ? 258 : 2;
    }
    else if (vas?.vipFlag) {
        vipType = vas.yearVipFlag ? 257 : 1;
    }

    if (vipType === 0) {
        return { vipType: 0, level: 0, label: "", isSvipOrBigClub: false };
    }

    const baseType = vipType & 0x0f;
    const isYear = vipType > 15;
    const rawLevel = baseType === 3
        ? (vas?.bigClubLevel || vas?.vipLevel || 1)
        : (vas?.vipLevel || 1);
    const maxLevel = baseType === 3 ? 9 : 10;
    const level = Math.max(1, Math.min(maxLevel, Math.trunc(rawLevel)));
    const displayLevel = baseType === 1 ? Math.min(7, level) : level;
    const isSvipOrBigClub = Boolean(
        vas?.svipFlag || vas?.bigClub || baseType === 2 || baseType === 3,
    );

    const typeTitle = baseType === 3
        ? (isYear ? "年费大会员" : "大会员")
        : baseType === 2
            ? (isYear ? "年费超级会员" : "超级会员")
            : (isYear ? "年费 QQ 会员" : "QQ 会员");

    return {
        vipType,
        level,
        label: `${typeTitle} Lv.${displayLevel}`,
        isSvipOrBigClub,
    };
}

function encodeFetchGroupMembersHonorBody(groupId: string, uids: string[]): Uint8Array {
    // oidb.cmd0xfe7_4 GroupMemberBaseReq (list_type = 3 按 member_uids 精准拉取)
    const filter: number[] = [];
    writeVarintField(filter, 12, 1); // group_honor
    writeVarintField(filter, 50, 1); // rich_flag

    const req: number[] = [];
    writeVarintField(req, 1, BigInt(groupId));
    writeVarintField(req, 2, 3); // list_type = 3 (按 member_uids 精准拉取)
    writeVarintField(req, 3, 2); // mode = 2
    writeBytesField(req, 4, Uint8Array.from(filter));
    for (const uid of uids) {
        const mu: number[] = [];
        writeStringField(mu, 2, uid);
        writeBytesField(req, 5, Uint8Array.from(mu));
    }
    return Uint8Array.from(req);
}

function readPackedVarints(bytes: Uint8Array): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < bytes.length) {
        let val = 0n;
        let shift = 0n;
        let done = false;
        while (i < bytes.length && shift <= 63n) {
            const b = bytes[i++]!;
            val |= BigInt(b & 0x7f) << shift;
            if ((b & 0x80) === 0) {
                done = true;
                break;
            }
            shift += 7n;
        }
        if (!done) {
            break;
        }
        out.push(Number(val));
    }
    return out;
}

function decodeFetchGroupMembersHonorRsp(body: Uint8Array): Map<string, { honorIds: number[]; richFlag: number }> {
    const out = new Map<string, { honorIds: number[]; richFlag: number }>();
    for (const f of parseProtoFields(body) ?? []) {
        if (f.field !== 2 || !f.bytes) {
            continue;
        }
        let uin = "";
        const honorIds: number[] = [];
        let richFlag = 0;

        for (const mf of parseProtoFields(f.bytes) ?? []) {
            if (mf.field === 1 && mf.bytes) {
                for (const idf of parseProtoFields(mf.bytes) ?? []) {
                    if (idf.field === 4 && idf.varint !== undefined) {
                        uin = normalizeNumericId(idf.varint);
                    }
                }
            }
            else if (mf.field === 12 && mf.bytes) {
                for (const hf of parseProtoFields(mf.bytes) ?? []) {
                    if (hf.field === 1 && hf.varint !== undefined) {
                        const hid = Number(hf.varint);
                        if (hid > 0 && !honorIds.includes(hid)) {
                            honorIds.push(hid);
                        }
                    }
                    else if (hf.field === 1 && hf.bytes) {
                        for (const hid of readPackedVarints(hf.bytes)) {
                            if (hid > 0 && !honorIds.includes(hid)) {
                                honorIds.push(hid);
                            }
                        }
                    }
                }
            }
            else if (mf.field === 50 && mf.varint !== undefined) {
                richFlag = Number(mf.varint);
            }
        }
        if (uin && (honorIds.length > 0 || richFlag > 0)) {
            out.set(uin, { honorIds, richFlag });
        }
    }
    return out;
}

/**
 * 对齐手机 QQ 9.3.95 `com.tencent.mobileqq.troop.honor.util.a.e(int honorId, byte richFlag)`：
 * 从成员的 `richFlag` 位掩码解析各项荣誉/头衔的炫彩等级：
 * - `honorId === 1` (龙王)：bits 0..1（0 = 普通青龙，1 = 会员炫彩金龙）
 * - `honorId === 2 | 3` (群聊之火 / 群聊炽焰)：bits 2..3（0 = 普通橙/红火焰，1 = 会员炫彩粉/紫火焰）
 * - `honorId === 4` (群等级头衔背景)：bits 4..5（0 = 普通纯色，1 = SVIP 炫彩，2 = 大会员炫彩）
 */
function getHonorRichLevel(honorId: number, richFlag: number): number {
    if (!richFlag) {
        return 0;
    }
    if (honorId === 1) {
        return (richFlag >> 0) & 3;
    }
    if (honorId === 2 || honorId === 3) {
        return (richFlag >> 2) & 3;
    }
    if (honorId === 4) {
        return (richFlag >> 4) & 3;
    }
    return 0;
}

/**
 * 编码 OIDB 0x88d_0 / 0x88d_111 (GetGroupDetailInfoReq) 拉取群级 `group_flag_ext3` (f77)、
 * `group_flag_ext4` (f99) 及 `group_ext.group_ext_flame_data` (f109->f23)，
 * 用于判断该群是否已关闭群荣誉展示 (`(group_flag_ext3 & 0x02000000) != 0`)。
 */
function encodeFetchGroupDetailFlagsBody(groupId: string): Uint8Array {
    const flameFilter: number[] = [];
    writeVarintField(flameFilter, 1, 1); // switch_state
    writeVarintField(flameFilter, 2, 1); // state

    const extFilter: number[] = [];
    writeBytesField(extFilter, 23, Uint8Array.from(flameFilter)); // group_ext_flame_data

    const filter: number[] = [];
    writeVarintField(filter, 77, 1); // group_flag_ext3
    writeVarintField(filter, 99, 1); // group_flag_ext4
    writeBytesField(filter, 109, Uint8Array.from(extFilter)); // group_ext

    const reqInfo: number[] = [];
    writeVarintField(reqInfo, 1, BigInt(groupId));
    writeBytesField(reqInfo, 2, Uint8Array.from(filter));

    const req: number[] = [];
    writeVarintField(req, 1, 537072885); // appid (QQ client)
    writeBytesField(req, 2, Uint8Array.from(reqInfo));
    return Uint8Array.from(req);
}

function decodeFetchGroupDetailFlagsRsp(
    body: Uint8Array,
    targetGroupId: string,
): { ok: boolean; groupFlagExt3: number; groupFlagExt4: number; flameSwitchState: number } {
    for (const f of parseProtoFields(body) ?? []) {
        if (f.field !== 1 || !f.bytes) {
            continue;
        }
        let code = "";
        let result = -1;
        let detailBytes: Uint8Array | null = null;
        for (const rf of parseProtoFields(f.bytes) ?? []) {
            if (rf.field === 1 && rf.varint !== undefined) {
                code = normalizeNumericId(rf.varint);
            }
            else if (rf.field === 2 && rf.varint !== undefined) {
                result = Number(rf.varint);
            }
            else if (rf.field === 3 && rf.bytes) {
                detailBytes = rf.bytes;
            }
        }
        if ((code && code !== targetGroupId) || (result > 0 && !detailBytes) || !detailBytes) {
            continue;
        }
        let groupFlagExt3 = 0;
        let groupFlagExt4 = 0;
        let flameSwitchState = 0;
        for (const df of parseProtoFields(detailBytes) ?? []) {
            if (df.field === 77 && df.varint !== undefined) {
                groupFlagExt3 = Number(df.varint);
            }
            else if (df.field === 99 && df.varint !== undefined) {
                groupFlagExt4 = Number(df.varint);
            }
            else if (df.field === 109 && df.bytes) {
                for (const ef of parseProtoFields(df.bytes) ?? []) {
                    if (ef.field === 23 && ef.bytes) {
                        for (const flf of parseProtoFields(ef.bytes) ?? []) {
                            if (flf.field === 1 && flf.varint !== undefined) {
                                flameSwitchState = Number(flf.varint);
                            }
                        }
                    }
                }
            }
        }
        return { ok: true, groupFlagExt3, groupFlagExt4, flameSwitchState };
    }
    return { ok: false, groupFlagExt3: 0, groupFlagExt4: 0, flameSwitchState: 0 };
}

/**
 * 编码 OIDB 0xfe1_8 (GetProfileInfoByUidReq) 仅拉取 key 27375 (gxh_message.Dialogue)，
 * 用于获取准确的群聊佩戴开关 `vipstar_flag` (f4) 与 `aio_badge_show_switch` (f7)。
 */
function encodeFetchDialogueByUidsBody(uids: string[]): Uint8Array {
    const keysMsg: number[] = [];
    writeVarintField(keysMsg, 1, KEY_VAS_DIALOGUE);

    const reqBody: number[] = [];
    for (const uid of uids) {
        writeStringField(reqBody, 1, uid);
    }
    writeBytesField(reqBody, 3, Uint8Array.from(keysMsg));
    return Uint8Array.from(reqBody);
}

function decodeFetchDialogueByUidsRsp(body: Uint8Array): Map<string, MemberDialogueFlags> {
    const out = new Map<string, MemberDialogueFlags>();
    for (const pf of parseProtoFields(body) ?? []) {
        if (pf.field !== 1 || !pf.bytes) {
            continue;
        }
        let uid = "";
        let bizBytes: Uint8Array | null = null;
        for (const f of parseProtoFields(pf.bytes) ?? []) {
            if (f.field === 1 && f.bytes) {
                uid = Buffer.from(f.bytes).toString("utf8").trim();
            }
            else if (f.field === 2 && f.bytes) {
                bizBytes = f.bytes;
            }
        }
        if (!uid) {
            continue;
        }
        const flags: MemberDialogueFlags = {
            extendNameplateId: 0,
            vipStarFlag: 0,
            diyNameplateIds: [],
            aioBadgeShowSwitch: 0,
        };
        if (bizBytes) {
            for (const bf of parseProtoFields(bizBytes) ?? []) {
                if (bf.field !== 2 || !bf.bytes) {
                    continue;
                }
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
                if (k !== KEY_VAS_DIALOGUE || !val) {
                    continue;
                }
                for (const df of parseProtoFields(val) ?? []) {
                    if (df.field === 1 && df.varint !== undefined) {
                        flags.extendNameplateId = Number(df.varint);
                    }
                    else if (df.field === 4 && df.varint !== undefined) {
                        flags.vipStarFlag = Number(df.varint);
                    }
                    else if (df.field === 5 && df.varint !== undefined) {
                        const id = Number(df.varint);
                        if (id > 0 && !flags.diyNameplateIds.includes(id)) {
                            flags.diyNameplateIds.push(id);
                        }
                    }
                    else if (df.field === 5 && df.bytes) {
                        for (const id of readPackedVarints(df.bytes)) {
                            if (id > 0 && !flags.diyNameplateIds.includes(id)) {
                                flags.diyNameplateIds.push(id);
                            }
                        }
                    }
                    else if (df.field === 7 && df.varint !== undefined) {
                        flags.aioBadgeShowSwitch = Number(df.varint);
                    }
                }
            }
        }
        out.set(uid, flags);
    }
    return out;
}

/**
 * 群聊徽章增强主进程服务：
 * - 群荣誉 / 群聊火花：`ctx.nt.group.getHonorInfo` + `OIDB 0xfe7_4 (list_type = 3)` 双路聚合，映射手机 QQ 官方高清 CDN 图标
 * - 会员铭牌 / 扩展铭牌挂饰 / 特权徽章：`ctx.nt.vas.getUserVasInfoByUid` + `getBatchVipUserData` + `getNameplateResource` / `bid_44` 本地原生资产包
 */
export class GroupBadgesFeature implements MainFeature {
    readonly id = "group-badges";

    private env!: MainFeatureEnv;
    private disposed = false;
    private sweepTimer: ReturnType<typeof setInterval> | null = null;
    private bridgeHandlerId: number | null = null;

    private readonly honorCache = new Map<string, GroupHonorCacheEntry>();
    private readonly honorInFlight = new Map<string, Promise<void>>();
    private readonly groupSwitchCache = new Map<string, GroupHonorSwitchInfo>();
    private readonly groupSwitchInFlight = new Map<string, Promise<GroupHonorSwitchInfo>>();

    private readonly vasCache = new Map<string, CachedVasEntry>();
    private readonly vasSingleInFlight = new Map<string, Promise<UserVasInfo | undefined>>();
    private activeVasCalls = 0;
    private readonly vasWaiters: Array<() => void> = [];
    private readonly assetDirCache = new Map<string, CachedAssetEntry>();
    private readonly assetInFlight = new Map<string, Promise<string>>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;

        this.sweepTimer = setInterval(() => this.pruneExpiredCaches(Date.now()), SWEEP_INTERVAL_MS);
        this.sweepTimer.unref?.();

        this.bridgeHandlerId = env.ctx.bridge.handle(
            BRIDGE_RPC.BATCH_GET_GROUP_MEMBER_BADGES,
            async (req: BatchGetGroupMemberBadgesRequest): Promise<BatchGetGroupMemberBadgesResult> =>
                this.handleBatchGet(req),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        if (this.sweepTimer) {
            clearInterval(this.sweepTimer);
            this.sweepTimer = null;
        }
        if (this.bridgeHandlerId !== null) {
            try {
                this.env.ctx.bridge.unhandle(this.bridgeHandlerId);
            }
            catch {}
            this.bridgeHandlerId = null;
        }
        this.honorCache.clear();
        this.honorInFlight.clear();
        this.groupSwitchCache.clear();
        this.groupSwitchInFlight.clear();
        this.vasCache.clear();
        this.vasSingleInFlight.clear();
        while (this.vasWaiters.length > 0) {
            this.vasWaiters.shift()?.();
        }
        this.assetDirCache.clear();
        this.assetInFlight.clear();
    }

    private async withGlobalVasSlot<T>(fn: () => Promise<T>): Promise<T> {
        while (this.activeVasCalls >= VAS_CONCURRENCY && !this.disposed) {
            await new Promise<void>(resolve => {
                this.vasWaiters.push(resolve);
            });
        }
        if (this.disposed) {
            return undefined as T;
        }
        this.activeVasCalls += 1;
        try {
            return await fn();
        }
        finally {
            this.activeVasCalls = Math.max(0, this.activeVasCalls - 1);
            this.vasWaiters.shift()?.();
        }
    }

    private fetchSingleUserVas(target: MemberQueryItem): Promise<UserVasInfo | undefined> {
        const existing = this.vasSingleInFlight.get(target.uin);
        if (existing) {
            return existing;
        }
        const task = this.withGlobalVasSlot(async (): Promise<UserVasInfo | undefined> => {
            if (this.disposed) {
                return undefined;
            }
            const rawPromise = target.uid
                ? this.env.ctx.nt.vas.getUserVasInfoByUid(target.uid, false)
                : this.env.ctx.nt.vas.getUserVasInfo(target.uin, false);
            return withTimeout<UserVasInfo | undefined>(rawPromise, KERNEL_CALL_TIMEOUT_MS, undefined);
        }).finally(() => {
            if (this.vasSingleInFlight.get(target.uin) === task) {
                this.vasSingleInFlight.delete(target.uin);
            }
        });
        this.vasSingleInFlight.set(target.uin, task);
        return task;
    }

    private pruneExpiredCaches(now: number): void {
        for (const [k, v] of [...this.honorCache.entries()]) {
            if (v.expiresAt <= now) {
                this.honorCache.delete(k);
            }
        }
        for (const [k, v] of [...this.groupSwitchCache.entries()]) {
            if (v.expiresAt <= now) {
                this.groupSwitchCache.delete(k);
            }
        }
        for (const [k, v] of [...this.vasCache.entries()]) {
            if (v.expiresAt <= now) {
                this.vasCache.delete(k);
            }
        }
        for (const [k, v] of [...this.assetDirCache.entries()]) {
            if (v.expiresAt <= now) {
                this.assetDirCache.delete(k);
            }
        }
    }

    private setBounded<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number): void {
        map.delete(key);
        map.set(key, val);
        while (map.size > maxSize) {
            const oldest = map.keys().next().value;
            if (oldest === undefined) {
                break;
            }
            map.delete(oldest);
        }
    }

    private getOrCreateHonorCache(groupId: string, forceRefresh: boolean): GroupHonorCacheEntry {
        const now = Date.now();
        const existing = !forceRefresh ? this.honorCache.get(groupId) : undefined;
        if (existing && existing.expiresAt > now) {
            this.setBounded(this.honorCache, groupId, existing, MAX_HONOR_GROUPS);
            return existing;
        }
        const fresh: GroupHonorCacheEntry = {
            byUin: new Map<string, MemberHonorRecord>(),
            queriedUins: new Set<string>(),
            honorInfoLoaded: false,
            expiresAt: now + HONOR_CACHE_TTL_MS,
        };
        if (!this.disposed) {
            this.setBounded(this.honorCache, groupId, fresh, MAX_HONOR_GROUPS);
        }
        return fresh;
    }

    private async getGroupHonorMap(
        groupId: string,
        members: MemberQueryItem[],
        forceRefresh: boolean,
    ): Promise<Map<string, MemberHonorRecord>> {
        // 用 while 串行等待同群在途拉取，防止 3+ 并发批次同时唤醒覆盖 honorInFlight
        while (this.honorInFlight.has(groupId) && !this.disposed) {
            await this.honorInFlight.get(groupId)?.catch(() => {});
        }
        if (this.disposed) {
            return new Map<string, MemberHonorRecord>();
        }

        const cache = this.getOrCreateHonorCache(groupId, forceRefresh);
        const needHonorInfo = !cache.honorInfoLoaded;
        const missingForFe7 = members.filter(m => m.uid && (forceRefresh || !cache.queriedUins.has(m.uin)));

        if (!needHonorInfo && missingForFe7.length === 0) {
            return cache.byUin;
        }

        const ensureRec = (uin: string): MemberHonorRecord => {
            let rec = cache.byUin.get(uin);
            if (!rec) {
                if (cache.byUin.size >= MAX_HONOR_MEMBERS_PER_GROUP) {
                    const oldest = cache.byUin.keys().next().value;
                    if (oldest !== undefined) {
                        cache.byUin.delete(oldest);
                    }
                }
                rec = { honorIds: [], richFlag: 0, dayCounts: {}, descriptions: {} };
                cache.byUin.set(uin, rec);
            }
            return rec;
        };

        const addHonor = (uin: string, id: number, dayCount?: number, desc?: string): void => {
            if (!uin || id <= 0) {
                return;
            }
            const rec = ensureRec(uin);
            if (!rec.honorIds.includes(id)) {
                rec.honorIds.push(id);
            }
            if (dayCount && dayCount > 0) {
                rec.dayCounts[id] = Math.max(rec.dayCounts[id] ?? 0, dayCount);
            }
            if (desc && desc.trim() && !rec.descriptions[id]) {
                rec.descriptions[id] = desc.trim();
            }
        };

        const task = (async (): Promise<void> => {
            const fe7Chunks: MemberQueryItem[][] = [];
            for (let i = 0; i < missingForFe7.length; i += FE7_CHUNK_SIZE) {
                fe7Chunks.push(missingForFe7.slice(i, i + FE7_CHUNK_SIZE));
            }

            const [honorInfoVal, ...fe7Results] = await Promise.all([
                needHonorInfo
                    ? withTimeout<GroupHonorInfo | null>(
                            this.env.ctx.nt.group.getHonorInfo(groupId, "all"),
                            KERNEL_CALL_TIMEOUT_MS,
                            null,
                        )
                    : Promise.resolve<GroupHonorInfo | null>(null),
                ...fe7Chunks.map(chunk =>
                    withTimeout<Uint8Array | null>(
                        this.env.ctx.nt.system.callOidb(
                            0xfe7,
                            4,
                            encodeFetchGroupMembersHonorBody(groupId, chunk.map(c => c.uid)),
                            OIDB_TIMEOUT_MS,
                        ),
                        OIDB_TIMEOUT_MS + 500,
                        null,
                    ),
                ),
            ]);

            if (needHonorInfo && honorInfoVal) {
                cache.honorInfoLoaded = true;
                const hi: GroupHonorInfo = honorInfoVal;
                if (hi.currentTalkative) {
                    addHonor(
                        normalizeNumericId(hi.currentTalkative.uin),
                        1,
                        hi.currentTalkative.dayCount,
                        hi.currentTalkative.description,
                    );
                }
                for (const m of hi.performerList ?? []) {
                    addHonor(normalizeNumericId(m.uin), 2, m.dayCount, m.description);
                }
                for (const m of hi.legendList ?? []) {
                    addHonor(normalizeNumericId(m.uin), 3, m.dayCount, m.description);
                }
                for (const m of hi.strongNewbieList ?? []) {
                    addHonor(normalizeNumericId(m.uin), 4, m.dayCount, m.description);
                }
                for (const m of hi.emotionList ?? []) {
                    addHonor(normalizeNumericId(m.uin), 6, m.dayCount, m.description);
                }
            }

            for (let i = 0; i < fe7Results.length; i += 1) {
                const rspBytes = fe7Results[i];
                const chunk = fe7Chunks[i]!;
                // 仅在 OIDB 实际返回数据时标记已查询，避免短暂超时导致 15 分钟负缓存
                if (!rspBytes || rspBytes.length === 0) {
                    continue;
                }
                for (const m of chunk) {
                    if (cache.queriedUins.size >= MAX_HONOR_MEMBERS_PER_GROUP) {
                        const oldest = cache.queriedUins.values().next().value;
                        if (oldest !== undefined) {
                            cache.queriedUins.delete(oldest);
                        }
                    }
                    cache.queriedUins.add(m.uin);
                }
                const decoded = decodeFetchGroupMembersHonorRsp(rspBytes);
                for (const [uin, entry] of decoded.entries()) {
                    const rec = ensureRec(uin);
                    if (entry.richFlag > rec.richFlag) {
                        rec.richFlag = entry.richFlag;
                    }
                    for (const hid of entry.honorIds) {
                        addHonor(uin, hid);
                    }
                }
            }

            cache.expiresAt = Date.now() + HONOR_CACHE_TTL_MS;
        })().finally(() => {
            if (this.honorInFlight.get(groupId) === task) {
                this.honorInFlight.delete(groupId);
            }
        });

        this.honorInFlight.set(groupId, task);
        await task;
        return cache.byUin;
    }

    private async fetchVasForMembers(
        members: MemberQueryItem[],
        forceRefresh: boolean,
    ): Promise<Map<string, CachedVasEntry>> {
        const now = Date.now();
        const result = new Map<string, CachedVasEntry>();
        const missing: MemberQueryItem[] = [];

        for (const m of members) {
            const cached = this.vasCache.get(m.uin);
            if (!forceRefresh && cached && cached.expiresAt > now) {
                this.setBounded(this.vasCache, m.uin, cached, MAX_VAS_USERS);
                result.set(m.uin, cached);
            }
            else {
                missing.push(m);
            }
        }

        if (missing.length === 0) {
            return result;
        }

        const vasMap = new Map<string, UserVasInfo>();
        const vipMap = new Map<string, VasVipUserData>();
        const dialogueByUid = new Map<string, MemberDialogueFlags>();

        const vipTask = (async (): Promise<void> => {
            const list = await withTimeout<VasVipUserData[]>(
                this.env.ctx.nt.vas.getBatchVipUserData(missing.map(m => m.uin)),
                KERNEL_CALL_TIMEOUT_MS,
                [],
            );
            if (Array.isArray(list)) {
                for (const item of list) {
                    const u = normalizeNumericId(item.uin);
                    if (u) {
                        vipMap.set(u, item);
                    }
                }
            }
        })();

        // 并行拉取 0xfe1_8 key 27375 (gxh_message.Dialogue) 获取群聊铭牌佩戴与扩展徽章隐藏开关
        const dialogueTask = (async (): Promise<void> => {
            const uids = missing.map(m => m.uid).filter(Boolean);
            const chunks: string[][] = [];
            for (let i = 0; i < uids.length; i += FE1_CHUNK_SIZE) {
                chunks.push(uids.slice(i, i + FE1_CHUNK_SIZE));
            }
            const responses = await Promise.all(
                chunks.map(chunk =>
                    withTimeout<Uint8Array | null>(
                        this.env.ctx.nt.system.callOidb(
                            0xfe1,
                            8,
                            encodeFetchDialogueByUidsBody(chunk),
                            OIDB_TIMEOUT_MS,
                        ),
                        OIDB_TIMEOUT_MS + 500,
                        null,
                    ),
                ),
            );
            for (const rsp of responses) {
                if (rsp && rsp.length > 0) {
                    for (const [uid, flags] of decodeFetchDialogueByUidsRsp(rsp).entries()) {
                        dialogueByUid.set(uid, flags);
                    }
                }
            }
        })();

        // 经由全局并发闸门 + 按 UIN 在途去重拉取 VAS 资料，防止快速滚动多批叠加压垮内核
        const vasTask = Promise.all(
            missing.map(async target => {
                const info = await this.fetchSingleUserVas(target);
                if (info) {
                    vasMap.set(target.uin, info);
                }
            }),
        );

        await Promise.all([vipTask, dialogueTask, vasTask]);

        const nowAfter = Date.now();
        for (const m of missing) {
            const vas = vasMap.get(m.uin);
            const vip = vipMap.get(m.uin);
            const dialogue = m.uid ? dialogueByUid.get(m.uid) : undefined;
            const ttl = (vas || vip || dialogue) ? VAS_CACHE_TTL_MS : NEGATIVE_ASSET_TTL_MS;
            const entry: CachedVasEntry = {
                vas,
                vip,
                dialogue,
                expiresAt: nowAfter + ttl,
            };
            if (!this.disposed) {
                this.setBounded(this.vasCache, m.uin, entry, MAX_VAS_USERS);
            }
            result.set(m.uin, entry);
        }

        return result;
    }

    private async resolveNameplateDir(nameplateId: number): Promise<string> {
        const effectiveId = nameplateId > 0 ? nameplateId : DEFAULT_NAMEPLATE_ID;
        const cacheKey = `np:${effectiveId}`;
        const now = Date.now();
        const cached = this.assetDirCache.get(cacheKey);
        if (cached && cached.expiresAt > now) {
            this.setBounded(this.assetDirCache, cacheKey, cached, MAX_ASSET_ENTRIES);
            return cached.localPath;
        }
        const pending = this.assetInFlight.get(cacheKey);
        if (pending) {
            return pending;
        }

        const task = (async (): Promise<string> => {
            const res = await withTimeout(
                this.env.ctx.nt.vas.getNameplateResource(effectiveId, false, true, true),
                KERNEL_CALL_TIMEOUT_MS,
                null,
            );
            const localPath = res?.localPath || "";
            if (!this.disposed) {
                const ttl = localPath ? ASSET_CACHE_TTL_MS : NEGATIVE_ASSET_TTL_MS;
                this.setBounded(
                    this.assetDirCache,
                    cacheKey,
                    { localPath, expiresAt: Date.now() + ttl },
                    MAX_ASSET_ENTRIES,
                );
            }
            return localPath;
        })().finally(() => {
            if (this.assetInFlight.get(cacheKey) === task) {
                this.assetInFlight.delete(cacheKey);
            }
        });

        this.assetInFlight.set(cacheKey, task);
        return task;
    }

    private async resolveExtendNameplateIconUrl(extendId: number): Promise<string> {
        if (extendId <= 0) {
            return "";
        }
        const cacheKey = `npext:${extendId}`;
        const now = Date.now();
        const cached = this.assetDirCache.get(cacheKey);
        if (cached && cached.expiresAt > now) {
            this.setBounded(this.assetDirCache, cacheKey, cached, MAX_ASSET_ENTRIES);
            return cached.localPath;
        }
        const pending = this.assetInFlight.get(cacheKey);
        if (pending) {
            return pending;
        }

        const task = (async (): Promise<string> => {
            let iconUrl = "";
            const scid = `nameplatependant.${extendId}.common.zip`;
            const dl = await withTimeout(
                this.env.ctx.nt.vas.downloadMaterial(44n, scid, "", false),
                KERNEL_CALL_TIMEOUT_MS,
                null,
            );
            if (dl?.exists && dl.localPath) {
                for (const ext of ["avif", "png", "apng"]) {
                    const cand = path.join(dl.localPath, `${extendId}.${ext}`);
                    if (await fileExists(cand)) {
                        iconUrl = toAppImgUrl(cand);
                        break;
                    }
                }
            }
            if (!this.disposed) {
                const ttl = iconUrl ? ASSET_CACHE_TTL_MS : NEGATIVE_ASSET_TTL_MS;
                this.setBounded(
                    this.assetDirCache,
                    cacheKey,
                    { localPath: iconUrl, expiresAt: Date.now() + ttl },
                    MAX_ASSET_ENTRIES,
                );
            }
            return iconUrl;
        })().finally(() => {
            if (this.assetInFlight.get(cacheKey) === task) {
                this.assetInFlight.delete(cacheKey);
            }
        });

        this.assetInFlight.set(cacheKey, task);
        return task;
    }

    private async resolveMainNameplateIconUrl(
        nameplateId: number,
        vipType: number,
        level: number,
    ): Promise<string> {
        const targetId = nameplateId > 0 ? nameplateId : DEFAULT_NAMEPLATE_ID;
        const resolvedKey = `main:${targetId}:${vipType}:${level}`;
        const now = Date.now();
        const cachedResolved = this.assetDirCache.get(resolvedKey);
        if (cachedResolved && cachedResolved.expiresAt > now) {
            this.setBounded(this.assetDirCache, resolvedKey, cachedResolved, MAX_ASSET_ENTRIES);
            return cachedResolved.localPath;
        }
        const pending = this.assetInFlight.get(resolvedKey);
        if (pending) {
            return pending;
        }

        const task = (async (): Promise<string> => {
            const tryDir = async (dir: string): Promise<string> => {
                if (!dir) {
                    return "";
                }
                for (const ext of ["avif", "png"]) {
                    const cand = path.join(dir, String(vipType), `${level}.${ext}`);
                    if (await fileExists(cand)) {
                        return toAppImgUrl(cand);
                    }
                }
                return "";
            };

            const primaryDir = await this.resolveNameplateDir(targetId);
            let url = await tryDir(primaryDir);
            if (!url && targetId !== DEFAULT_NAMEPLATE_ID) {
                const fallbackDir = await this.resolveNameplateDir(DEFAULT_NAMEPLATE_ID);
                url = await tryDir(fallbackDir);
            }
            if (!this.disposed) {
                const ttl = url ? ASSET_CACHE_TTL_MS : NEGATIVE_ASSET_TTL_MS;
                this.setBounded(
                    this.assetDirCache,
                    resolvedKey,
                    { localPath: url, expiresAt: Date.now() + ttl },
                    MAX_ASSET_ENTRIES,
                );
            }
            return url;
        })().finally(() => {
            if (this.assetInFlight.get(resolvedKey) === task) {
                this.assetInFlight.delete(resolvedKey);
            }
        });

        this.assetInFlight.set(resolvedKey, task);
        return task;
    }

    private async getGroupHonorSwitch(
        groupId: string,
        forceRefresh: boolean,
    ): Promise<GroupHonorSwitchInfo> {
        const now = Date.now();
        if (!forceRefresh) {
            const cached = this.groupSwitchCache.get(groupId);
            if (cached && cached.expiresAt > now) {
                this.setBounded(this.groupSwitchCache, groupId, cached, MAX_HONOR_GROUPS);
                return cached;
            }
        }

        const existing = this.groupSwitchInFlight.get(groupId);
        if (existing) {
            return existing;
        }

        const task = (async (): Promise<GroupHonorSwitchInfo> => {
            const reqBody = encodeFetchGroupDetailFlagsBody(groupId);
            let parsed = { ok: false, groupFlagExt3: 0, groupFlagExt4: 0, flameSwitchState: 0 };

            for (const subCmd of [0, 111]) {
                const rsp = await withTimeout<Uint8Array | null>(
                    this.env.ctx.nt.system.callOidb(
                        0x88d,
                        subCmd,
                        reqBody,
                        GROUP_SWITCH_TIMEOUT_MS,
                    ),
                    GROUP_SWITCH_TIMEOUT_MS + 300,
                    null,
                );
                if (rsp && rsp.length > 0) {
                    const res = decodeFetchGroupDetailFlagsRsp(rsp, groupId);
                    if (res.ok) {
                        parsed = res;
                        break;
                    }
                }
            }

            // 对齐手机 QQ `TroopInfo.isTroopHonorOpen()`: `(dwGroupFlagExt3 & 0x02000000) == 0`
            // 仅当 0x88d 成功返回且 bit 25 置位时判定为群已关闭；接口异常时默认保持开启不误杀
            const honorOpen = parsed.ok
                ? ((parsed.groupFlagExt3 & GROUP_FLAG_EXT3_HONOR_DISABLED_BIT) === 0)
                : true;

            const info: GroupHonorSwitchInfo = {
                honorOpen,
                groupFlagExt3: parsed.groupFlagExt3,
                groupFlagExt4: parsed.groupFlagExt4,
                flameSwitchState: parsed.flameSwitchState,
                expiresAt: Date.now() + GROUP_SWITCH_CACHE_TTL_MS,
            };
            if (!this.disposed) {
                this.setBounded(this.groupSwitchCache, groupId, info, MAX_HONOR_GROUPS);
            }
            return info;
        })().finally(() => {
            if (this.groupSwitchInFlight.get(groupId) === task) {
                this.groupSwitchInFlight.delete(groupId);
            }
        });

        this.groupSwitchInFlight.set(groupId, task);
        return task;
    }

    private buildHonorBadges(
        rec: MemberHonorRecord | undefined,
        allowRichIcon: boolean,
    ): GroupBadgeIconItem[] {
        if (!rec || rec.honorIds.length === 0) {
            return [];
        }
        // 同时拥有群聊炽焰(3)和群聊之火(2)时仅展示更高阶的群聊炽焰，对齐手机 QQ 视觉
        const filteredIds = rec.honorIds.includes(3)
            ? rec.honorIds.filter(id => id !== 2)
            : [...rec.honorIds];

        const defs = filteredIds
            .map(id => GROUP_HONOR_DEFS[id])
            .filter((d): d is HonorMetaDef => Boolean(d))
            .sort((a, b) => a.priority - b.priority)
            .slice(0, 2);

        return defs.map(def => {
            // 严格对齐手机 QQ 9.3.95 `TroopHonorManager.f` + `util.a.e(id, richFlag)`：
            // 仅当该成员该项荣誉对应的 richFlag 位段 == 1 且允许炫彩图标时才使用会员炫彩版；
            // 否则展示经典无会员普通样式（青龙 / 橙红小火 / 正红大火）
            const richLevel = getHonorRichLevel(def.id, rec.richFlag);
            const useRich = allowRichIcon && richLevel === 1 && Boolean(def.richUrl);

            const days = rec.dayCounts[def.id] ?? 0;
            const desc = rec.descriptions[def.id] ?? "";
            const tipParts = [useRich ? `${def.name}（炫彩）` : def.name];
            if (days > 0) {
                tipParts.push(`连续 ${days} 天`);
            }
            else if (desc) {
                tipParts.push(desc);
            }
            return {
                kind: "group-honor",
                iconUrl: useRich && def.richUrl ? def.richUrl : def.normalUrl,
                fallbackUrl: useRich && def.richUrl ? def.normalUrl : undefined,
                tooltip: tipParts.join(" · "),
                order: 70 + def.priority,
            };
        });
    }

    private async handleBatchGet(
        req: BatchGetGroupMemberBadgesRequest,
    ): Promise<BatchGetGroupMemberBadgesResult> {
        if (this.disposed) {
            return { ok: false, groupId: "", profiles: {}, error: "服务已停止" };
        }
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return { ok: false, groupId: "", profiles: {}, error: "无效的群号" };
        }

        const dedupedMembers = new Map<string, string>();
        for (const m of Array.isArray(req?.members) ? req.members : []) {
            const uin = normalizeNumericId(m?.uin);
            if (!uin) {
                continue;
            }
            const uid = typeof m?.uid === "string" ? m.uid.trim() : "";
            if (!dedupedMembers.has(uin) || (!dedupedMembers.get(uin) && uid)) {
                dedupedMembers.set(uin, uid);
            }
        }
        const members: MemberQueryItem[] = [...dedupedMembers.entries()]
            .slice(0, 80)
            .map(([uin, uid]) => ({ uin, uid }));
        if (members.length === 0) {
            return { ok: true, groupId, profiles: {} };
        }

        const wantHonor = Boolean(req.wantHonor);
        const wantVip = Boolean(req.wantVip);
        const wantPrivileges = Boolean(req.wantPrivileges);
        const forceRefresh = Boolean(req.forceRefresh);

        try {
            const [groupSwitch, honorMap, vasMap] = await Promise.all([
                wantHonor
                    ? this.getGroupHonorSwitch(groupId, forceRefresh)
                    : Promise.resolve<GroupHonorSwitchInfo>({
                            honorOpen: true,
                            groupFlagExt3: 0,
                            groupFlagExt4: 0,
                            flameSwitchState: 0,
                            expiresAt: 0,
                        }),
                wantHonor
                    ? this.getGroupHonorMap(groupId, members, forceRefresh)
                    : Promise.resolve(new Map<string, MemberHonorRecord>()),
                (wantVip || wantPrivileges)
                    ? this.fetchVasForMembers(members, forceRefresh)
                    : Promise.resolve(new Map<string, CachedVasEntry>()),
            ]);

            const groupHonorOpen = groupSwitch.honorOpen;
            const onlyWornVip = req.onlyWornVipBadges !== false;
            const profiles: Record<string, GroupMemberBadgeProfile> = {};

            await Promise.all(
                members.map(async ({ uin, uid }) => {
                    const vasEntry = vasMap.get(uin);
                    const vas = vasEntry?.vas;
                    const vip = vasEntry?.vip;
                    const dialogue = vasEntry?.dialogue;

                    const { vipType, level, label, isSvipOrBigClub } = resolveNameplateVipType(vas, vip);
                    const vipBadges: GroupBadgeIconItem[] = [];

                    if (wantVip && vipType > 0 && level > 0) {
                        // 对齐手机 QQ 9.3.95 `VipIconDrawableLoader (bh.d)` 与 `VasAIODataProcessor (ap.a)` 佩戴规则：
                        // - 群聊主铭牌：仅当 vipStarFlag == 1（开启群聊铭牌佩戴）或大会员 (vipType == 3 / 259) 时展示
                        // - 扩展铭牌挂饰：受 `aio_badge_show_switch` 控制，1 (全部隐藏) 或 3 (仅展示游戏铭牌) 时不展示
                        const vipStarFlag = vas?.vipStartFlag || dialogue?.vipStarFlag || 0;
                        const aioBadgeShowSwitch = dialogue?.aioBadgeShowSwitch ?? 0;
                        const isMainWorn = vipStarFlag === 1 || vipType === 3 || vipType === 259;
                        const allowMain = !onlyWornVip || isMainWorn;
                        const allowExtend = allowMain
                            && aioBadgeShowSwitch !== 1
                            && aioBadgeShowSwitch !== 3;

                        if (allowMain) {
                            const npId = vip?.nameplate?.itemId
                                || vas?.superVipTemplateId
                                || vas?.diyNameplateIds?.[0]
                                || dialogue?.diyNameplateIds?.[0]
                                || DEFAULT_NAMEPLATE_ID;
                            const rawExtId = dialogue
                                ? dialogue.extendNameplateId
                                : (vas?.extendNameplateId || vip?.nameplate?.pendantId || 0);
                            const extId = allowExtend ? rawExtId : 0;

                            const [mainIconUrl, extIconUrl] = await Promise.all([
                                this.resolveMainNameplateIconUrl(npId, vipType, level),
                                extId > 0 ? this.resolveExtendNameplateIconUrl(extId) : Promise.resolve(""),
                            ]);

                            if (mainIconUrl) {
                                vipBadges.push({
                                    kind: "vip-nameplate",
                                    iconUrl: mainIconUrl,
                                    tooltip: label,
                                    order: 40,
                                    wide: true,
                                });
                            }
                            if (extIconUrl) {
                                vipBadges.push({
                                    kind: "vip-extend",
                                    iconUrl: extIconUrl,
                                    tooltip: `${label} · 铭牌挂饰`,
                                    order: 50,
                                });
                            }
                        }
                    }

                    const privileges: GroupBadgeIconItem[] = [];
                    if (wantPrivileges && vas?.privilegeIcon?.openIconList?.length) {
                        const seenUrl = new Set<string>();
                        for (const item of vas.privilegeIcon.openIconList) {
                            // 若已展示主铭牌，跳过重复的基础 VIP/SVIP 图标 (type 1/2/3)
                            if (vipBadges.length > 0 && (item.type === 1 || item.type === 2 || item.type === 3)) {
                                continue;
                            }
                            const rawUrl = (item.deluxeIconUrl || item.iconUrl || "").trim();
                            if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
                                continue;
                            }
                            const url = rawUrl.replace(/^http:\/\//i, "https://");
                            if (seenUrl.has(url)) {
                                continue;
                            }
                            seenUrl.add(url);
                            const name = PRIVILEGE_TYPE_NAMES[item.type] || "QQ 特权";
                            privileges.push({
                                kind: "privilege",
                                iconUrl: url,
                                tooltip: item.level > 0 ? `${name} Lv.${item.level}` : name,
                                order: 90 + privileges.length,
                            });
                            if (privileges.length >= 4) {
                                break;
                            }
                        }
                    }

                    const honorRec = honorMap.get(uin);
                    const rawTitleRich = honorRec ? getHonorRichLevel(4, honorRec.richFlag) : 0;
                    const richTitleLevel: 0 | 1 | 2 = rawTitleRich === 2 ? 2 : (rawTitleRich === 1 ? 1 : 0);

                    const honors = wantHonor && groupHonorOpen
                        ? this.buildHonorBadges(honorRec, Boolean(req.preferRichHonorIcon))
                        : [];

                    profiles[uin] = {
                        uin,
                        uid: uid || undefined,
                        isSvipOrBigClub,
                        vipLabel: label || undefined,
                        richTitleLevel,
                        honors,
                        vipBadges,
                        privileges,
                    };
                }),
            );

            return { ok: true, groupId, groupHonorOpen, profiles };
        }
        catch (err) {
            return {
                ok: false,
                groupId,
                profiles: {},
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }
}
