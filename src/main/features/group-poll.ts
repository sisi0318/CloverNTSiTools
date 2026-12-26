import type { GroupMemberInfo } from "@clovernt/sdk";
import type {
    CloseGroupPollRequest,
    CreateGroupPollRequest,
    CreateGroupPollResult,
    GetGroupPollDetailRequest,
    GetGroupPollDetailResult,
    GetGroupPollVotersRequest,
    GetGroupPollVotersResult,
    GroupPollActionResult,
    GroupPollAnonymousMode,
    GroupPollDetail,
    GroupPollOptionItem,
    GroupPollResultVisibility,
    GroupPollType,
    GroupPollVoteUpdatePolicy,
    RevokeGroupPollVoteRequest,
    SubmitGroupPollVoteRequest,
} from "../../shared";
import type {
    DecodedGroupPollArkVote,
    DecodedGroupPollDetailRaw,
} from "../proto/group-poll";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeCreateGroupPollRsp,
    decodeGetGroupPollDetailRsp,
    decodeGetGroupPollVotersRsp,
    decodeGroupPollArkCallbackRsp,
    decodeSimplePollReqIdRsp,
    decodeSubmitGroupPollVoteRsp,
    encodeCloseGroupPollReq,
    encodeCreateGroupPollReq,
    encodeGetGroupPollDetailReq,
    encodeGetGroupPollVotersReq,
    encodeGroupPollArkCallbackReq,
    encodeRevokeGroupPollVoteReq,
    encodeSubmitGroupPollVoteReq,
    GROUP_POLL_ARK_CALLBACK_CMD,
    GROUP_POLL_OIDB_CMD,
} from "../proto/group-poll";
import { decodeOidbPkg, oidbCommandName } from "../proto/oidb";

const OIDB_TIMEOUT_MS = 12_000;
const MEMBER_NAME_CACHE_TTL_MS = 3 * 60_000;
const MEMBER_LOOKUP_TIMEOUT_MS = 2_500;

interface CachedGroupMemberNames {
    fetchedAt: number;
    names: Map<string, string>;
}

function formatPollError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "群投票需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口";
    }
    if (lower.includes("not ready") || lower.includes("unavailable")) {
        return "底层发包通道尚未就绪，请等待登录完成后重试";
    }
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "请求超时，请稍后重试";
    }
    return raw || fallback;
}

function isOidbAppIdRestricted(errorCode: number, errorMsg: string): boolean {
    return errorCode === 319 || errorMsg.toLowerCase().includes("rule type not match appid");
}

function formatOidbPollError(
    errorCode: number,
    errorMsg: string,
    fallback: string,
): string {
    if (isOidbAppIdRestricted(errorCode, errorMsg)) {
        return "腾讯服务端暂限制该投票写接口仅支持手机 QQ 客户端（OIDB 319: PC 端 AppID 暂未开放）";
    }
    const cleaned = errorMsg.trim();
    if (cleaned) {
        return cleaned;
    }
    if (errorCode === 10001 || errorCode === 1002) {
        return "参数无效，请检查投票内容后重试";
    }
    if (errorCode === 10003 || errorCode === 1004) {
        return "没有操作权限";
    }
    return `${fallback} (${errorCode})`;
}

function normalizePollId(raw: unknown): string {
    if (typeof raw !== "string") {
        return "";
    }
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 64 || /\s/.test(trimmed)) {
        return "";
    }
    return trimmed;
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

