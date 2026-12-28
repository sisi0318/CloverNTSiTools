import type { GroupHonorMember, GroupInfo, GroupMemberInfo, MessageRecord } from "@clovernt/sdk";
import type {
    GetGroupInactiveMembersRequest,
    GetGroupInactiveMembersResult,
    GetGroupOverviewRequest,
    GetGroupOverviewResult,
    GetGroupTodoRequest,
    GetGroupTodoResult,
    GroupAdminActionResult,
    GroupAdminKickRequest,
    GroupAdminMuteRequest,
    GroupClockInRequest,
    GroupClockInResult,
    GroupHonorMemberItem,
    GroupHonorSnapshot,
    GroupInactiveMemberItem,
    GroupShutUpMemberItem,
    GroupTodoMutationRequest,
    GroupTodoMutationResult,
    SetGroupTodoRequest,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeGroupClockInRsp,
    decodeGroupGetTodoRsp,
    decodeOidbPkg,
    encodeGroupClockInReq,
    encodeGroupGetTodoReq,
    encodeGroupTodoMutationReq,
    oidbCommandName,
} from "../proto/oidb";

const OIDB_TIMEOUT_MS = 10_000;
const OVERVIEW_SUBCALL_TIMEOUT_MS = 4_000;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    return new Promise(resolve => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(fallback);
            }
        }, ms);
        timer.unref?.();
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

function mapHonorMember(m: GroupHonorMember): GroupHonorMemberItem {
    return {
        uin: normalizeNumericId(m.uin),
        nickname: (m.nickname || "").trim() || normalizeNumericId(m.uin),
        description: (m.description || "").trim(),
        dayCount: Number(m.dayCount) || 0,
    };
}

function formatGroupToolError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "Packet 接口未解锁，请先在「CloverNT → 开发者选项」解锁 Packet 接口";
    }
    if (lower.includes("not ready") || lower.includes("unavailable")) {
        return "底层发包通道尚未就绪，请等待登录完成后重试";
    }
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "请求超时，请稍后重试";
    }
    return raw || fallback;
}

export class GroupToolsFeature implements MainFeature {
    readonly id = "group-tools";

    private env!: MainFeatureEnv;
    private readonly lastTodoSeqByGroup = new Map<string, number>();
    private readonly finishedTodoSeqByGroup = new Map<string, number>();
    private readonly inactiveInFlight = new Map<string, Promise<GetGroupInactiveMembersResult>>();
    private readonly bridgeHandlerIds: number[] = [];

    dispose(): void {
        for (const id of this.bridgeHandlerIds) {
            this.env?.ctx.bridge.unhandle(id);
        }
        this.bridgeHandlerIds.length = 0;
        this.inactiveInFlight.clear();
        this.lastTodoSeqByGroup.clear();
        this.finishedTodoSeqByGroup.clear();
    }

