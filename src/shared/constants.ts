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
    GET_QZONE_FRIEND_FEEDS: "getQzoneFriendFeeds",
    GET_QZONE_AUTHOR_FEEDS: "getQzoneAuthorFeeds",
    GET_QZONE_FEED_DETAIL: "getQzoneFeedDetail",
    LIKE_QZONE_FEED: "likeQzoneFeed",
    UPVOTE_QZONE_FEED: "upvoteQzoneFeed",
    COMMENT_QZONE_FEED: "commentQzoneFeed",
    DELETE_QZONE_COMMENT: "deleteQzoneComment",
    FORWARD_QZONE_FEED: "forwardQzoneFeed",
    FAV_QZONE_FEED: "favQzoneFeed",
    PUBLISH_QZONE_MOOD: "publishQzoneMood",
    FOLLOW_QZONE_USER: "followQzoneUser",
    BLOCK_QZONE_USER: "blockQzoneUser",
    GET_QZONE_FOLLOW_LIST: "getQzoneFollowList",
    GET_QZONE_FOLLOW_SUMMARY: "getQzoneFollowSummary",
    REPORT_QZONE_DISLIKE: "reportQzoneDislike",
    SET_QZONE_RCMD_SWITCH: "setQzoneRcmdSwitch",
    GET_QZONE_CONTRIBUTE_FEEDS: "getQzoneContributeFeeds",
    SET_QZONE_FEED_CONTRIBUTE: "setQzoneFeedContribute",
    GET_QZONE_MEMORY_MOMENTS: "getQzoneMemoryMoments",
    GET_QZONE_GUESTBOOK: "getQzoneGuestbook",
    ADD_QZONE_GUESTBOOK_MSG: "addQzoneGuestbookMsg",
    GET_QZONE_TAPTAP_LIST: "getQzoneTaptapList",
    DO_QZONE_TAP: "doQzoneTap",
    GET_QZONE_INTIMATE_SPACES: "getQzoneIntimateSpaces",
    GET_QZONE_INTIMATE_HEAD: "getQzoneIntimateHead",
    GET_QZONE_INTIMATE_FEEDS: "getQzoneIntimateFeeds",
    GET_QZONE_INTIMATE_ALBUMS: "getQzoneIntimateAlbums",
    GET_QZONE_INTIMATE_ALBUM_MEDIAS: "getQzoneIntimateAlbumMedias",
    LIKE_QZONE_INTIMATE_FEED: "likeQzoneIntimateFeed",
    COMMENT_QZONE_INTIMATE_FEED: "commentQzoneIntimateFeed",
    GET_QZONE_TAG_FEEDS: "getQzoneTagFeeds",
    SEARCH_QZONE_TAGS: "searchQzoneTags",
    START_QZONE_SUPER_RES: "startQzoneSuperRes",
    QUERY_QZONE_SUPER_RES: "queryQzoneSuperRes",
    COPY_QZONE_IMAGE: "copyQzoneImage",
    SAVE_QZONE_MEDIA: "saveQzoneMedia",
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
    // #10 提醒收件箱
    GET_KEYWORD_ALERT_INBOX: "getKeywordAlertInbox",
    MARK_KEYWORD_ALERT_READ: "markKeywordAlertRead",
    CLEAR_KEYWORD_ALERT_INBOX: "clearKeywordAlertInbox",
    // #8 群成员潜水排查
    GET_GROUP_INACTIVE_MEMBERS: "getGroupInactiveMembers",
    GROUP_ADMIN_KICK: "groupAdminKick",
    // #2 自定义音频直发语音条
    PICK_AUDIO_FILE: "pickAudioFile",
    SEND_CUSTOM_VOICE: "sendCustomVoice",
    // #5 拍一拍自定义文案 & 一键拍一拍
    SEND_POKE: "sendPoke",
    GET_POKE_SETTINGS: "getPokeSettings",
    SET_POKE_SETTINGS: "setPokeSettings",
    // #7 群精华消息 & 群相册
    GET_GROUP_ESSENCE_MESSAGES: "getGroupEssenceMessages",
    MUTATE_GROUP_ESSENCE_MESSAGE: "mutateGroupEssenceMessage",
    GET_GROUP_ALBUMS: "getGroupAlbums",
    GET_GROUP_ALBUM_MEDIAS: "getGroupAlbumMedias",
    CREATE_GROUP_ALBUM: "createGroupAlbum",
    DELETE_GROUP_ALBUM: "deleteGroupAlbum",
    // 群聊徽章增强（群荣誉火花 / 会员铭牌）
    BATCH_GET_GROUP_MEMBER_BADGES: "batchGetGroupMemberBadges",
    // 第三方图片查看器替换
    BYPASS_IMAGE_VIEWER_ONCE: "bypassImageViewerOnce",
    PICK_IMAGE_VIEWER_EXECUTABLE: "pickImageViewerExecutable",
    DETECT_EXTERNAL_IMAGE_VIEWERS: "detectExternalImageViewers",
    TEST_EXTERNAL_IMAGE_VIEWER: "testExternalImageViewer",
} as const;

