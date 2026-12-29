import type {
    AddMarketEmojiRequest,
    AddMarketEmojiResult,
    AddQzoneGuestbookMsgRequest,
    BatchGetGroupMemberBadgesRequest,
    BatchGetGroupMemberBadgesResult,
    BlockQzoneUserRequest,
    CloseGroupPollRequest,
    CommentQzoneFeedRequest,
    CommentQzoneFeedResult,
    CommentQzoneIntimateFeedRequest,
    CopyQzoneImageRequest,
    CopyQzoneImageResult,
    CreateGroupAlbumRequest,
    CreateGroupAlbumResult,
    CreateGroupPollRequest,
    CreateGroupPollResult,
    DetectImageViewersResult,
    DeepPartial,
    DeleteGroupAlbumRequest,
    DeleteGroupAlbumResult,
    DeleteQzoneCommentRequest,
    DoQzoneTapRequest,
    DownloadLocalMarketEmojiRequest,
    DownloadLocalMarketEmojiResult,
    ExportVoiceAudioRequest,
    ExportVoiceAudioResult,
    FavQzoneFeedRequest,
    FollowQzoneUserRequest,
    ForwardQzoneFeedRequest,
    GenericLinkPreviewCardData,
    GetAiCharactersRequest,
    GetAiCharactersResult,
    GetBlacklistRequest,
    GetFileDownloadUrlRequest,
    GetFileDownloadUrlResult,
    GetGroupAlbumMediasRequest,
    GetGroupAlbumMediasResult,
    GetGroupAlbumsRequest,
    GetGroupAlbumsResult,
    GetGroupDataCenterGroupsResult,
    GetGroupDataCenterStatsRequest,
    GetGroupDataCenterStatsResult,
    GetGroupEssenceRequest,
    GetGroupEssenceResult,
    GetGroupInactiveMembersRequest,
    GetGroupInactiveMembersResult,
    GetGroupMemberOptionsRequest,
    GetGroupMemberOptionsResult,
    GetGroupOverviewRequest,
    GetGroupOverviewResult,
    GetGroupPollDetailRequest,
    GetGroupPollDetailResult,
    GetGroupPollVotersRequest,
    GetGroupPollVotersResult,
    GetGroupTodoRequest,
    GetGroupTodoResult,
    GetMarketEmojiDetailRequest,
    GetMarketEmojiDetailResult,
    GetPokeSettingsResult,
    GetQzoneAuthorFeedsRequest,
    GetQzoneAuthorFeedsResult,
    GetQzoneContributeFeedsRequest,
    GetQzoneContributeFeedsResult,
    GetQzoneFeedDetailRequest,
    GetQzoneFeedDetailResult,
    GetQzoneFollowListRequest,
    GetQzoneFollowListResult,
    GetQzoneFollowSummaryResult,
    GetQzoneGuestbookRequest,
    GetQzoneGuestbookResult,
    GetQzoneIntimateAlbumMediasRequest,
    GetQzoneIntimateAlbumMediasResult,
    GetQzoneIntimateAlbumsRequest,
    GetQzoneIntimateAlbumsResult,
    GetQzoneIntimateFeedsRequest,
    GetQzoneIntimateFeedsResult,
    GetQzoneIntimateHeadRequest,
    GetQzoneIntimateHeadResult,
    GetQzoneIntimateSpacesResult,
    GetQzoneMemoryMomentsRequest,
    GetQzoneMemoryMomentsResult,
    GetQzoneRecomFeedsRequest,
    GetQzoneRecomFeedsResult,
    GetQzoneTagFeedsRequest,
    GetQzoneTagFeedsResult,
    GetQzoneTaptapListRequest,
    GetQzoneTaptapListResult,
    GetTemplateMsgTemplatesResult,
    GetUniversalBlacklistResult,
    GitHubActionResult,
    GitHubLinkSettings,
    GroupAdminActionResult,
    GroupAdminKickRequest,
    GroupAdminMuteRequest,
    GroupBadgesInvalidatedEvent,
    GroupClockInRequest,
    GroupClockInResult,
    GroupPollActionResult,
    GroupTodoMutationRequest,
    GroupTodoMutationResult,
    InspectMessageEnrichResult,
    InspectMessageRequest,
    KeywordAlertEventPayload,
    KeywordAlertInboxSnapshot,
    LikeQzoneFeedRequest,
    LikeQzoneFeedResult,
    LikeQzoneIntimateFeedRequest,
    LinkPreviewActionResult,
    LinkPreviewFetchResult,
    LinkPreviewImageRequest,
    LinkPreviewImageResult,
    LinkPreviewProviderMeta,
    LinkPreviewRequest,
    LocalMarketEmojiPack,
    MarkKeywordAlertReadRequest,
    MutateGroupEssenceRequest,
    MutateGroupEssenceResult,
    MutateUniversalBlacklistRequest,
    MutateUniversalBlacklistResult,
    OwnedMarketEmojiListResult,
    PickAudioFileResult,
    PickImageViewerExecutableResult,
    PluginStatus,
    PromoteGroupBlacklistRequest,
    PublishQzoneMoodRequest,
    PublishQzoneMoodResult,
    QueryQzoneSuperResRequest,
    QueryQzoneSuperResResult,
    QzoneActionResult,
    RefreshTemplateCardDataRequest,
    RefreshTemplateCardDataResult,
    RemoveLocalMarketEmojiRequest,
    RemoveLocalMarketEmojiResult,
    RemoveMarketEmojiRequest,
    RemoveMarketEmojiResult,
    ReportQzoneDislikeRequest,
    SaveQzoneMediaRequest,
    SaveQzoneMediaResult,
    SearchQzoneTagsRequest,
    SearchQzoneTagsResult,
    ResolveTemplateMemberNickRequest,
    ResolveTemplateMemberNickResult,
    RevokeGroupPollVoteRequest,
    SendCustomVoiceRequest,
    SendCustomVoiceResult,
    SendForwardNodesRequest,
    SendForwardNodesResult,
    SendGroupAiVoiceRequest,
    SendGroupAiVoiceResult,
    SendMarketEmojiRequest,
    SendMarketEmojiResult,
    SendPokeRequest,
    SendPokeResult,
    SendProfileLikeRequest,
    SendProfileLikeResult,
    SetGroupTodoRequest,
    SetPokeSettingsRequest,
    SetPokeSettingsResult,
    SetQzoneFeedContributeRequest,
    SetQzoneRcmdSwitchRequest,
    SetSpecialTitleRequest,
    SetSpecialTitleResult,
    ShortVideoStatusEventPayload,
    StartQzoneSuperResRequest,
    StartQzoneSuperResResult,
    SiToolsConfig,
    SpecialTitleMemberContext,
    SpecialTitleMemberRequest,
    SubmitGroupPollVoteRequest,
    SuperQQShow2DBundleRequest,
    SuperQQShow2DBundleResult,
    SuperQQShowBatchAioAvatarsRequest,
    SuperQQShowBatchAioAvatarsResult,
    SuperQQShowCacheStatsResult,
    SuperQQShowImageRequest,
    SuperQQShowImageResult,
    SuperQQShowProfileRequest,
    SuperQQShowProfileResult,
    SynthIdActionResult,
    SynthIdDetectLocalFileRequest,
    SynthIdDetectMessageRequest,
    SynthIdDetectResult,
    SynthIdSaveCredentialsRequest,
    SynthIdSettingsStatus,
    TestImageViewerResult,
    TranslateVoiceRequest,
    TranslateVoiceResult,
    UpvoteQzoneFeedRequest,
    UpvoteQzoneFeedResult,
} from "../shared";

