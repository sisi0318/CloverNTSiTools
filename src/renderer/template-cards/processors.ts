import type { ParsedArkCardSeed, RichUiTemplate } from "./types";

import { BUILTIN_RICHUI_TEMPLATES } from "./builtin-templates";
import { DEFAULT_RICHUI_CARD_WIDTH } from "./richui-engine";

/**
 * PC NTQQ 原生已有专属交互容器，绝不接管的 Ark 应用：
 * - multimsg / weixinmultimsg：聊天记录合并转发（点击需打开 NTQQ 原生合并转发窗口）
 * - music.lua：音乐播放卡片（带播放器控件）
 */
export const NEVER_TAKEOVER_ARK_APPS = new Set<string>([
    "com.tencent.multimsg",
    "com.tencent.weixinmultimsg",
    "com.tencent.music.lua",
]);

/**
 * 手机 QQ 默认支持 ArkCallbackProxySSO 动态刷新的卡片白名单（对应 TemplateMsgDataUpdateConfig）。
 */
export const LIVE_UPDATE_APP_WHITELIST = new Set<string>([
    "com.tencent.votepk.md",
    "com.tencent.votepk.pk.md",
    "com.tencent.activity.md",
    "com.tencent.public.subscribe.standard",
]);

/**
 * 常见普通分享卡片（开启“用 RichUI 接管普通分享卡片”开关后由本引擎接管）。
 */
export const COMMON_SHARE_TEMPLATE_APPS = new Set<string>([
    "com.tencent.tuwen.lua",
    "com.tencent.miniapp_01",
    "com.tencent.miniapp.lua",
    "com.tencent.contact.lua",
    "com.tencent.troopsharecard",
    "com.tencent.video.lua",
    "com.tencent.feed.lua",
    "com.tencent.plaintext.lua",
]);

/**
 * PC NTQQ 原本不支持的新版 .md 及公众号模板卡片（只要总开关开启即始终接管）。
 */
export const ALWAYS_TAKEOVER_TEMPLATE_APPS = new Set<string>([
    "com.tencent.votepk.md",
    "com.tencent.votepk.pk.md",
    "com.tencent.activity.md",
    "com.tencent.picture.md",
    "com.tencent.public.subscribe.standard",
    "com.tencent.public.subscribe.tuwen",
]);

const DEFAULT_MINIAPP_01_KEY
    = "com.tencent.miniapp_01;view_8C8E89B49BE609866298ADDFF2DBABA4";
const DEFAULT_TUWEN_KEY = "com.tencent.tuwen.lua;news";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asTrimmedString(value: unknown): string {
    if (typeof value === "string") {
        return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    return "";
}

function normalizeUrlScheme(raw: string, preferHttps = true): string {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }
    if (
        trimmed.startsWith("http://")
        || trimmed.startsWith("https://")
        || trimmed.startsWith("mqqapi://")
        || trimmed.startsWith("miniapp://")
        || trimmed.startsWith("picture_preview")
    ) {
        return trimmed;
    }
    if (trimmed.startsWith("//")) {
        return `https:${trimmed}`;
    }
    if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|\?|$)/i.test(trimmed)) {
        return `${preferHttps ? "https" : "http"}://${trimmed}`;
    }
    return trimmed;
}

/**
 * 动态模板注册表（优先使用主进程从 NTKernel getArkToMarkdownMsgTemplate 拉取的模板，未命中回退内置模板）。
 */
class TemplateRegistry {
    private readonly dynamicTemplates = new Map<string, RichUiTemplate>();

    loadDynamicTemplates(rawMap: Record<string, string>): number {
        let loaded = 0;
        for (const [key, jsonStr] of Object.entries(rawMap)) {
            if (!key || typeof jsonStr !== "string" || !jsonStr.trim()) {
                continue;
            }
            try {
                const parsed = JSON.parse(jsonStr) as RichUiTemplate;
                if (parsed && isRecord(parsed.layout) && isRecord(parsed.attributes)) {
                    this.dynamicTemplates.set(key, parsed);
                    loaded += 1;
                }
            }
            catch {}
        }
        return loaded;
    }

