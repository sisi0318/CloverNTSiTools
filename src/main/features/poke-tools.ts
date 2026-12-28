import type {
    GetPokeSettingsResult,
    PokeCustomSettings,
    SendPokeRequest,
    SendPokeResult,
    SetPokeSettingsRequest,
    SetPokeSettingsResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import * as https from "node:https";
import { BRIDGE_RPC, normalizeNumericId } from "../../shared";
import {
    decodeOidbPkg,
    encodeOidbPkg,
    parseProtoFields,
    writeBytesField,
    writeStringField,
    writeVarintField,
} from "../proto/oidb";

const POKE_STORAGE_KEY = "pokeCustomSettings:v1";
const VIP_UNI_SET_URL = "https://zb.vip.qq.com/srf/QC_UniBusinessLogicServer_UniBusinessLogicObj/uniSet";
const KEY_PAIYIPAI_TEXT = 42432;
const KEY_PAIYIPAI_SWITCH = 42433;
const KEY_PAIYIPAI_ACTION = 42434;
const KEY_PAIYIPAI_EFFECT = 27390;

function decodeBigEndianUint(bytes: Uint8Array): number | undefined {
    if (!bytes || bytes.length === 0 || bytes.length > 8) {
        return undefined;
    }
    let acc = 0n;
    for (let i = 0; i < bytes.length; i += 1) {
        acc = (acc << 8n) | BigInt(bytes[i]!);
    }
    return acc <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(acc) : undefined;
}

function buildKeysMsg(keys: readonly number[]): Uint8Array {
    const keysMsg: number[] = [];
    for (const k of keys) {
        writeVarintField(keysMsg, 1, k);
    }
    return Uint8Array.from(keysMsg);
}

/**
 * OIDB 0xfe1_8 body (GetProfileInfoByUidReq): field 1 = repeated string uids, field 3 = ProfileInfoKeys
 * 注意：PC QQNT 侧 0xfe1_8 白名单允许读取 key 42432（拍一拍自定义文案），
 * 若携带 42433/42434/27390 会触发 kCheckTlvPrivFail:DenyFields。
 */
function encodeGetPokeTextByUidBody(uid: string): Uint8Array {
    const reqBody: number[] = [];
    writeStringField(reqBody, 1, uid);
    writeBytesField(reqBody, 3, buildKeysMsg([KEY_PAIYIPAI_TEXT]));
    return Uint8Array.from(reqBody);
}

/**
 * OIDB 0xfe1_2 (GetProfileInfoByUinReq): 按 UIN 查询拍一拍完整字段（不带 isUid）
 */
function encodeGetPokeProfileByUinPkg(uin: bigint, keys: readonly number[]): Uint8Array {
    const reqBody: number[] = [];
    writeVarintField(reqBody, 1, uin);
    writeBytesField(reqBody, 3, buildKeysMsg(keys));
    return encodeOidbPkg(0xfe1, 2, Uint8Array.from(reqBody), { isUid: false });
}

function decodeGetPokeProfileRsp(body: Uint8Array): Partial<PokeCustomSettings> | null {
    const root = parseProtoFields(body);
    if (!root)
        return null;
    for (const pf of root) {
        if (pf.field !== 1 || !pf.bytes)
            continue;
        const pFields = parseProtoFields(pf.bytes) ?? [];
        let bizBytes: Uint8Array | null = null;
        for (const x of pFields) {
            if (x.field === 2 && x.bytes) {
                bizBytes = x.bytes;
                break;
            }
        }
        if (!bizBytes) {
            // 服务端已正常返回该账号条目，但未配置任何自定义拍一拍字段（默认开启、文案为空）
            return {
                enabled: true,
                customText: "",
                actionId: 0,
                effectId: 0,
                source: "oidb",
            };
        }

        let customText = "";
        let switchVal: number | undefined;
        let actionId = 0;
        let effectId = 0;

        for (const bf of parseProtoFields(bizBytes) ?? []) {
            if (bf.field === 1 && bf.bytes) {
                let k = 0;
                let v: number | undefined;
                for (const mf of parseProtoFields(bf.bytes) ?? []) {
                    if (mf.field === 1 && mf.varint !== undefined)
                        k = Number(mf.varint);
                    else if (mf.field === 2 && mf.varint !== undefined)
                        v = Number(mf.varint);
                }
                if (v !== undefined) {
                    if (k === KEY_PAIYIPAI_SWITCH)
                        switchVal = v;
                    else if (k === KEY_PAIYIPAI_ACTION)
                        actionId = v;
                    else if (k === KEY_PAIYIPAI_EFFECT)
                        effectId = v;
                }
            }
            else if (bf.field === 2 && bf.bytes) {
                let k = 0;
                let val: Uint8Array | null = null;
                for (const mf of parseProtoFields(bf.bytes) ?? []) {
                    if (mf.field === 1 && mf.varint !== undefined)
                        k = Number(mf.varint);
                    else if (mf.field === 2 && mf.bytes)
                        val = mf.bytes;
                }
                if (!val)
                    continue;
                if (k === KEY_PAIYIPAI_TEXT) {
                    customText = Buffer.from(val).toString("utf8").replace(/\0+$/g, "").trim();
                }
                else if (k === KEY_PAIYIPAI_SWITCH && switchVal === undefined) {
                    switchVal = decodeBigEndianUint(val);
                }
                else if (k === KEY_PAIYIPAI_ACTION && actionId === 0) {
                    actionId = decodeBigEndianUint(val) ?? 0;
                }
                else if (k === KEY_PAIYIPAI_EFFECT && effectId === 0) {
                    effectId = decodeBigEndianUint(val) ?? 0;
                }
            }
        }

        return {
            enabled: switchVal !== 1,
            customText,
            actionId,
            effectId,
            source: "oidb",
        };
    }
    return null;
}

function postVipUniSet(
    bodyObj: Record<string, unknown>,
    cookie: string,
    activeRequests?: Set<ReturnType<typeof https.request>>,
): Promise<{ status: number; text: string; json: Record<string, unknown> | null }> {
    return new Promise((resolve, reject) => {
        const parsed = new URL(VIP_UNI_SET_URL);
        const bodyBuf = Buffer.from(JSON.stringify(bodyObj), "utf8");
        let settled = false;
        let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
        let req: ReturnType<typeof https.request> | null = null;
        const cleanup = (): void => {
            if (deadlineTimer) {
                clearTimeout(deadlineTimer);
                deadlineTimer = null;
            }
            if (req && activeRequests) {
                activeRequests.delete(req);
            }
        };
        const done = (val: { status: number; text: string; json: Record<string, unknown> | null }): void => {
            if (!settled) {
                settled = true;
                cleanup();
                resolve(val);
            }
        };
        const fail = (err: unknown): void => {
            if (!settled) {
                settled = true;
                cleanup();
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        };
        req = https.request(
            {
                protocol: parsed.protocol,
                hostname: parsed.hostname,
                port: parsed.port || 443,
                path: `${parsed.pathname}${parsed.search}`,
                method: "POST",
                timeout: 12_000,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Content-Length": String(bodyBuf.byteLength),
                    "Cookie": cookie,
                    "Referer": "https://zb.vip.qq.com/",
                    "Origin": "https://zb.vip.qq.com",
                    "User-Agent": "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 V1_AND_SQ_9.3.95_17260_YYB_D QQ/9.3.95",
                },
            },
            res => {
                const chunks: Buffer[] = [];
                let total = 0;
                res.on("data", (chunk: Buffer) => {
                    if (settled)
                        return;
                    total += chunk.byteLength;
                    if (total > 2 * 1024 * 1024) {
                        req?.destroy();
                        fail(new Error("响应体超出限制"));
                        return;
                    }
                    chunks.push(chunk);
                });
                res.on("end", () => {
                    const text = Buffer.concat(chunks, total).toString("utf8");
                    let json: Record<string, unknown> | null = null;
                    try {
                        const raw = JSON.parse(text) as unknown;
                        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
                            json = raw as Record<string, unknown>;
                        }
                    }
                    catch {}
                    done({ status: res.statusCode ?? 0, text, json });
                });
                res.on("aborted", () => fail(new Error("响应中断")));
                res.on("error", fail);
            },
        );
        activeRequests?.add(req);
        deadlineTimer = setTimeout(() => req?.destroy(new Error("请求超时")), 13_500);
        deadlineTimer.unref?.();
        req.on("timeout", () => req?.destroy(new Error("请求超时")));
        req.on("error", fail);
        req.write(bodyBuf);
        req.end();
    });
}

