export interface TemplateCardsConfig {
    /** 启用手机 QQ 同款 RichUI 声明式卡片引擎（默认渲染 .md 等 PC 暂不支持的卡片） */
    enabled: boolean;
    /** 用 RichUI 接管图文（tuwen.lua）、小程序（miniapp_01 / miniapp.lua）等普通分享卡片 */
    takeoverCommonCards: boolean;
    /** 未知或渲染失败的 Ark 卡片自动提取标题/简介/封面按图文模板兜底显示 */
    fallbackUnsupportedArk: boolean;
    /** 自动通过 ArkCallbackProxySSO 拉取投票 / PK / 群活动等动态卡片最新状态 */
    liveUpdate: boolean;
}

export interface GetTemplateMsgTemplatesResult {
    ok: boolean;
    /** key 为 "<app>;<view>"，value 为原始 RichUI 模板 JSON 字符串 */
    templates: Record<string, string>;
    source: "kernel" | "cache" | "empty";
    count: number;
    error?: string;
}

export interface RefreshTemplateCardDataRequest {
    appId: string;
    bizSrc: string;
    bizData: string;
    forceRefresh?: boolean;
}

export interface RefreshTemplateCardDataResult {
    ok: boolean;
    appId: string;
    bizData: string;
    rspBizData?: string;
    updateInterval?: number;
    error?: string;
}

export interface ResolveTemplateMemberNickRequest {
    groupId: string;
    uin: string;
}

export interface ResolveTemplateMemberNickResult {
    ok: boolean;
    nick: string;
}