import { bridge, log } from "clover:renderer";
import { BRIDGE_RPC, BRIDGE_STREAM, PLUGIN_NAME } from "../shared";

export const rendererLog = log(PLUGIN_NAME);

const pluginBridge = bridge.plugin(PLUGIN_NAME);

// 复用单条配置变更流，避免设置页每次开关都调用 pluginBridge.subscribe 导致 CloverCore 清理数组累积
const configStreamListeners = new Set<(cfg: SiToolsConfig) => void>();
let configStreamUnsub: (() => void) | null = null;
let configStreamPending: Promise<void> | null = null;
let configStreamGen = 0;

function ensureConfigStreamConnected(): Promise<void> {
    if (configStreamUnsub) {
        return Promise.resolve();
    }
    if (configStreamPending) {
        return configStreamPending;
    }
    const gen = ++configStreamGen;
    configStreamPending = pluginBridge.subscribe<SiToolsConfig>(
        BRIDGE_STREAM.CONFIG_CHANGED,
        batch => {
            const latest = batch[batch.length - 1];
            if (!latest) {
                return;
            }
            for (const listener of [...configStreamListeners]) {
                try {
                    listener(latest);
                }
                catch {}
            }
        },
    ).then(unsub => {
        configStreamPending = null;
        if (gen !== configStreamGen || configStreamListeners.size === 0) {
            try {
                unsub();
            }
            catch {}
            return;
        }
        configStreamUnsub = unsub;
    }).catch(err => {
        configStreamPending = null;
        throw err;
    });
    return configStreamPending;
}