    hasDynamicKey(app: string, view: string): boolean {
        return this.dynamicTemplates.has(`${app};${view}`);
    }

    clearDynamicTemplates(): void {
        this.dynamicTemplates.clear();
    }

    resolve(app: string, view: string): { key: string; template: RichUiTemplate } | null {
        const exactKey = `${app};${view}`;
        const dynExact = this.dynamicTemplates.get(exactKey);
        if (dynExact) {
            return { key: exactKey, template: dynExact };
        }
        const builtExact = BUILTIN_RICHUI_TEMPLATES[exactKey];
        if (builtExact) {
            return { key: exactKey, template: builtExact };
        }

        // 兼容 com.tencent.miniapp_01 的多种 view hash（如 view_8C8E... / detail_1）
        if (app === "com.tencent.miniapp_01") {
            const tmpl = this.dynamicTemplates.get(DEFAULT_MINIAPP_01_KEY)
                ?? BUILTIN_RICHUI_TEMPLATES[DEFAULT_MINIAPP_01_KEY];
            if (tmpl) {
                return { key: DEFAULT_MINIAPP_01_KEY, template: tmpl };
            }
        }

        // 按 app 前缀唯一匹配（兼容部分 view 变体）
        const prefix = `${app};`;
        for (const [k, v] of this.dynamicTemplates) {
            if (k.startsWith(prefix)) {
                return { key: k, template: v };
            }
        }
        for (const [k, v] of Object.entries(BUILTIN_RICHUI_TEMPLATES)) {
            if (k.startsWith(prefix)) {
                return { key: k, template: v };
            }
        }
        return null;
    }

    getTuwenFallbackTemplate(): RichUiTemplate {
        return this.dynamicTemplates.get(DEFAULT_TUWEN_KEY)
            ?? BUILTIN_RICHUI_TEMPLATES[DEFAULT_TUWEN_KEY];
    }
}

export const templateRegistry = new TemplateRegistry();

/**
 * 解析消息对象中的 Ark JSON，提取标准 ParsedArkCardSeed。
 */
export function parseArkCardFromMessage(
    message: Record<string, unknown>,
): ParsedArkCardSeed | null {
    const rawMsg = isRecord(message.rawMessage) ? message.rawMessage : null;
    const elements = Array.isArray(message.elements)
        ? message.elements
        : rawMsg && Array.isArray(rawMsg.elements)
            ? rawMsg.elements
            : [];
    let bytesData = "";
    let elementId = "";

    for (const rawEl of elements) {
        if (!isRecord(rawEl)) {
            continue;
        }
        const ark = isRecord(rawEl.arkElement) ? rawEl.arkElement : null;
        if (ark && typeof ark.bytesData === "string" && ark.bytesData.trim()) {
            bytesData = ark.bytesData.trim();
            elementId = asTrimmedString(rawEl.elementId);
            break;
        }
    }

    if (!bytesData) {
        return null;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(bytesData);
    }
    catch {
        return null;
    }
    if (!isRecord(parsed)) {
        return null;
    }

    const app = asTrimmedString(parsed.app);
    const view = asTrimmedString(parsed.view);
    if (!app) {
        return null;
    }

    const bizsrc = asTrimmedString(parsed.bizsrc);
    const prompt = asTrimmedString(parsed.prompt);
    const ver = asTrimmedString(parsed.ver);
    const meta = isRecord(parsed.meta) ? parsed.meta : {};

    let metaData: Record<string, unknown> = {};
    if (view && isRecord(meta[view])) {
        metaData = { ...(meta[view] as Record<string, unknown>) };
    }
    else {
        const firstKey = Object.keys(meta).find(k => isRecord(meta[k]));
        if (firstKey) {
            metaData = { ...(meta[firstKey] as Record<string, unknown>) };
        }
    }

    const srcMsg = rawMsg ?? message;
    const chatType = Math.trunc(Number(srcMsg.chatType ?? message.chatType) || 0);
    const peerUid = asTrimmedString(srcMsg.peerUid ?? message.peerUid)
        || asTrimmedString(srcMsg.peerUin ?? message.peerUin);
    const groupId = chatType === 2 ? peerUid.replace(/\D/g, "") : "";
    const msgId = asTrimmedString(srcMsg.msgId ?? message.msgId)
        || asTrimmedString(srcMsg.msgSeq ?? message.msgSeq)
        || elementId;
    const senderUin = asTrimmedString(srcMsg.senderUin ?? message.senderUin);
    const senderNick = asTrimmedString(srcMsg.sendMemberName ?? message.sendMemberName)
        || asTrimmedString(srcMsg.sendNickName ?? message.sendNickName);

    const reqId = asTrimmedString(metaData.req_id)
        || asTrimmedString(metaData.reqId)
        || (groupId && asTrimmedString(metaData.ark_reserved1)
            ? `${groupId}_${asTrimmedString(metaData.ark_reserved1)}`
            : "");

    const dedupeKey = `${app}|${view}|${msgId || reqId || bytesData.slice(0, 80)}`;

    return {
        app,
        view,
        bizsrc,
        prompt,
        ver,
        rawJson: parsed,
        metaData,
        groupId,
        peerUid,
        chatType,
        msgId,
        senderUin,
        senderNick,
        reqId,
        dedupeKey,
    };
}

