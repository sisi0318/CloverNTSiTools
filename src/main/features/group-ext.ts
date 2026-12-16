import type { GroupInfo, GroupMemberInfo } from "@clovernt/sdk";
import type {
    GetBlacklistRequest,
    GetGroupDataCenterGroupsResult,
    GetGroupDataCenterStatsRequest,
    GetGroupDataCenterStatsResult,
    GetGroupMemberOptionsRequest,
    GetGroupMemberOptionsResult,
    GetUniversalBlacklistResult,
    GroupBlacklistScope,
    GroupDataCenterActivityLevel,
    GroupDataCenterDailyPoint,
    GroupDataCenterGroupItem,
    GroupDataCenterMemberPeriod,
    GroupDataCenterMessagePeriod,
    GroupDataCenterMetric,
    GroupDataCenterPeriodId,
    GroupDataCenterRatioItem,
    GroupDataCenterStats,
    GroupMemberOptionItem,
    MutateUniversalBlacklistRequest,
    MutateUniversalBlacklistResult,
    PromoteGroupBlacklistRequest,
    UniversalBlacklistEntry,
} from "../../shared";
import type { GroupBlacklistScopeCode } from "../proto/oidb";
import type { MainFeature, MainFeatureEnv } from "./types";

import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeGroupBlacklistListRsp,
    decodeJsapiOidbJsonRsp,
    decodeOidbPkg,
    encodeGroupBlacklistAddReq,
    encodeGroupBlacklistListReq,
    encodeGroupBlacklistRemoveReq,
    encodeGroupBlacklistSyncReq,
    encodeJsapiOidbJsonReq,
    oidbCommandName,
    qunJsapiOidbCommandName,
} from "../proto/oidb";

const OIDB_TIMEOUT_MS = 12_000;
const MEMBER_LIST_TIMEOUT_MS = 6_000;
const BLACKLIST_PAGE_LIMIT = 500;
const BLACKLIST_MAX_PAGES = 10;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback = 0): number {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string") {
        const cleaned = value.trim().replace(/%$/, "");
        if (!cleaned) {
            return fallback;
        }
        const n = Number(cleaned);
        return Number.isFinite(n) ? n : fallback;
    }
    return fallback;
}

