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
    SEND_FORWARD_NODES: "sendForwardNodes",
    GET_GROUP_OVERVIEW: "getGroupOverview",
    GROUP_ADMIN_MUTE: "groupAdminMute",
    TEST_KEYWORD_ALERT: "testKeywordAlert",
    GET_QZONE_RECOM_FEEDS: "getQzoneRecomFeeds",
    GET_QZONE_FEED_DETAIL: "getQzoneFeedDetail",
    LIKE_QZONE_FEED: "likeQzoneFeed",
    COMMENT_QZONE_FEED: "commentQzoneFeed",
    OPEN_EXTERNAL_URL: "openExternalUrl",
    GET_GITHUB_LINK_SETTINGS: "getGithubLinkSettings",
    PREVIEW_GITHUB_LINK: "previewGithubLink",
    REFRESH_GITHUB_LINK: "refreshGithubLink",
    TEST_GITHUB_TOKEN: "testGithubToken",
    SAVE_GITHUB_TOKEN: "saveGithubToken",
    CLEAR_GITHUB_TOKEN: "clearGithubToken",
    SET_GITHUB_ENHANCED: "setGithubEnhanced",
    SET_GITHUB_PROXY: "setGithubProxy",
} as const;

export const BRIDGE_STREAM = {
    CONFIG_CHANGED: "config-changed",
    OWNED_GROUPS_CHANGED: "owned-groups-changed",
    LOCAL_MARKET_EMOJIS_CHANGED: "local-market-emojis-changed",
    KEYWORD_ALERT: "keyword-alert",
    GITHUB_LINK_SETTINGS_CHANGED: "github-link-settings-changed",
} as const;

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

export type GitHubPreviewKind =
    | "repo"
    | "issue"
    | "pull"
    | "release"
    | "commit"
    | "profile";

export type GitHubLinkTarget =
    | { kind: "repo"; owner: string; repo: string }
    | { kind: "issue"; owner: string; repo: string; number: number }
    | { kind: "pull"; owner: string; repo: string; number: number }
    | { kind: "release"; owner: string; repo: string; tag?: string }
    | { kind: "commit"; owner: string; repo: string; sha: string }
    | { kind: "profile"; login: string };

export interface GitHubLanguageShare {
    name: string;
    bytes: number;
}

export interface GitHubPreviewDetails {
    author?: string;
    date?: string;
    tag?: string;
    sha?: string;
    issueReason?: string;
    stars?: number;
    forks?: number;
    publicRepos?: number;
    followers?: number;
    comments?: number;
    additions?: number;
    deletions?: number;
    changedFiles?: number;
    labels?: string[];
    languages?: GitHubLanguageShare[];
    isOrg?: boolean;
    latest?: boolean;
}

export interface GitHubPreviewData {
    kind: GitHubPreviewKind;
    title: string;
    subtitle: string;
    description: string;
    url: string;
    status: string;
    avatarUrl: string;
    stats: string;
    details?: GitHubPreviewDetails;
}

export type GitHubPreviewResult =
    | { status: "ok"; data: GitHubPreviewData }
    | { status: "not-found" }
    | { status: "rate-limited"; resetAt?: number }
    | { status: "skipped" }
    | { status: "error" };

export interface GitHubLinkSettings {
    hasToken: boolean;
    enhanced: boolean;
    proxyAddress: string;
    rateLimitedUntil: number | null;
}

export interface GitHubActionResult {
    ok: boolean;
    message: string;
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
