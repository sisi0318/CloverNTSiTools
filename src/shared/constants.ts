export const PLUGIN_NAME = "CloverNTSiTools";
export const PLUGIN_VERSION = "0.1.0";

/** QQ 群专属头衔最大 UTF-8 字节长度（最多 6 个汉字） */
export const SPECIAL_TITLE_MAX_UTF8_BYTES = 18;

export const BRIDGE_RPC = {
    GET_STATUS: "getStatus",
    GET_CONFIG: "getConfig",
    PATCH_CONFIG: "patchConfig",
    RESET_CONFIG: "resetConfig",
    GET_OWNED_GROUPS: "getOwnedGroups",
    GET_MEMBER_SPECIAL_TITLE: "getMemberSpecialTitle",
    SET_MEMBER_SPECIAL_TITLE: "setMemberSpecialTitle",
    GET_MARKET_EMOJI_DETAIL: "getMarketEmojiDetail",
    GET_OWNED_MARKET_EMOJIS: "getOwnedMarketEmojis",
    ADD_MARKET_EMOJI: "addMarketEmoji",
    REMOVE_MARKET_EMOJI: "removeMarketEmoji",
    GET_LOCAL_MARKET_EMOJIS: "getLocalMarketEmojis",
    DOWNLOAD_LOCAL_MARKET_EMOJI: "downloadLocalMarketEmoji",
    REMOVE_LOCAL_MARKET_EMOJI: "removeLocalMarketEmoji",
    SEND_MARKET_EMOJI: "sendMarketEmoji",
    GET_AI_CHARACTERS: "getAiCharacters",
    SEND_GROUP_AI_VOICE: "sendGroupAiVoice",
    SEND_PROFILE_LIKE: "sendProfileLike",
    GROUP_CLOCK_IN: "groupClockIn",
    GET_GROUP_TODO: "getGroupTodo",
    SET_GROUP_TODO: "setGroupTodo",
    FINISH_GROUP_TODO: "finishGroupTodo",
    REMOVE_GROUP_TODO: "removeGroupTodo",
    INSPECT_MESSAGE: "inspectMessage",
    GET_FILE_DOWNLOAD_URL: "getFileDownloadUrl",
    TRANSLATE_VOICE_TO_TEXT: "translateVoiceToText",
    EXPORT_VOICE_AUDIO: "exportVoiceAudio",
    BYPASS_SHORT_VIDEO_ONCE: "bypassShortVideoOnce",
    SEND_FORWARD_NODES: "sendForwardNodes",
    GET_GROUP_OVERVIEW: "getGroupOverview",
    GROUP_ADMIN_MUTE: "groupAdminMute",
    GET_GROUP_DATA_CENTER_GROUPS: "getGroupDataCenterGroups",
    GET_GROUP_DATA_CENTER_STATS: "getGroupDataCenterStats",
    GET_UNIVERSAL_BLACKLIST: "getUniversalBlacklist",
    ADD_UNIVERSAL_BLACKLIST: "addUniversalBlacklist",
    REMOVE_UNIVERSAL_BLACKLIST: "removeUniversalBlacklist",
    PROMOTE_GROUP_BLACKLIST_TO_UNIVERSAL: "promoteGroupBlacklistToUniversal",
    GET_GROUP_MEMBER_OPTIONS: "getGroupMemberOptions",
    CREATE_GROUP_POLL: "createGroupPoll",
    GET_GROUP_POLL_DETAIL: "getGroupPollDetail",
    SUBMIT_GROUP_POLL_VOTE: "submitGroupPollVote",
    REVOKE_GROUP_POLL_VOTE: "revokeGroupPollVote",
    CLOSE_GROUP_POLL: "closeGroupPoll",
    GET_GROUP_POLL_VOTERS: "getGroupPollVoters",
    TEST_KEYWORD_ALERT: "testKeywordAlert",
    GET_QZONE_RECOM_FEEDS: "getQzoneRecomFeeds",
    GET_QZONE_FEED_DETAIL: "getQzoneFeedDetail",
    LIKE_QZONE_FEED: "likeQzoneFeed",
    COMMENT_QZONE_FEED: "commentQzoneFeed",
    OPEN_EXTERNAL_URL: "openExternalUrl",
    PREVIEW_LINK: "previewLink",
    FETCH_LINK_PREVIEW_IMAGE: "fetchLinkPreviewImage",
    LIST_LINK_PREVIEW_PROVIDERS: "listLinkPreviewProviders",
    SET_LINK_PREVIEW_PROXY: "setLinkPreviewProxy",
    GET_GITHUB_LINK_SETTINGS: "getGithubLinkSettings",
    TEST_GITHUB_TOKEN: "testGithubToken",
    SAVE_GITHUB_TOKEN: "saveGithubToken",
    CLEAR_GITHUB_TOKEN: "clearGithubToken",
    SET_GITHUB_ENHANCED: "setGithubEnhanced",
    SET_GITHUB_PROXY: "setGithubProxy",
    GET_SYNTHID_SETTINGS: "getSynthIdSettings",
    SAVE_SYNTHID_CREDENTIALS: "saveSynthIdCredentials",
    CLEAR_SYNTHID_CREDENTIALS: "clearSynthIdCredentials",
    REFRESH_SYNTHID_TOKEN: "refreshSynthIdToken",
    SET_SYNTHID_PROXY: "setSynthIdProxy",
    CLEAR_SYNTHID_CACHE: "clearSynthIdCache",
    DETECT_SYNTHID_MESSAGE: "detectSynthIdMessage",
    DETECT_SYNTHID_LOCAL_FILE: "detectSynthIdLocalFile",
    GET_TEMPLATE_MSG_TEMPLATES: "getTemplateMsgTemplates",
    REFRESH_TEMPLATE_CARD_DATA: "refreshTemplateCardData",
    RESOLVE_TEMPLATE_MEMBER_NICK: "resolveTemplateMemberNick",
    GET_SUPER_QQSHOW_PROFILE: "getSuperQQShowProfile",
    BATCH_GET_SUPER_QQSHOW_AIO_AVATARS: "batchGetSuperQQShowAioAvatars",
    GET_SUPER_QQSHOW_2D_BUNDLE: "getSuperQQShow2DBundle",
    FETCH_SUPER_QQSHOW_IMAGE: "fetchSuperQQShowImage",
    GET_SUPER_QQSHOW_CACHE_STATS: "getSuperQQShowCacheStats",
    CLEAR_SUPER_QQSHOW_CACHE: "clearSuperQQShowCache",
} as const;