/**
 * #5 拍一拍自定义文案 & 头像右键一键拍一拍：
 * - 一键拍一拍：调用原生 `ctx.nt.msg.sendGroupPoke` / `ctx.nt.msg.sendFriendPoke`
 * - 读取当前拍一拍设置：OIDB `0xfe1_8`（keys `42432` 自定义文案 / `42433` 开关 / `42434` 动作 / `27390` 特效）
 * - 修改拍一拍自定义文案与开关：调用手机 QQ 同款 `zb.vip.qq.com/srf/QC_UniBusinessLogicServer_UniBusinessLogicObj/uniSet` (`stNudge`)
 */
export class PokeToolsFeature implements MainFeature {
    readonly id = "poke-tools";

    private env!: MainFeatureEnv;
    private readonly bridgeHandlerIds: number[] = [];
    private readonly activeRequests = new Set<ReturnType<typeof https.request>>();

    init(env: MainFeatureEnv): void {
        this.env = env;
        const { ctx } = env;

        this.bridgeHandlerIds.push(
            ctx.bridge.handle(
                BRIDGE_RPC.SEND_POKE,
                async (req: SendPokeRequest): Promise<SendPokeResult> => this.sendPoke(req),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.GET_POKE_SETTINGS,
                async (): Promise<GetPokeSettingsResult> => this.getPokeSettings(),
                { exposure: "renderer" },
            ),
            ctx.bridge.handle(
                BRIDGE_RPC.SET_POKE_SETTINGS,
                async (req: SetPokeSettingsRequest): Promise<SetPokeSettingsResult> =>
                    this.setPokeSettings(req),
                { exposure: "renderer" },
            ),
        );
    }

