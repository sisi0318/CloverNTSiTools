import type { ForwardNode } from "@clovernt/sdk";
import type {
    SendForwardNodesRequest,
    SendForwardNodesResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { seg } from "@clovernt/sdk";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";

export class ForwardBuilderFeature implements MainFeature {
    readonly id = "forward-builder";

    private env!: MainFeatureEnv;

    init(env: MainFeatureEnv): void {
        this.env = env;

        env.ctx.bridge.handle(
            BRIDGE_RPC.SEND_FORWARD_NODES,
            async (req: SendForwardNodesRequest): Promise<SendForwardNodesResult> =>
                this.sendForwardNodes(req),
            { exposure: "renderer" },
        );
    }

    private async sendForwardNodes(
        req: SendForwardNodesRequest,
    ): Promise<SendForwardNodesResult> {
        const { ctx, getSelf, refreshSelf } = this.env;
        const chatType = Math.trunc(Number(req?.chatType));
        const peerUid = typeof req?.peerUid === "string" ? req.peerUid.trim() : "";

        if (!peerUid || !Number.isFinite(chatType) || chatType <= 0) {
            return { ok: false, error: "未检测到有效的目标聊天会话" };
        }

        const rawNodes = Array.isArray(req?.nodes) ? req.nodes : [];
        const validNodes = rawNodes.filter(
            n => typeof n?.content === "string" && n.content.trim().length > 0,
        );
        if (validNodes.length === 0) {
            return { ok: false, error: "请至少填写一条消息内容" };
        }

        const self = getSelf().uin ? getSelf() : await refreshSelf();
        const fallbackUin = Number(self.uin || "10000") || 10000;
        const fallbackName = self.nickname || "QQ用户";
        const baseTs = Math.floor(Date.now() / 1000) - validNodes.length;

        const builtNodes: ForwardNode[] = validNodes.map((node, index) => {
            const uinStr = normalizeNumericId(node.senderUin);
            const uinNum = uinStr ? Number(uinStr) : fallbackUin;
            const senderName = (node.senderName || "").trim() || uinStr || fallbackName;
            return {
                senderUin: Number.isSafeInteger(uinNum) && uinNum > 0 ? uinNum : fallbackUin,
                senderUid: undefined,
                senderName,
                timestamp: baseTs + index,
                messageId: undefined,
                msgId: undefined,
                segments: [seg.text(node.content)],
            };
        });

        const prompt = typeof req?.prompt === "string" ? req.prompt.trim() : "";
        const summary = typeof req?.summary === "string" ? req.summary.trim() : "";
        const source = typeof req?.source === "string" ? req.source.trim() : "";

        try {
            const res = await ctx.nt.msg.sendForwardNodes(
                {
                    chatType,
                    peerUid,
                    guildId: req?.guildId || "",
                },
                builtNodes,
                prompt || undefined,
                summary || undefined,
                source || undefined,
            );
            ctx.logger.info(
                `Sent custom forward message: chatType=${chatType}, peer=${peerUid}, nodes=${builtNodes.length}`,
            );
            return {
                ok: true,
                msgId: res?.msgId || undefined,
            };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            ctx.logger.warn(`sendForwardNodes(${peerUid}) failed: ${message}`);
            return {
                ok: false,
                error: message || "发送合并转发消息失败",
            };
        }
    }
}
