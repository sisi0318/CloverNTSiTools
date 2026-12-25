import type { MarketEmojiClickMode, MarketEmojiPlatformMode } from "./constants";
import type { SuperQQShowConfig } from "./super-qqshow";
import type { TemplateCardsConfig } from "./template-cards";

export interface SpecialTitleConfig {
    enabled: boolean;
    onlyShowWhenOwner: boolean;
    enableMemberListAvatar: boolean;
}

export interface MarketEmojiConfig {
    enabled: boolean;
    clickMode: MarketEmojiClickMode;
    contextMenuDetail: boolean;
    platform: MarketEmojiPlatformMode;
    embedNativeEmojiPanel: boolean;
    toolbarLocalButton: boolean;
    clickDetailStickerToSend: boolean;
}

export interface AiVoiceConfig {
    enabled: boolean;
}

export interface ProfileLikeConfig {
    enabled: boolean;
    defaultCount: 10 | 20;
    enableMemberListAvatar: boolean;
}

export interface GroupToolsConfig {
    enabled: boolean;
    toolbarButton: boolean;
    headerClockInButton: boolean;
    floatingTodoBanner: boolean;
    contextMenuSetTodo: boolean;
    dataCenter: boolean;
    universalBlacklist: boolean;
    contextMenuBlacklist: boolean;
    groupPoll: boolean;
}

export interface MessageInspectorConfig {
    enabled: boolean;
}

export interface MediaToolsConfig {
    enabled: boolean;
    contextMenuFileUrl: boolean;
    contextMenuVoiceTools: boolean;
    preferShortVideo: boolean;
    shortVideoMaxSizeMB: number;
    fixNonStandardVoice: boolean;
}

export interface ForwardBuilderConfig {
    enabled: boolean;
    fixForwardAvatar: boolean;
}

export interface KeywordAlertConfig {
    enabled: boolean;
    groupIds: string[];
    keywords: string[];
    watchUins: string[];
    cooldownSeconds: number;
    systemNotification: boolean;
    inAppToast: boolean;
}

export type QzoneDefaultTab = "last" | "public" | "friend" | "memory" | "intimate";

export interface QzoneRecomConfig {
    enabled: boolean;
    replaceNativeEntry: boolean;
    sidebarButton: boolean;
    defaultTab: QzoneDefaultTab;
    avatarContextMenu: boolean;
    filterAds: boolean;
    autoLoadMore: boolean;
}

export interface LinkCardsConfig {
    enabled: boolean;
    hideNativePreview: boolean;
    /** 跨平台共享代理地址（如 127.0.0.1:7890 / socks5://127.0.0.1:1080），留空则沿用系统网络 */
    proxyAddress: string;
    /** 按平台 ID 独立开关（未列出的平台按默认启用状态处理） */
    providers: Record<string, boolean>;
}

export interface SynthIdConfig {
    enabled: boolean;
    contextMenuDetect: boolean;
    /** SynthID 专属代理覆盖（留空则自动沿用链接预览通用代理或系统网络） */
    proxyAddress: string;
}

export type FloatingDockEdge = "bottom-right" | "right" | "left";
export type FloatingWindowPlacement = "center" | "right" | "left" | "bottom-right";

export interface SiToolsContextMenuItemDef {
    id: string;
    label: string;
    scope: "avatar" | "message";
    order: number;
    danger?: boolean;
    tail?: boolean;
}

export const SITOOLS_CONTEXT_MENU_ITEMS: readonly SiToolsContextMenuItemDef[] = [
    // 头像右键菜单
    { id: "clovernt-sitools:profile-like", label: "给 TA 点赞", scope: "avatar", order: 10 },
    { id: "clovernt-sitools:qzone-user-space", label: "查看 TA 的空间", scope: "avatar", order: 20 },
    { id: "clovernt-sitools:super-qqshow", label: "查看 2D QQ 秀", scope: "avatar", order: 30 },
    { id: "clovernt-sitools:edit-special-title", label: "修改群头衔", scope: "avatar", order: 40 },
    { id: "clovernt-sitools:group-add-universal-blacklist", label: "加入黑名单", scope: "avatar", order: 90, danger: true, tail: true },

    // 消息右键菜单
    { id: "clovernt-sitools:synthid-detect", label: "SynthID 检测", scope: "message", order: 110 },
    { id: "clovernt-sitools:group-set-todo", label: "设为群待办", scope: "message", order: 120 },
    { id: "clovernt-sitools:market-emoji-detail", label: "表情详情", scope: "message", order: 130 },
    { id: "clovernt-sitools:copy-file-url", label: "复制文件直链", scope: "message", order: 140 },
    { id: "clovernt-sitools:voice-to-text", label: "语音转文字", scope: "message", order: 150 },
    { id: "clovernt-sitools:export-voice", label: "保存语音音频", scope: "message", order: 160 },
    { id: "clovernt-sitools:inspect-message", label: "查看原始信息", scope: "message", order: 190, tail: true },
];