    dispose(): void {
        for (const id of this.bridgeHandlerIds) {
            try {
                this.env.ctx.bridge.unhandle(id);
            }
            catch {}
        }
        this.bridgeHandlerIds.length = 0;
        for (const req of this.activeRequests) {
            try {
                req.destroy(new Error("插件已卸载"));
            }
            catch {}
        }
        this.activeRequests.clear();
    }

    private loadLocalSettings(): PokeCustomSettings {
        try {
            const raw = this.env.ctx.storage.get(POKE_STORAGE_KEY);
            if (raw && typeof raw === "object" && !Array.isArray(raw)) {
                const rec = raw as Record<string, unknown>;
                return {
                    enabled: rec.enabled !== false,
                    customText: typeof rec.customText === "string" ? rec.customText : "",
                    actionId: Number(rec.actionId) || 0,
                    effectId: Number(rec.effectId) || 0,
                    source: "local",
                };
            }
        }
        catch {}
        return { enabled: true, customText: "", actionId: 0, effectId: 0, source: "local" };
    }

    private saveLocalSettings(settings: PokeCustomSettings): void {
        try {
            this.env.ctx.storage.set(POKE_STORAGE_KEY, {
                enabled: settings.enabled,
                customText: settings.customText,
                actionId: settings.actionId,
                effectId: settings.effectId,
            });
            this.env.ctx.storage.flush?.();
        }
        catch {}
    }

