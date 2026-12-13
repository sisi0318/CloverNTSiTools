import type { SendProfileLikeRequest, SendProfileLikeResult } from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { BRIDGE_RPC, normalizeNumericId, normalizeUid } from "../../shared";
import {
    decodeOidbPkg,
    encodeFriendLikeReq,
    oidbCommandName,
} from "../proto/oidb";

const LIKE_TIMEOUT_MS = 8_000;

function formatLikeError(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("timeout") || lower.includes("timed out")) {
        return "点赞请求超时，请稍后重试";
    }
    return raw || "点赞失败";
}

function shouldRetryWithTenLikes(errorCode: number, errorMsg: string, count: number): boolean {
    if (count <= 10 || errorCode === 0) {
        return false;
    }
    if (/已赞|上限|明天|已达|今日已|今天已/.test(errorMsg)) {
        return false;
    }
    return /会员|svip|10次|vip|次数|超出/i.test(errorMsg) || errorCode === 51;
}

export class ProfileLikeFeature implements MainFeature {
    readonly id = "profile-like";

    private env!: MainFeatureEnv;

    init(env: MainFeatureEnv): void {
        this.env = env;

        env.ctx.bridge.handle(
            BRIDGE_RPC.SEND_PROFILE_LIKE,
            async (req: SendProfileLikeRequest): Promise<SendProfileLikeResult> =>
                this.sendProfileLike(req),
            { exposure: "renderer" },
        );
    }

    private async resolveTargetUin(
        rawUin?: string,
        rawUid?: string,
        rawGroupId?: string,
    ): Promise<string> {
        const { ctx } = this.env;
        let uin = normalizeNumericId(rawUin);
        const uid = normalizeUid(rawUid);
        const groupId = normalizeNumericId(rawGroupId);

        if (!uin && uid) {
            try {
                uin = normalizeNumericId(ctx.nt.user.getCachedUin(uid));
            }
            catch {}
        }
        if (!uin && uid) {
            try {
                uin = normalizeNumericId(await ctx.nt.user.resolveUin(uid));
            }
            catch {}
        }
        if (!uin && uid && groupId) {
            try {
                const members = await ctx.nt.group.getMemberList(groupId, false);
                const hit = members.find(m => m.uid === uid);
                if (hit) {
                    uin = normalizeNumericId(hit.uin);
                }
            }
            catch {}
        }
        return uin;
    }

    private async tryOidbLike(
        targetUin: string,
        count: number,
    ): Promise<{ ok: boolean; errorCode: number; errorMsg: string }> {
        const pkg = encodeFriendLikeReq(BigInt(targetUin), count);
        const rspBytes = await this.env.ctx.nt.system.sendMsfRequest(
            oidbCommandName(0x7e5, 104),
            pkg,
            LIKE_TIMEOUT_MS,
        );
        const decoded = decodeOidbPkg(rspBytes);
        if (!decoded) {
            throw new Error("解析点赞响应失败");
        }
        return {
            ok: decoded.errorCode === 0,
            errorCode: decoded.errorCode,
            errorMsg: decoded.errorMsg,
        };
    }

    private async sendProfileLike(
        req: SendProfileLikeRequest,
    ): Promise<SendProfileLikeResult> {
        const { ctx, config, getSelf, refreshSelf } = this.env;
        const targetUin = await this.resolveTargetUin(
            req?.targetUin,
            req?.targetUid,
            req?.groupId,
        );
        const cfgCount = config.get().profileLike.defaultCount;
        const requested = typeof req?.count === "number" && Number.isFinite(req.count)
            ? Math.max(1, Math.min(20, Math.trunc(req.count)))
            : cfgCount;

        if (!targetUin) {
            return {
                ok: false,
                targetUin: "",
                count: requested,
                error: "无法解析目标成员的 QQ 号",
            };
        }

        const self = getSelf().uin ? getSelf() : await refreshSelf();
        if (self.uin && targetUin === self.uin) {
            return {
                ok: false,
                targetUin,
                count: requested,
                error: "不能给自己点赞",
            };
        }

        const displayTarget = req?.displayName?.trim() || targetUin;

        // 1. 若 Packet 已解锁，优先走 Lagrange 同款 OidbSvcTrpcTcp.0x7e5_104（好友与群陌生人均支持，返回精准服务端提示）
        if (!ctx.packet.packetLocked() && ctx.packet.ready()) {
            try {
                let res = await this.tryOidbLike(targetUin, requested);
                let finalCount = requested;

                if (!res.ok && shouldRetryWithTenLikes(res.errorCode, res.errorMsg, requested)) {
                    const retry = await this.tryOidbLike(targetUin, 10);
                    if (retry.ok) {
                        res = retry;
                        finalCount = 10;
                    }
                }

                if (res.ok) {
                    ctx.logger.info(
                        `Sent profile like via OIDB 0x7e5_104: uin=${targetUin}, count=${finalCount}`,
                    );
                    return {
                        ok: true,
                        targetUin,
                        count: finalCount,
                        method: "oidb",
                        message: `已给 ${displayTarget} 点赞 ${finalCount} 次`,
                    };
                }

                return {
                    ok: false,
                    targetUin,
                    count: requested,
                    method: "oidb",
                    error: res.errorMsg || `点赞失败 (${res.errorCode})`,
                };
            }
            catch (err) {
                ctx.logger.debug(
                    `OIDB 0x7e5_104 like transport error, falling back to nt.friend.sendLike: ${String(err)}`,
                );
            }
        }

        // 2. 回退到 QQNT 内置 nt.friend.sendLike（免 Packet 锁）
        try {
            await ctx.nt.friend.sendLike(targetUin, requested);
            ctx.logger.info(
                `Sent profile like via nt.friend.sendLike: uin=${targetUin}, count=${requested}`,
            );
            return {
                ok: true,
                targetUin,
                count: requested,
                method: "nt",
                message: `已给 ${displayTarget} 点赞 ${requested} 次`,
            };
        }
        catch (err) {
            const msg = formatLikeError(err);
            ctx.logger.warn(`sendProfileLike(${targetUin}, ${requested}) failed: ${msg}`);
            return {
                ok: false,
                targetUin,
                count: requested,
                method: "nt",
                packetLocked: ctx.packet.packetLocked(),
                error: msg,
            };
        }
    }
}