function asString(value: unknown, fallback = ""): string {
    if (typeof value === "string") {
        return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    return fallback;
}

function formatCstDateYmd(unixSec: number): string {
    if (!Number.isFinite(unixSec) || unixSec <= 0) {
        return "";
    }
    const d = new Date((unixSec + 8 * 3600) * 1000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}/${m}/${day}`;
}

function formatCstDateMd(unixSec: number): string {
    if (!Number.isFinite(unixSec) || unixSec <= 0) {
        return "";
    }
    const d = new Date((unixSec + 8 * 3600) * 1000);
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${m}-${day}`;
}

function formatChangeRate(raw: unknown): { changeRate: string; changeRateNum: number } {
    const num = asNumber(raw, 0);
    const clean = Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
    if (clean > 0) {
        return { changeRate: `+${clean}%`, changeRateNum: clean };
    }
    if (clean < 0) {
        return { changeRate: `${clean}%`, changeRateNum: clean };
    }
    return { changeRate: "0%", changeRateNum: 0 };
}

function parseMetric(raw: unknown, divisor = 1): GroupDataCenterMetric {
    const rec = isRecord(raw) ? raw : {};
    const rawVal = asNumber(rec.value, 0);
    const val = divisor !== 1 ? Number((rawVal / divisor).toFixed(2)) : rawVal;
    const { changeRate, changeRateNum } = formatChangeRate(rec.change_rate);
    return { value: val, changeRate, changeRateNum };
}

function parseDailySeries(raw: unknown, divisor = 1): GroupDataCenterDailyPoint[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const byDate = new Map<number, number>();
    for (const item of raw) {
        if (!isRecord(item)) {
            continue;
        }
        const date = Math.trunc(asNumber(item.date, 0));
        if (date <= 0) {
            continue;
        }
        const rawVal = asNumber(item.value, 0);
        const val = divisor !== 1 ? Number((rawVal / divisor).toFixed(2)) : rawVal;
        byDate.set(date, val);
    }
    return [...byDate.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([date, value]) => ({
            date,
            dateLabel: formatCstDateMd(date),
            value,
        }));
}

function normalizePeriodId(raw: unknown): GroupDataCenterPeriodId | null {
    const n = Math.trunc(asNumber(raw, 0));
    return n === 1 || n === 2 || n === 3 ? n : null;
}

function defaultPeriodLabel(period: GroupDataCenterPeriodId): string {
    if (period === 1) return "近7日";
    if (period === 2) return "近14日";
    return "近30日";
}

function parseRatioPercent(raw: unknown): { ratio: string; ratioNum: number } {
    const text = asString(raw, "0%");
    const num = asNumber(text, 0);
    const clean = Number.isFinite(num) ? Math.max(0, Math.min(100, Number(num.toFixed(2)))) : 0;
    const ratio = text.endsWith("%") ? text : `${clean}%`;
    return { ratio, ratioNum: clean };
}

function parseActivityLevels(raw: unknown): GroupDataCenterActivityLevel[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const metaByLevel: Record<number, { label: string; subLabel: string }> = {
        1: { label: "活跃成员", subLabel: "近 7 天有发言" },
        2: { label: "普通成员", subLabel: "7-30 天内有发言" },
        3: { label: "沉默成员", subLabel: "30 天以上未发言" },
    };
    const out: GroupDataCenterActivityLevel[] = [];
    for (const item of raw) {
        if (!isRecord(item)) {
            continue;
        }
        const level = Math.trunc(asNumber(item.level, 0));
        const meta = metaByLevel[level];
        const rawLabel = asString(item.label);
        const { ratio, ratioNum } = parseRatioPercent(item.ratio);
        out.push({
            level: level || out.length + 1,
            label: meta?.label || rawLabel || `分层 ${out.length + 1}`,
            subLabel: meta?.subLabel || "",
            memberCount: Math.max(0, Math.trunc(asNumber(item.member_count, 0))),
            ratio,
            ratioNum,
        });
    }
    return out.sort((a, b) => a.level - b.level);
}

function parseGenderRatios(raw: unknown): GroupDataCenterRatioItem[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const labels: Record<number, { key: string; label: string; order: number }> = {
        1: { key: "male", label: "男性", order: 1 },
        2: { key: "female", label: "女性", order: 2 },
        0: { key: "unknown", label: "未知", order: 3 },
    };
    const mapped: (GroupDataCenterRatioItem & { order: number })[] = [];
    for (const item of raw) {
        if (!isRecord(item)) {
            continue;
        }
        const gender = Math.trunc(asNumber(item.gender, 0));
        const meta = labels[gender] ?? labels[0]!;
        const { ratio, ratioNum } = parseRatioPercent(item.ratio);
        mapped.push({
            key: meta.key,
            label: meta.label,
            count: Math.max(0, Math.trunc(asNumber(item.count, 0))),
            ratio,
            ratioNum,
            order: meta.order,
        });
    }
    return mapped
        .sort((a, b) => a.order - b.order)
        .map(({ order: _order, ...rest }) => rest);
}

function parseNamedRatios(raw: unknown): GroupDataCenterRatioItem[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const out: GroupDataCenterRatioItem[] = [];
    for (const item of raw) {
        if (!isRecord(item)) {
            continue;
        }
        const name = asString(item.name);
        if (!name) {
            continue;
        }
        const { ratio, ratioNum } = parseRatioPercent(item.ratio);
        out.push({
            key: name,
            label: name,
            count: Math.max(0, Math.trunc(asNumber(item.count, 0))),
            ratio,
            ratioNum,
        });
    }
    return out;
}

function parseDataCenterStats(rawJson: unknown): GroupDataCenterStats | null {
    if (!isRecord(rawJson)) {
        return null;
    }

    const statDate = Math.trunc(asNumber(rawJson.stat_date, 0));
    const groupCountObj = isRecord(rawJson.group_count) ? rawJson.group_count : {};
    const groupCount = Math.max(0, Math.trunc(asNumber(groupCountObj.value, 0)));

    const memStats = isRecord(rawJson.member_statistics) ? rawJson.member_statistics : {};
    const msgStats = isRecord(rawJson.message_statistics) ? rawJson.message_statistics : {};
    const profStats = isRecord(rawJson.member_profile_statistics)
        ? rawJson.member_profile_statistics
        : {};

    const msgPeriodMap = new Map<GroupDataCenterPeriodId, Record<string, unknown>>();
    if (Array.isArray(msgStats.period_statistics_list)) {
        for (const item of msgStats.period_statistics_list) {
            if (!isRecord(item)) {
                continue;
            }
            const pid = normalizePeriodId(item.period);
            if (pid) {
                msgPeriodMap.set(pid, item);
            }
        }
    }

    const memberPeriods: GroupDataCenterMemberPeriod[] = [];
    if (Array.isArray(memStats.period_statistics_list)) {
        for (const item of memStats.period_statistics_list) {
            if (!isRecord(item)) {
                continue;
            }
            const pid = normalizePeriodId(item.period);
            if (!pid) {
                continue;
            }
            const msgRec = msgPeriodMap.get(pid);
            memberPeriods.push({
                period: pid,
                label: asString(item.label) || defaultPeriodLabel(pid),
                totalMember: parseMetric(item.total_member_count),
                newMember: parseMetric(item.new_member_count),
                leaveMember: parseMetric(item.leave_member_count),
                activityRate: parseMetric(msgRec?.activity_rate, 100),
            });
        }
    }
    memberPeriods.sort((a, b) => a.period - b.period);

    const messagePeriods: GroupDataCenterMessagePeriod[] = [];
    for (const [pid, item] of msgPeriodMap.entries()) {
        messagePeriods.push({
            period: pid,
            label: asString(item.label) || defaultPeriodLabel(pid),
            speakerCount: parseMetric(item.speaker_count),
            messageCount: parseMetric(item.message_count),
        });
    }
    messagePeriods.sort((a, b) => a.period - b.period);

    return {
        statDate,
        statDateLabel: formatCstDateYmd(statDate),
        groupCount,
        memberPeriods,
        dailyTotalMember: parseDailySeries(memStats.daily_member_list),
        dailyNewMember: parseDailySeries(memStats.daily_new_member_list),
        dailyLeaveMember: parseDailySeries(memStats.daily_leave_member_list),
        dailyActivityRate: parseDailySeries(msgStats.daily_activity_rate_list, 100),
        messagePeriods,
        dailySpeaker: parseDailySeries(msgStats.daily_speaker_list),
        dailyMessage: parseDailySeries(msgStats.daily_message_list),
        activityLevels: parseActivityLevels(msgStats.activity_level_list),
        genderRatios: parseGenderRatios(profStats.gender_ratio_list),
        loginLocations: parseNamedRatios(profStats.login_location_ratio_list),
        joinSources: parseNamedRatios(profStats.join_source_ratio_list),
    };
}

function isBlacklistPermissionError(errorCode: number, errorMsg: string): boolean {
    return (
        errorCode === 10002
        || errorCode === 150
        || /uin\s*identity\s*is\s*not\s*available|no\s*privilege|not\s*admin|permission/i.test(errorMsg)
    );
}

function formatOidbBlacklistError(
    errorCode: number,
    errorMsg: string,
    fallback: string,
    scope?: GroupBlacklistScope,
): string {
    if (errorCode === 319 || /rule\s*type\s*not\s*match\s*appid/i.test(errorMsg)) {
        return "腾讯服务端限制黑名单写入接口仅限手机 QQ（OIDB 319: AppID 不匹配），PC 端目前仅支持查看列表";
    }
    if (errorCode === 10002 || /uin\s*identity\s*is\s*not\s*available/i.test(errorMsg)) {
        return scope === "group"
            ? "仅群主或管理员可查看本群黑名单"
            : "当前账号暂无权查看该黑名单";
    }
    if (errorCode === 150 || /no\s*privilege/i.test(errorMsg)) {
        return "当前账号无权操作该黑名单（OIDB 150）";
    }
    const clean = (errorMsg || "").replace(/,?\s*https?:\/\/\S+/gi, "").trim();
    return clean ? `${clean} (${errorCode})` : `${fallback} (${errorCode})`;
}

function formatGroupExtError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "Packet 接口未解锁，请先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口";
    }
    if (lower.includes("not ready") || lower.includes("unavailable")) {
        return "底层发包通道尚未就绪，请等待登录完成后重试";
    }
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "请求超时，请稍后重试";
    }
    return raw || fallback;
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

