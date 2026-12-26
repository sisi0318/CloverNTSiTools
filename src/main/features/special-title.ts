import type { GroupInfo, GroupMemberInfo } from "@clovernt/sdk";
import type {
    SetSpecialTitleRequest,
    SetSpecialTitleResult,
    SpecialTitleMemberContext,
    SpecialTitleMemberRequest,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import {
    BRIDGE_RPC,
    BRIDGE_STREAM,
    normalizeNumericId,
    normalizeUid,
    SPECIAL_TITLE_MAX_UTF8_BYTES,
    utf8ByteLength,
} from "../../shared";

function formatSpecialTitleError(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes("lock") || lower.includes("guard")) {
        return "底层 Packet 接口处于锁定状态，请先在 CloverNT 开发者选项中解锁 Packet 接口";
    }
    if (lower.includes("not ready") || lower.includes("unavailable")) {
        return "发包通道尚未就绪，请等待 QQ 登录完成后重试";
    }
    if (lower.includes("result=1000") || lower.includes("permission") || lower.includes("owner")) {
        return "权限不足：仅群主可以修改群专属头衔";
    }
    return raw || "设置群头衔失败";
}

export class SpecialTitleFeature implements MainFeature {
    readonly id = "special-title";

    private env!: MainFeatureEnv;
    private readonly ownedGroupIds = new Set<string>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        ctx.bridge.createStream(BRIDGE_STREAM.OWNED_GROUPS_CHANGED, {
            exposure: "renderer",
            capacity: 16,
            maxBatchSize: 4,
            overflow: "coalesceLatest",
        });

        ctx.bridge.handle(
            BRIDGE_RPC.GET_OWNED_GROUPS,
            async (): Promise<string[]> => {
                if (this.ownedGroupIds.size === 0) {
                    await this.refreshOwnedGroups();
                }
                return [...this.ownedGroupIds];
            },
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.GET_MEMBER_SPECIAL_TITLE,
            async (
                req: SpecialTitleMemberRequest,
            ): Promise<SpecialTitleMemberContext> =>
                this.getMemberSpecialTitle(req),
            { exposure: "renderer" },
        );

        ctx.bridge.handle(
            BRIDGE_RPC.SET_MEMBER_SPECIAL_TITLE,
            async (
                req: SetSpecialTitleRequest,
            ): Promise<SetSpecialTitleResult> =>
                this.setMemberSpecialTitle(req),
            { exposure: "renderer" },
        );

