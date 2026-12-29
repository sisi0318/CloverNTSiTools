/* ==================== #10 免打扰关键词提醒收件箱 ==================== */

export interface KeywordAlertInboxItem {
    id: string;
    groupId: string;
    groupName: string;
    senderUin: string;
    senderName: string;
    matchedRule: string;
    preview: string;
    timestamp: number;
    read: boolean;
}

export interface KeywordAlertInboxSnapshot {
    items: KeywordAlertInboxItem[];
    unreadCount: number;
}

export interface MarkKeywordAlertReadRequest {
    id?: string;
    groupId?: string;
    all?: boolean;
}

/* ==================== #8 群成员潜水排查 ==================== */

export interface GroupInactiveMemberItem {
    uin: string;
    uid: string;
    nickname: string;
    card: string;
    role: string;
    joinTime: number;
    lastSpeakTime: number;
    level: number;
    shutUpTimestamp: number;
    avatarUrl: string;
    neverSpoke: boolean;
}

export interface GetGroupInactiveMembersRequest {
    groupId: string;
    forceRefresh?: boolean;
}

export interface GetGroupInactiveMembersResult {
    ok: boolean;
    groupId: string;
    groupName: string;
    selfUin: string;
    selfRole: "owner" | "admin" | "member";
    totalCount: number;
    members: GroupInactiveMemberItem[];
    error?: string;
}

export interface GroupAdminKickRequest {
    groupId: string;
    targetUin: string;
    rejectAddAgain?: boolean;
}

/* ==================== #2 自定义音频直发语音条 ==================== */

export interface PickAudioFileResult {
    ok: boolean;
    canceled?: boolean;
    filePath?: string;
    fileName?: string;
    fileSize?: number;
    error?: string;
}

export interface SendCustomVoiceRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    filePath: string;
    /** 可选裁剪区间（秒） */
    trimStartSec?: number;
    trimEndSec?: number;
}

export interface SendCustomVoiceResult {
    ok: boolean;
    durationSec?: number;
    fileSize?: number;
    encoder?: "passthrough-silk" | "silk-wasm" | "ffmpeg-silk";
    error?: string;
}

/* ==================== #5 拍一拍自定义文案 & 一键拍一拍 ==================== */

export interface SendPokeRequest {
    chatType: number;
    peerUid: string;
    targetUin: string;
}

export interface SendPokeResult {
    ok: boolean;
    message?: string;
    error?: string;
}

export interface PokeCustomSettings {
    enabled: boolean;
    customText: string;
    actionId: number;
    effectId: number;
    source: "oidb" | "local";
}

export interface GetPokeSettingsResult {
    ok: boolean;
    settings: PokeCustomSettings;
    packetLocked?: boolean;
    error?: string;
}

export interface SetPokeSettingsRequest {
    enabled?: boolean;
    customText?: string;
    effectId?: number;
}

export interface SetPokeSettingsResult {
    ok: boolean;
    settings?: PokeCustomSettings;
    message?: string;
    error?: string;
}

/* ==================== #7 群精华消息 & 群相册 ==================== */

export interface GroupEssenceSegment {
    kind: "text" | "image" | "file" | "face" | "other";
    text?: string;
    imageUrl?: string;
    fileName?: string;
}

export interface GroupEssenceItem {
    groupId: string;
    messageId: number;
    msgId: string;
    msgSeq: string;
    msgRandom: string;
    senderUin: string;
    senderName: string;
    operatorUin: string;
    operatorName: string;
    addTime: number;
    contentSummary: string;
    segments: GroupEssenceSegment[];
}

export interface GetGroupEssenceRequest {
    groupId: string;
}

export interface GetGroupEssenceResult {
    ok: boolean;
    groupId: string;
    selfRole: "owner" | "admin" | "member";
    items: GroupEssenceItem[];
    error?: string;
}

export interface MutateGroupEssenceRequest {
    groupId: string;
    msgId?: string;
    msgSeq?: string;
    msgRandom?: string;
    messageId?: number;
    action: "add" | "remove";
}

export interface MutateGroupEssenceResult {
    ok: boolean;
    message?: string;
    error?: string;
}

export interface GroupAlbumSummaryItem {
    albumId: string;
    groupId: string;
    name: string;
    desc: string;
    createTime: number;
    updateTime: number;
    totalMediaCount: number;
    coverUrl: string;
}

export interface GroupAlbumMediaEntry {
    lloc: string;
    albumId: string;
    batchId: string;
    mediaType: number;
    url: string;
    width: number;
    height: number;
    uploadTime: number;
    uploaderUin: string;
    uploaderName?: string;
}

export interface GetGroupAlbumsRequest {
    groupId: string;
}