export interface FloatingUiConfig {
    /** 弹窗收折后的默认停靠位置（胶囊也可随时自由拖动） */
    dockEdge: FloatingDockEdge;
    /** 弹窗默认展开位置 */
    defaultPlacement: FloatingWindowPlacement;
    /** 聊天与头像右键出现多个 SiTools 项时自动收纳为原生风格二级子菜单 */
    foldContextMenu: boolean;
    /** 按菜单项 ID 指定展示方式（true = 平铺在主菜单；false/缺省 = 收折到二级子菜单） */
    contextMenuPinned: Record<string, boolean>;
}

export interface SiToolsConfig {
    specialTitle: SpecialTitleConfig;
    marketEmoji: MarketEmojiConfig;
    aiVoice: AiVoiceConfig;
    profileLike: ProfileLikeConfig;
    groupTools: GroupToolsConfig;
    messageInspector: MessageInspectorConfig;
    mediaTools: MediaToolsConfig;
    forwardBuilder: ForwardBuilderConfig;
    keywordAlert: KeywordAlertConfig;
    qzoneRecom: QzoneRecomConfig;
    linkCards: LinkCardsConfig;
    templateCards: TemplateCardsConfig;
    superQQShow: SuperQQShowConfig;
    synthId: SynthIdConfig;
    floatingUi: FloatingUiConfig;
}

export type DeepPartial<T> = {
    [K in keyof T]?: T[K] extends Array<infer U>
        ? U[]
        : T[K] extends object
            ? DeepPartial<T[K]>
            : T[K];
};

export const DEFAULT_CONFIG: SiToolsConfig = {
    specialTitle: {
        enabled: true,
        onlyShowWhenOwner: false,
        enableMemberListAvatar: true,
    },
    marketEmoji: {
        enabled: true,
        clickMode: "ctrl-click",
        contextMenuDetail: true,
        platform: "both",
        embedNativeEmojiPanel: true,
        toolbarLocalButton: true,
        clickDetailStickerToSend: true,
    },
    aiVoice: {
        enabled: true,
    },
    profileLike: {
        enabled: true,
        defaultCount: 10,
        enableMemberListAvatar: true,
    },
    groupTools: {
        enabled: true,
        toolbarButton: true,
        headerClockInButton: true,
        floatingTodoBanner: true,
        contextMenuSetTodo: true,
        dataCenter: true,
        universalBlacklist: true,
        contextMenuBlacklist: true,
        groupPoll: true,
    },
    messageInspector: {
        enabled: true,
    },
    mediaTools: {
        enabled: true,
        contextMenuFileUrl: true,
        contextMenuVoiceTools: true,
        preferShortVideo: true,
        shortVideoMaxSizeMB: 100,
        fixNonStandardVoice: true,
    },
    forwardBuilder: {
        enabled: true,
        fixForwardAvatar: true,
    },
    keywordAlert: {
        enabled: true,
        groupIds: [],
        keywords: [],
        watchUins: [],
        cooldownSeconds: 5,
        systemNotification: true,
        inAppToast: true,
    },
    qzoneRecom: {
        enabled: true,
        replaceNativeEntry: true,
        sidebarButton: true,
        defaultTab: "last",
        avatarContextMenu: true,
        filterAds: true,
        autoLoadMore: true,
    },
    linkCards: {
        enabled: true,
        hideNativePreview: true,
        proxyAddress: "",
        providers: {
            github: true,
        },
    },
    templateCards: {
        enabled: true,
        takeoverCommonCards: true,
        fallbackUnsupportedArk: true,
        liveUpdate: true,
    },
    superQQShow: {
        enabled: false,
        replaceChatAvatar: true,
        animateChatAvatar: true,
        clickChatAvatarToOpen: true,
        avatarContextMenu: true,
        sidebarButton: true,
        autoPlayAnimation: true,
    },
    synthId: {
        enabled: true,
        contextMenuDetect: true,
        proxyAddress: "",
    },
    floatingUi: {
        dockEdge: "bottom-right",
        defaultPlacement: "center",
        foldContextMenu: true,
        contextMenuPinned: {},
    },
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asBool(value: unknown, fallback: boolean): boolean {
    return typeof value === "boolean" ? value : fallback;
}

function asPlatformMode(
    value: unknown,
    fallback: MarketEmojiPlatformMode,
): MarketEmojiPlatformMode {
    return value === "both" || value === "2" || value === "3"
        ? value
        : fallback;
}

function asClickMode(
    value: unknown,
    legacyCtrlClick: unknown,
    fallback: MarketEmojiClickMode,
): MarketEmojiClickMode {
    if (value === "ctrl-click" || value === "click" || value === "off") {
        return value;
    }
    if (typeof legacyCtrlClick === "boolean") {
        return legacyCtrlClick ? "ctrl-click" : "off";
    }
    return fallback;
}

function asLikeCount(value: unknown, fallback: 10 | 20): 10 | 20 {
    const n = Number(value);
    return n === 20 ? 20 : n === 10 ? 10 : fallback;
}

function asStringList(
    value: unknown,
    fallback: string[],
    options?: { numericOnly?: boolean },
): string[] {
    if (!Array.isArray(value)) {
        return [...fallback];
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of value) {
        if (typeof item !== "string") {
            continue;
        }
        const trimmed = item.trim();
        if (!trimmed) {
            continue;
        }
        if (options?.numericOnly && !/^\d+$/.test(trimmed)) {
            continue;
        }
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            out.push(trimmed);
        }
    }
    return out;
}

