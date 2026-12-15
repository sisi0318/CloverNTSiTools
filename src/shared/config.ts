import type { MarketEmojiClickMode, MarketEmojiPlatformMode } from "./constants";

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
}

export interface MessageInspectorConfig {
    enabled: boolean;
}

export interface MediaToolsConfig {
    enabled: boolean;
    contextMenuFileUrl: boolean;
    contextMenuVoiceTools: boolean;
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

export interface QzoneRecomConfig {
    enabled: boolean;
    sidebarButton: boolean;
    filterAds: boolean;
    autoLoadMore: boolean;
}

export interface LinkCardsConfig {
    enabled: boolean;
    hideNativePreview: boolean;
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
    },
    messageInspector: {
        enabled: true,
    },
    mediaTools: {
        enabled: true,
        contextMenuFileUrl: true,
        contextMenuVoiceTools: true,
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
        sidebarButton: true,
        filterAds: true,
        autoLoadMore: true,
    },
    linkCards: {
        enabled: true,
        hideNativePreview: true,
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
    const n = Number(value);
    if (!Number.isFinite(n)) {
        return fallback;
    }
    return Math.max(min, Math.min(max, Math.trunc(n)));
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
            sidebarButton: asBool(qr.sidebarButton, base.qzoneRecom.sidebarButton),
            filterAds: asBool(qr.filterAds, base.qzoneRecom.filterAds),
            autoLoadMore: asBool(qr.autoLoadMore, base.qzoneRecom.autoLoadMore),
        },
        linkCards: {
            enabled: asBool(lc.enabled, base.linkCards.enabled),
            hideNativePreview: asBool(
                lc.hideNativePreview,
                base.linkCards.hideNativePreview,
            ),
        },
    };
}