/**
 * 展开嵌套的 jumpUrl 对象（如 { jumpUrl, pcJumpUrl, harmonyJumpUrl }）
 * 和模板 extra.arrays 声明的数组字段（如 labels -> labels0..N，avatar -> avatar0..N）。
 */
function flattenCommonFields(
    data: Record<string, unknown>,
    template: RichUiTemplate,
): void {
    // 1. 展开 jumpUrl / buttonJumpUrl 等多端链接对象
    for (const urlKey of ["jumpUrl", "buttonJumpUrl"]) {
        const val = data[urlKey];
        if (isRecord(val)) {
            const mobileUrl = asTrimmedString(val.jumpUrl) || asTrimmedString(val.url);
            const pcUrl = asTrimmedString(val.pcJumpUrl);
            data[urlKey] = mobileUrl;
            if (urlKey === "jumpUrl" && pcUrl && !asTrimmedString(data.pcJumpUrl)) {
                data.pcJumpUrl = pcUrl;
            }
        }
    }

    // 2. 展平 extra.arrays（对应手机 QQ common/a）
    const arrays = Array.isArray(template.extra?.arrays) ? template.extra.arrays : [];
    for (const arrKey of arrays) {
        const arr = data[arrKey];
        if (!Array.isArray(arr)) {
            continue;
        }
        for (let i = 0; i < arr.length && i < 16; i += 1) {
            const item = arr[i];
            if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
                data[`${arrKey}${i}`] = String(item);
            }
            else if (isRecord(item)) {
                data[`${arrKey}${i}`] = item;
                for (const [subK, subV] of Object.entries(item)) {
                    data[`${arrKey}${i}.${subK}`] = subV;
                }
            }
        }
    }
}

export interface ProcessContext {
    seed: ParsedArkCardSeed;
    isDark: boolean;
    cardWidth?: number;
    resolvedSponsorNick?: string;
}

/**
 * 1:1 还原手机 QQ TemplateMsgVotePkProcessor（business/m）。
 */