export const BRIDGE_STREAM = {
    CONFIG_CHANGED: "config-changed",
    OWNED_GROUPS_CHANGED: "owned-groups-changed",
    LOCAL_MARKET_EMOJIS_CHANGED: "local-market-emojis-changed",
    KEYWORD_ALERT: "keyword-alert",
    GITHUB_LINK_SETTINGS_CHANGED: "github-link-settings-changed",
    SHORT_VIDEO_STATUS: "short-video-status",
} as const;

export interface ShortVideoStatusEventPayload {
    msgId: string;
    elementId: string;
    videoMd5: string;
    sendStatus: number;
}

export interface PluginStatus {
    name: string;
    pluginVersion: string;
    coreVersion: string;
    qqVersion: string;
    mode: string;
    selfUin: string;
    selfUid: string;
    selfNickname: string;
    packetLocked: boolean;
    packetReady: boolean;
    ownedGroupCount: number;
}

export interface SpecialTitleMemberRequest {
    groupId: string;
    targetUin?: string;
    targetUid?: string;
}

export interface SpecialTitleMemberContext {
    ok: boolean;
    error?: string;
    groupId: string;
    groupName: string;
    targetUin: string;
    targetUid: string;
    memberName: string;
    role: string;
    currentTitle: string;
    isOwner: boolean;
    packetLocked: boolean;
    packetReady: boolean;
}

export interface SetSpecialTitleRequest {
    groupId: string;
    targetUin?: string;
    targetUid?: string;
    title: string;
    durationSeconds?: number;
}

export interface SetSpecialTitleResult {
    ok: boolean;
    error?: string;
    packetLocked?: boolean;
    groupId: string;
    targetUin: string;
    title: string;
}

export type MarketEmojiPlatformMode = "both" | "2" | "3";
export type MarketEmojiClickMode = "ctrl-click" | "click" | "off";

export interface MarketEmojiStickerItem {
    id: string;
    name: string;
    key?: string;
    url: string;
    fallbackUrls: string[];
}