function asClampedInt(
    value: unknown,
    fallback: number,
    min: number,
    max: number,
): number {
    if (
        value === null
        || value === undefined
        || typeof value === "boolean"
        || (typeof value === "string" && value.trim() === "")
    ) {
        return fallback;
    }
    const n = Number(value);
    if (!Number.isFinite(n)) {
        return fallback;
    }
    return Math.max(min, Math.min(max, Math.trunc(n)));
}

function asBooleanRecord(
    value: unknown,
    fallback: Record<string, boolean>,
): Record<string, boolean> {
    const out: Record<string, boolean> = { ...fallback };
    if (!isRecord(value)) {
        return out;
    }
    for (const [k, v] of Object.entries(value)) {
        const key = k.trim();
        if (key && typeof v === "boolean") {
            out[key] = v;
        }
    }
    return out;
}

function asDockEdge(value: unknown, fallback: FloatingDockEdge): FloatingDockEdge {
    return value === "bottom-right" || value === "right" || value === "left"
        ? value
        : fallback;
}

function asQzoneDefaultTab(
    value: unknown,
    fallback: QzoneDefaultTab,
): QzoneDefaultTab {
    return value === "last"
        || value === "public"
        || value === "friend"
        || value === "memory"
        || value === "intimate"
        ? value
        : fallback;
}

function asWindowPlacement(
    value: unknown,
    fallback: FloatingWindowPlacement,
): FloatingWindowPlacement {
    return value === "center" || value === "right" || value === "left" || value === "bottom-right"
        ? value
        : fallback;
}