function processVotePk(
    data: Record<string, unknown>,
    ctx: ProcessContext,
): void {
    const cardWidth = ctx.cardWidth ?? DEFAULT_RICHUI_CARD_WIDTH;
    const innerWidth = Math.max(160, cardWidth - 24);

    // 1. 替换 {sponsorName}
    const sponsorText = asTrimmedString(data.sponsorText);
    const sponsorUin = asTrimmedString(data.sponsorUin);
    const resolvedNick = (ctx.resolvedSponsorNick ?? "").trim()
        || (sponsorUin && sponsorUin === ctx.seed.senderUin ? ctx.seed.senderNick : "")
        || sponsorUin;
    if (sponsorText.includes("{sponsorName}")) {
        const truncated = resolvedNick.length > 14 ? `${resolvedNick.slice(0, 13)}...` : resolvedNick;
        data.sponsorText = sponsorText.replace("{sponsorName}", truncated || "群成员");
    }
    if (!asTrimmedString(data.sponsorName) && resolvedNick) {
        data.sponsorName = "";
    }

    const options = Array.isArray(data.options) ? data.options : [];
    if (options.length === 0) {
        return;
    }

    const isPk = ctx.seed.app === "com.tencent.votepk.pk.md";
    const status = Math.trunc(Number(data.status) || 0);
    const isEnded = status === 2 || status === 3;
    const isVoted = Boolean(data.isVoted);
    const showResult = isVoted || isEnded || Boolean(data.showResult);

    const writeVoters = (prefix: string, rawVoters: unknown): void => {
        if (!Array.isArray(rawVoters)) {
            return;
        }
        let idx = 0;
        for (const v of rawVoters) {
            if (idx >= 3) {
                break;
            }
            const uin = isRecord(v) ? asTrimmedString(v.uin) : asTrimmedString(v);
            if (uin) {
                data[`${prefix}Av${idx}`] = uin;
                idx += 1;
            }
        }
    };

    const normalizePercentWan = (rawPct: unknown): number => {
        const n = Number(rawPct);
        if (!Number.isFinite(n) || n <= 0) {
            return 0;
        }
        return Math.max(0, Math.min(10000, Math.round(n)));
    };

    if (!isPk) {
        // 普通投票卡：展示前 3 项（o0..o2）+ overflowText
        const limit = Math.min(options.length, 3);
        for (let i = 0; i < limit; i += 1) {
            const opt = options[i];
            if (!isRecord(opt)) {
                continue;
            }
            const prefix = `o${i}`;
            const isChecked = Boolean(opt.isChecked);
            const state = !showResult ? "A" : isChecked ? "D" : "C";
            const text = asTrimmedString(opt.text);

            data[`${prefix}Show`] = true;
            data[`${prefix}Text`] = text;
            data[`${prefix}TextR`] = text;
            data[`${prefix}${state}`] = true;

            if (showResult) {
                const pctWan = normalizePercentWan(opt.percent);
                const fillPx = pctWan === 0
                    ? 0
                    : Math.max(10, Math.round((pctWan * innerWidth) / 10000));
                if (fillPx > 0) {
                    data[`${prefix}Fill`] = fillPx;
                    data[`${prefix}FillOn`] = true;
                }
                const resultText = asTrimmedString(opt.resultText)
                    || (typeof opt.count === "number"
                        ? `${opt.count}票 ${Math.round(pctWan / 100)}%`
                        : "");
                if (resultText) {
                    data[`${prefix}Result`] = resultText;
                }
                writeVoters(prefix, opt.voters);
            }
        }

        if (options.length > 3 && !asTrimmedString(data.overflowText)) {
            data.overflowText = `还有 ${options.length - 3} 个选项`;
        }
        return;
    }

    // 红蓝 PK 卡片（com.tencent.votepk.pk.md）
    data.pkShow = true;
    data[showResult ? "showResult" : "noResult"] = true;

    const count = Math.min(options.length, 2);
    let sides = options.slice(0, count).map(opt =>
        isRecord(opt) && Boolean(opt.isPositive) ? "r" : "b");
    if (sides.length === 2 && sides[0] === sides[1]) {
        sides = ["r", "b"];
    }

    let rPct = 0;
    let bPct = 0;
    let checkedSide: string | null = null;

    for (let i = 0; i < count; i += 1) {
        const opt = options[i];
        if (!isRecord(opt)) {
            continue;
        }
        const side = sides[i] ?? (i === 0 ? "r" : "b");
        const isChecked = Boolean(opt.isChecked);
        const state = !showResult ? "A" : isChecked ? "D" : "C";

        data[`${side}Text`] = asTrimmedString(opt.text);
        data[`${side}${state}`] = true;

        const pctWan = normalizePercentWan(opt.percent);
        if (side === "r") {
            rPct = pctWan;
        }
        else {
            bPct = pctWan;
        }
        if (!checkedSide && isChecked) {
            checkedSide = side;
        }

        if (showResult) {
            const resultText = asTrimmedString(opt.resultText)
                || (typeof opt.count === "number"
                    ? `${opt.count}票 ${Math.round(pctWan / 100)}%`
                    : "");
            if (resultText) {
                data[`${side}Result`] = resultText;
            }
            writeVoters(side, opt.voters);
        }
    }

    const activeSide = showResult ? checkedSide : null;
    data[activeSide === "r" ? "rBarS" : "rBarL"] = true;
    data[activeSide === "b" ? "bBarS" : "bBarL"] = true;
    if (showResult && (data.rAv0 || data.bAv0)) {
        data.showAv = true;
    }

    const barTotal = Math.max(80, innerWidth - 28);
    const sumPct = rPct + bPct;
    const rBarW = showResult && sumPct > 0
        ? Math.max(4, Math.min(barTotal - 4, Math.round((rPct * barTotal) / sumPct)))
        : Math.round(barTotal / 2);
    data.rBarW = rBarW;
}

