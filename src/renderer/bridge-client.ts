import type {
    AddMarketEmojiRequest,
    AddMarketEmojiResult,
    CommentQzoneFeedRequest,
    CommentQzoneFeedResult,
    DeepPartial,
    DownloadLocalMarketEmojiRequest,
    DownloadLocalMarketEmojiResult,
    ExportVoiceAudioRequest,
    ExportVoiceAudioResult,
    GetAiCharactersRequest,
    GetAiCharactersResult,
    GetFileDownloadUrlRequest,
    GetFileDownloadUrlResult,
    GetGroupOverviewRequest,
    GetGroupOverviewResult,
    GetGroupTodoRequest,
    GetGroupTodoResult,
    GetMarketEmojiDetailRequest,
    GetMarketEmojiDetailResult,
    GetQzoneFeedDetailRequest,
    GetQzoneFeedDetailResult,
    GetQzoneRecomFeedsRequest,
    GetQzoneRecomFeedsResult,
    GitHubActionResult,
    GitHubLinkSettings,
    GitHubLinkTarget,
    GitHubPreviewResult,
    GroupAdminActionResult,
    GroupAdminMuteRequest,
    GroupClockInRequest,
    GroupClockInResult,
    GroupTodoMutationRequest,
    GroupTodoMutationResult,
    InspectMessageEnrichResult,
    InspectMessageRequest,
    KeywordAlertEventPayload,
    LikeQzoneFeedRequest,
    LikeQzoneFeedResult,
    LocalMarketEmojiPack,
    OwnedMarketEmojiListResult,
    PluginStatus,
    RemoveLocalMarketEmojiRequest,
    RemoveLocalMarketEmojiResult,
    RemoveMarketEmojiRequest,
    RemoveMarketEmojiResult,
    SendForwardNodesRequest,
    SendForwardNodesResult,
    SendGroupAiVoiceRequest,
    SendGroupAiVoiceResult,
    SendMarketEmojiRequest,
    SendMarketEmojiResult,
    SendProfileLikeRequest,
    SendProfileLikeResult,
    SetGroupTodoRequest,
    SetSpecialTitleRequest,
    SetSpecialTitleResult,
    SiToolsConfig,
    SpecialTitleMemberContext,
    SpecialTitleMemberRequest,
    TranslateVoiceRequest,
    TranslateVoiceResult,
} from "../shared";

import { bridge, log } from "clover:renderer";
import { BRIDGE_RPC, BRIDGE_STREAM, PLUGIN_NAME } from "../shared";

export const rendererLog = log(PLUGIN_NAME);

const pluginBridge = bridge.plugin(PLUGIN_NAME);