export function normalizeConfig(
    input: unknown,
    base: SiToolsConfig = DEFAULT_CONFIG,
): SiToolsConfig {
    const root = isRecord(input) ? input : {};
    const st = isRecord(root.specialTitle) ? root.specialTitle : {};
    const me = isRecord(root.marketEmoji) ? root.marketEmoji : {};
    const av = isRecord(root.aiVoice) ? root.aiVoice : {};
    const pl = isRecord(root.profileLike) ? root.profileLike : {};
    const gt = isRecord(root.groupTools) ? root.groupTools : {};
    const mi = isRecord(root.messageInspector) ? root.messageInspector : {};
    const mt = isRecord(root.mediaTools) ? root.mediaTools : {};
    const fb = isRecord(root.forwardBuilder) ? root.forwardBuilder : {};
    const ka = isRecord(root.keywordAlert) ? root.keywordAlert : {};
    const qr = isRecord(root.qzoneRecom) ? root.qzoneRecom : {};
    const lc = isRecord(root.linkCards) ? root.linkCards : {};
    const tc = isRecord(root.templateCards) ? root.templateCards : {};
    const sqs = isRecord(root.superQQShow) ? root.superQQShow : {};
    const sid = isRecord(root.synthId) ? root.synthId : {};
    const fui = isRecord(root.floatingUi) ? root.floatingUi : {};

    return {
        specialTitle: {
            enabled: asBool(st.enabled, base.specialTitle.enabled),
            onlyShowWhenOwner: asBool(
                st.onlyShowWhenOwner,
                base.specialTitle.onlyShowWhenOwner,
            ),
            enableMemberListAvatar: asBool(
                st.enableMemberListAvatar,
                base.specialTitle.enableMemberListAvatar,
            ),
        },
        marketEmoji: {
            enabled: asBool(me.enabled, base.marketEmoji.enabled),
            clickMode: asClickMode(
                me.clickMode,
                me.ctrlClickDetail,
                base.marketEmoji.clickMode,
            ),
            contextMenuDetail: asBool(
                me.contextMenuDetail,
                base.marketEmoji.contextMenuDetail,
            ),
            platform: asPlatformMode(me.platform, base.marketEmoji.platform),
            embedNativeEmojiPanel: asBool(
                me.embedNativeEmojiPanel,
                base.marketEmoji.embedNativeEmojiPanel,
            ),
            toolbarLocalButton: asBool(
                me.toolbarLocalButton,
                base.marketEmoji.toolbarLocalButton,
            ),
            clickDetailStickerToSend: asBool(
                me.clickDetailStickerToSend,
                base.marketEmoji.clickDetailStickerToSend,
            ),
        },
        aiVoice: {
            enabled: asBool(av.enabled, base.aiVoice.enabled),
        },
        profileLike: {
            enabled: asBool(pl.enabled, base.profileLike.enabled),
            defaultCount: asLikeCount(pl.defaultCount, base.profileLike.defaultCount),
            enableMemberListAvatar: asBool(
                pl.enableMemberListAvatar,
                base.profileLike.enableMemberListAvatar,
            ),
        },
        groupTools: {
            enabled: asBool(gt.enabled, base.groupTools.enabled),
            toolbarButton: asBool(gt.toolbarButton, base.groupTools.toolbarButton),
            headerClockInButton: asBool(
                gt.headerClockInButton,
                base.groupTools.headerClockInButton,
            ),
            floatingTodoBanner: asBool(
                gt.floatingTodoBanner,
                base.groupTools.floatingTodoBanner,
            ),
            contextMenuSetTodo: asBool(
                gt.contextMenuSetTodo,
                base.groupTools.contextMenuSetTodo,
            ),
            dataCenter: asBool(gt.dataCenter, base.groupTools.dataCenter),
            universalBlacklist: asBool(
                gt.universalBlacklist,
                base.groupTools.universalBlacklist,
            ),
            contextMenuBlacklist: asBool(
                gt.contextMenuBlacklist,
                base.groupTools.contextMenuBlacklist,
            ),
            groupPoll: asBool(gt.groupPoll, base.groupTools.groupPoll),
        },
        messageInspector: {
            enabled: asBool(mi.enabled, base.messageInspector.enabled),
        },
        mediaTools: {
            enabled: asBool(mt.enabled, base.mediaTools.enabled),
            contextMenuFileUrl: asBool(
                mt.contextMenuFileUrl,
                base.mediaTools.contextMenuFileUrl,
            ),
            contextMenuVoiceTools: asBool(
                mt.contextMenuVoiceTools,
                base.mediaTools.contextMenuVoiceTools,
            ),
            preferShortVideo: asBool(
                mt.preferShortVideo,
                base.mediaTools.preferShortVideo,
            ),
            shortVideoMaxSizeMB: asClampedInt(
                mt.shortVideoMaxSizeMB,
                base.mediaTools.shortVideoMaxSizeMB,
                5,
                500,
            ),
            fixNonStandardVoice: asBool(
                mt.fixNonStandardVoice,
                base.mediaTools.fixNonStandardVoice,
            ),
        },
        forwardBuilder: {
            enabled: asBool(fb.enabled, base.forwardBuilder.enabled),
            fixForwardAvatar: asBool(
                fb.fixForwardAvatar,
                base.forwardBuilder.fixForwardAvatar,
            ),
        },
        keywordAlert: {
            enabled: asBool(ka.enabled, base.keywordAlert.enabled),
            groupIds: asStringList(ka.groupIds, base.keywordAlert.groupIds, {
                numericOnly: true,
            }),
            keywords: asStringList(ka.keywords, base.keywordAlert.keywords),
            watchUins: asStringList(ka.watchUins, base.keywordAlert.watchUins, {
                numericOnly: true,
            }),
            cooldownSeconds: asClampedInt(
                ka.cooldownSeconds,
                base.keywordAlert.cooldownSeconds,
                0,
                3600,
            ),
            systemNotification: asBool(
                ka.systemNotification,
                base.keywordAlert.systemNotification,
            ),
            inAppToast: asBool(ka.inAppToast, base.keywordAlert.inAppToast),
        },
        qzoneRecom: {
            enabled: asBool(qr.enabled, base.qzoneRecom.enabled),
            replaceNativeEntry: asBool(
                qr.replaceNativeEntry,
                base.qzoneRecom.replaceNativeEntry,
            ),
            sidebarButton: asBool(qr.sidebarButton, base.qzoneRecom.sidebarButton),
            defaultTab: asQzoneDefaultTab(qr.defaultTab, base.qzoneRecom.defaultTab),
            avatarContextMenu: asBool(
                qr.avatarContextMenu,
                base.qzoneRecom.avatarContextMenu,
            ),
            filterAds: asBool(qr.filterAds, base.qzoneRecom.filterAds),
            autoLoadMore: asBool(qr.autoLoadMore, base.qzoneRecom.autoLoadMore),
        },
        linkCards: {
            enabled: asBool(lc.enabled, base.linkCards.enabled),
            hideNativePreview: asBool(
                lc.hideNativePreview,
                base.linkCards.hideNativePreview,
            ),
            proxyAddress: typeof lc.proxyAddress === "string"
                ? lc.proxyAddress.trim()
                : base.linkCards.proxyAddress,
            providers: asBooleanRecord(lc.providers, base.linkCards.providers),
        },
        templateCards: {
            enabled: asBool(tc.enabled, base.templateCards.enabled),
            takeoverCommonCards: asBool(
                tc.takeoverCommonCards,
                base.templateCards.takeoverCommonCards,
            ),
            fallbackUnsupportedArk: asBool(
                tc.fallbackUnsupportedArk,
                base.templateCards.fallbackUnsupportedArk,
            ),
            liveUpdate: asBool(tc.liveUpdate, base.templateCards.liveUpdate),
        },
        superQQShow: {
            enabled: asBool(sqs.enabled, base.superQQShow.enabled),
            replaceChatAvatar: asBool(
                sqs.replaceChatAvatar,
                base.superQQShow.replaceChatAvatar,
            ),
            animateChatAvatar: asBool(
                sqs.animateChatAvatar,
                base.superQQShow.animateChatAvatar,
            ),
            clickChatAvatarToOpen: asBool(
                sqs.clickChatAvatarToOpen,
                base.superQQShow.clickChatAvatarToOpen,
            ),
            avatarContextMenu: asBool(
                sqs.avatarContextMenu,
                base.superQQShow.avatarContextMenu,
            ),
            sidebarButton: asBool(
                sqs.sidebarButton,
                base.superQQShow.sidebarButton,
            ),
            autoPlayAnimation: asBool(
                sqs.autoPlayAnimation,
                base.superQQShow.autoPlayAnimation,
            ),
        },
        synthId: {
            enabled: asBool(sid.enabled, base.synthId.enabled),
            contextMenuDetect: asBool(
                sid.contextMenuDetect,
                base.synthId.contextMenuDetect,
            ),
            proxyAddress: typeof sid.proxyAddress === "string"
                ? sid.proxyAddress.trim()
                : base.synthId.proxyAddress,
        },
        floatingUi: {
            dockEdge: asDockEdge(fui.dockEdge, base.floatingUi.dockEdge),
            defaultPlacement: asWindowPlacement(
                fui.defaultPlacement,
                base.floatingUi.defaultPlacement,
            ),
            foldContextMenu: asBool(
                fui.foldContextMenu,
                base.floatingUi.foldContextMenu,
            ),
            contextMenuPinned: asBooleanRecord(
                fui.contextMenuPinned,
                base.floatingUi.contextMenuPinned,
            ),
        },
    };
}