function processTuwen(data: Record<string, unknown>, isDark: boolean): void {
    const failCover = isDark
        ? "https://static-res.qq.com/static-res/ark/template/tuwen_fail_night.png"
        : "https://static-res.qq.com/static-res/ark/template/tuwen_fail.png";
    const failIcon = isDark
        ? "https://static-res.qq.com/static-res/ark/template/tuwen_icon_fail_night.png"
        : "https://static-res.qq.com/static-res/ark/template/tuwen_fail.png";

    data.failCover = failCover;
    data.failIcon = failIcon;
    if (!asTrimmedString(data.preview)) {
        data.preview = failCover;
    }
    if (!asTrimmedString(data.tag)) {
        data.tag = "其他来源";
    }
    if (asTrimmedString(data.jumpUrl)) {
        data.jumpUrl = normalizeUrlScheme(asTrimmedString(data.jumpUrl), false);
    }
}

function processOldMiniApp(data: Record<string, unknown>, isDark: boolean): void {
    const preview = normalizeUrlScheme(asTrimmedString(data.preview), true);
    if (preview) {
        data.preview = preview;
    }
    const rawUrl = normalizeUrlScheme(asTrimmedString(data.url), true);
    if (rawUrl) {
        data.url = rawUrl;
    }
    // PC 桌面优化：若没有 pcJumpUrl 但有 qqdocurl（如 https://b23.tv/...），优先用 qqdocurl 打开网页
    const qqdocurl = normalizeUrlScheme(asTrimmedString(data.qqdocurl), true);
    if (!asTrimmedString(data.pcJumpUrl) && /^https?:\/\//i.test(qqdocurl)) {
        data.pcJumpUrl = qqdocurl;
    }
    const isWxMini = Math.trunc(Number(data.businessType) || 0) === 2;
    if (!asTrimmedString(data.tag)) {
        data.tag = isWxMini ? "微信小程序" : "QQ小程序";
    }
    if (!asTrimmedString(data.tagIcon)) {
        data.tagIcon = isWxMini
            ? "https://static-res.qq.com/static-res/ark/template/demo/template_icon_wx_miniapp.png"
            : "https://static-res.qq.com/static-res/ark/template/demo/template_icon_miniapp.png";
    }
    data.failCover = isDark
        ? "https://static-res.qq.com/static-res/ark/template/miniapp_fail_night.png"
        : "https://static-res.qq.com/static-res/ark/template/miniapp_fail.png";
}

function processMiniApp(data: Record<string, unknown>, isDark: boolean): void {
    data.failCover = isDark
        ? "https://static-res.qq.com/static-res/ark/template/miniapp_fail_night.png"
        : "https://static-res.qq.com/static-res/ark/template/miniapp_fail.png";
    const qqdocurl = normalizeUrlScheme(asTrimmedString(data.qqdocurl), true);
    if (!asTrimmedString(data.pcJumpUrl) && /^https?:\/\//i.test(qqdocurl)) {
        data.pcJumpUrl = qqdocurl;
    }
}

function processContact(data: Record<string, unknown>, isDark: boolean): void {
    const avatarShape = Math.trunc(Number(data.avatarShape) || 0);
    const isSquard = avatarShape === 1;
    data.isSquard = isSquard;
    data.isCircle = !isSquard;
    const uin = asTrimmedString(data.uin);
    data.isStatic = !uin;
    data.isRealTime = Boolean(uin);
    if (!asTrimmedString(data.avatar) && /^\d+$/.test(uin)) {
        data.avatar = `https://q1.qlogo.cn/g?b=qq&nk=${uin}&s=140`;
    }
    data.failCover = isDark
        ? "https://static-res.qq.com/static-res/ark/template/contact_fail_night.png"
        : "https://static-res.qq.com/static-res/ark/template/contact_fail.png";
}