    private setBoundedMap(map: Map<string, number>, key: string, val: number): void {
        map.delete(key);
        map.set(key, val);
        while (map.size > 256) {
            const oldest = map.keys().next().value;
            if (!oldest) {
                break;
            }
            map.delete(oldest);
        }
    }

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        this.bridgeHandlerIds.push(
            ctx.bridge.handle(
                BRIDGE_RPC.GROUP_CLOCK_IN,
                async (req: GroupClockInRequest): Promise<GroupClockInResult> =>
                    this.groupClockIn(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GET_GROUP_TODO,
                async (req: GetGroupTodoRequest): Promise<GetGroupTodoResult> =>
                    this.getGroupTodo(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.SET_GROUP_TODO,
                async (req: SetGroupTodoRequest): Promise<GroupTodoMutationResult> =>
                    this.setGroupTodo(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.FINISH_GROUP_TODO,
                async (req: GroupTodoMutationRequest): Promise<GroupTodoMutationResult> =>
                    this.mutateGroupTodo(req, 2),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.REMOVE_GROUP_TODO,
                async (req: GroupTodoMutationRequest): Promise<GroupTodoMutationResult> =>
                    this.mutateGroupTodo(req, 3),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GET_GROUP_OVERVIEW,
                async (req: GetGroupOverviewRequest): Promise<GetGroupOverviewResult> =>
                    this.getGroupOverview(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GROUP_ADMIN_MUTE,
                async (req: GroupAdminMuteRequest): Promise<GroupAdminActionResult> =>
                    this.muteMember(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GET_GROUP_INACTIVE_MEMBERS,
                async (req: GetGroupInactiveMembersRequest): Promise<GetGroupInactiveMembersResult> =>
                    this.getInactiveMembers(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GROUP_ADMIN_KICK,
                async (req: GroupAdminKickRequest): Promise<GroupAdminActionResult> =>
                    this.kickMember(req),
                { exposure: "renderer" },
            ),
        );
    }

    private async groupClockIn(
        req: GroupClockInRequest,
    ): Promise<GroupClockInResult> {
        const { ctx, getSelf, refreshSelf } = this.env;
        const groupId = normalizeNumericId(req?.groupId);

        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                error: "无效的群号",
            };
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                groupId,
                packetLocked: true,
                error: "群打卡需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }
        if (!ctx.packet.ready()) {
            return {
                ok: false,
                groupId,
                error: "底层发包通道尚未就绪",
            };
        }

        const self = getSelf().uin ? getSelf() : await refreshSelf();
        if (!self.uin) {
            return {
                ok: false,
                groupId,
                error: "当前账号尚未就绪",
            };
        }

        try {
            const payload = encodeGroupClockInReq(
                self.uin,
                groupId,
                ctx.qqVersion || "9.2.25",
            );
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(0xeb7, 1),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (pkg && pkg.errorCode === 0) {
                const detail = decodeGroupClockInRsp(pkg.body);
                ctx.logger.info(
                    `Group clock-in ok: group=${groupId}, title=${detail?.title || "ok"}`,
                );
                return {
                    ok: true,
                    groupId,
                    title: detail?.title || "今日已完成群打卡",
                    keepDayText: detail?.keepDayText || "",
                    groupRankText: detail?.groupRankText || "",
                    detailUrl: detail?.detailUrl || "",
                };
            }
            if (pkg && pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    error: pkg.errorMsg || `群打卡失败 (${pkg.errorCode})`,
                };
            }
        }
        catch (err) {
            ctx.logger.debug(
                `OIDB 0xeb7_1 clock-in failed, trying nt.group.signIn fallback: ${String(err)}`,
            );
        }

        try {
            await ctx.nt.group.signIn(groupId);
            return {
                ok: true,
                groupId,
                title: "今日已完成群打卡",
            };
        }
        catch (err) {
            const message = formatGroupToolError(err, "群打卡失败");
            ctx.logger.warn(`groupClockIn(${groupId}) failed: ${message}`);
            return {
                ok: false,
                groupId,
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async getGroupTodo(
        req: GetGroupTodoRequest,
    ): Promise<GetGroupTodoResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);

        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                hasTodo: false,
                error: "无效的群号",
            };
        }
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                groupId,
                hasTodo: false,
                packetLocked: true,
                error: "群待办需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }
        if (!ctx.packet.ready()) {
            return {
                ok: false,
                groupId,
                hasTodo: false,
                error: "底层发包通道尚未就绪",
            };
        }

        try {
            const payload = encodeGroupGetTodoReq(BigInt(groupId));
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(0xf8e, 1),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return {
                    ok: false,
                    groupId,
                    hasTodo: false,
                    error: "解析群待办响应失败",
                };
            }
            const parsed = pkg.body.length > 0 ? decodeGroupGetTodoRsp(pkg.body) : null;
            if (parsed && (parsed.sequence > 0 || parsed.preview)) {
                ctx.logger.debug(
                    `getGroupTodo(${groupId}) decoded: seq=${parsed.sequence}, fields=[${parsed.rawFieldsSummary || ""}]`,
                );
                if (parsed.sequence > 0) {
                    this.setBoundedMap(this.lastTodoSeqByGroup, groupId, parsed.sequence);
                    if (this.finishedTodoSeqByGroup.get(groupId) === parsed.sequence) {
                        return {
                            ok: true,
                            groupId,
                            hasTodo: false,
                        };
                    }
                    // 若服务端切换为新待办，自动清理旧的已完成标记
                    if (
                        this.finishedTodoSeqByGroup.has(groupId)
                        && this.finishedTodoSeqByGroup.get(groupId) !== parsed.sequence
                    ) {
                        this.finishedTodoSeqByGroup.delete(groupId);
                    }
                }
                let preview = parsed.preview;
                if (!preview && parsed.sequence > 0) {
                    preview = await this.resolveTodoPreviewBySeq(groupId, parsed.sequence);
                }
                return {
                    ok: true,
                    groupId,
                    hasTodo: true,
                    sequence: parsed.sequence || undefined,
                    preview: preview || `消息 #${parsed.sequence}`,
                };
            }

            if (pkg.errorCode !== 0) {
                ctx.logger.debug(
                    `getGroupTodo(${groupId}) empty/error: code=${pkg.errorCode}, msg=${pkg.errorMsg || "(empty)"}, bodyLen=${pkg.body.length}`,
                );
                // 无群待办时 0xf8e_1 常返回非 0 状态码但 errorMsg 为 "success" 或空/无记录文案
                if (
                    !pkg.errorMsg
                    || /^success$|^ok$|无待办|不存在|empty|not\s*found/i.test(pkg.errorMsg)
                ) {
                    return {
                        ok: true,
                        groupId,
                        hasTodo: false,
                    };
                }
                return {
                    ok: false,
                    groupId,
                    hasTodo: false,
                    error: `${pkg.errorMsg} (${pkg.errorCode})`,
                };
            }

            return {
                ok: true,
                groupId,
                hasTodo: false,
            };
        }
        catch (err) {
            const message = formatGroupToolError(err, "拉取群待办失败");
            ctx.logger.warn(`getGroupTodo(${groupId}) failed: ${message}`);
            return {
                ok: false,
                groupId,
                hasTodo: false,
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async resolveTodoPreviewBySeq(
        groupId: string,
        sequence: number,
    ): Promise<string> {
        const { ctx } = this.env;
        const rec = await withTimeout<MessageRecord | null>(
            ctx.nt.msg.getSingleMessageBySeq(
                { chatType: 2, peerUid: groupId, guildId: "" },
                sequence,
            ),
            2_500,
            null,
        );
        if (!rec) {
            return "";
        }
        const rawText = (rec.rawText || "").replace(/\s+/g, " ").trim();
        if (rawText) {
            return rawText;
        }
        const segs = Array.isArray(rec.segments) ? rec.segments : [];
        const parts: string[] = [];
        for (const s of segs) {
            const t = (s.type || "").toLowerCase();
            if (t === "text" && s.text) {
                parts.push(s.text.trim());
            }
            else if (t === "image" || t === "pic") {
                parts.push("[图片]");
            }
            else if (t === "marketface" || t === "market_face" || t === "mface") {
                parts.push(s.summary || "[商城表情]");
            }
            else if (t === "file") {
                parts.push(s.name ? `[文件] ${s.name}` : "[文件]");
            }
            else if (t === "record" || t === "ptt" || t === "voice") {
                parts.push("[语音]");
            }
            else if (t === "video") {
                parts.push("[视频]");
            }
            else if (t === "forward") {
                parts.push("[聊天记录]");
            }
            else if (s.summary) {
                parts.push(s.summary.trim());
            }
        }
        return parts.join(" ").replace(/\s+/g, " ").trim();
    }

    private async setGroupTodo(
        req: SetGroupTodoRequest,
    ): Promise<GroupTodoMutationResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const sequence = Math.trunc(Number(req?.sequence));

        if (!groupId) {
            return { ok: false, groupId: "", error: "无效的群号" };
        }
        if (!Number.isSafeInteger(sequence) || sequence <= 0) {
            return { ok: false, groupId, error: "该消息缺少有效的消息序号 (msgSeq)" };
        }
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                groupId,
                sequence,
                packetLocked: true,
                error: "设为群待办需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }
        if (!ctx.packet.ready()) {
            return { ok: false, groupId, sequence, error: "底层发包通道尚未就绪" };
        }

        try {
            const payload = encodeGroupTodoMutationReq(1, BigInt(groupId), sequence);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(0xf90, 1),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return { ok: false, groupId, sequence, error: "解析设置群待办响应失败" };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    sequence,
                    error: pkg.errorMsg || `设为群待办失败 (${pkg.errorCode})`,
                };
            }
            ctx.logger.info(`Set group todo ok: group=${groupId}, seq=${sequence}`);
            this.setBoundedMap(this.lastTodoSeqByGroup, groupId, sequence);
            this.finishedTodoSeqByGroup.delete(groupId);
            return {
                ok: true,
                groupId,
                sequence,
                message: "已设为群待办",
            };
        }
        catch (err) {
            const message = formatGroupToolError(err, "设为群待办失败");
            ctx.logger.warn(`setGroupTodo(${groupId}, ${sequence}) failed: ${message}`);
            return {
                ok: false,
                groupId,
                sequence,
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async mutateGroupTodo(
        req: GroupTodoMutationRequest,
        subCmd: 2 | 3,
    ): Promise<GroupTodoMutationResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const actionLabel = subCmd === 2 ? "完成群待办" : "移除群待办";

        if (!groupId) {
            return { ok: false, groupId: "", error: "无效的群号" };
        }
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                groupId,
                packetLocked: true,
                error: `${actionLabel}需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口`,
            };
        }
        if (!ctx.packet.ready()) {
            return { ok: false, groupId, error: "底层发包通道尚未就绪" };
        }

        try {
            const payload = encodeGroupTodoMutationReq(subCmd, BigInt(groupId));
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(0xf90, subCmd),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return { ok: false, groupId, error: `解析${actionLabel}响应失败` };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    error: pkg.errorMsg || `${actionLabel}失败 (${pkg.errorCode})`,
                };
            }
            ctx.logger.info(`${actionLabel} ok: group=${groupId}`);
            const knownSeq = this.lastTodoSeqByGroup.get(groupId);
            if (knownSeq && knownSeq > 0) {
                this.setBoundedMap(this.finishedTodoSeqByGroup, groupId, knownSeq);
            }
            return {
                ok: true,
                groupId,
                message: subCmd === 2 ? "已标记完成群待办" : "已移除当前群待办",
            };
        }
        catch (err) {
            const message = formatGroupToolError(err, `${actionLabel}失败`);
            ctx.logger.warn(`mutateGroupTodo(${subCmd}, ${groupId}) failed: ${message}`);
            return {
                ok: false,
                groupId,
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async getGroupOverview(
        req: GetGroupOverviewRequest,
    ): Promise<GetGroupOverviewResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                isOwner: false,
                isAdmin: false,
                shutUpMembers: [],
                error: "无效的群号",
            };
        }