export interface LocalMarketEmojiSticker extends MarketEmojiStickerItem {
    key: string;
}

export interface MarketEmojiPackDetail {
    id: number;
    name: string;
    mark: string;
    author: string;
    filesize: string;
    coverUrl: string;
    imgs: MarketEmojiStickerItem[];
}

export interface LocalMarketEmojiPack {
    id: number;
    name: string;
    mark: string;
    author: string;
    filesize: string;
    coverUrl: string;
    downloadedAt: number;
    imgs: LocalMarketEmojiSticker[];
}

export type MarketEmojiListSource = "sso" | "passive" | "cache" | "unavailable";

export interface OwnedMarketEmojiTab {
    id: number;
    name: string;
}

export interface OwnedMarketEmojiListResult {
    ok: boolean;
    tabs: OwnedMarketEmojiTab[];
    source: MarketEmojiListSource;
    error?: string;
}

export interface GetMarketEmojiDetailRequest {
    itemId: number;
    faceName?: string;
    forceRefreshList?: boolean;
}

export interface GetMarketEmojiDetailResult {
    ok: boolean;
    itemId: number;
    detail?: MarketEmojiPackDetail;
    owned: boolean;
    localDownloaded: boolean;
    localPack?: LocalMarketEmojiPack;
    listChecked: boolean;
    listSource?: MarketEmojiListSource;
    error?: string;
}

export interface DownloadLocalMarketEmojiRequest {
    itemId: number;
    faceName?: string;
}

export interface DownloadLocalMarketEmojiResult {
    ok: boolean;
    itemId: number;
    pack?: LocalMarketEmojiPack;
    keyCount?: number;
    totalCount?: number;
    error?: string;
}

export interface RemoveLocalMarketEmojiRequest {
    itemId: number;
}

export interface RemoveLocalMarketEmojiResult {
    ok: boolean;
    itemId: number;
    removed: boolean;
}

export interface SendMarketEmojiRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    itemId: number;
    emojiId: string;
    key?: string;
    faceName?: string;
}

export interface SendMarketEmojiResult {
    ok: boolean;
    error?: string;
}

export interface AddMarketEmojiRequest {
    itemId: number;
    faceName?: string;
    platform?: MarketEmojiPlatformMode;
}

export interface AddMarketEmojiPlatformOutcome {
    platformId: 2 | 3;
    ok: boolean;
    alreadyAdded?: boolean;
    code?: number;
    message?: string;
}

export interface AddMarketEmojiResult {
    ok: boolean;
    alreadyAdded?: boolean;
    itemId: number;
    message?: string;
    warning?: string;
    error?: string;
    outcomes?: AddMarketEmojiPlatformOutcome[];
}

export interface RemoveMarketEmojiRequest {
    itemId: number;
    platform?: MarketEmojiPlatformMode;
}

export interface RemoveMarketEmojiResult {
    ok: boolean;
    itemId: number;
    packetLocked?: boolean;
    message?: string;
    warning?: string;
    error?: string;
}

export type AiVoiceChatType = 1 | 2;

export interface AiVoiceCharacter {
    id: string;
    name: string;
    previewUrl: string;
}

export interface AiVoiceCategory {
    type: string;
    characters: AiVoiceCharacter[];
}

export interface GetAiCharactersRequest {
    groupId: string;
    chatType?: AiVoiceChatType;
    forceRefresh?: boolean;
}

export interface GetAiCharactersResult {
    ok: boolean;
    groupId: string;
    chatType: AiVoiceChatType;
    categories: AiVoiceCategory[];
    packetLocked?: boolean;
    error?: string;
}

export interface SendGroupAiVoiceRequest {
    groupId: string;
    characterId: string;
    text: string;
    chatType?: AiVoiceChatType;
}

export interface SendGroupAiVoiceResult {
    ok: boolean;
    groupId: string;
    characterId: string;
    sequence?: number;
    packetLocked?: boolean;
    error?: string;
}

export interface SendProfileLikeRequest {
    targetUin?: string;
    targetUid?: string;
    groupId?: string;
    displayName?: string;
    count?: number;
}