function processFeed(data: Record<string, unknown>, isDark: boolean): void {
    const forwardNick = asTrimmedString(data.forwardNick);
    if (forwardNick && !forwardNick.endsWith(": ")) {
        data.forwardNick = `${forwardNick}: `;
    }
    const picNumRaw = Number.parseInt(asTrimmedString(data.picNum), 10);
    if (Number.isFinite(picNumRaw) && picNumRaw <= 9) {
        data.picNum = "";
    }
    const isMultiPic = Number.isFinite(picNumRaw) && picNumRaw > 1;
    data.isMultiPic = isMultiPic;
    data.isSinglePic = !isMultiPic;
    if (!isMultiPic && isRecord(data.imageInfo)) {
        const w = Number(data.imageInfo.width) || 0;
        const h = Number(data.imageInfo.height) || 0;
        data.isWide = w >= h;
    }
    const isVideo = String(data.isVideo ?? "false").toLowerCase() === "true";
    data.failCover = isDark
        ? isVideo
            ? "https://static-res.qq.com/static-res/ark/template/feed_pic_video_fail_long_night_1.png"
            : "https://static-res.qq.com/static-res/ark/template/feed_pic_img_fail_long_night.png"
        : isVideo
            ? "https://static-res.qq.com/static-res/ark/template/feed_pic_video_fail_long.png"
            : "https://static-res.qq.com/static-res/ark/template/feed_pic_img_fail_long_1.png";
}

function processPicture(data: Record<string, unknown>, isDark: boolean): void {
    const isVertical = Boolean(data.isVertical)
        || (Number(data.height) > Number(data.width) && Number(data.width) > 0);
    const isHorizontal = !isVertical;
    data.isHorizontal = isHorizontal;
    data.isVertical = isVertical;
    data.failCover = isDark
        ? isHorizontal
            ? "https://static-res.qq.com/static-res/ark/template/picture_horizontal_fail_night.png"
            : "https://static-res.qq.com/static-res/ark/template/picture_vertical_fail_night.png"
        : isHorizontal
            ? "https://static-res.qq.com/static-res/ark/template/picture_horizontal_fail.png"
            : "https://static-res.qq.com/static-res/ark/template/picture_vertical_fail.png";
}

function processActivity(data: Record<string, unknown>, isDark: boolean): void {
    const userCount = Math.trunc(Number(data.userCount) || 0);
    const avatars = Array.isArray(data.avatar) ? data.avatar : [];
    const overflowUsers = userCount > avatars.length ? userCount - avatars.length : 0;
    if (overflowUsers > 0 && !asTrimmedString(data.moreUserCount)) {
        data.moreUserCount = `+${overflowUsers}`;
    }
    const rawMediaCount = Math.trunc(Number(data.mediaCount) || 0);
    if (rawMediaCount > 1 && !String(data.mediaCount).startsWith("+")) {
        data.mediaCount = `+${rawMediaCount}`;
    }
    else if (rawMediaCount <= 1) {
        data.mediaCount = "";
    }
    const preview = asTrimmedString(data.preview);
    if (data.hasPreview === undefined) {
        data.hasPreview = Boolean(preview);
    }
    const desc = asTrimmedString(data.desc);
    if (data.isShortDesc === undefined && data.isLongDesc === undefined && desc) {
        if (preview) {
            data.isShortDesc = true;
        }
        else {
            data.isLongDesc = true;
        }
    }
    data.failCover = isDark
        ? "https://static-res.qq.com/static-res/ark/template/miniapp_fail_night.png"
        : "https://static-res.qq.com/static-res/ark/template/miniapp_fail.png";
}

function processPublic(data: Record<string, unknown>): void {
    if (isRecord(data.message)) {
        for (const [k, v] of Object.entries(data.message)) {
            if (!(k in data)) {
                data[k] = v;
            }
        }
    }
    if (isRecord(data.style)) {
        data.is235 = Boolean(data.style.is235);
    }
}