function buildPollDetail(
    raw: DecodedGroupPollDetailRaw,
    fallbackGroupId: string,
    fallbackPollId: string,
    selfUin: string,
    resolvedCreatorNick?: string,
): GroupPollDetail {
    const nowSec = Math.floor(Date.now() / 1000);
    const groupId = normalizeNumericId(raw.groupCode) || fallbackGroupId;
    const pollId = raw.pollId || fallbackPollId;
    const arkReqId = raw.arkReqId || (groupId && pollId ? `${groupId}_${pollId}` : "");

    const isExpired = raw.deadline > 0 && raw.deadline <= nowSec;
    const isEnded = raw.pollStatus === 2 || raw.pollStatus === 3 || isExpired;
    const status = raw.pollStatus === 1 && isExpired ? 3 : raw.pollStatus;

    const selectedSet = new Set(raw.selectedOptionIds);
    const countMap = new Map<number, number>();
    let totalVotes = 0;
    for (const s of raw.optionStats) {
        countMap.set(s.optionId, s.count);
        totalVotes += s.count;
    }

    const totalVoters = raw.totalCount > 0 ? raw.totalCount : (raw.pollType === 2 ? 0 : totalVotes);
    const denom = totalVotes > 0 ? totalVotes : Math.max(totalVoters, 0);

    const options: GroupPollOptionItem[] = raw.options.map(opt => {
        const count = countMap.get(opt.id) ?? 0;
        const percent = denom > 0 ? Math.min(100, Math.round((count / denom) * 100)) : 0;
        return {
            id: opt.id,
            text: opt.text,
            count,
            percent,
            isChecked: selectedSet.has(opt.id),
        };
    });

    const isCreator = Boolean(selfUin && raw.creatorUin && selfUin === raw.creatorUin);
    const canManage = raw.canManage || isCreator;
    const isAnonymous = raw.anonymous === 2;
    const isMultiple = raw.pollType === 2 || raw.maxChoices > 1;

    let showResult = false;
    if (raw.visibility === 1) {
        showResult = true;
    }
    else if (raw.visibility === 2) {
        showResult = raw.hasVoted || isEnded || canManage;
    }
    else if (raw.visibility === 3) {
        showResult = isEnded || canManage;
    }
    else if (raw.visibility === 4) {
        showResult = canManage;
    }
    else {
        showResult = raw.hasVoted || isEnded;
    }

    const canVote = !isEnded && status === 1 && !raw.hasVoted;
    const canRevoke = !isEnded && status === 1 && raw.hasVoted && raw.canUpdateVote === 2;

    return {
        groupId,
        pollId,
        arkReqId,
        title: raw.title,
        description: raw.description,
        pollType: raw.pollType,
        maxChoices: Math.max(1, raw.maxChoices),
        deadline: raw.deadline,
        visibility: raw.visibility,
        anonymous: raw.anonymous,
        canUpdateVote: raw.canUpdateVote,
        status,
        securityStatus: raw.securityStatus,
        creator: {
            uin: raw.creatorUin,
            nick: raw.creatorNick || resolvedCreatorNick || raw.creatorUin,
        },
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
        canManage,
        hasVoted: raw.hasVoted,
        selectedOptionIds: [...selectedSet],
        votedAt: raw.votedAt,
        totalVoters,
        totalVotes,
        options,
        showResult,
        isEnded,
        isAnonymous,
        isMultiple,
        canVote,
        canRevoke,
        dataSource: "oidb",
        oidbRestricted: false,
    };
}