function releaseConfigStreamIfUnused(): void {
    if (configStreamListeners.size > 0) {
        return;
    }
    configStreamGen += 1;
    configStreamPending = null;
    if (configStreamUnsub) {
        const unsub = configStreamUnsub;
        configStreamUnsub = null;
        try {
            unsub();
        }
        catch {}
    }
}

export function disposeRendererBridge(): void {
    configStreamListeners.clear();
    releaseConfigStreamIfUnused();
}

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

    bypassShortVideoOnce(): Promise<{ ok: boolean }> {
        return pluginBridge.call<{ ok: boolean }>(
            BRIDGE_RPC.BYPASS_SHORT_VIDEO_ONCE,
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

    getGroupDataCenterGroups(): Promise<GetGroupDataCenterGroupsResult> {
        return pluginBridge.call<GetGroupDataCenterGroupsResult>(
            BRIDGE_RPC.GET_GROUP_DATA_CENTER_GROUPS,
        );
    },

    getGroupDataCenterStats(
        req?: GetGroupDataCenterStatsRequest,
    ): Promise<GetGroupDataCenterStatsResult> {
        return pluginBridge.call<GetGroupDataCenterStatsResult>(
            BRIDGE_RPC.GET_GROUP_DATA_CENTER_STATS,
            req ?? {},
        );
    },

    getUniversalBlacklist(
        req?: GetBlacklistRequest,
    ): Promise<GetUniversalBlacklistResult> {
        return pluginBridge.call<GetUniversalBlacklistResult>(
            BRIDGE_RPC.GET_UNIVERSAL_BLACKLIST,
            req ?? {},
        );
    },

    addUniversalBlacklist(
        req: MutateUniversalBlacklistRequest,
    ): Promise<MutateUniversalBlacklistResult> {
        return pluginBridge.call<MutateUniversalBlacklistResult>(
            BRIDGE_RPC.ADD_UNIVERSAL_BLACKLIST,
            req,
        );
    },

    removeUniversalBlacklist(
        req: MutateUniversalBlacklistRequest,
    ): Promise<MutateUniversalBlacklistResult> {
        return pluginBridge.call<MutateUniversalBlacklistResult>(
            BRIDGE_RPC.REMOVE_UNIVERSAL_BLACKLIST,
            req,
        );
    },

    promoteGroupBlacklistToUniversal(
        req: PromoteGroupBlacklistRequest,
    ): Promise<MutateUniversalBlacklistResult> {
        return pluginBridge.call<MutateUniversalBlacklistResult>(
            BRIDGE_RPC.PROMOTE_GROUP_BLACKLIST_TO_UNIVERSAL,
            req,
        );
    },

    getGroupMemberOptions(
        req: GetGroupMemberOptionsRequest,
    ): Promise<GetGroupMemberOptionsResult> {
        return pluginBridge.call<GetGroupMemberOptionsResult>(
            BRIDGE_RPC.GET_GROUP_MEMBER_OPTIONS,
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

    getQzoneFriendFeeds(
        req?: GetQzoneRecomFeedsRequest,
    ): Promise<GetQzoneRecomFeedsResult> {
        return pluginBridge.call<GetQzoneRecomFeedsResult>(
            BRIDGE_RPC.GET_QZONE_FRIEND_FEEDS,
            req ?? {},
        );
    },

    getQzoneAuthorFeeds(
        req: GetQzoneAuthorFeedsRequest,
    ): Promise<GetQzoneAuthorFeedsResult> {
        return pluginBridge.call<GetQzoneAuthorFeedsResult>(
            BRIDGE_RPC.GET_QZONE_AUTHOR_FEEDS,
            req,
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

    upvoteQzoneFeed(
        req: UpvoteQzoneFeedRequest,
    ): Promise<UpvoteQzoneFeedResult> {
        return pluginBridge.call<UpvoteQzoneFeedResult>(
            BRIDGE_RPC.UPVOTE_QZONE_FEED,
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

    deleteQzoneComment(
        req: DeleteQzoneCommentRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.DELETE_QZONE_COMMENT,
            req,
        );
    },

    forwardQzoneFeed(
        req: ForwardQzoneFeedRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.FORWARD_QZONE_FEED,
            req,
        );
    },

    favQzoneFeed(
        req: FavQzoneFeedRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.FAV_QZONE_FEED,
            req,
        );
    },

    publishQzoneMood(
        req: PublishQzoneMoodRequest,
    ): Promise<PublishQzoneMoodResult> {
        return pluginBridge.call<PublishQzoneMoodResult>(
            BRIDGE_RPC.PUBLISH_QZONE_MOOD,
            req,
        );
    },

    followQzoneUser(
        req: FollowQzoneUserRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.FOLLOW_QZONE_USER,
            req,
        );
    },

    blockQzoneUser(
        req: BlockQzoneUserRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.BLOCK_QZONE_USER,
            req,
        );
    },

    getQzoneFollowList(
        req: GetQzoneFollowListRequest,
    ): Promise<GetQzoneFollowListResult> {
        return pluginBridge.call<GetQzoneFollowListResult>(
            BRIDGE_RPC.GET_QZONE_FOLLOW_LIST,
            req,
        );
    },

    getQzoneFollowSummary(): Promise<GetQzoneFollowSummaryResult> {
        return pluginBridge.call<GetQzoneFollowSummaryResult>(
            BRIDGE_RPC.GET_QZONE_FOLLOW_SUMMARY,
        );
    },

    reportQzoneDislike(
        req: ReportQzoneDislikeRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.REPORT_QZONE_DISLIKE,
            req,
        );
    },

    setQzoneRcmdSwitch(
        req: SetQzoneRcmdSwitchRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.SET_QZONE_RCMD_SWITCH,
            req,
        );
    },

    getQzoneContributeFeeds(
        req?: GetQzoneContributeFeedsRequest,
    ): Promise<GetQzoneContributeFeedsResult> {
        return pluginBridge.call<GetQzoneContributeFeedsResult>(
            BRIDGE_RPC.GET_QZONE_CONTRIBUTE_FEEDS,
            req ?? {},
        );
    },

    setQzoneFeedContribute(
        req: SetQzoneFeedContributeRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.SET_QZONE_FEED_CONTRIBUTE,
            req,
        );
    },

    getQzoneMemoryMoments(
        req?: GetQzoneMemoryMomentsRequest,
    ): Promise<GetQzoneMemoryMomentsResult> {
        return pluginBridge.call<GetQzoneMemoryMomentsResult>(
            BRIDGE_RPC.GET_QZONE_MEMORY_MOMENTS,
            req ?? {},
        );
    },

    getQzoneGuestbook(
        req?: GetQzoneGuestbookRequest,
    ): Promise<GetQzoneGuestbookResult> {
        return pluginBridge.call<GetQzoneGuestbookResult>(
            BRIDGE_RPC.GET_QZONE_GUESTBOOK,
            req ?? {},
        );
    },

    addQzoneGuestbookMsg(
        req: AddQzoneGuestbookMsgRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.ADD_QZONE_GUESTBOOK_MSG,
            req,
        );
    },

    getQzoneTaptapList(
        req?: GetQzoneTaptapListRequest,
    ): Promise<GetQzoneTaptapListResult> {
        return pluginBridge.call<GetQzoneTaptapListResult>(
            BRIDGE_RPC.GET_QZONE_TAPTAP_LIST,
            req ?? {},
        );
    },

    doQzoneTap(
        req: DoQzoneTapRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.DO_QZONE_TAP,
            req,
        );
    },

    getQzoneIntimateSpaces(): Promise<GetQzoneIntimateSpacesResult> {
        return pluginBridge.call<GetQzoneIntimateSpacesResult>(
            BRIDGE_RPC.GET_QZONE_INTIMATE_SPACES,
        );
    },

    getQzoneIntimateHead(
        req: GetQzoneIntimateHeadRequest,
    ): Promise<GetQzoneIntimateHeadResult> {
        return pluginBridge.call<GetQzoneIntimateHeadResult>(
            BRIDGE_RPC.GET_QZONE_INTIMATE_HEAD,
            req,
        );
    },

    getQzoneIntimateFeeds(
        req: GetQzoneIntimateFeedsRequest,
    ): Promise<GetQzoneIntimateFeedsResult> {
        return pluginBridge.call<GetQzoneIntimateFeedsResult>(
            BRIDGE_RPC.GET_QZONE_INTIMATE_FEEDS,
            req,
        );
    },

    getQzoneIntimateAlbums(
        req: GetQzoneIntimateAlbumsRequest,
    ): Promise<GetQzoneIntimateAlbumsResult> {
        return pluginBridge.call<GetQzoneIntimateAlbumsResult>(
            BRIDGE_RPC.GET_QZONE_INTIMATE_ALBUMS,
            req,
        );
    },

    getQzoneIntimateAlbumMedias(
        req: GetQzoneIntimateAlbumMediasRequest,
    ): Promise<GetQzoneIntimateAlbumMediasResult> {
        return pluginBridge.call<GetQzoneIntimateAlbumMediasResult>(
            BRIDGE_RPC.GET_QZONE_INTIMATE_ALBUM_MEDIAS,
            req,
        );
    },

    likeQzoneIntimateFeed(
        req: LikeQzoneIntimateFeedRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.LIKE_QZONE_INTIMATE_FEED,
            req,
        );
    },

    commentQzoneIntimateFeed(
        req: CommentQzoneIntimateFeedRequest,
    ): Promise<QzoneActionResult> {
        return pluginBridge.call<QzoneActionResult>(
            BRIDGE_RPC.COMMENT_QZONE_INTIMATE_FEED,
            req,
        );
    },

    getQzoneTagFeeds(
        req: GetQzoneTagFeedsRequest,
    ): Promise<GetQzoneTagFeedsResult> {
        return pluginBridge.call<GetQzoneTagFeedsResult>(
            BRIDGE_RPC.GET_QZONE_TAG_FEEDS,
            req,
        );
    },

    searchQzoneTags(
        req?: SearchQzoneTagsRequest,
    ): Promise<SearchQzoneTagsResult> {
        return pluginBridge.call<SearchQzoneTagsResult>(
            BRIDGE_RPC.SEARCH_QZONE_TAGS,
            req ?? {},
        );
    },

    startQzoneSuperRes(
        req: StartQzoneSuperResRequest,
    ): Promise<StartQzoneSuperResResult> {
        return pluginBridge.call<StartQzoneSuperResResult>(
            BRIDGE_RPC.START_QZONE_SUPER_RES,
            req,
        );
    },

    queryQzoneSuperRes(
        req: QueryQzoneSuperResRequest,
    ): Promise<QueryQzoneSuperResResult> {
        return pluginBridge.call<QueryQzoneSuperResResult>(
            BRIDGE_RPC.QUERY_QZONE_SUPER_RES,
            req,
        );
    },

    copyQzoneImage(
        req: CopyQzoneImageRequest,
    ): Promise<CopyQzoneImageResult> {
        return pluginBridge.call<CopyQzoneImageResult>(
            BRIDGE_RPC.COPY_QZONE_IMAGE,
            req,
        );
    },

    saveQzoneMedia(
        req: SaveQzoneMediaRequest,
    ): Promise<SaveQzoneMediaResult> {
        return pluginBridge.call<SaveQzoneMediaResult>(
            BRIDGE_RPC.SAVE_QZONE_MEDIA,
            req,
        );
    },

    openExternalUrl(url: string): Promise<{ ok: boolean; error?: string }> {
        return pluginBridge.call<{ ok: boolean; error?: string }>(
            BRIDGE_RPC.OPEN_EXTERNAL_URL,
            url,
        );
    },

    listLinkPreviewProviders(): Promise<LinkPreviewProviderMeta[]> {
        return pluginBridge.call<LinkPreviewProviderMeta[]>(
            BRIDGE_RPC.LIST_LINK_PREVIEW_PROVIDERS,
        );
    },

    previewLink(
        req: LinkPreviewRequest,
    ): Promise<LinkPreviewFetchResult<GenericLinkPreviewCardData>> {
        return pluginBridge.call<LinkPreviewFetchResult<GenericLinkPreviewCardData>>(
            BRIDGE_RPC.PREVIEW_LINK,
            req,
        );
    },

    fetchLinkPreviewImage(
        req: LinkPreviewImageRequest,
    ): Promise<LinkPreviewImageResult> {
        return pluginBridge.call<LinkPreviewImageResult>(
            BRIDGE_RPC.FETCH_LINK_PREVIEW_IMAGE,
            req,
        );
    },

    setLinkPreviewProxy(address: string): Promise<LinkPreviewActionResult> {
        return pluginBridge.call<LinkPreviewActionResult>(
            BRIDGE_RPC.SET_LINK_PREVIEW_PROXY,
            address,
        );
    },

    getGithubLinkSettings(): Promise<GitHubLinkSettings> {
        return pluginBridge.call<GitHubLinkSettings>(
            BRIDGE_RPC.GET_GITHUB_LINK_SETTINGS,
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

    getSynthIdSettings(): Promise<SynthIdSettingsStatus> {
        return pluginBridge.call<SynthIdSettingsStatus>(
            BRIDGE_RPC.GET_SYNTHID_SETTINGS,
        );
    },

    saveSynthIdCredentials(
        req: SynthIdSaveCredentialsRequest,
    ): Promise<SynthIdActionResult> {
        return pluginBridge.call<SynthIdActionResult>(
            BRIDGE_RPC.SAVE_SYNTHID_CREDENTIALS,
            req,
        );
    },

    clearSynthIdCredentials(): Promise<SynthIdActionResult> {
        return pluginBridge.call<SynthIdActionResult>(
            BRIDGE_RPC.CLEAR_SYNTHID_CREDENTIALS,
        );
    },

    refreshSynthIdToken(): Promise<SynthIdActionResult> {
        return pluginBridge.call<SynthIdActionResult>(
            BRIDGE_RPC.REFRESH_SYNTHID_TOKEN,
        );
    },

    setSynthIdProxy(address: string): Promise<SynthIdActionResult> {
        return pluginBridge.call<SynthIdActionResult>(
            BRIDGE_RPC.SET_SYNTHID_PROXY,
            address,
        );
    },

    clearSynthIdCache(): Promise<SynthIdActionResult> {
        return pluginBridge.call<SynthIdActionResult>(
            BRIDGE_RPC.CLEAR_SYNTHID_CACHE,
        );
    },

    detectSynthIdMessage(
        req: SynthIdDetectMessageRequest,
    ): Promise<SynthIdDetectResult> {
        return pluginBridge.call<SynthIdDetectResult>(
            BRIDGE_RPC.DETECT_SYNTHID_MESSAGE,
            req,
        );
    },

    detectSynthIdLocalFile(
        req?: SynthIdDetectLocalFileRequest,
    ): Promise<SynthIdDetectResult> {
        return pluginBridge.call<SynthIdDetectResult>(
            BRIDGE_RPC.DETECT_SYNTHID_LOCAL_FILE,
            req ?? {},
        );
    },

    createGroupPoll(
        req: CreateGroupPollRequest,
    ): Promise<CreateGroupPollResult> {
        return pluginBridge.call<CreateGroupPollResult>(
            BRIDGE_RPC.CREATE_GROUP_POLL,
            req,
        );
    },

    getGroupPollDetail(
        req: GetGroupPollDetailRequest,
    ): Promise<GetGroupPollDetailResult> {
        return pluginBridge.call<GetGroupPollDetailResult>(
            BRIDGE_RPC.GET_GROUP_POLL_DETAIL,
            req,
        );
    },

    submitGroupPollVote(
        req: SubmitGroupPollVoteRequest,
    ): Promise<GroupPollActionResult> {
        return pluginBridge.call<GroupPollActionResult>(
            BRIDGE_RPC.SUBMIT_GROUP_POLL_VOTE,
            req,
        );
    },

    revokeGroupPollVote(
        req: RevokeGroupPollVoteRequest,
    ): Promise<GroupPollActionResult> {
        return pluginBridge.call<GroupPollActionResult>(
            BRIDGE_RPC.REVOKE_GROUP_POLL_VOTE,
            req,
        );
    },

    closeGroupPoll(
        req: CloseGroupPollRequest,
    ): Promise<GroupPollActionResult> {
        return pluginBridge.call<GroupPollActionResult>(
            BRIDGE_RPC.CLOSE_GROUP_POLL,
            req,
        );
    },

    getGroupPollVoters(
        req: GetGroupPollVotersRequest,
    ): Promise<GetGroupPollVotersResult> {
        return pluginBridge.call<GetGroupPollVotersResult>(
            BRIDGE_RPC.GET_GROUP_POLL_VOTERS,
            req,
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

    async subscribeConfig(
        onChange: (cfg: SiToolsConfig) => void,
    ): Promise<() => void> {
        configStreamListeners.add(onChange);
        try {
            await ensureConfigStreamConnected();
        }
        catch (err) {
            configStreamListeners.delete(onChange);
            releaseConfigStreamIfUnused();
            throw err;
        }
        let active = true;
        return () => {
            if (!active) {
                return;
            }
            active = false;
            configStreamListeners.delete(onChange);
            releaseConfigStreamIfUnused();
        };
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

    subscribeShortVideoStatus(
        onEvent: (event: ShortVideoStatusEventPayload) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<ShortVideoStatusEventPayload>(
            BRIDGE_STREAM.SHORT_VIDEO_STATUS,
            batch => {
                for (const item of batch) {
                    if (item && typeof item === "object") {
                        onEvent(item);
                    }
                }
            },
        );
    },

    getTemplateMsgTemplates(forceRefresh = false): Promise<GetTemplateMsgTemplatesResult> {
        return pluginBridge.call<GetTemplateMsgTemplatesResult>(
            BRIDGE_RPC.GET_TEMPLATE_MSG_TEMPLATES,
            { forceRefresh },
        );
    },

    refreshTemplateCardData(
        req: RefreshTemplateCardDataRequest,
    ): Promise<RefreshTemplateCardDataResult> {
        return pluginBridge.call<RefreshTemplateCardDataResult>(
            BRIDGE_RPC.REFRESH_TEMPLATE_CARD_DATA,
            req,
        );
    },

    resolveTemplateMemberNick(
        req: ResolveTemplateMemberNickRequest,
    ): Promise<ResolveTemplateMemberNickResult> {
        return pluginBridge.call<ResolveTemplateMemberNickResult>(
            BRIDGE_RPC.RESOLVE_TEMPLATE_MEMBER_NICK,
            req,
        );
    },

    getSuperQQShowProfile(
        req?: SuperQQShowProfileRequest,
    ): Promise<SuperQQShowProfileResult> {
        return pluginBridge.call<SuperQQShowProfileResult>(
            BRIDGE_RPC.GET_SUPER_QQSHOW_PROFILE,
            req ?? {},
        );
    },

    batchGetSuperQQShowAioAvatars(
        req: SuperQQShowBatchAioAvatarsRequest,
    ): Promise<SuperQQShowBatchAioAvatarsResult> {
        return pluginBridge.call<SuperQQShowBatchAioAvatarsResult>(
            BRIDGE_RPC.BATCH_GET_SUPER_QQSHOW_AIO_AVATARS,
            req,
        );
    },

    getSuperQQShow2DBundle(
        req: SuperQQShow2DBundleRequest,
    ): Promise<SuperQQShow2DBundleResult> {
        return pluginBridge.call<SuperQQShow2DBundleResult>(
            BRIDGE_RPC.GET_SUPER_QQSHOW_2D_BUNDLE,
            req,
        );
    },

    fetchSuperQQShowImage(
        req: SuperQQShowImageRequest,
    ): Promise<SuperQQShowImageResult> {
        return pluginBridge.call<SuperQQShowImageResult>(
            BRIDGE_RPC.FETCH_SUPER_QQSHOW_IMAGE,
            req,
        );
    },

    getSuperQQShowCacheStats(): Promise<SuperQQShowCacheStatsResult> {
        return pluginBridge.call<SuperQQShowCacheStatsResult>(
            BRIDGE_RPC.GET_SUPER_QQSHOW_CACHE_STATS,
        );
    },

    clearSuperQQShowCache(): Promise<SuperQQShowCacheStatsResult> {
        return pluginBridge.call<SuperQQShowCacheStatsResult>(
            BRIDGE_RPC.CLEAR_SUPER_QQSHOW_CACHE,
        );
    },

    /* ==================== #10 提醒收件箱 ==================== */
    getKeywordAlertInbox(): Promise<KeywordAlertInboxSnapshot> {
        return pluginBridge.call<KeywordAlertInboxSnapshot>(
            BRIDGE_RPC.GET_KEYWORD_ALERT_INBOX,
        );
    },

    markKeywordAlertRead(req: MarkKeywordAlertReadRequest): Promise<KeywordAlertInboxSnapshot> {
        return pluginBridge.call<KeywordAlertInboxSnapshot>(
            BRIDGE_RPC.MARK_KEYWORD_ALERT_READ,
            req,
        );
    },

    clearKeywordAlertInbox(): Promise<KeywordAlertInboxSnapshot> {
        return pluginBridge.call<KeywordAlertInboxSnapshot>(
            BRIDGE_RPC.CLEAR_KEYWORD_ALERT_INBOX,
        );
    },

    subscribeKeywordAlertInbox(
        onSnapshot: (snap: KeywordAlertInboxSnapshot) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<KeywordAlertInboxSnapshot>(
            BRIDGE_STREAM.KEYWORD_ALERT_INBOX_CHANGED,
            batch => {
                const latest = batch[batch.length - 1];
                if (latest && Array.isArray(latest.items)) {
                    onSnapshot(latest);
                }
            },
        );
    },

    /* ==================== #8 群成员潜水排查 ==================== */
    getGroupInactiveMembers(
        req: GetGroupInactiveMembersRequest,
    ): Promise<GetGroupInactiveMembersResult> {
        return pluginBridge.call<GetGroupInactiveMembersResult>(
            BRIDGE_RPC.GET_GROUP_INACTIVE_MEMBERS,
            req,
        );
    },

    groupAdminKick(
        req: GroupAdminKickRequest,
    ): Promise<GroupAdminActionResult> {
        return pluginBridge.call<GroupAdminActionResult>(
            BRIDGE_RPC.GROUP_ADMIN_KICK,
            req,
        );
    },

    /* ==================== #2 自定义音频直发语音条 ==================== */
    pickAudioFile(): Promise<PickAudioFileResult> {
        return pluginBridge.call<PickAudioFileResult>(
            BRIDGE_RPC.PICK_AUDIO_FILE,
        );
    },

    sendCustomVoice(req: SendCustomVoiceRequest): Promise<SendCustomVoiceResult> {
        return pluginBridge.call<SendCustomVoiceResult>(
            BRIDGE_RPC.SEND_CUSTOM_VOICE,
            req,
        );
    },

    /* ==================== #5 拍一拍自定义文案 & 一键拍一拍 ==================== */
    sendPoke(req: SendPokeRequest): Promise<SendPokeResult> {
        return pluginBridge.call<SendPokeResult>(
            BRIDGE_RPC.SEND_POKE,
            req,
        );
    },

    getPokeSettings(): Promise<GetPokeSettingsResult> {
        return pluginBridge.call<GetPokeSettingsResult>(
            BRIDGE_RPC.GET_POKE_SETTINGS,
        );
    },

    setPokeSettings(req: SetPokeSettingsRequest): Promise<SetPokeSettingsResult> {
        return pluginBridge.call<SetPokeSettingsResult>(
            BRIDGE_RPC.SET_POKE_SETTINGS,
            req,
        );
    },

    /* ==================== #7 群精华消息 & 群相册 ==================== */
    getGroupEssenceMessages(
        req: GetGroupEssenceRequest,
    ): Promise<GetGroupEssenceResult> {
        return pluginBridge.call<GetGroupEssenceResult>(
            BRIDGE_RPC.GET_GROUP_ESSENCE_MESSAGES,
            req,
        );
    },

    mutateGroupEssenceMessage(
        req: MutateGroupEssenceRequest,
    ): Promise<MutateGroupEssenceResult> {
        return pluginBridge.call<MutateGroupEssenceResult>(
            BRIDGE_RPC.MUTATE_GROUP_ESSENCE_MESSAGE,
            req,
        );
    },

    getGroupAlbums(req: GetGroupAlbumsRequest): Promise<GetGroupAlbumsResult> {
        return pluginBridge.call<GetGroupAlbumsResult>(
            BRIDGE_RPC.GET_GROUP_ALBUMS,
            req,
        );
    },

    getGroupAlbumMedias(
        req: GetGroupAlbumMediasRequest,
    ): Promise<GetGroupAlbumMediasResult> {
        return pluginBridge.call<GetGroupAlbumMediasResult>(
            BRIDGE_RPC.GET_GROUP_ALBUM_MEDIAS,
            req,
        );
    },

    createGroupAlbum(req: CreateGroupAlbumRequest): Promise<CreateGroupAlbumResult> {
        return pluginBridge.call<CreateGroupAlbumResult>(
            BRIDGE_RPC.CREATE_GROUP_ALBUM,
            req,
        );
    },

    deleteGroupAlbum(req: DeleteGroupAlbumRequest): Promise<DeleteGroupAlbumResult> {
        return pluginBridge.call<DeleteGroupAlbumResult>(
            BRIDGE_RPC.DELETE_GROUP_ALBUM,
            req,
        );
    },

    /* ==================== 群聊徽章增强 ==================== */
    batchGetGroupMemberBadges(
        req: BatchGetGroupMemberBadgesRequest,
    ): Promise<BatchGetGroupMemberBadgesResult> {
        return pluginBridge.call<BatchGetGroupMemberBadgesResult>(
            BRIDGE_RPC.BATCH_GET_GROUP_MEMBER_BADGES,
            req,
        );
    },

    subscribeGroupBadgesInvalidated(
        onEvent: (event: GroupBadgesInvalidatedEvent) => void,
    ): Promise<() => void> {
        return pluginBridge.subscribe<GroupBadgesInvalidatedEvent>(
            BRIDGE_STREAM.GROUP_BADGES_INVALIDATED,
            batch => {
                for (const item of batch) {
                    if (item && typeof item === "object") {
                        onEvent(item);
                    }
                }
            },
        );
    },

    /* ==================== 第三方图片查看器替换 ==================== */
    bypassImageViewerOnce(): Promise<{ ok: boolean }> {
        return pluginBridge.call<{ ok: boolean }>(
            BRIDGE_RPC.BYPASS_IMAGE_VIEWER_ONCE,
        );
    },

    pickImageViewerExecutable(): Promise<PickImageViewerExecutableResult> {
        return pluginBridge.call<PickImageViewerExecutableResult>(
            BRIDGE_RPC.PICK_IMAGE_VIEWER_EXECUTABLE,
        );
    },

    detectExternalImageViewers(): Promise<DetectImageViewersResult> {
        return pluginBridge.call<DetectImageViewersResult>(
            BRIDGE_RPC.DETECT_EXTERNAL_IMAGE_VIEWERS,
        );
    },

    testExternalImageViewer(): Promise<TestImageViewerResult> {
        return pluginBridge.call<TestImageViewerResult>(
            BRIDGE_RPC.TEST_EXTERNAL_IMAGE_VIEWER,
        );
    },
};