export interface GetGroupAlbumsResult {
    ok: boolean;
    groupId: string;
    albums: GroupAlbumSummaryItem[];
    error?: string;
}

export interface GetGroupAlbumMediasRequest {
    groupId: string;
    albumId: string;
}

export interface GetGroupAlbumMediasResult {
    ok: boolean;
    groupId: string;
    albumId: string;
    medias: GroupAlbumMediaEntry[];
    error?: string;
}

export interface CreateGroupAlbumRequest {
    groupId: string;
    name: string;
    desc?: string;
}

export interface CreateGroupAlbumResult {
    ok: boolean;
    albumId?: string;
    error?: string;
}

export interface DeleteGroupAlbumRequest {
    groupId: string;
    albumId: string;
}

export interface DeleteGroupAlbumResult {
    ok: boolean;
    error?: string;
}

/* ==================== 群聊徽章增强（群荣誉火花 / 会员铭牌 / 特权标识） ==================== */

export interface GroupBadgeIconItem {
    /** 分类标识：主铭牌 / 扩展铭牌 / 群荣誉火花 / 特权图标 */
    kind: "vip-nameplate" | "vip-extend" | "group-honor" | "privilege";
    /** 显示用图标 URL（本地 appimg:// 或官方 HTTPS CDN） */
    iconUrl: string;
    /** 备用静态图标 URL（动图加载失败时自动回退） */
    fallbackUrl?: string;
    /** 悬停提示文案（如 "年费超级会员 Lv.10" / "群聊炽焰 · 连续 12 天"） */
    tooltip: string;
    /** 排序权重（越小越靠前） */
    order: number;
    /** 是否为宽幅铭牌图（按高度自适应宽度，避免挤压） */
    wide?: boolean;
}

export interface GroupMemberBadgeProfile {
    uin: string;
    uid?: string;
    /** 是否满足超级会员 / 大会员红名条件 */
    isSvipOrBigClub: boolean;
    /** 会员类型标签（如 "年费超级会员 Lv.10" / "大会员 Lv.8"） */
    vipLabel?: string;
    /** 群荣誉与群聊互动标识（龙王 / 群聊之火 / 群聊炽焰 / 快乐源泉 / 冒尖小春笋等） */
    honors: GroupBadgeIconItem[];
    /** 会员主铭牌 & 扩展铭牌 */
    vipBadges: GroupBadgeIconItem[];
    /** 额外特权图标（黄钻 / 绿钻 / 音乐包等） */
    privileges: GroupBadgeIconItem[];
}

export interface GroupBadgeMemberQuery {
    uin: string;
    uid?: string;
}

export interface BatchGetGroupMemberBadgesRequest {
    groupId: string;
    members: GroupBadgeMemberQuery[];
    /** 需要拉取的模块（节省无关网络开销） */
    wantHonor: boolean;
    preferRichHonorIcon: boolean;
    wantVip: boolean;
    /** 仅展示已佩戴/开启群聊展示的会员铭牌与扩展挂饰（对齐手机 QQ `vipStarFlag` + `aioBadgeShowSwitch`） */
    onlyWornVipBadges?: boolean;
    wantPrivileges: boolean;
    forceRefresh?: boolean;
}

export interface BatchGetGroupMemberBadgesResult {
    ok: boolean;
    groupId: string;
    /** 该群是否开启群荣誉展示（基于 0x88d group_flag_ext3 bit 25） */
    groupHonorOpen?: boolean;
    profiles: Record<string, GroupMemberBadgeProfile>;
    error?: string;
}

export interface GroupBadgesInvalidatedEvent {
    /** 会员铭牌 / 扩展挂饰 / 特权等 VAS 数据发生变更的用户 UIN */
    vasUins?: string[];
    /** 会员铭牌 / 扩展挂饰 / 特权等 VAS 数据发生变更的用户 UID */
    vasUids?: string[];
    /** 群荣誉（龙王 / 火花等）发生变更的群号 */
    honorGroupIds?: string[];
    /** 是否强制穿透本地缓存拉取最新数据 */
    forceRefresh?: boolean;
}

/* ==================== 第三方图片查看器替换 ==================== */

export interface DetectedImageViewerItem {
    id: string;
    name: string;
    executablePath: string;
    defaultArgs: string;
}

export interface DetectImageViewersResult {
    ok: boolean;
    viewers: DetectedImageViewerItem[];
}

export interface PickImageViewerExecutableResult {
    ok: boolean;
    cancelled?: boolean;
    executablePath?: string;
    error?: string;
}

export interface TestImageViewerResult {
    ok: boolean;
    message?: string;
    error?: string;
}