function buildPollDetailFromArkCallback(
    ark: DecodedGroupPollArkVote,
    groupId: string,
    pollId: string,
    selfUin: string,
    resolvedCreatorNick: string,
    oidbRestricted: boolean,
): GroupPollDetail {
    const isEnded = ark.status === 2 || ark.status === 3 || (!ark.poll && !ark.isVoted && ark.status !== 1);
    const isMultiple = ark.labels.some(l => l.includes("多选"));
    const isAnonymous = ark.labels.some(l => l.includes("匿名"));
    const pollType: GroupPollType = ark.kind === "pk" ? 3 : isMultiple ? 2 : 1;
    const selectedOptionIds = ark.options.filter(o => o.isChecked).map(o => o.id);
    const totalVotes = ark.options.reduce((sum, o) => sum + o.count, 0);
    const creatorUin = normalizeNumericId(ark.sponsorUin);
    const isCreator = Boolean(selfUin && creatorUin && selfUin === creatorUin);

    return {
        groupId,
        pollId: ark.pollId || pollId,
        arkReqId: ark.reqId || `${groupId}_${pollId}`,
        title: ark.title || "群投票",
        description: "",
        pollType,
        maxChoices: isMultiple ? Math.max(2, ark.options.length) : 1,
        deadline: 0,
        visibility: ark.showResult ? 2 : 3,
        anonymous: isAnonymous ? 2 : 1,
        canUpdateVote: 2,
        status: ark.status,
        securityStatus: 1,
        creator: {
            uin: creatorUin,
            nick: resolvedCreatorNick || creatorUin,
        },
        createdAt: 0,
        updatedAt: ark.seqNum,
        canManage: isCreator,
        hasVoted: ark.isVoted,
        selectedOptionIds,
        votedAt: 0,
        totalVoters: isMultiple ? Math.max(totalVotes > 0 ? 1 : 0, ...ark.options.map(o => o.count)) : totalVotes,
        totalVotes,
        options: ark.options.map(o => ({
            id: o.id,
            text: o.text,
            count: o.count,
            percent: o.percent,
            isChecked: o.isChecked,
            isPositive: o.isPositive,
            resultText: o.resultText || undefined,
        })),
        showResult: ark.showResult || isEnded,
        isEnded,
        isAnonymous,
        isMultiple,
        canVote: !isEnded && !ark.isVoted,
        canRevoke: !isEnded && ark.isVoted,
        liveLabels: ark.labels,
        dataSource: "ark_callback",
        oidbRestricted,
    };
}

export class GroupPollFeature implements MainFeature {
    readonly id = "group-poll";

    private env!: MainFeatureEnv;
    private disposed = false;
    private sweepTimer: ReturnType<typeof setInterval> | null = null;
    private readonly memberNameCache = new Map<string, CachedGroupMemberNames>();
    private readonly memberNameInflight = new Map<string, Promise<Map<string, string> | null>>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        const { ctx } = env;
        this.sweepTimer = setInterval(() => this.pruneExpiredMemberNames(Date.now()), 60_000);
        this.sweepTimer.unref?.();