export const BRIDGE_STREAM = {
    CONFIG_CHANGED: "config-changed",
    OWNED_GROUPS_CHANGED: "owned-groups-changed",
    LOCAL_MARKET_EMOJIS_CHANGED: "local-market-emojis-changed",
    KEYWORD_ALERT: "keyword-alert",
    KEYWORD_ALERT_INBOX_CHANGED: "keyword-alert-inbox-changed",
    GITHUB_LINK_SETTINGS_CHANGED: "github-link-settings-changed",
    SHORT_VIDEO_STATUS: "short-video-status",
    GROUP_BADGES_INVALIDATED: "group-badges-invalidated",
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
    force?: boolean;
}

export interface QzoneRecomMediaItem {
    type: "image" | "video";
    thumbUrl: string;
    originUrl: string;
    width: number;
    height: number;
    videoUrl?: string;
    duration?: number;
    albumId?: string;
    lloc?: string;
}

export interface QzoneTagRef {
    tagId: string;
    name: string;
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
    likeKey?: string;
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
    likeKey?: string;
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
    likeKey?: string;
    upvoteCount: number;
    isUpvoted: boolean;
    canUpvote: boolean;
    isFollowed: boolean;
    commentCount: number;
    shareCount: number;
    badgeText: string;
    badgeKind: "recom" | "contrib" | "none";
    archiveStatus: number;
    category: string;
    publicTrans: string;
    comments: QzoneRecomCommentItem[];
    tags?: QzoneTagRef[];
    memorySummary?: string;
    intimateSpaceId?: string;
    unionIdBase64: string;
    recomInfoBase64: string;
}

export interface GetQzoneRecomFeedsRequest {
    attachInfo?: string;
    refreshId?: string;
    filterAds?: boolean;
}

export interface GetQzoneAuthorFeedsRequest {
    hostUin: string;
    attachInfo?: string;
    mode?: "public" | "mainpage";
    allowFallback?: boolean;
}

export interface GetQzoneAuthorFeedsResult {
    ok: boolean;
    hostUin: string;
    mode: "public" | "mainpage";
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    totalCount?: number;
    packetLocked?: boolean;
    error?: string;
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
    unionIdBase64?: string;
    recomInfoBase64?: string;
    likeKey?: string;
    /** 0=说说点赞, 1=评论/回复点赞 */
    likeType?: number;
}

export interface LikeQzoneFeedResult {
    ok: boolean;
    isLiked: boolean;
    message?: string;
    error?: string;
}

export interface UpvoteQzoneFeedRequest {
    feedId: string;
    unionIdBase64: string;
    recomInfoBase64?: string;
    upvote: boolean;
}

export interface UpvoteQzoneFeedResult {
    ok: boolean;
    isUpvoted: boolean;
    upvoteCount?: number;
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
    unionIdBase64?: string;
    recomInfoBase64?: string;
}

export interface CommentQzoneFeedResult {
    ok: boolean;
    commentId?: string;
    message?: string;
    error?: string;
}

export interface DeleteQzoneCommentRequest {
    unionIdBase64: string;
    recomInfoBase64?: string;
    commentId: string;
    replyId?: string;
}

export interface QzoneActionResult {
    ok: boolean;
    message?: string;
    error?: string;
}

export interface ForwardQzoneFeedRequest {
    unionIdBase64: string;
    recomInfoBase64?: string;
    reason?: string;
    alsoComment?: boolean;
}

export interface FavQzoneFeedRequest {
    unionIdBase64: string;
}

export interface PublishQzoneMoodRequest {
    content: string;
    /** 1=所有人可见, 4=好友可见, 64=仅自己可见 */
    visibility?: 1 | 4 | 64;
    contributeToPublic?: boolean;
}

export interface PublishQzoneMoodResult {
    ok: boolean;
    feedId?: string;
    contributed?: boolean;
    message?: string;
    error?: string;
}