        ctx.onReady(() => {
            void this.refreshOwnedGroups();
        });
    }

    getOwnedGroupCount(): number {
        return this.ownedGroupIds.size;
    }

    dispose(): void {
        this.ownedGroupIds.clear();
        try {
            this.env.ctx.bridge.closeStream(BRIDGE_STREAM.OWNED_GROUPS_CHANGED);
        }
        catch {}
    }

    private pushOwnedGroups(): void {
        try {
            this.env.ctx.bridge.pushStream(
                BRIDGE_STREAM.OWNED_GROUPS_CHANGED,
                [...this.ownedGroupIds],
            );
        }
        catch (err) {
            this.env.ctx.logger.debug(
                `Failed to push owned-groups stream: ${String(err)}`,
            );
        }
    }

    private updateOwnedGroupCache(groupId: string, isOwner: boolean): void {
        const had = this.ownedGroupIds.has(groupId);
        if (isOwner && !had) {
            this.ownedGroupIds.add(groupId);
            this.pushOwnedGroups();
        }
        else if (!isOwner && had) {
            this.ownedGroupIds.delete(groupId);
            this.pushOwnedGroups();
        }
    }

    async refreshOwnedGroups(): Promise<void> {
        try {
            const groups = await this.env.ctx.nt.group.getList(false);
            const next = new Set<string>();
            for (const g of groups) {
                if (g.isOwner) {
                    const code = normalizeNumericId(g.groupCode || g.groupId);
                    if (code) {
                        next.add(code);
                    }
                }
            }
            const changed
                = next.size !== this.ownedGroupIds.size
                    || [...next].some(id => !this.ownedGroupIds.has(id));
            if (changed) {
                this.ownedGroupIds.clear();
                for (const id of next) {
                    this.ownedGroupIds.add(id);
                }
                this.pushOwnedGroups();
            }
        }
        catch (err) {
            this.env.ctx.logger.debug(
                `Failed to refresh owned groups: ${String(err)}`,
            );
        }
    }

    private async resolveTargetUin(
        groupId: string,
        rawUin?: string,
        rawUid?: string,
    ): Promise<{ uin: string; uid: string; member?: GroupMemberInfo }> {
        let uin = normalizeNumericId(rawUin);
        let uid = normalizeUid(rawUid);

        if (!uin && uid) {
            try {
                const cached = this.env.ctx.nt.user.getCachedUin(uid);
                uin = normalizeNumericId(cached);
            }
            catch {}
        }

        if (!uin && uid) {
            try {
                const resolved = await this.env.ctx.nt.user.resolveUin(uid);
                uin = normalizeNumericId(resolved);
            }
            catch {}
        }

        if (!uin && uid) {
            try {
                const members = await this.env.ctx.nt.group.getMemberList(
                    groupId,
                    false,
                );
                const hit = members.find(m => m.uid === uid);
                if (hit) {
                    uin = normalizeNumericId(hit.uin);
                    return { uin, uid, member: hit };
                }
            }
            catch {}
        }

        if (uin && !uid) {
            try {
                const cached = this.env.ctx.nt.user.getCachedUid(uin);
                uid = normalizeUid(cached);
            }
            catch {}
        }

        return { uin, uid };
    }

    private async getMemberSpecialTitle(
        req: SpecialTitleMemberRequest,
    ): Promise<SpecialTitleMemberContext> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const packetLocked = ctx.packet.packetLocked();
        const packetReady = ctx.packet.ready();

        if (!groupId) {
            return {
                ok: false,
                error: "无效的群号",
                groupId: "",
                groupName: "",
                targetUin: "",
                targetUid: "",
                memberName: "",
                role: "",
                currentTitle: "",
                isOwner: false,
                packetLocked,
                packetReady,
            };
        }

        const resolved = await this.resolveTargetUin(
            groupId,
            req?.targetUin,
            req?.targetUid,
        );
        const targetUin = resolved.uin;
        let targetUid = resolved.uid;

        if (!targetUin) {
            return {
                ok: false,
                error: "无法解析该群成员的 QQ 号",
                groupId,
                groupName: "",
                targetUin: "",
                targetUid,
                memberName: "",
                role: "",
                currentTitle: "",
                isOwner: this.ownedGroupIds.has(groupId),
                packetLocked,
                packetReady,
            };
        }

        let groupInfo: GroupInfo | null = null;
        try {
            groupInfo = await ctx.nt.group.getInfo(groupId, false);
            if (groupInfo) {
                this.updateOwnedGroupCache(groupId, groupInfo.isOwner);
            }
        }
        catch (err) {
            ctx.logger.debug(
                `getInfo(${groupId}) failed: ${String(err)}`,
            );
        }

        let memberInfo: GroupMemberInfo | null = resolved.member ?? null;
        if (!memberInfo) {
            try {
                memberInfo = await ctx.nt.group.getMemberInfo(
                    groupId,
                    targetUin,
                    false,
                );
            }
            catch {
                try {
                    memberInfo = await ctx.nt.group.getMemberInfo(
                        groupId,
                        targetUin,
                        true,
                    );
                }
                catch {}
            }
        }

        if (memberInfo?.uid && !targetUid) {
            targetUid = memberInfo.uid;
        }

        const memberName
            = memberInfo?.card?.trim()
                || memberInfo?.nickname?.trim()
                || targetUin;

        return {
            ok: true,
            groupId,
            groupName: groupInfo?.groupName || groupId,
            targetUin,
            targetUid,
            memberName,
            role: memberInfo?.role || "member",
            currentTitle: memberInfo?.specialTitle || "",
            isOwner: groupInfo ? groupInfo.isOwner : this.ownedGroupIds.has(groupId),
            packetLocked,
            packetReady,
        };
    }

    private async setMemberSpecialTitle(
        req: SetSpecialTitleRequest,
    ): Promise<SetSpecialTitleResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const rawTitle = typeof req?.title === "string" ? req.title : "";
        const sanitizedTitle = rawTitle.replace(/[\r\n]/g, "").trim();

        if (!groupId) {
            return {
                ok: false,
                error: "无效的群号",
                groupId: "",
                targetUin: "",
                title: sanitizedTitle,
            };
        }

        const resolved = await this.resolveTargetUin(
            groupId,
            req?.targetUin,
            req?.targetUid,
        );
        const targetUin = resolved.uin;
        if (!targetUin) {
            return {
                ok: false,
                error: "无法解析目标成员 QQ 号",
                groupId,
                targetUin: "",
                title: sanitizedTitle,
            };
        }

        const byteLen = utf8ByteLength(sanitizedTitle);
        if (byteLen > SPECIAL_TITLE_MAX_UTF8_BYTES) {
            return {
                ok: false,
                error: `头衔长度超出限制（当前 ${byteLen} 字节，上限 ${SPECIAL_TITLE_MAX_UTF8_BYTES} 字节，最多 6 个汉字）`,
                groupId,
                targetUin,
                title: sanitizedTitle,
            };
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                packetLocked: true,
                error: "桌面模式下修改群专属头衔需先在「QQ 设置 → CloverNT → 开发者选项」中解锁 Packet 接口",
                groupId,
                targetUin,
                title: sanitizedTitle,
            };
        }

        if (!ctx.packet.ready()) {
            return {
                ok: false,
                error: "底层发包通道尚未就绪，请等待登录完成后重试",
                groupId,
                targetUin,
                title: sanitizedTitle,
            };
        }

        try {
            const info = await ctx.nt.group.getInfo(groupId, false);
            if (info) {
                this.updateOwnedGroupCache(groupId, info.isOwner);
                if (!info.isOwner) {
                    return {
                        ok: false,
                        error: "当前账号不是该群群主，QQ 协议仅允许群主修改群专属头衔",
                        groupId,
                        targetUin,
                        title: sanitizedTitle,
                    };
                }
            }
        }
        catch {}

        const durationSeconds
            = typeof req?.durationSeconds === "number"
                && Number.isFinite(req.durationSeconds)
                ? Math.trunc(req.durationSeconds)
                : -1;

        try {
            await ctx.nt.group.setSpecialTitle(
                groupId,
                targetUin,
                sanitizedTitle,
                durationSeconds,
            );
            ctx.logger.info(
                `Updated special title: group=${groupId}, uin=${targetUin}, title=${JSON.stringify(sanitizedTitle)}`,
            );
            // 主动刷新本地群成员资料缓存，使桌面客户端尽快同步新头衔
            void ctx.nt.group
                .getMemberInfo(groupId, targetUin, true)
                .catch(() => {});

            return {
                ok: true,
                groupId,
                targetUin,
                title: sanitizedTitle,
            };
        }
        catch (err) {
            const message = formatSpecialTitleError(err);
            ctx.logger.warn(
                `Failed to set special title (group=${groupId}, uin=${targetUin}): ${message}`,
            );
            return {
                ok: false,
                error: message,
                packetLocked: ctx.packet.packetLocked(),
                groupId,
                targetUin,
                title: sanitizedTitle,
            };
        }
    }
}