        ctx.bridge.handle(
            BRIDGE_RPC.CREATE_GROUP_POLL,
            async (req: CreateGroupPollRequest): Promise<CreateGroupPollResult> =>
                this.createPoll(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_GROUP_POLL_DETAIL,
            async (req: GetGroupPollDetailRequest): Promise<GetGroupPollDetailResult> =>
                this.getPollDetail(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SUBMIT_GROUP_POLL_VOTE,
            async (req: SubmitGroupPollVoteRequest): Promise<GroupPollActionResult> =>
                this.submitVote(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.REVOKE_GROUP_POLL_VOTE,
            async (req: RevokeGroupPollVoteRequest): Promise<GroupPollActionResult> =>
                this.revokeVote(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.CLOSE_GROUP_POLL,
            async (req: CloseGroupPollRequest): Promise<GroupPollActionResult> =>
                this.closePoll(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_GROUP_POLL_VOTERS,
            async (req: GetGroupPollVotersRequest): Promise<GetGroupPollVotersResult> =>
                this.getPollVoters(req),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        if (this.sweepTimer) {
            clearInterval(this.sweepTimer);
            this.sweepTimer = null;
        }
        this.memberNameCache.clear();
        this.memberNameInflight.clear();
    }

    private pruneExpiredMemberNames(now: number): void {
        for (const [k, v] of [...this.memberNameCache.entries()]) {
            if (now - v.fetchedAt >= MEMBER_NAME_CACHE_TTL_MS) {
                this.memberNameCache.delete(k);
            }
        }
    }

    private ensurePacketReady(): { ok: true } | { ok: false; packetLocked?: boolean; error: string } {
        const { ctx } = this.env;
        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                error: "群投票需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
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

    private async lookupMemberNick(groupId: string, uin: string): Promise<string> {
        if (!groupId || !uin) {
            return "";
        }
        const cached = this.memberNameCache.get(groupId);
        if (cached && Date.now() - cached.fetchedAt < MEMBER_NAME_CACHE_TTL_MS) {
            this.memberNameCache.delete(groupId);
            this.memberNameCache.set(groupId, cached);
            return cached.names.get(uin) ?? "";
        }
        if (cached) {
            this.memberNameCache.delete(groupId);
        }
        let inflight = this.memberNameInflight.get(groupId);
        if (!inflight) {
            const task = (async (): Promise<Map<string, string> | null> => {
                try {
                    const members = await withTimeout<GroupMemberInfo[]>(
                        this.env.ctx.nt.group.getMemberList(groupId, false),
                        MEMBER_LOOKUP_TIMEOUT_MS,
                        [],
                    );
                    if (Array.isArray(members) && members.length > 0) {
                        const map = new Map<string, string>();
                        for (const m of members) {
                            const id = normalizeNumericId(m.uin);
                            if (!id) {
                                continue;
                            }
                            const name = (m.card || m.nickname || "").trim();
                            if (name) {
                                map.set(id, name);
                            }
                        }
                        if (!this.disposed) {
                            const now = Date.now();
                            this.pruneExpiredMemberNames(now);
                            while (this.memberNameCache.size >= 20) {
                                const oldest = this.memberNameCache.keys().next().value;
                                if (!oldest) {
                                    break;
                                }
                                this.memberNameCache.delete(oldest);
                            }
                            this.memberNameCache.set(groupId, {
                                fetchedAt: now,
                                names: map,
                            });
                        }
                        return map;
                    }
                }
                catch {}
                return null;
            })();
            this.memberNameInflight.set(groupId, task);
            inflight = task.finally(() => {
                if (this.memberNameInflight.get(groupId) === task) {
                    this.memberNameInflight.delete(groupId);
                }
            });
        }
        const map = await inflight;
        return map?.get(uin) ?? "";
    }

    private async createPoll(
        req: CreateGroupPollRequest,
    ): Promise<CreateGroupPollResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        if (!groupId) {
            return { ok: false, groupId: "", error: "无效的群号" };
        }

        const title = typeof req?.title === "string" ? req.title.trim() : "";
        if (!title) {
            return { ok: false, groupId, error: "请填写投票主题" };
        }
        if (title.length > 100) {
            return { ok: false, groupId, error: "投票主题最多 100 个字" };
        }

        const description = typeof req?.description === "string" ? req.description.trim().slice(0, 300) : "";

        const rawOptions = Array.isArray(req?.options) ? req.options : [];
        const options = rawOptions
            .map(o => (typeof o === "string" ? o.trim() : ""))
            .filter(Boolean);
        if (options.length < 2) {
            return { ok: false, groupId, error: "至少需要填写 2 个有效选项" };
        }
        if (options.length > 15) {
            return { ok: false, groupId, error: "最多支持 15 个选项" };
        }
        if (options.some(o => o.length > 80)) {
            return { ok: false, groupId, error: "单个选项最多 80 个字" };
        }

        const pollType: GroupPollType
            = req?.pollType === 2 || req?.pollType === 3 ? req.pollType : 1;
        const maxChoices = pollType === 2
            ? Math.max(2, Math.min(options.length, Math.trunc(Number(req?.maxChoices) || options.length)))
            : 1;

        const nowSec = Math.floor(Date.now() / 1000);
        const rawDeadline = Math.trunc(Number(req?.deadline) || 0);
        const deadline = rawDeadline > nowSec + 30 ? rawDeadline : nowSec + 3600;

        const visibility: GroupPollResultVisibility
            = req?.visibility === 1 || req?.visibility === 2 || req?.visibility === 3 || req?.visibility === 4
                ? req.visibility
                : 2;
        const anonymous: GroupPollAnonymousMode = req?.anonymous === 2 ? 2 : 1;
        const canUpdateVote: GroupPollVoteUpdatePolicy = req?.canUpdateVote === 1 ? 1 : 2;

        const guard = this.ensurePacketReady();
        if (!guard.ok) {
            return {
                ok: false,
                groupId,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const payload = encodeCreateGroupPollReq({
                groupCode: BigInt(groupId),
                title,
                description,
                pollType,
                maxChoices,
                deadline,
                visibility,
                anonymous,
                canUpdateVote,
                options,
            });
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(GROUP_POLL_OIDB_CMD.CREATE_POLL, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return { ok: false, groupId, error: "解析发布投票响应失败" };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    error: formatOidbPollError(pkg.errorCode, pkg.errorMsg, "发起投票失败"),
                };
            }
            const parsed = decodeCreateGroupPollRsp(pkg.body);
            ctx.logger.info(
                `Group poll created: group=${groupId}, pollId=${parsed?.pollId || "?"}`,
            );
            return {
                ok: true,
                groupId,
                pollId: parsed?.pollId,
                options: parsed?.options,
            };
        }
        catch (err) {
            const error = formatPollError(err, "发起投票失败");
            ctx.logger.warn(`createPoll(${groupId}) failed: ${error}`);
            return {
                ok: false,
                groupId,
                packetLocked: ctx.packet.packetLocked(),
                error,
            };
        }
    }

    private async getPollDetail(
        req: GetGroupPollDetailRequest,
    ): Promise<GetGroupPollDetailResult> {
        const { ctx, getSelf, refreshSelf } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const pollId = normalizePollId(req?.pollId);
        if (!groupId || !pollId) {
            return { ok: false, groupId, pollId, error: "无效的群号或投票 ID" };
        }

        const guard = this.ensurePacketReady();
        if (!guard.ok) {
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        let oidbRestricted = false;
        let oidbError = "";

        try {
            const payload = encodeGetGroupPollDetailReq(BigInt(groupId), pollId);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(GROUP_POLL_OIDB_CMD.GET_DETAIL, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (pkg && pkg.errorCode === 0) {
                const decoded = decodeGetGroupPollDetailRsp(pkg.body);
                if (decoded) {
                    const self = getSelf().uin ? getSelf() : await refreshSelf();
                    const creatorNick = decoded.creatorNick
                        || (decoded.creatorUin ? await this.lookupMemberNick(groupId, decoded.creatorUin) : "");
                    const detail = buildPollDetail(
                        decoded,
                        groupId,
                        pollId,
                        self.uin,
                        creatorNick,
                    );
                    return { ok: true, groupId, pollId, detail };
                }
            }
            else if (pkg) {
                oidbRestricted = isOidbAppIdRestricted(pkg.errorCode, pkg.errorMsg);
                oidbError = formatOidbPollError(pkg.errorCode, pkg.errorMsg, "获取投票详情失败");
            }
        }
        catch (err) {
            oidbError = formatPollError(err, "获取投票详情失败");
            ctx.logger.debug(`0x9f08_0 getPollDetail(${groupId}, ${pollId}) failed, trying ArkCallback fallback: ${oidbError}`);
        }

        // 回退至 ArkCallbackProxySSO.SsoCallback（PC 端原生放行，返回实时状态/票数/比例/标签）
        try {
            const arkPayload = encodeGroupPollArkCallbackReq(groupId, pollId);
            const arkRsp = await ctx.nt.system.sendMsfRequest(
                GROUP_POLL_ARK_CALLBACK_CMD,
                arkPayload,
                OIDB_TIMEOUT_MS,
            );
            const ark = decodeGroupPollArkCallbackRsp(arkRsp);
            if (ark) {
                const self = getSelf().uin ? getSelf() : await refreshSelf();
                const creatorUin = normalizeNumericId(ark.sponsorUin);
                const creatorNick = creatorUin ? await this.lookupMemberNick(groupId, creatorUin) : "";
                const detail = buildPollDetailFromArkCallback(
                    ark,
                    groupId,
                    pollId,
                    self.uin,
                    creatorNick,
                    oidbRestricted,
                );
                return { ok: true, groupId, pollId, detail };
            }
        }
        catch (arkErr) {
            ctx.logger.debug(`ArkCallback fallback(${groupId}, ${pollId}) failed: ${String(arkErr)}`);
        }

        return {
            ok: false,
            groupId,
            pollId,
            packetLocked: ctx.packet.packetLocked(),
            error: oidbError || "获取投票详情失败",
        };
    }

    private async submitVote(
        req: SubmitGroupPollVoteRequest,
    ): Promise<GroupPollActionResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const pollId = normalizePollId(req?.pollId);
        const optionIds = Array.isArray(req?.optionIds)
            ? [...new Set(req.optionIds.map(n => Math.trunc(Number(n))).filter(n => n > 0))]
            : [];
        if (!groupId || !pollId) {
            return { ok: false, groupId, pollId, error: "无效的群号或投票 ID" };
        }
        if (optionIds.length === 0) {
            return { ok: false, groupId, pollId, error: "请先选择至少一个选项" };
        }

        const guard = this.ensurePacketReady();
        if (!guard.ok) {
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const payload = encodeSubmitGroupPollVoteReq(
                BigInt(groupId),
                pollId,
                optionIds,
            );
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(GROUP_POLL_OIDB_CMD.CAST_VOTE, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return { ok: false, groupId, pollId, error: "解析投票提交响应失败" };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    pollId,
                    error: formatOidbPollError(pkg.errorCode, pkg.errorMsg, "投票失败"),
                };
            }
            const arkReqId = decodeSubmitGroupPollVoteRsp(pkg.body);
            const refreshed = await this.getPollDetail({ groupId, pollId });
            ctx.logger.info(
                `Group poll vote submitted: group=${groupId}, pollId=${pollId}, options=[${optionIds.join(",")}]`,
            );
            return {
                ok: true,
                groupId,
                pollId,
                arkReqId,
                detail: refreshed.detail,
                message: "投票成功",
            };
        }
        catch (err) {
            const error = formatPollError(err, "提交投票失败");
            ctx.logger.warn(`submitVote(${groupId}, ${pollId}) failed: ${error}`);
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: ctx.packet.packetLocked(),
                error,
            };
        }
    }

    private async revokeVote(
        req: RevokeGroupPollVoteRequest,
    ): Promise<GroupPollActionResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const pollId = normalizePollId(req?.pollId);
        if (!groupId || !pollId) {
            return { ok: false, groupId, pollId, error: "无效的群号或投票 ID" };
        }

        const guard = this.ensurePacketReady();
        if (!guard.ok) {
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const payload = encodeRevokeGroupPollVoteReq(BigInt(groupId), pollId);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(GROUP_POLL_OIDB_CMD.REVOKE_VOTE, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return { ok: false, groupId, pollId, error: "解析撤销投票响应失败" };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    pollId,
                    error: formatOidbPollError(pkg.errorCode, pkg.errorMsg, "撤销投票失败"),
                };
            }
            const arkReqId = decodeSimplePollReqIdRsp(pkg.body);
            const refreshed = await this.getPollDetail({ groupId, pollId });
            ctx.logger.info(
                `Group poll vote revoked: group=${groupId}, pollId=${pollId}`,
            );
            return {
                ok: true,
                groupId,
                pollId,
                arkReqId,
                detail: refreshed.detail,
                message: "已撤销投票",
            };
        }
        catch (err) {
            const error = formatPollError(err, "撤销投票失败");
            ctx.logger.warn(`revokeVote(${groupId}, ${pollId}) failed: ${error}`);
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: ctx.packet.packetLocked(),
                error,
            };
        }
    }

    private async closePoll(
        req: CloseGroupPollRequest,
    ): Promise<GroupPollActionResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const pollId = normalizePollId(req?.pollId);
        if (!groupId || !pollId) {
            return { ok: false, groupId, pollId, error: "无效的群号或投票 ID" };
        }

        const guard = this.ensurePacketReady();
        if (!guard.ok) {
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        try {
            const payload = encodeCloseGroupPollReq(BigInt(groupId), pollId);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(GROUP_POLL_OIDB_CMD.CLOSE_POLL, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return { ok: false, groupId, pollId, error: "解析结束投票响应失败" };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    pollId,
                    error: formatOidbPollError(pkg.errorCode, pkg.errorMsg, "结束投票失败"),
                };
            }
            const arkReqId = decodeSimplePollReqIdRsp(pkg.body);
            const refreshed = await this.getPollDetail({ groupId, pollId });
            ctx.logger.info(
                `Group poll closed: group=${groupId}, pollId=${pollId}`,
            );
            return {
                ok: true,
                groupId,
                pollId,
                arkReqId,
                detail: refreshed.detail,
                message: "投票已结束",
            };
        }
        catch (err) {
            const error = formatPollError(err, "结束投票失败");
            ctx.logger.warn(`closePoll(${groupId}, ${pollId}) failed: ${error}`);
            return {
                ok: false,
                groupId,
                pollId,
                packetLocked: ctx.packet.packetLocked(),
                error,
            };
        }
    }