export interface SendProfileLikeResult {
    ok: boolean;
    targetUin: string;
    count: number;
    method?: "oidb" | "nt";
    message?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface GroupClockInRequest {
    groupId: string;
}

export interface GroupClockInResult {
    ok: boolean;
    groupId: string;
    title?: string;
    keepDayText?: string;
    groupRankText?: string;
    detailUrl?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface GetGroupTodoRequest {
    groupId: string;
}

export interface GetGroupTodoResult {
    ok: boolean;
    groupId: string;
    hasTodo: boolean;
    sequence?: number;
    preview?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface SetGroupTodoRequest {
    groupId: string;
    sequence: number;
}

export interface GroupTodoMutationRequest {
    groupId: string;
}

export interface GroupTodoMutationResult {
    ok: boolean;
    groupId: string;
    sequence?: number;
    message?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface InspectMessageImageQuery {
    index: number;
    fileUuid: string;
    md5: string;
    originUrl: string;
    sourcePath?: string;
    hasDomPreview?: boolean;
}

export interface InspectMessageMarketFaceQuery {
    index: number;
    itemId: number;
    emojiId: string;
}

export interface InspectMessageRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    msgId?: string;
    needsFullRecord?: boolean;
    senderUin?: string;
    senderUid?: string;
    images?: InspectMessageImageQuery[];
    marketFaces?: InspectMessageMarketFaceQuery[];
}

export interface InspectMessageEnrichResult {
    ok: boolean;
    fullRecord?: InspectMessageResult;
    senderUin?: string;
    senderUid?: string;
    imageUrls?: Record<number, string>;
    imageThumbUrls?: Record<number, string>;
    marketFaceKeys?: Record<number, string>;
    error?: string;
}

export interface InspectedImageElement {
    index: number;
    elementId: string;
    fileName: string;
    md5: string;
    fileUuid: string;
    width: number;
    height: number;
    fileSize: number;
    sourcePath: string;
    url: string;
    originUrl: string;
    previewUrl?: string;
}

export interface InspectedMarketFaceElement {
    index: number;
    elementId: string;
    itemId: number;
    emojiId: string;
    faceName: string;
    key: string;
    previewUrl: string;
}

export interface InspectedElementSummary {
    index: number;
    elementId: string;
    elementType: number;
    typeLabel: string;
    summary: string;
}

export interface InspectMessageResult {
    ok: boolean;
    msgId: string;
    msgSeq: string;
    msgRandom: string;
    msgTime: number;
    chatType: number;
    peerUid: string;
    peerName: string;
    senderUin: string;
    senderUid: string;
    senderName: string;
    images: InspectedImageElement[];
    marketFaces: InspectedMarketFaceElement[];
    elements: InspectedElementSummary[];
    elementsJson: string;
    rawJson: string;
    error?: string;
}

export interface GetFileDownloadUrlRequest {
    chatType: number;
    peerUid: string;
    fileUuid?: string;
    fileId?: string;
    fileName?: string;
    busId?: number;
    fileHash?: string;
}

export interface GetFileDownloadUrlResult {
    ok: boolean;
    url?: string;
    fileName?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface TranslateVoiceRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    msgId: string;
}

export interface TranslateVoiceResult {
    ok: boolean;
    text?: string;
    error?: string;
}

export interface ExportVoiceAudioRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    msgId: string;
    elementId?: string;
    fileUuid?: string;
    filePath?: string;
    fileName?: string;
}

export interface ExportVoiceAudioResult {
    ok: boolean;
    cancelled?: boolean;
    savedPath?: string;
    url?: string;
    error?: string;
}

export interface ForwardNodeDraft {
    senderUin: string;
    senderName: string;
    content: string;
}

export interface SendForwardNodesRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    nodes: ForwardNodeDraft[];
    prompt?: string;
    summary?: string;
    source?: string;
}

export interface SendForwardNodesResult {
    ok: boolean;
    msgId?: string;
    error?: string;
}

export interface GroupShutUpMemberItem {
    uin: string;
    uid: string;
    displayName: string;
    role: string;
    shutUpTimestamp: number;
}

export interface GroupHonorMemberItem {
    uin: string;
    nickname: string;
    description: string;
    dayCount: number;
}

export interface GroupHonorSnapshot {
    currentTalkative?: GroupHonorMemberItem;
    talkativeList: GroupHonorMemberItem[];
    performerList: GroupHonorMemberItem[];
    legendList: GroupHonorMemberItem[];
    strongNewbieList: GroupHonorMemberItem[];
    emotionList: GroupHonorMemberItem[];
}

export interface GetGroupOverviewRequest {
    groupId: string;
}

export interface GetGroupOverviewResult {
    ok: boolean;
    groupId: string;
    isOwner: boolean;
    isAdmin: boolean;
    shutUpMembers: GroupShutUpMemberItem[];
    honor?: GroupHonorSnapshot;
    error?: string;
}

export interface GroupAdminMuteRequest {
    groupId: string;
    targetUin: string;
    durationSeconds: number;
}

export interface GroupAdminActionResult {
    ok: boolean;
    message?: string;
    error?: string;
}

export interface GroupDataCenterGroupItem {
    groupCode: string;
    groupName: string;
    memberCount: number;
}

export interface GetGroupDataCenterGroupsResult {
    ok: boolean;
    groups: GroupDataCenterGroupItem[];
    packetLocked?: boolean;
    error?: string;
}

export type GroupDataCenterPeriodId = 1 | 2 | 3;

export interface GroupDataCenterMetric {
    value: number;
    changeRate: string;
    changeRateNum: number;
}

export interface GroupDataCenterDailyPoint {
    date: number;
    dateLabel: string;
    value: number;
}

export interface GroupDataCenterMemberPeriod {
    period: GroupDataCenterPeriodId;
    label: string;
    totalMember: GroupDataCenterMetric;
    newMember: GroupDataCenterMetric;
    leaveMember: GroupDataCenterMetric;
    activityRate: GroupDataCenterMetric;
}

export interface GroupDataCenterMessagePeriod {
    period: GroupDataCenterPeriodId;
    label: string;
    speakerCount: GroupDataCenterMetric;
    messageCount: GroupDataCenterMetric;
}

export interface GroupDataCenterActivityLevel {
    level: number;
    label: string;
    subLabel: string;
    memberCount: number;
    ratio: string;
    ratioNum: number;
}

export interface GroupDataCenterRatioItem {
    key: string;
    label: string;
    count: number;
    ratio: string;
    ratioNum: number;
}

export interface GroupDataCenterStats {
    statDate: number;
    statDateLabel: string;
    groupCount: number;
    memberPeriods: GroupDataCenterMemberPeriod[];
    dailyTotalMember: GroupDataCenterDailyPoint[];
    dailyNewMember: GroupDataCenterDailyPoint[];
    dailyLeaveMember: GroupDataCenterDailyPoint[];
    dailyActivityRate: GroupDataCenterDailyPoint[];
    messagePeriods: GroupDataCenterMessagePeriod[];
    dailySpeaker: GroupDataCenterDailyPoint[];
    dailyMessage: GroupDataCenterDailyPoint[];
    activityLevels: GroupDataCenterActivityLevel[];
    genderRatios: GroupDataCenterRatioItem[];
    loginLocations: GroupDataCenterRatioItem[];
    joinSources: GroupDataCenterRatioItem[];
}

export interface GetGroupDataCenterStatsRequest {
    groupCodes?: string[];
}

export interface GetGroupDataCenterStatsResult {
    ok: boolean;
    groupCodes: string[];
    stats?: GroupDataCenterStats;
    packetLocked?: boolean;
    error?: string;
}

export type GroupBlacklistScope = "group" | "universal";

export interface UniversalBlacklistEntry {
    uin: string;
    nickname: string;
    addedAt: number;
    operatorUin: string;
    sourceType?: number;
}

export interface GetBlacklistRequest {
    scope?: GroupBlacklistScope;
    groupId?: string;
}

export interface GetUniversalBlacklistResult {
    ok: boolean;
    scope: GroupBlacklistScope;
    groupId?: string;
    entries: UniversalBlacklistEntry[];
    noPermission?: boolean;
    packetLocked?: boolean;
    error?: string;
}

export interface MutateUniversalBlacklistRequest {
    uins: string[];
    scope?: GroupBlacklistScope;
    groupId?: string;
}

export interface PromoteGroupBlacklistRequest {
    groupId: string;
    uins: string[];
}

export interface MutateUniversalBlacklistResult {
    ok: boolean;
    scope: GroupBlacklistScope;
    groupId?: string;
    uins: string[];
    succeededUins: string[];
    failedUins: { uin: string; error: string }[];
    message?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface GroupMemberOptionItem {
    uin: string;
    uid: string;
    displayName: string;
    role: string;
}

export interface GetGroupMemberOptionsRequest {
    groupId: string;
}

export interface GetGroupMemberOptionsResult {
    ok: boolean;
    groupId: string;
    groupName: string;
    members: GroupMemberOptionItem[];
    error?: string;
}

export interface KeywordAlertEventPayload {
    groupId: string;
    groupName: string;
    senderUin: string;
    senderName: string;
    matchedRule: string;
    preview: string;
    timestamp: number;
}

export interface QzoneRecomMediaItem {
    type: "image" | "video";
    thumbUrl: string;
    originUrl: string;
    width: number;
    height: number;
    videoUrl?: string;
    duration?: number;
}

export interface QzoneRecomReplyItem {
    id: string;
    uin: string;
    nickname: string;
    avatarUrl: string;
    targetUin?: string;
    targetNickname?: string;
    content: string;
    createdAt: number;
    likeCount: number;
    isLiked: boolean;
}

export interface QzoneRecomCommentItem {
    id: string;
    uin: string;
    nickname: string;
    avatarUrl: string;
    content: string;
    createdAt: number;
    likeCount: number;
    isLiked: boolean;
    images: string[];
    replies: QzoneRecomReplyItem[];
}

export interface QzoneRecomFeedItem {
    feedId: string;
    appid: number;
    uin: string;
    nickname: string;
    avatarUrl: string;
    createdAt: number;
    feedUrl: string;
    deviceName: string;
    content: string;
    media: QzoneRecomMediaItem[];
    viewCount: number;
    likeCount: number;
    isLiked: boolean;
    commentCount: number;
    shareCount: number;
    badgeText: string;
    badgeKind: "recom" | "contrib" | "none";
    category: string;
    comments: QzoneRecomCommentItem[];
    unionIdBase64: string;
    recomInfoBase64: string;
}

export interface GetQzoneRecomFeedsRequest {
    attachInfo?: string;
    refreshId?: string;
    filterAds?: boolean;
}

export interface GetQzoneRecomFeedsResult {
    ok: boolean;
    title: string;
    subtitle: string;
    guideText: string;
    footerText: string;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    refreshId: string;
    hasMore: boolean;
    packetLocked?: boolean;
    error?: string;
}

export interface GetQzoneFeedDetailRequest {
    feedId: string;
    uin: string;
    appid?: number;
    createdAt?: number;
    unionIdBase64: string;
    recomInfoBase64?: string;
    attachInfo?: string;
}

export interface GetQzoneFeedDetailResult {
    ok: boolean;
    feed?: QzoneRecomFeedItem;
    attachInfo: string;
    hasMore: boolean;
    packetLocked?: boolean;
    error?: string;
}

export interface LikeQzoneFeedRequest {
    feedId: string;
    uin: string;
    appid?: number;
    feedUrl?: string;
    like: boolean;
}

export interface LikeQzoneFeedResult {
    ok: boolean;
    isLiked: boolean;
    message?: string;
    error?: string;
}

export interface CommentQzoneFeedRequest {
    feedId: string;
    hostUin: string;
    appid?: number;
    content: string;
    replyCommentId?: string;
    replyTargetUin?: string;
}

export interface CommentQzoneFeedResult {
    ok: boolean;
    commentId?: string;
    message?: string;
    error?: string;
}

/* ==================== 群投票 / 投票PK (com.tencent.votepk.md) ==================== */

/** 1=单选, 2=多选, 3=PK */
export type GroupPollType = 1 | 2 | 3;

/** 0=未知, 1=进行中, 2=已结束, 3=已截止, 4=已暂停 */
export type GroupPollStatus = 0 | 1 | 2 | 3 | 4;

/** 1=始终可见, 2=投票后可见, 3=结束后可见, 4=仅发起人可见 */
export type GroupPollResultVisibility = 1 | 2 | 3 | 4;

/** 1=实名投票, 2=匿名投票 */
export type GroupPollAnonymousMode = 1 | 2;

/** 1=不可改投/撤销, 2=允许撤销/改投 */
export type GroupPollVoteUpdatePolicy = 1 | 2;

export interface GroupPollOptionItem {
    id: number;
    text: string;
    count: number;
    percent: number;
    isChecked: boolean;
    isPositive?: boolean;
    resultText?: string;
}

export interface GroupPollCreator {
    uin: string;
    nick: string;
}

export interface GroupPollDetail {
    groupId: string;
    pollId: string;
    arkReqId: string;
    title: string;
    description: string;
    pollType: GroupPollType;
    maxChoices: number;
    deadline: number;
    visibility: GroupPollResultVisibility;
    anonymous: GroupPollAnonymousMode;
    canUpdateVote: GroupPollVoteUpdatePolicy;
    status: GroupPollStatus;
    securityStatus: number;
    creator: GroupPollCreator;
    createdAt: number;
    updatedAt: number;
    canManage: boolean;
    hasVoted: boolean;
    selectedOptionIds: number[];
    votedAt: number;
    totalVoters: number;
    totalVotes: number;
    options: GroupPollOptionItem[];
    showResult: boolean;
    isEnded: boolean;
    isAnonymous: boolean;
    isMultiple: boolean;
    canVote: boolean;
    canRevoke: boolean;
    /** 服务端 ArkCallback 直接返回的实时标签（如“56分钟后截止”） */
    liveLabels?: string[];
    /** 数据来源：oidb = 0x9f08_0 完整详情；ark_callback = ArkCallbackProxySSO 实时同步 */
    dataSource?: "oidb" | "ark_callback";
    /** 若 OIDB 返回 319（PC AppID 暂未开放该接口），标记为只读实时同步态 */
    oidbRestricted?: boolean;
}

export interface GroupPollVoterItem {
    uin: string;
    nick: string;
    votedAt: number;
    optionId: number;
}

export interface CreateGroupPollRequest {
    groupId: string;
    title: string;
    description?: string;
    options: string[];
    pollType: GroupPollType;
    maxChoices?: number;
    deadline: number;
    visibility?: GroupPollResultVisibility;
    anonymous?: GroupPollAnonymousMode;
    canUpdateVote?: GroupPollVoteUpdatePolicy;
}

export interface CreateGroupPollResult {
    ok: boolean;
    groupId: string;
    pollId?: string;
    options?: { id: number; text: string }[];
    packetLocked?: boolean;
    error?: string;
}

export interface GetGroupPollDetailRequest {
    groupId: string;
    pollId: string;
}

export interface GetGroupPollDetailResult {
    ok: boolean;
    groupId: string;
    pollId: string;
    detail?: GroupPollDetail;
    packetLocked?: boolean;
    error?: string;
}

export interface SubmitGroupPollVoteRequest {
    groupId: string;
    pollId: string;
    optionIds: number[];
}

export interface RevokeGroupPollVoteRequest {
    groupId: string;
    pollId: string;
}

export interface CloseGroupPollRequest {
    groupId: string;
    pollId: string;
}

export interface GroupPollActionResult {
    ok: boolean;
    groupId: string;
    pollId: string;
    arkReqId?: string;
    detail?: GroupPollDetail;
    message?: string;
    packetLocked?: boolean;
    error?: string;
}

export interface GetGroupPollVotersRequest {
    groupId: string;
    pollId: string;
    pageSize?: number;
    cookieBase64?: string;
}

export interface GetGroupPollVotersResult {
    ok: boolean;
    groupId: string;
    pollId: string;
    voters: GroupPollVoterItem[];
    isEnd: boolean;
    nextCookieBase64: string;
    totalCount: number;
    optionStats: { optionId: number; count: number }[];
    packetLocked?: boolean;
    error?: string;
}

const textEncoder = new TextEncoder();

export function utf8ByteLength(text: string): number {
    return textEncoder.encode(text).byteLength;
}

export function normalizeNumericId(raw: unknown): string {
    if (typeof raw === "bigint") {
        return raw > 0n ? raw.toString() : "";
    }
    if (typeof raw === "number") {
        return Number.isSafeInteger(raw) && raw > 0 ? String(raw) : "";
    }
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        return /^\d+$/.test(trimmed) && trimmed !== "0" ? trimmed : "";
    }
    return "";
}

export function normalizeUid(raw: unknown): string {
    if (typeof raw !== "string") {
        return "";
    }
    const trimmed = raw.trim();
    return trimmed.startsWith("u_") && trimmed.length > 2 ? trimmed : "";
}