export interface FollowQzoneUserRequest {
    targetUin: string;
    follow: boolean;
    feedId?: string;
    recomInfoBase64?: string;
    publicTrans?: string;
}

export interface BlockQzoneUserRequest {
    targetUin: string;
}

export interface QzoneFollowUserItem {
    uin: string;
    nickname: string;
    avatarUrl: string;
    relationStatus: number;
    followTime: number;
}

export interface GetQzoneFollowListRequest {
    kind: "following" | "follower";
    attachInfo?: string;
}

export interface GetQzoneFollowListResult {
    ok: boolean;
    kind: "following" | "follower";
    items: QzoneFollowUserItem[];
    totalCount: number;
    attachInfo: string;
    hasMore: boolean;
    error?: string;
}

export interface GetQzoneFollowSummaryResult {
    ok: boolean;
    followingCount: number;
    followerCount: number;
    error?: string;
}

export interface ReportQzoneDislikeRequest {
    appid: number;
    feedId: string;
    uin: string;
    createdAt: number;
    recomInfoBase64?: string;
    archiveStatus?: number;
    reason?: string;
}

export interface SetQzoneRcmdSwitchRequest {
    enabled: boolean;
}

export interface GetQzoneContributeFeedsRequest {
    attachInfo?: string;
}

export interface GetQzoneContributeFeedsResult {
    ok: boolean;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
}

export interface SetQzoneFeedContributeRequest {
    feedId: string;
    contribute: boolean;
}

/* ==================== 空间回忆 / 那年今日 ==================== */

export interface QzoneMemoryMomentItem {
    id: string;
    summary: string;
    musicUrl?: string;
    type: number;
    feed?: QzoneRecomFeedItem;
    album?: {
        albumId: string;
        name: string;
        desc: string;
        ownerUin: string;
        ownerNick: string;
        createdAt: number;
        coverUrl: string;
        photos: QzoneRecomMediaItem[];
    };
}

export interface GetQzoneMemoryMomentsRequest {
    attachInfo?: string;
    startTime?: number;
    endTime?: number;
    mode?: "moment" | "feed";
}

export interface GetQzoneMemoryMomentsResult {
    ok: boolean;
    moments: QzoneMemoryMomentItem[];
    attachInfo: string;
    hasMore: boolean;
    effectiveMode?: "moment" | "feed";
    musicUrl?: string;
    error?: string;
}

/* ==================== 空间留言板 & 贴贴 (TapTap) ==================== */

export interface GetQzoneGuestbookRequest {
    hostUin?: string;
    attachInfo?: string;
    count?: number;
}

export interface GetQzoneGuestbookResult {
    ok: boolean;
    hostUin: string;
    messages: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    summaryText?: string;
    noRightText?: string;
    error?: string;
}

export interface AddQzoneGuestbookMsgRequest {
    hostUin: string;
    content: string;
    secret?: boolean;
}

export interface QzoneTapRankItem {
    uin: string;
    nickname: string;
    avatarUrl: string;
    rank: number;
    count: number;
    isTapped: boolean;
    tags: string[];
    tip?: string;
    emojiId?: string;
}

export interface GetQzoneTaptapListRequest {
    hostUin?: string;
    tabType?: "week" | "total";
    attachInfo?: string;
}

export interface GetQzoneTaptapListResult {
    ok: boolean;
    hostUin: string;
    tabType: "week" | "total";
    items: QzoneTapRankItem[];
    attachInfo: string;
    hasMore: boolean;
    footerText?: string;
    error?: string;
}

export interface DoQzoneTapRequest {
    targetUin: string;
    tapType?: number;
    tapName?: string;
    count?: number;
}

/* ==================== 亲密空间 (情侣/闺蜜/死党) ==================== */

export interface QzoneIntimateMember {
    uin: string;
    uid: string;
    nickname: string;
    avatarUrl: string;
}

export interface QzoneIntimateSpaceSummary {
    spaceId: string;
    spaceType: number;
    spaceTypeLabel: string;
    spaceStatus: number;
    title: string;
    subtitle: string;
    relationDays: number;
    hasCheckinToday: boolean;
    hasRecentPub?: boolean;
    relationLabel?: string;
    relationIcon?: string;
    themeColor?: string;
    partnerTypes?: number[];
    members: QzoneIntimateMember[];
}

export interface GetQzoneIntimateSpacesResult {
    ok: boolean;
    spaces: QzoneIntimateSpaceSummary[];
    error?: string;
}