function normalizeUinList(raw: unknown): string[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of raw) {
        const uin = normalizeNumericId(item);
        if (!uin || uin.length < 5 || seen.has(uin)) {
            continue;
        }
        seen.add(uin);
        out.push(uin);
    }
    return out;
}

export class GroupExtFeature implements MainFeature {
    readonly id = "group-ext";

    private env!: MainFeatureEnv;

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        ctx.bridge.handle(
            BRIDGE_RPC.GET_GROUP_DATA_CENTER_GROUPS,
            async (): Promise<GetGroupDataCenterGroupsResult> =>
                this.getGroupDataCenterGroups(),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_GROUP_DATA_CENTER_STATS,
            async (
                req: GetGroupDataCenterStatsRequest,
            ): Promise<GetGroupDataCenterStatsResult> =>
                this.getGroupDataCenterStats(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_UNIVERSAL_BLACKLIST,
            async (req?: GetBlacklistRequest): Promise<GetUniversalBlacklistResult> =>
                this.getBlacklist(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.ADD_UNIVERSAL_BLACKLIST,
            async (
                req: MutateUniversalBlacklistRequest,
            ): Promise<MutateUniversalBlacklistResult> =>
                this.addBlacklist(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.REMOVE_UNIVERSAL_BLACKLIST,
            async (
                req: MutateUniversalBlacklistRequest,
            ): Promise<MutateUniversalBlacklistResult> =>
                this.removeBlacklist(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.PROMOTE_GROUP_BLACKLIST_TO_UNIVERSAL,
            async (
                req: PromoteGroupBlacklistRequest,
            ): Promise<MutateUniversalBlacklistResult> =>
                this.promoteGroupBlacklistToUniversal(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_GROUP_MEMBER_OPTIONS,
            async (
                req: GetGroupMemberOptionsRequest,
            ): Promise<GetGroupMemberOptionsResult> =>
                this.getGroupMemberOptions(req),
            { exposure: "renderer" },
        );
    }

    private ensurePacketReady(featureLabel: string): {
        ok: true;
    } | {
        ok: false;
        packetLocked?: boolean;
        error: string;
    } {
        const { ctx } = this.env;
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                error: `${featureLabel}需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口`,
            };
        }
        if (!ctx.packet.ready()) {
            return {
                ok: false,
                error: "底层发包通道尚未就绪，请等待登录完成后重试",
            };
        }
        return { ok: true };
    }

    private async getGroupDataCenterGroups(): Promise<GetGroupDataCenterGroupsResult> {
        const { ctx } = this.env;
        const guard = this.ensurePacketReady("群数据中心");
        if (!guard.ok) {
            return {
                ok: false,
                groups: [],
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const payload = encodeJsapiOidbJsonReq({});
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                qunJsapiOidbCommandName(0x9f83, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const decoded = decodeJsapiOidbJsonRsp(rspBytes);
            if (!decoded) {
                return { ok: false, groups: [], error: "解析群列表响应失败" };
            }
            if (decoded.errorCode !== 0 && !decoded.json) {
                return {
                    ok: false,
                    groups: [],
                    error: decoded.errorMsg || `拉取我创建的群聊失败 (${decoded.errorCode})`,
                };
            }
            const root = isRecord(decoded.json) ? decoded.json : {};
            const rawList = Array.isArray(root.group_list) ? root.group_list : [];
            const groups: GroupDataCenterGroupItem[] = [];
            for (const item of rawList) {
                if (!isRecord(item)) {
                    continue;
                }
                const groupCode = normalizeNumericId(item.group_code);
                if (!groupCode) {
                    continue;
                }
                groups.push({
                    groupCode,
                    groupName: asString(item.group_name) || groupCode,
                    memberCount: Math.max(0, Math.trunc(asNumber(item.member_count, 0))),
                });
            }
            return { ok: true, groups };
        }
        catch (err) {
            const message = formatGroupExtError(err, "拉取群数据中心群列表失败");
            ctx.logger.warn(`getGroupDataCenterGroups failed: ${message}`);
            return {
                ok: false,
                groups: [],
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async getGroupDataCenterStats(
        req: GetGroupDataCenterStatsRequest,
    ): Promise<GetGroupDataCenterStatsResult> {
        const { ctx } = this.env;
        const groupCodes = normalizeUinList(req?.groupCodes);
        const guard = this.ensurePacketReady("群数据中心");
        if (!guard.ok) {
            return {
                ok: false,
                groupCodes,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const payload = encodeJsapiOidbJsonReq({
                group_code_list: groupCodes,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                qunJsapiOidbCommandName(0x9f7e, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const decoded = decodeJsapiOidbJsonRsp(rspBytes);
            if (!decoded) {
                return { ok: false, groupCodes, error: "解析群数据中心响应失败" };
            }
            if (decoded.errorCode !== 0 && !decoded.json) {
                return {
                    ok: false,
                    groupCodes,
                    error: decoded.errorMsg || `拉取群数据失败 (${decoded.errorCode})`,
                };
            }
            const stats = parseDataCenterStats(decoded.json);
            if (!stats) {
                return {
                    ok: false,
                    groupCodes,
                    error: decoded.errorMsg || "未获取到有效的群统计数据",
                };
            }
            return {
                ok: true,
                groupCodes,
                stats,
            };
        }
        catch (err) {
            const message = formatGroupExtError(err, "拉取群数据失败");
            ctx.logger.warn(`getGroupDataCenterStats(${groupCodes.join(",")}) failed: ${message}`);
            return {
                ok: false,
                groupCodes,
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private resolveBlacklistScope(
        rawScope: unknown,
        rawGroupId: unknown,
    ): {
        ok: true;
        scope: GroupBlacklistScope;
        scopeCode: GroupBlacklistScopeCode;
        groupId: string;
        groupCodeBig: bigint;
        label: string;
    } | {
        ok: false;
        scope: GroupBlacklistScope;
        error: string;
    } {
        const scope: GroupBlacklistScope = rawScope === "group" ? "group" : "universal";
        const groupId = normalizeNumericId(rawGroupId);
        if (scope === "group") {
            if (!groupId) {
                return { ok: false, scope, error: "缺少有效的群号" };
            }
            return {
                ok: true,
                scope,
                scopeCode: 0,
                groupId,
                groupCodeBig: BigInt(groupId),
                label: "本群黑名单",
            };
        }
        return {
            ok: true,
            scope: "universal",
            scopeCode: 1,
            groupId,
            groupCodeBig: 0n,
            label: "通用黑名单",
        };
    }

    private async getBlacklist(
        req?: GetBlacklistRequest,
    ): Promise<GetUniversalBlacklistResult> {
        const { ctx } = this.env;
        const resolved = this.resolveBlacklistScope(req?.scope, req?.groupId);
        if (!resolved.ok) {
            return {
                ok: false,
                scope: resolved.scope,
                entries: [],
                error: resolved.error,
            };
        }

        const guard = this.ensurePacketReady(resolved.label);
        if (!guard.ok) {
            return {
                ok: false,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                entries: [],
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const seen = new Set<string>();
            const entries: UniversalBlacklistEntry[] = [];
            let offset = 0;

            for (let page = 0; page < BLACKLIST_MAX_PAGES; page += 1) {
                const payload = encodeGroupBlacklistListReq(
                    resolved.groupCodeBig,
                    resolved.scopeCode,
                    BLACKLIST_PAGE_LIMIT,
                    offset,
                );
                const rspBytes = await ctx.nt.system.sendMsfRequest(
                    oidbCommandName(0x924d, 1),
                    payload,
                    OIDB_TIMEOUT_MS,
                );
                const pkg = decodeOidbPkg(rspBytes);
                if (!pkg) {
                    return {
                        ok: false,
                        scope: resolved.scope,
                        groupId: resolved.groupId || undefined,
                        entries: [],
                        error: `解析${resolved.label}响应失败`,
                    };
                }
                if (pkg.errorCode !== 0) {
                    return {
                        ok: false,
                        scope: resolved.scope,
                        groupId: resolved.groupId || undefined,
                        entries: [],
                        noPermission: isBlacklistPermissionError(pkg.errorCode, pkg.errorMsg),
                        error: formatOidbBlacklistError(
                            pkg.errorCode,
                            pkg.errorMsg,
                            `拉取${resolved.label}失败`,
                            resolved.scope,
                        ),
                    };
                }
                const parsed = decodeGroupBlacklistListRsp(pkg.body);
                let addedInPage = 0;
                for (const item of parsed.items) {
                    if (seen.has(item.uin)) {
                        continue;
                    }
                    seen.add(item.uin);
                    entries.push({
                        uin: item.uin,
                        nickname: item.nickname,
                        addedAt: item.addedAt,
                        operatorUin: item.operatorUin,
                        sourceType: item.sourceType,
                    });
                    addedInPage += 1;
                }
                if (
                    parsed.isEnd
                    || addedInPage === 0
                    || parsed.items.length < BLACKLIST_PAGE_LIMIT
                ) {
                    break;
                }
                offset = parsed.nextOffset > offset ? parsed.nextOffset : offset + parsed.items.length;
            }

            return {
                ok: true,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                entries,
            };
        }
        catch (err) {
            const message = formatGroupExtError(err, `拉取${resolved.label}失败`);
            ctx.logger.warn(`getBlacklist(${resolved.scope}, ${resolved.groupId}) failed: ${message}`);
            return {
                ok: false,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                entries: [],
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async addBlacklist(
        req: MutateUniversalBlacklistRequest,
    ): Promise<MutateUniversalBlacklistResult> {
        const { ctx } = this.env;
        const resolved = this.resolveBlacklistScope(req?.scope, req?.groupId);
        const uins = normalizeUinList(req?.uins).slice(0, 50);

        if (!resolved.ok) {
            return {
                ok: false,
                scope: resolved.scope,
                uins,
                succeededUins: [],
                failedUins: [],
                error: resolved.error,
            };
        }
        if (uins.length === 0) {
            return {
                ok: false,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                uins: [],
                succeededUins: [],
                failedUins: [],
                error: "请输入有效的 QQ 号",
            };
        }

        const guard = this.ensurePacketReady(resolved.label);
        if (!guard.ok) {
            return {
                ok: false,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                uins,
                succeededUins: [],
                failedUins: [],
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        const succeededUins: string[] = [];
        const failedUins: { uin: string; error: string }[] = [];
        const syncOp: 1 | 2 = resolved.scope === "group" ? 1 : 2;
        const syncGroupBig = resolved.groupId ? BigInt(resolved.groupId) : 0n;

        for (const uin of uins) {
            try {
                const payload = encodeGroupBlacklistAddReq(
                    resolved.groupCodeBig,
                    [BigInt(uin)],
                    resolved.scopeCode,
                );
                const rspBytes = await ctx.nt.system.sendMsfRequest(
                    oidbCommandName(0x9e95, 1),
                    payload,
                    OIDB_TIMEOUT_MS,
                );
                const pkg = decodeOidbPkg(rspBytes);
                if (!pkg) {
                    failedUins.push({ uin, error: `解析添加${resolved.label}响应失败` });
                    continue;
                }
                if (pkg.errorCode !== 0) {
                    failedUins.push({
                        uin,
                        error: formatOidbBlacklistError(pkg.errorCode, pkg.errorMsg, "添加失败"),
                    });
                    continue;
                }
                succeededUins.push(uin);
                try {
                    const syncPayload = encodeGroupBlacklistSyncReq(
                        syncOp,
                        BigInt(uin),
                        resolved.scope === "group" ? resolved.groupCodeBig : syncGroupBig,
                    );
                    await ctx.nt.system.sendMsfRequest(
                        oidbCommandName(0x9ec4, 0),
                        syncPayload,
                        5_000,
                    );
                }
                catch (syncErr) {
                    ctx.logger.debug(`0x9ec4_0 sync after add(${uin}) skipped: ${String(syncErr)}`);
                }
            }
            catch (err) {
                failedUins.push({
                    uin,
                    error: formatGroupExtError(err, "添加失败"),
                });
            }
        }

        const ok = succeededUins.length > 0 && failedUins.length === 0;
        const message = succeededUins.length > 0
            ? failedUins.length === 0
                ? `已将 ${succeededUins.length} 位用户加入${resolved.label}`
                : `成功加入 ${succeededUins.length} 位，失败 ${failedUins.length} 位`
            : undefined;
        const error = failedUins.length > 0
            ? failedUins[0]?.error || "部分用户添加失败"
            : undefined;

        ctx.logger.info(
            `addBlacklist(${resolved.scope}): ok=${succeededUins.length}, fail=${failedUins.length}`,
        );
        return {
            ok,
            scope: resolved.scope,
            groupId: resolved.groupId || undefined,
            uins,
            succeededUins,
            failedUins,
            message,
            error,
        };
    }

    private async removeBlacklist(
        req: MutateUniversalBlacklistRequest,
    ): Promise<MutateUniversalBlacklistResult> {
        const { ctx } = this.env;
        const resolved = this.resolveBlacklistScope(req?.scope, req?.groupId);
        const uins = normalizeUinList(req?.uins).slice(0, 50);

        if (!resolved.ok) {
            return {
                ok: false,
                scope: resolved.scope,
                uins,
                succeededUins: [],
                failedUins: [],
                error: resolved.error,
            };
        }
        if (uins.length === 0) {
            return {
                ok: false,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                uins: [],
                succeededUins: [],
                failedUins: [],
                error: "请选择需要移出的成员",
            };
        }

        const guard = this.ensurePacketReady(resolved.label);
        if (!guard.ok) {
            return {
                ok: false,
                scope: resolved.scope,
                groupId: resolved.groupId || undefined,
                uins,
                succeededUins: [],
                failedUins: [],
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        const succeededUins: string[] = [];
        const failedUins: { uin: string; error: string }[] = [];

        for (const uin of uins) {
            try {
                const payload = encodeGroupBlacklistRemoveReq(
                    resolved.groupCodeBig,
                    [BigInt(uin)],
                    resolved.scopeCode,
                );
                const rspBytes = await ctx.nt.system.sendMsfRequest(
                    oidbCommandName(0x924e, 1),
                    payload,
                    OIDB_TIMEOUT_MS,
                );
                const pkg = decodeOidbPkg(rspBytes);
                if (!pkg) {
                    failedUins.push({ uin, error: `解析移出${resolved.label}响应失败` });
                    continue;
                }
                if (pkg.errorCode !== 0) {
                    failedUins.push({
                        uin,
                        error: formatOidbBlacklistError(pkg.errorCode, pkg.errorMsg, "移出失败"),
                    });
                    continue;
                }
                succeededUins.push(uin);
            }
            catch (err) {
                failedUins.push({
                    uin,
                    error: formatGroupExtError(err, "移出失败"),
                });
            }
        }

        const ok = succeededUins.length > 0 && failedUins.length === 0;
        const message = succeededUins.length > 0
            ? failedUins.length === 0
                ? `已从${resolved.label}移出 ${succeededUins.length} 位用户`
                : `成功移出 ${succeededUins.length} 位，失败 ${failedUins.length} 位`
            : undefined;
        const error = failedUins.length > 0
            ? failedUins[0]?.error || "部分用户移出失败"
            : undefined;

        ctx.logger.info(
            `removeBlacklist(${resolved.scope}): ok=${succeededUins.length}, fail=${failedUins.length}`,
        );
        return {
            ok,
            scope: resolved.scope,
            groupId: resolved.groupId || undefined,
            uins,
            succeededUins,
            failedUins,
            message,
            error,
        };
    }

    private async promoteGroupBlacklistToUniversal(
        req: PromoteGroupBlacklistRequest,
    ): Promise<MutateUniversalBlacklistResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const uins = normalizeUinList(req?.uins).slice(0, 50);

        if (!groupId) {
            return {
                ok: false,
                scope: "universal",
                uins,
                succeededUins: [],
                failedUins: [],
                error: "缺少有效的群号",
            };
        }
        if (uins.length === 0) {
            return {
                ok: false,
                scope: "universal",
                groupId,
                uins: [],
                succeededUins: [],
                failedUins: [],
                error: "请选择需要转为通用黑名单的成员",
            };
        }

        const guard = this.ensurePacketReady("通用黑名单");
        if (!guard.ok) {
            return {
                ok: false,
                scope: "universal",
                groupId,
                uins,
                succeededUins: [],
                failedUins: [],
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        const groupBig = BigInt(groupId);
        const succeededUins: string[] = [];
        const failedUins: { uin: string; error: string }[] = [];

        for (const uin of uins) {
            const uinBig = BigInt(uin);
            try {
                // 1) 加入通用黑名单：0x9e95_1 (f1=groupCode, f2=uin, f10=1)
                const addPayload = encodeGroupBlacklistAddReq(groupBig, [uinBig], 1);
                const addRsp = await ctx.nt.system.sendMsfRequest(
                    oidbCommandName(0x9e95, 1),
                    addPayload,
                    OIDB_TIMEOUT_MS,
                );
                const addPkg = decodeOidbPkg(addRsp);
                if (!addPkg) {
                    failedUins.push({ uin, error: "解析加入通用黑名单响应失败" });
                    continue;
                }
                if (addPkg.errorCode !== 0) {
                    failedUins.push({
                        uin,
                        error: formatOidbBlacklistError(addPkg.errorCode, addPkg.errorMsg, "转为通用失败"),
                    });
                    continue;
                }

                // 2) 从单群黑名单移除：0x924e_1 (f1=groupCode, f2=uin, f10=0)
                try {
                    const rmPayload = encodeGroupBlacklistRemoveReq(groupBig, [uinBig], 0);
                    await ctx.nt.system.sendMsfRequest(
                        oidbCommandName(0x924e, 1),
                        rmPayload,
                        OIDB_TIMEOUT_MS,
                    );
                }
                catch (rmErr) {
                    ctx.logger.debug(`remove from group blacklist after promote(${uin}) skipped: ${String(rmErr)}`);
                }

                // 3) 联动同步：0x9ec4_0 (f1=2, f2=uin, f3=groupCode)
                try {
                    const syncPayload = encodeGroupBlacklistSyncReq(2, uinBig, groupBig);
                    await ctx.nt.system.sendMsfRequest(
                        oidbCommandName(0x9ec4, 0),
                        syncPayload,
                        5_000,
                    );
                }
                catch (syncErr) {
                    ctx.logger.debug(`0x9ec4_0 sync after promote(${uin}) skipped: ${String(syncErr)}`);
                }

                succeededUins.push(uin);
            }
            catch (err) {
                failedUins.push({
                    uin,
                    error: formatGroupExtError(err, "转为通用失败"),
                });
            }
        }

        const ok = succeededUins.length > 0 && failedUins.length === 0;
        const message = succeededUins.length > 0
            ? failedUins.length === 0
                ? `已将 ${succeededUins.length} 位用户转为通用黑名单`
                : `成功转为通用 ${succeededUins.length} 位，失败 ${failedUins.length} 位`
            : undefined;
        const error = failedUins.length > 0
            ? failedUins[0]?.error || "部分用户转为通用失败"
            : undefined;

        ctx.logger.info(
            `promoteGroupBlacklistToUniversal(${groupId}): ok=${succeededUins.length}, fail=${failedUins.length}`,
        );
        return {
            ok,
            scope: "universal",
            groupId,
            uins,
            succeededUins,
            failedUins,
            message,
            error,
        };
    }

    private async getGroupMemberOptions(
        req: GetGroupMemberOptionsRequest,
    ): Promise<GetGroupMemberOptionsResult> {
        const { ctx, getSelf } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                groupName: "",
                members: [],
                error: "无效的群号",
            };
        }

        const [groupInfo, rawMembers] = await Promise.all([
            withTimeout<GroupInfo | null>(
                ctx.nt.group.getInfo(groupId, false),
                MEMBER_LIST_TIMEOUT_MS,
                null,
            ),
            withTimeout<GroupMemberInfo[]>(
                ctx.nt.group.getMemberList(groupId, false),
                MEMBER_LIST_TIMEOUT_MS,
                [],
            ),
        ]);

        const selfUin = normalizeNumericId(getSelf().uin);
        const members: GroupMemberOptionItem[] = [];
        for (const m of rawMembers || []) {
            const uin = normalizeNumericId(m.uin);
            if (!uin || uin === selfUin) {
                continue;
            }
            members.push({
                uin,
                uid: m.uid || "",
                displayName: (m.card || m.nickname || uin).trim(),
                role: m.role || "member",
            });
        }

        return {
            ok: true,
            groupId,
            groupName: (groupInfo?.groupName || groupId).trim(),
            members: members.slice(0, 2000),
        };
    }
}
