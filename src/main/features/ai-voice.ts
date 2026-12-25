import type {
    AiVoiceCategory,
    AiVoiceChatType,
    GetAiCharactersRequest,
    GetAiCharactersResult,
    SendGroupAiVoiceRequest,
    SendGroupAiVoiceResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeFetchAiCharactersRsp,
    decodeGroupAiRecordRsp,
    decodeOidbPkg,
    encodeFetchAiCharactersReq,
    encodeGroupAiRecordReq,
    oidbCommandName,
} from "../proto/oidb";

const CHARACTER_CACHE_TTL_MS = 5 * 60 * 1000;
const OIDB_TIMEOUT_MS = 10_000;
const AI_GENERATE_MAX_POLLS = 24;
const AI_GENERATE_POLL_DELAY_MS = 350;

interface CachedCharacterEntry {
    fetchedAt: number;
    categories: AiVoiceCategory[];
}

function normalizeChatType(raw: unknown): AiVoiceChatType {
    return Number(raw) === 2 ? 2 : 1;
}

function formatPacketError(err: unknown, fallback: string): string {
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

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => {
        setTimeout(resolve, ms);
    });
}

export class AiVoiceFeature implements MainFeature {
    readonly id = "ai-voice";

    private env!: MainFeatureEnv;
    private readonly characterCache = new Map<string, CachedCharacterEntry>();
    private readyEventId: number | null = null;
    private disposed = false;

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;

        this.readyEventId = env.ctx.events.on("clovernt:ready", () => {
            this.characterCache.clear();
        });

        env.ctx.bridge.handle(
            BRIDGE_RPC.GET_AI_CHARACTERS,
            async (req: GetAiCharactersRequest): Promise<GetAiCharactersResult> =>
                this.getAiCharacters(req),
            { exposure: "renderer" },
        );