export interface GetQzoneIntimateHeadRequest {
    spaceId: string;
}

export interface GetQzoneIntimateHeadResult {
    ok: boolean;
    spaceId: string;
    title: string;
    spaceType: number;
    spaceTypeLabel: string;
    relationMsg: string;
    relationDays: number;
    anniversaryTimestamp: number;
    bgImageLight: string;
    bgImageDark: string;
    members: QzoneIntimateMember[];
    error?: string;
}

export interface GetQzoneIntimateFeedsRequest {
    spaceId: string;
    attachInfo?: string;
}

export interface GetQzoneIntimateFeedsResult {
    ok: boolean;
    spaceId: string;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
}

export interface QzoneIntimateAlbumItem {
    albumId: string;
    name: string;
    desc: string;
    uploadNumber: number;
    createTime: number;
    modifyTime: number;
    coverUrl: string;
    creatorNick: string;
}

export interface GetQzoneIntimateAlbumsRequest {
    spaceId: string;
    attachInfo?: string;
}

export interface GetQzoneIntimateAlbumsResult {
    ok: boolean;
    spaceId: string;
    albums: QzoneIntimateAlbumItem[];
    albumNum: number;
    attachInfo: string;
    hasMore: boolean;
    error?: string;
}

export interface GetQzoneIntimateAlbumMediasRequest {
    spaceId: string;
    albumId: string;
    attachInfo?: string;
}

export interface GetQzoneIntimateAlbumMediasResult {
    ok: boolean;
    spaceId: string;
    albumId: string;
    albumName: string;
    medias: QzoneRecomMediaItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
}

export interface LikeQzoneIntimateFeedRequest {
    spaceId: string;
    feedId: string;
    feedUin: string;
    appid?: number;
    createdAt?: number;
    like: boolean;
}

export interface CommentQzoneIntimateFeedRequest {
    spaceId: string;
    feedId: string;
    feedUin: string;
    appid?: number;
    createdAt?: number;
    content: string;
}

/* ==================== 空间话题 / 标签广场 ==================== */

export interface QzoneEventTagSummary {
    tagId: string;
    title: string;
    showDesc: string;
    picUrl: string;
    joinDesc: string;
    viewCount: number;
    joinNum: number;
}

export interface SearchQzoneTagsRequest {
    keyword?: string;
    count?: number;
}

export interface SearchQzoneTagsResult {
    ok: boolean;
    tags: QzoneEventTagSummary[];
    error?: string;
}

export interface QzoneTagHeadInfo {
    tagId: string;
    tagName: string;
    tagIntro: string;
    tagCover: string;
    tagCoverDark: string;
    tagImage: string;
    cornerTagType: string;
    popularityDesc?: string;
    viewCount?: number;
    feedCount?: number;
}

export interface GetQzoneTagFeedsRequest {
    tagId: string;
    tagName?: string;
    tabType?: number;
    attachInfo?: string;
    needHead?: boolean;
}

export interface GetQzoneTagFeedsResult {
    ok: boolean;
    tagId: string;
    head?: QzoneTagHeadInfo;
    feeds: QzoneRecomFeedItem[];
    attachInfo: string;
    hasMore: boolean;
    error?: string;
}

/* ==================== 空间照片 AI 超分修复 ==================== */

export interface StartQzoneSuperResRequest {
    url: string;
    albumId?: string;
    lloc?: string;
    taskId?: string;
}

export interface StartQzoneSuperResResult {
    ok: boolean;
    taskId: string;
    expectedTimeMs: number;
    error?: string;
}

export interface QueryQzoneSuperResRequest {
    taskId: string;
}

export interface QueryQzoneSuperResResult {
    ok: boolean;
    taskId: string;
    /** 0=处理中, 1=成功, 2/3=失败 */
    status: number;
    nextRetryMs: number;
    srUrl: string;
    srWidth: number;
    srHeight: number;
    srSize: number;
    error?: string;
}

export interface CopyQzoneImageRequest {
    url?: string;
    fallbackUrl?: string;
    pngBase64?: string;
}

export interface CopyQzoneImageResult {
    ok: boolean;
    copied?: boolean;
    fallbackDataUrl?: string;
    isAnimatedGif?: boolean;
    error?: string;
}

export interface SaveQzoneMediaRequest {
    url: string;
    fallbackUrl?: string;
    mediaType: "image" | "video";
    suggestedName?: string;
}

export interface SaveQzoneMediaResult {
    ok: boolean;
    cancelled?: boolean;
    savedPath?: string;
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