    private async getPollVoters(
        req: GetGroupPollVotersRequest,
    ): Promise<GetGroupPollVotersResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const pollId = normalizePollId(req?.pollId);
        if (!groupId || !pollId) {
            return {
                ok: false,
                groupId,
                pollId,
                voters: [],
                isEnd: true,
                nextCookieBase64: "",
                totalCount: 0,
                optionStats: [],
                error: "无效的群号或投票 ID",
            };
        }

        const guard = this.ensurePacketReady();
        if (!guard.ok) {
            return {
                ok: false,
                groupId,
                pollId,
                voters: [],
                isEnd: true,
                nextCookieBase64: "",
                totalCount: 0,
                optionStats: [],
                packetLocked: guard.packetLocked,
                error: guard.error,
            };
        }

        const pageSize = Math.max(10, Math.min(200, Math.trunc(Number(req?.pageSize) || 50)));
        let cookieBytes: Uint8Array | undefined;
        if (typeof req?.cookieBase64 === "string" && req.cookieBase64.trim()) {
            try {
                cookieBytes = Buffer.from(req.cookieBase64.trim(), "base64");
            }
            catch {
                cookieBytes = undefined;
            }
        }

        try {
            const payload = encodeGetGroupPollVotersReq(
                BigInt(groupId),
                pollId,
                pageSize,
                cookieBytes,
            );
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(GROUP_POLL_OIDB_CMD.LIST_VOTERS, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return {
                    ok: false,
                    groupId,
                    pollId,
                    voters: [],
                    isEnd: true,
                    nextCookieBase64: "",
                    totalCount: 0,
                    optionStats: [],
                    error: "解析参与者列表响应失败",
                };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    pollId,
                    voters: [],
                    isEnd: true,
                    nextCookieBase64: "",
                    totalCount: 0,
                    optionStats: [],
                    error: formatOidbPollError(pkg.errorCode, pkg.errorMsg, "获取参与者失败"),
                };
            }
            const parsed = decodeGetGroupPollVotersRsp(pkg.body);
            if (!parsed) {
                return {
                    ok: false,
                    groupId,
                    pollId,
                    voters: [],
                    isEnd: true,
                    nextCookieBase64: "",
                    totalCount: 0,
                    optionStats: [],
                    error: "参与者列表数据格式异常",
                };
            }

            return {
                ok: true,
                groupId,
                pollId,
                voters: parsed.voters,
                isEnd: parsed.isEnd,
                nextCookieBase64: parsed.cookie.length > 0
                    ? Buffer.from(parsed.cookie).toString("base64")
                    : "",
                totalCount: parsed.totalCount,
                optionStats: parsed.optionStats,
            };
        }
        catch (err) {
            const error = formatPollError(err, "获取参与者失败");
            ctx.logger.debug(`getPollVoters(${groupId}, ${pollId}) failed: ${error}`);
            return {
                ok: false,
                groupId,
                pollId,
                voters: [],
                isEnd: true,
                nextCookieBase64: "",
                totalCount: 0,
                optionStats: [],
                packetLocked: ctx.packet.packetLocked(),
                error,
            };
        }
    }
}