        const [groupInfo, shutUpRaw, honorRaw] = await Promise.all([
            withTimeout<GroupInfo | null>(
                ctx.nt.group.getInfo(groupId, false),
                OVERVIEW_SUBCALL_TIMEOUT_MS,
                null,
            ),
            withTimeout<GroupMemberInfo[]>(
                ctx.nt.group.getShutUpMemberList(groupId),
                OVERVIEW_SUBCALL_TIMEOUT_MS,
                [],
            ),
            withTimeout(
                ctx.nt.group.getHonorInfo(groupId, "all"),
                OVERVIEW_SUBCALL_TIMEOUT_MS,
                null,
            ),
        ]);

        const isOwner = Boolean(groupInfo?.isOwner);
        const isAdmin = Boolean(isOwner || groupInfo?.isAdmin);

        const nowSec = Math.floor(Date.now() / 1000);
        const shutUpMembers: GroupShutUpMemberItem[] = (shutUpRaw || [])
            .map(m => {
                const uin = normalizeNumericId(m.uin);
                const ts = Number(m.shutUpTimestamp) || 0;
                return {
                    uin,
                    uid: m.uid || "",
                    displayName: (m.card || m.nickname || uin).trim(),
                    role: m.role || "member",
                    shutUpTimestamp: ts,
                };
            })
            .filter(m => m.uin && m.shutUpTimestamp > nowSec)
            .sort((a, b) => a.shutUpTimestamp - b.shutUpTimestamp);