    private async sendPoke(req: SendPokeRequest): Promise<SendPokeResult> {
        const { ctx } = this.env;
        const chatType = Number(req?.chatType) || 0;
        const peerUid = normalizeNumericId(req?.peerUid);
        const targetUin = normalizeNumericId(req?.targetUin);
        if (!targetUin) {
            return { ok: false, error: "无法识别目标 QQ 号" };
        }
        try {
            if (chatType === 2 && peerUid) {
                await ctx.nt.msg.sendGroupPoke(peerUid, targetUin);
            }
            else {
                await ctx.nt.msg.sendFriendPoke(targetUin);
            }
            return { ok: true, message: "已拍一拍对方" };
        }
        catch (err) {
            return {
                ok: false,
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }

    private async getPokeSettings(): Promise<GetPokeSettingsResult> {
        const { ctx, refreshSelf } = this.env;
        const local = this.loadLocalSettings();
        const self = await refreshSelf();
        if (!self.uin) {
            return {
                ok: true,
                settings: local,
            };
        }

        let decoded: Partial<PokeCustomSettings> | null = null;

        // 1. 优先通过原生 callOidb(0xfe1, 8) 读取拍一拍自定义文案（key 42432）
        if (self.uid) {
            try {
                const rspBody = await ctx.nt.system.callOidb(
                    0xfe1,
                    8,
                    encodeGetPokeTextByUidBody(self.uid),
                    8_000,
                );
                if (rspBody && rspBody.length > 0) {
                    decoded = decodeGetPokeProfileRsp(rspBody);
                }
            }
            catch (err) {
                ctx.logger.debug(`getPokeSettings 0xfe1_8(42432) skipped: ${String(err)}`);
            }
        }

        // 2. 兜底尝试 0xfe1_2 (isUid: false) 读取 42432
        if (!decoded && !ctx.packet.packetLocked() && ctx.packet.ready()) {
            try {
                const rsp = await ctx.nt.system.sendMsfRequest(
                    "OidbSvcTrpcTcp.0xfe1_2",
                    encodeGetPokeProfileByUinPkg(BigInt(self.uin), [KEY_PAIYIPAI_TEXT]),
                    8_000,
                );
                const pkg = decodeOidbPkg(rsp);
                if (pkg && pkg.errorCode === 0 && pkg.body.length > 0) {
                    decoded = decodeGetPokeProfileRsp(pkg.body);
                }
            }
            catch (err) {
                ctx.logger.debug(`getPokeSettings 0xfe1_2(42432) skipped: ${String(err)}`);
            }
        }

        if (decoded) {
            const merged: PokeCustomSettings = {
                enabled: decoded.enabled ?? local.enabled,
                customText: decoded.customText ?? local.customText,
                actionId: decoded.actionId ?? local.actionId,
                effectId: decoded.effectId ?? local.effectId,
                source: "oidb",
            };
            if (
                merged.enabled !== local.enabled
                || merged.customText !== local.customText
                || merged.actionId !== local.actionId
                || merged.effectId !== local.effectId
            ) {
                this.saveLocalSettings(merged);
            }
            return { ok: true, settings: merged };
        }
        return { ok: true, settings: local };
    }

    private async setPokeSettings(
        req: SetPokeSettingsRequest,
    ): Promise<SetPokeSettingsResult> {
        const { ctx, refreshSelf } = this.env;
        const self = await refreshSelf();
        if (!self.uin) {
            return { ok: false, error: "当前账号未就绪，请稍后重试" };
        }

        const prev = this.loadLocalSettings();
        const nextEnabled = typeof req.enabled === "boolean" ? req.enabled : prev.enabled;
        const nextText = typeof req.customText === "string" ? req.customText.trim().slice(0, 20) : prev.customText;
        const nextEffectId = typeof req.effectId === "number" ? Math.max(0, Math.trunc(req.effectId)) : prev.effectId;

        let cookie = "";
        try {
            const creds = await ctx.nt.ticket.getWebCredentials("vip.qq.com");
            if (creds?.cookies) {
                cookie = creds.cookies;
            }
            else if (creds?.pskey) {
                cookie = `uin=o${self.uin}; p_uin=o${self.uin}; p_skey=${creds.pskey}`;
            }
        }
        catch (err) {
            return { ok: false, error: `获取 vip.qq.com 票据失败：${err instanceof Error ? err.message : String(err)}` };
        }

        if (!cookie) {
            return { ok: false, error: "未能获取 vip.qq.com 登录票据，请稍后重试" };
        }

        const payload: Record<string, unknown> = {
            stLogin: {
                iKeyType: 1,
                iOpPlat: 2,
                lUin: Number(self.uin),
                sClientIp: "",
                sClientVer: "9.3.95",
            },
            stNudge: {
                effectid: nextEffectId,
                ischangeswitch: typeof req.enabled === "boolean" ? 1 : 0,
                isclose: nextEnabled ? 0 : 1,
                ischangecustomtext: typeof req.customText === "string" ? 1 : 0,
                customtext: nextText,
            },
        };

        try {
            const res = await postVipUniSet(payload, cookie, this.activeRequests);
            if (res.status < 200 || res.status >= 300) {
                return { ok: false, error: `服务端返回 HTTP ${res.status}` };
            }
            const json = res.json;
            const errObj = json && typeof json.error === "object" && json.error !== null
                ? (json.error as Record<string, unknown>)
                : null;
            const retCode = errObj
                ? Number(errObj.ret ?? errObj.code ?? 0)
                : Number(json?.ret ?? json?.iRet ?? json?.result ?? 0);
            if (Number.isFinite(retCode) && retCode !== 0) {
                const msg = String(errObj?.message ?? json?.errmsg ?? json?.msg ?? `错误码 ${retCode}`);
                return { ok: false, error: msg };
            }

            const saved: PokeCustomSettings = {
                enabled: nextEnabled,
                customText: nextText,
                actionId: prev.actionId,
                effectId: nextEffectId,
                source: "oidb",
            };
            this.saveLocalSettings(saved);
            return {
                ok: true,
                settings: saved,
                message: nextEnabled
                    ? (nextText ? `拍一拍文案已更新为「${nextText}」` : "已恢复默认拍一拍文案")
                    : "已关闭双击头像拍一拍",
            };
        }
        catch (err) {
            return {
                ok: false,
                error: `提交拍一拍设置失败：${err instanceof Error ? err.message : String(err)}`,
            };
        }
    }
}