export const siToolsApi = {
    getStatus(): Promise<PluginStatus> {
        return pluginBridge.call<PluginStatus>(BRIDGE_RPC.GET_STATUS);
    },

    getConfig(): Promise<SiToolsConfig> {
        return pluginBridge.call<SiToolsConfig>(BRIDGE_RPC.GET_CONFIG);
    },

    patchConfig(partial: DeepPartial<SiToolsConfig>): Promise<SiToolsConfig> {
        return pluginBridge.call<SiToolsConfig>(BRIDGE_RPC.PATCH_CONFIG, partial);
    },

    resetConfig(): Promise<SiToolsConfig> {
        return pluginBridge.call<SiToolsConfig>(BRIDGE_RPC.RESET_CONFIG);
    },

    getOwnedGroups(): Promise<string[]> {
        return pluginBridge.call<string[]>(BRIDGE_RPC.GET_OWNED_GROUPS);
    },

    getMemberSpecialTitle(
        req: SpecialTitleMemberRequest,
    ): Promise<SpecialTitleMemberContext> {
        return pluginBridge.call<SpecialTitleMemberContext>(
            BRIDGE_RPC.GET_MEMBER_SPECIAL_TITLE,
            req,
        );
    },

    setMemberSpecialTitle(
        req: SetSpecialTitleRequest,
    ): Promise<SetSpecialTitleResult> {
        return pluginBridge.call<SetSpecialTitleResult>(
            BRIDGE_RPC.SET_MEMBER_SPECIAL_TITLE,
            req,
        );
    },

    getMarketEmojiDetail(
        req: GetMarketEmojiDetailRequest,
    ): Promise<GetMarketEmojiDetailResult> {
        return pluginBridge.call<GetMarketEmojiDetailResult>(
            BRIDGE_RPC.GET_MARKET_EMOJI_DETAIL,
            req,
        );
    },

    getOwnedMarketEmojis(
        forceRefresh = false,
    ): Promise<OwnedMarketEmojiListResult> {
        return pluginBridge.call<OwnedMarketEmojiListResult>(
            BRIDGE_RPC.GET_OWNED_MARKET_EMOJIS,
            { forceRefresh },
        );
    },

    addMarketEmoji(
        req: AddMarketEmojiRequest,
    ): Promise<AddMarketEmojiResult> {
        return pluginBridge.call<AddMarketEmojiResult>(
            BRIDGE_RPC.ADD_MARKET_EMOJI,
            req,
        );
    },

    removeMarketEmoji(
        req: RemoveMarketEmojiRequest,
    ): Promise<RemoveMarketEmojiResult> {
        return pluginBridge.call<RemoveMarketEmojiResult>(
            BRIDGE_RPC.REMOVE_MARKET_EMOJI,
            req,
        );
    },

    getLocalMarketEmojis(): Promise<LocalMarketEmojiPack[]> {
        return pluginBridge.call<LocalMarketEmojiPack[]>(
            BRIDGE_RPC.GET_LOCAL_MARKET_EMOJIS,
        );
    },

    downloadLocalMarketEmoji(
        req: DownloadLocalMarketEmojiRequest,
    ): Promise<DownloadLocalMarketEmojiResult> {
        return pluginBridge.call<DownloadLocalMarketEmojiResult>(
            BRIDGE_RPC.DOWNLOAD_LOCAL_MARKET_EMOJI,
            req,
        );
    },

    removeLocalMarketEmoji(
        req: RemoveLocalMarketEmojiRequest,
    ): Promise<RemoveLocalMarketEmojiResult> {
        return pluginBridge.call<RemoveLocalMarketEmojiResult>(
            BRIDGE_RPC.REMOVE_LOCAL_MARKET_EMOJI,
            req,
        );
    },

    sendMarketEmoji(
        req: SendMarketEmojiRequest,
    ): Promise<SendMarketEmojiResult> {
        return pluginBridge.call<SendMarketEmojiResult>(
            BRIDGE_RPC.SEND_MARKET_EMOJI,
            req,
        );
    },

    getAiCharacters(
        req: GetAiCharactersRequest,
    ): Promise<GetAiCharactersResult> {
        return pluginBridge.call<GetAiCharactersResult>(
            BRIDGE_RPC.GET_AI_CHARACTERS,
            req,
        );
    },

    sendGroupAiVoice(
        req: SendGroupAiVoiceRequest,
    ): Promise<SendGroupAiVoiceResult> {
        return pluginBridge.call<SendGroupAiVoiceResult>(
            BRIDGE_RPC.SEND_GROUP_AI_VOICE,
            req,
        );
    },

    sendProfileLike(
        req: SendProfileLikeRequest,
    ): Promise<SendProfileLikeResult> {
        return pluginBridge.call<SendProfileLikeResult>(
            BRIDGE_RPC.SEND_PROFILE_LIKE,
            req,
        );
    },

    groupClockIn(
        req: GroupClockInRequest,
    ): Promise<GroupClockInResult> {
        return pluginBridge.call<GroupClockInResult>(
            BRIDGE_RPC.GROUP_CLOCK_IN,
            req,
        );
    },

    getGroupTodo(
        req: GetGroupTodoRequest,
    ): Promise<GetGroupTodoResult> {
        return pluginBridge.call<GetGroupTodoResult>(
            BRIDGE_RPC.GET_GROUP_TODO,
            req,
        );
    },

    setGroupTodo(
        req: SetGroupTodoRequest,
    ): Promise<GroupTodoMutationResult> {
        return pluginBridge.call<GroupTodoMutationResult>(
            BRIDGE_RPC.SET_GROUP_TODO,
            req,
        );
    },

    finishGroupTodo(
        req: GroupTodoMutationRequest,
    ): Promise<GroupTodoMutationResult> {
        return pluginBridge.call<GroupTodoMutationResult>(
            BRIDGE_RPC.FINISH_GROUP_TODO,
            req,
        );
    },

    removeGroupTodo(
        req: GroupTodoMutationRequest,
    ): Promise<GroupTodoMutationResult> {
        return pluginBridge.call<GroupTodoMutationResult>(
            BRIDGE_RPC.REMOVE_GROUP_TODO,
            req,
        );
    },

    inspectMessage(
        req: InspectMessageRequest,
    ): Promise<InspectMessageEnrichResult> {
        return pluginBridge.call<InspectMessageEnrichResult>(
            BRIDGE_RPC.INSPECT_MESSAGE,
            req,
        );
    },

    getFileDownloadUrl(
        req: GetFileDownloadUrlRequest,
    ): Promise<GetFileDownloadUrlResult> {
        return pluginBridge.call<GetFileDownloadUrlResult>(
            BRIDGE_RPC.GET_FILE_DOWNLOAD_URL,
            req,
        );
    },

    translateVoiceToText(
        req: TranslateVoiceRequest,
    ): Promise<TranslateVoiceResult> {
        return pluginBridge.call<TranslateVoiceResult>(
            BRIDGE_RPC.TRANSLATE_VOICE_TO_TEXT,
            req,
        );
    },

    exportVoiceAudio(
        req: ExportVoiceAudioRequest,
    ): Promise<ExportVoiceAudioResult> {
        return pluginBridge.call<ExportVoiceAudioResult>(
            BRIDGE_RPC.EXPORT_VOICE_AUDIO,
            req,
        );
    },

    sendForwardNodes(
        req: SendForwardNodesRequest,
    ): Promise<SendForwardNodesResult> {
        return pluginBridge.call<SendForwardNodesResult>(
            BRIDGE_RPC.SEND_FORWARD_NODES,
            req,
        );
    },

    getGroupOverview(
        req: GetGroupOverviewRequest,
    ): Promise<GetGroupOverviewResult> {
        return pluginBridge.call<GetGroupOverviewResult>(
            BRIDGE_RPC.GET_GROUP_OVERVIEW,
            req,
        );
    },

    groupAdminMute(
        req: GroupAdminMuteRequest,
    ): Promise<GroupAdminActionResult> {
        return pluginBridge.call<GroupAdminActionResult>(
            BRIDGE_RPC.GROUP_ADMIN_MUTE,
            req,
        );
    },

    testKeywordAlert(): Promise<{ ok: boolean; error?: string }> {
        return pluginBridge.call<{ ok: boolean; error?: string }>(
            BRIDGE_RPC.TEST_KEYWORD_ALERT,
        );
    },

    getQzoneRecomFeeds(
        req?: GetQzoneRecomFeedsRequest,
    ): Promise<GetQzoneRecomFeedsResult> {
        return pluginBridge.call<GetQzoneRecomFeedsResult>(
            BRIDGE_RPC.GET_QZONE_RECOM_FEEDS,
            req ?? {},
        );
    },

    getQzoneFeedDetail(
        req: GetQzoneFeedDetailRequest,
    ): Promise<GetQzoneFeedDetailResult> {
        return pluginBridge.call<GetQzoneFeedDetailResult>(
            BRIDGE_RPC.GET_QZONE_FEED_DETAIL,
            req,
        );
    },

    likeQzoneFeed(
        req: LikeQzoneFeedRequest,
    ): Promise<LikeQzoneFeedResult> {
        return pluginBridge.call<LikeQzoneFeedResult>(
            BRIDGE_RPC.LIKE_QZONE_FEED,
            req,
        );
    },

    commentQzoneFeed(
        req: CommentQzoneFeedRequest,
    ): Promise<CommentQzoneFeedResult> {
        return pluginBridge.call<CommentQzoneFeedResult>(
            BRIDGE_RPC.COMMENT_QZONE_FEED,
            req,
        );
    },

    openExternalUrl(url: string): Promise<{ ok: boolean; error?: string }> {
        return pluginBridge.call<{ ok: boolean; error?: string }>(
            BRIDGE_RPC.OPEN_EXTERNAL_URL,
            url,
        );
    },

    getGithubLinkSettings(): Promise<GitHubLinkSettings> {
        return pluginBridge.call<GitHubLinkSettings>(
            BRIDGE_RPC.GET_GITHUB_LINK_SETTINGS,
        );
    },

    previewGithubLink(
        target: GitHubLinkTarget,
        url: string,
        options?: { forceRefresh?: boolean },
    ): Promise<GitHubPreviewResult> {
        return pluginBridge.call<GitHubPreviewResult>(
            BRIDGE_RPC.PREVIEW_GITHUB_LINK,
            target,
            url,
            options ?? {},
        );
    },

    refreshGithubLink(
        target: GitHubLinkTarget,
        url: string,
    ): Promise<GitHubPreviewResult> {
        return pluginBridge.call<GitHubPreviewResult>(
            BRIDGE_RPC.REFRESH_GITHUB_LINK,
            target,
            url,
        );
    },

    testGithubToken(token: string): Promise<GitHubActionResult> {
        return pluginBridge.call<GitHubActionResult>(
            BRIDGE_RPC.TEST_GITHUB_TOKEN,
            token,
        );
    },

    saveGithubToken(token: string): Promise<GitHubActionResult> {
        return pluginBridge.call<GitHubActionResult>(
            BRIDGE_RPC.SAVE_GITHUB_TOKEN,
            token,
        );
    },

    clearGithubToken(): Promise<GitHubLinkSettings> {
        return pluginBridge.call<GitHubLinkSettings>(
            BRIDGE_RPC.CLEAR_GITHUB_TOKEN,
        );
    },

    setGithubEnhanced(enabled: boolean): Promise<GitHubLinkSettings> {
        return pluginBridge.call<GitHubLinkSettings>(
            BRIDGE_RPC.SET_GITHUB_ENHANCED,
            enabled,
        );
    },

    setGithubProxy(address: string): Promise<GitHubActionResult> {
        return pluginBridge.call<GitHubActionResult>(
            BRIDGE_RPC.SET_GITHUB_PROXY,
            address,
        );
    },

    subscribeGithubLinkSettings(
        onChange: (settings: GitHubLinkSettings) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<GitHubLinkSettings>(
            BRIDGE_STREAM.GITHUB_LINK_SETTINGS_CHANGED,
            batch => {
                const latest = batch[batch.length - 1];
                if (latest) {
                    onChange(latest);
                }
            },
        );
    },

    subscribeKeywordAlerts(
        onAlert: (payload: KeywordAlertEventPayload) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<KeywordAlertEventPayload>(
            BRIDGE_STREAM.KEYWORD_ALERT,
            batch => {
                for (const item of batch) {
                    if (item) {
                        onAlert(item);
                    }
                }
            },
        );
    },

    subscribeLocalMarketEmojis(
        onChange: (packs: LocalMarketEmojiPack[]) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<LocalMarketEmojiPack[]>(
            BRIDGE_STREAM.LOCAL_MARKET_EMOJIS_CHANGED,
            batch => {
                const latest = batch[batch.length - 1];
                if (Array.isArray(latest)) {
                    onChange(latest);
                }
            },
        );
    },

    subscribeConfig(
        onChange: (cfg: SiToolsConfig) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<SiToolsConfig>(
            BRIDGE_STREAM.CONFIG_CHANGED,
            batch => {
                const latest = batch[batch.length - 1];
                if (latest) {
                    onChange(latest);
                }
            },
        );
    },

    subscribeOwnedGroups(
        onChange: (groupIds: string[]) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<string[]>(
            BRIDGE_STREAM.OWNED_GROUPS_CHANGED,
            batch => {
                const latest = batch[batch.length - 1];
                if (Array.isArray(latest)) {
                    onChange(latest);
                }
            },
        );
    },
};