        let honor: GroupHonorSnapshot | undefined;
        if (honorRaw) {
            honor = {
                currentTalkative: honorRaw.currentTalkative
                    ? mapHonorMember(honorRaw.currentTalkative)
                    : undefined,
                talkativeList: (honorRaw.talkativeList || []).map(mapHonorMember),
                performerList: (honorRaw.performerList || []).map(mapHonorMember),
                legendList: (honorRaw.legendList || []).map(mapHonorMember),
                strongNewbieList: (honorRaw.strongNewbieList || []).map(mapHonorMember),
                emotionList: (honorRaw.emotionList || []).map(mapHonorMember),
            };
        }

        return {
            ok: true,
            groupId,
            isOwner,
            isAdmin,
            shutUpMembers,
            honor,
        };
    }

    private async muteMember(
        req: GroupAdminMuteRequest,
    ): Promise<GroupAdminActionResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const targetUin = normalizeNumericId(req?.targetUin);
        const duration = Math.max(0, Math.min(2_592_000, Math.trunc(Number(req?.durationSeconds) || 0)));

        if (!groupId || !targetUin) {
            return { ok: false, error: "无效的群号或目标 QQ 号" };
        }
        try {
            await ctx.nt.group.muteMember(groupId, targetUin, duration);
            return {
                ok: true,
                message: duration === 0 ? "已解除禁言" : "已设置禁言",
            };
        }
        catch (err) {
            const msg = formatGroupToolError(err, duration === 0 ? "解除禁言失败" : "设置禁言失败");
            ctx.logger.warn(`muteMember(${groupId}, ${targetUin}, ${duration}) failed: ${msg}`);
            return { ok: false, error: msg };
        }
    }

    private async getInactiveMembers(
        req: GetGroupInactiveMembersRequest,
    ): Promise<GetGroupInactiveMembersResult> {
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                groupName: "",
                selfUin: "",
                selfRole: "member",
                totalCount: 0,
                members: [],
                error: "无效的群号",
            };
        }

        const forceRefresh = Boolean(req?.forceRefresh);
        const dedupKey = `${groupId}:${forceRefresh ? "1" : "0"}`;
        const existing = this.inactiveInFlight.get(dedupKey);
        if (existing) {
            return existing;
        }

        const task = this.fetchInactiveMembers(groupId, forceRefresh);
        this.inactiveInFlight.set(dedupKey, task);
        try {
            return await task;
        }
        finally {
            if (this.inactiveInFlight.get(dedupKey) === task) {
                this.inactiveInFlight.delete(dedupKey);
            }
        }
    }

    private async fetchInactiveMembers(
        groupId: string,
        forceRefresh: boolean,
    ): Promise<GetGroupInactiveMembersResult> {
        const { ctx, refreshSelf } = this.env;

        try {
            const [self, groupInfo, rawMembers] = await Promise.all([
                refreshSelf(),
                withTimeout<GroupInfo | null>(
                    ctx.nt.group.getInfo(groupId, false),
                    OVERVIEW_SUBCALL_TIMEOUT_MS,
                    null,
                ),
                withTimeout<GroupMemberInfo[]>(
                    ctx.nt.group.getMemberList(groupId, forceRefresh),
                    12_000,
                    [],
                ),
            ]);

            const selfRole: "owner" | "admin" | "member" = groupInfo?.isOwner
                ? "owner"
                : groupInfo?.isAdmin
                    ? "admin"
                    : "member";

            const members: GroupInactiveMemberItem[] = [];
            for (const m of rawMembers || []) {
                const uin = normalizeNumericId(m.uin);
                if (!uin) {
                    continue;
                }
                const joinTime = Math.max(0, Number(m.joinTime) || 0);
                const lastSpeakTime = Math.max(0, Number(m.lastSpeakTime) || 0);
                // 若 lastSpeakTime 为 0 或小于等于入群时间（未发过言，部分内核会填 0 或 joinTime）
                const neverSpoke = lastSpeakTime <= 0 || (joinTime > 0 && lastSpeakTime <= joinTime);
                members.push({
                    uin,
                    uid: m.uid || "",
                    nickname: (m.nickname || "").trim() || uin,
                    card: (m.card || "").trim(),
                    role: (m.role || "member").toLowerCase(),
                    joinTime,
                    lastSpeakTime,
                    level: Math.max(0, Number(m.level) || 0),
                    shutUpTimestamp: Math.max(0, Number(m.shutUpTimestamp) || 0),
                    avatarUrl: m.avatarUrl || `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=100`,
                    neverSpoke,
                });
            }

            return {
                ok: true,
                groupId,
                groupName: (groupInfo?.groupName || groupId).trim(),
                selfUin: self.uin,
                selfRole,
                totalCount: members.length,
                members,
            };
        }
        catch (err) {
            const msg = formatGroupToolError(err, "拉取群成员列表失败");
            return {
                ok: false,
                groupId,
                groupName: groupId,
                selfUin: "",
                selfRole: "member",
                totalCount: 0,
                members: [],
                error: msg,
            };
        }
    }

    private async kickMember(
        req: GroupAdminKickRequest,
    ): Promise<GroupAdminActionResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const targetUin = normalizeNumericId(req?.targetUin);
        if (!groupId || !targetUin) {
            return { ok: false, error: "无效的群号或目标 QQ 号" };
        }
        try {
            await ctx.nt.group.kickMember(groupId, targetUin, Boolean(req?.rejectAddAgain), "");
            return { ok: true, message: `已移出成员 ${targetUin}` };
        }
        catch (err) {
            const msg = formatGroupToolError(err, "移出群成员失败");
            ctx.logger.warn(`kickMember(${groupId}, ${targetUin}) failed: ${msg}`);
            return { ok: false, error: msg };
        }
    }
}