/**
 * 执行完整的数据预处理流水线，返回可直接喂给 RichUI 引擎的数据对象。
 */
export function prepareTemplateRenderData(
    rawMetaData: Record<string, unknown>,
    template: RichUiTemplate,
    ctx: ProcessContext,
): Record<string, unknown> {
    const data: Record<string, unknown> = { ...rawMetaData };

    // 1. 通用展平（多端链接对象 + extra.arrays）
    flattenCommonFields(data, template);

    // 2. 按 app 分发业务处理器
    const { app } = ctx.seed;
    if (app === "com.tencent.votepk.md" || app === "com.tencent.votepk.pk.md") {
        processVotePk(data, ctx);
    }
    else if (app === "com.tencent.tuwen.lua") {
        processTuwen(data, ctx.isDark);
    }
    else if (app === "com.tencent.miniapp_01") {
        processOldMiniApp(data, ctx.isDark);
    }
    else if (app === "com.tencent.miniapp.lua") {
        processMiniApp(data, ctx.isDark);
    }
    else if (app === "com.tencent.contact.lua" || app === "com.tencent.troopsharecard") {
        processContact(data, ctx.isDark);
    }
    else if (app === "com.tencent.feed.lua" || app === "com.tencent.plaintext.lua") {
        processFeed(data, ctx.isDark);
    }
    else if (app === "com.tencent.picture.md") {
        processPicture(data, ctx.isDark);
    }
    else if (app === "com.tencent.activity.md") {
        processActivity(data, ctx.isDark);
    }
    else if (app.startsWith("com.tencent.public.")) {
        processPublic(data);
    }

    return data;
}

/**
 * 复刻手机 QQ TemplateMsgFallbackProcessor：
 * 当遇到 PC NTQQ 无法解析的未知 Ark 卡片时，自动提取通用字段映射到图文卡片模板（com.tencent.tuwen.lua;news）。
 */
export function buildFallbackTuwenData(
    seed: ParsedArkCardSeed,
    isDark: boolean,
): Record<string, unknown> | null {
    const m = seed.metaData;
    const title = asTrimmedString(m.title)
        || asTrimmedString(m.name)
        || asTrimmedString(m.topic)
        || seed.prompt.replace(/^\[[^\]]+\]\s*/, "").trim();
    const desc = asTrimmedString(m.desc)
        || asTrimmedString(m.summary)
        || asTrimmedString(m.subtitle)
        || asTrimmedString(m.content)
        || asTrimmedString(m.text);

    if (!title && !desc) {
        return null;
    }

    const preview = normalizeUrlScheme(
        asTrimmedString(m.preview)
        || asTrimmedString(m.pic)
        || asTrimmedString(m.cover)
        || asTrimmedString(m.img)
        || asTrimmedString(m.image)
        || asTrimmedString(m.icon),
        true,
    );

    const rawJump = isRecord(m.jumpUrl)
        ? (asTrimmedString(m.jumpUrl.pcJumpUrl) || asTrimmedString(m.jumpUrl.jumpUrl))
        : (
            asTrimmedString(m.pcJumpUrl)
            || asTrimmedString(m.qqdocurl)
            || asTrimmedString(m.jumpUrl)
            || asTrimmedString(m.jumpURL)
            || asTrimmedString(m.url)
            || asTrimmedString(m.link)
        );

    const tag = asTrimmedString(m.tag)
        || asTrimmedString(m.source)
        || asTrimmedString(m.appName)
        || seed.app;
    const tagIcon = normalizeUrlScheme(
        asTrimmedString(m.tagIcon)
        || asTrimmedString(m.sourcelogo)
        || asTrimmedString(m.icon),
        true,
    );

    const data: Record<string, unknown> = {
        title: title || tag,
        desc: desc || seed.prompt,
        preview,
        jumpUrl: normalizeUrlScheme(rawJump, true),
        pcJumpUrl: /^https?:\/\//i.test(rawJump) ? rawJump : "",
        tag,
        tagIcon,
    };
    processTuwen(data, isDark);
    return data;
}