        env.ctx.bridge.handle(
            BRIDGE_RPC.SEND_GROUP_AI_VOICE,
            async (req: SendGroupAiVoiceRequest): Promise<SendGroupAiVoiceResult> =>
                this.sendGroupAiVoice(req),
            { exposure: "renderer" },
        );
    }

    dispose(): void {
        this.disposed = true;
        if (this.readyEventId !== null) {
            this.env.ctx.events.off(this.readyEventId);
            this.readyEventId = null;
        }
        this.characterCache.clear();
    }

    private async getAiCharacters(
        req: GetAiCharactersRequest,
    ): Promise<GetAiCharactersResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const chatType = normalizeChatType(req?.chatType);

        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                chatType,
                categories: [],
                error: "无效的群号",
            };
        }

        const cacheKey = `${groupId}:${chatType}`;
        const cached = this.characterCache.get(cacheKey);
        if (
            !req?.forceRefresh
            && cached
            && Date.now() - cached.fetchedAt < CHARACTER_CACHE_TTL_MS
        ) {
            return {
                ok: true,
                groupId,
                chatType,
                categories: cached.categories,
            };
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                groupId,
                chatType,
                categories: [],
                packetLocked: true,
                error: "群 AI 语音需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }
        if (!ctx.packet.ready()) {
            return {
                ok: false,
                groupId,
                chatType,
                categories: [],
                error: "底层发包通道尚未就绪",
            };
        }

        try {
            const payload = encodeFetchAiCharactersReq(BigInt(groupId), chatType);
            const rspBytes = await ctx.nt.system.sendMsfRequest(
                oidbCommandName(0x929d, 0),
                payload,
                OIDB_TIMEOUT_MS,
            );
            const pkg = decodeOidbPkg(rspBytes);
            if (!pkg) {
                return {
                    ok: false,
                    groupId,
                    chatType,
                    categories: [],
                    error: "解析 AI 声色列表响应失败",
                };
            }
            if (pkg.errorCode !== 0) {
                return {
                    ok: false,
                    groupId,
                    chatType,
                    categories: [],
                    error: pkg.errorMsg || `拉取 AI 声色失败 (${pkg.errorCode})`,
                };
            }

            const categories = decodeFetchAiCharactersRsp(pkg.body);
            if (!this.disposed) {
                if (this.characterCache.size >= 64 && !this.characterCache.has(cacheKey)) {
                    const oldest = this.characterCache.keys().next().value;
                    if (oldest !== undefined) {
                        this.characterCache.delete(oldest);
                    }
                }
                this.characterCache.set(cacheKey, {
                    fetchedAt: Date.now(),
                    categories,
                });
            }
            return {
                ok: true,
                groupId,
                chatType,
                categories,
            };
        }
        catch (err) {
            const message = formatPacketError(err, "拉取 AI 声色列表失败");
            ctx.logger.warn(`getAiCharacters(${groupId}, ${chatType}) failed: ${message}`);
            return {
                ok: false,
                groupId,
                chatType,
                categories: [],
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }
    }

    private async sendGroupAiVoice(
        req: SendGroupAiVoiceRequest,
    ): Promise<SendGroupAiVoiceResult> {
        const { ctx } = this.env;
        const groupId = normalizeNumericId(req?.groupId);
        const characterId = typeof req?.characterId === "string" ? req.characterId.trim() : "";
        const text = typeof req?.text === "string" ? req.text.replace(/\r\n/g, "\n").trim() : "";
        const chatType = normalizeChatType(req?.chatType);

        if (!groupId) {
            return {
                ok: false,
                groupId: "",
                characterId,
                error: "仅支持在群聊中发送 AI 语音",
            };
        }
        if (!characterId) {
            return {
                ok: false,
                groupId,
                characterId: "",
                error: "请先选择一个 AI 音色角色",
            };
        }
        if (!text) {
            return {
                ok: false,
                groupId,
                characterId,
                error: "请输入要合成的文本内容",
            };
        }

        if (ctx.packet.packetLocked()) {
            return {
                ok: false,
                groupId,
                characterId,
                packetLocked: true,
                error: "群 AI 语音需先在「QQ 设置 → CloverNT → 开发者选项」解锁 Packet 接口",
            };
        }
        if (!ctx.packet.ready()) {
            return {
                ok: false,
                groupId,
                characterId,
                error: "底层发包通道尚未就绪",
            };
        }

        const groupUin = BigInt(groupId);
        const msgRandom = (Math.floor(Math.random() * 0x7fffffff) + 1) >>> 0;
        const reqPkg = encodeGroupAiRecordReq(
            groupUin,
            characterId,
            text,
            chatType,
            msgRandom,
        );
        const genCmd = oidbCommandName(0x929b, 0);

        let completed = false;
        try {
            for (let attempt = 0; attempt < AI_GENERATE_MAX_POLLS; attempt += 1) {
                if (this.disposed) {
                    return {
                        ok: false,
                        groupId,
                        characterId,
                        error: "插件已卸载，已取消语音合成",
                    };
                }
                const rspBytes = await ctx.nt.system.sendMsfRequest(
                    genCmd,
                    reqPkg,
                    OIDB_TIMEOUT_MS,
                );
                if (this.disposed) {
                    return {
                        ok: false,
                        groupId,
                        characterId,
                        error: "插件已卸载，已取消语音合成",
                    };
                }
                const pkg = decodeOidbPkg(rspBytes);
                if (!pkg) {
                    return {
                        ok: false,
                        groupId,
                        characterId,
                        error: "解析 AI 语音生成响应失败",
                    };
                }
                if (pkg.errorCode !== 0) {
                    return {
                        ok: false,
                        groupId,
                        characterId,
                        error: pkg.errorMsg || `AI 语音生成失败 (${pkg.errorCode})`,
                    };
                }

                const parsed = decodeGroupAiRecordRsp(pkg.body);
                if (
                    parsed.status === 1
                    || (parsed.msgInfoBytes && parsed.msgInfoBytes.length > 0)
                ) {
                    completed = true;
                    break;
                }

                if (attempt + 1 < AI_GENERATE_MAX_POLLS) {
                    await sleep(AI_GENERATE_POLL_DELAY_MS);
                }
            }
        }
        catch (err) {
            const message = formatPacketError(err, "AI 语音合成请求失败");
            ctx.logger.warn(`GroupAiRecord(${groupId}, ${characterId}) failed: ${message}`);
            return {
                ok: false,
                groupId,
                characterId,
                packetLocked: ctx.packet.packetLocked(),
                error: message,
            };
        }

        if (!completed) {
            return {
                ok: false,
                groupId,
                characterId,
                error: "AI 语音合成超时，请缩短文本或稍后重试",
            };
        }

        // 0x929b_0 合成完成后服务端会自动下发该群 AI 语音，无需再额外发送 MessageSvc.PbSendMsg
        ctx.logger.info(
            `Generated & dispatched group AI voice: group=${groupId}, character=${characterId}, chatType=${chatType}`,
        );
        return {
            ok: true,
            groupId,
            characterId,
        };
    }
}
