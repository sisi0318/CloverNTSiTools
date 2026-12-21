export interface SuperQQShowConfig {
    enabled: boolean;
    replaceChatAvatar: boolean;
    animateChatAvatar: boolean;
    clickChatAvatarToOpen: boolean;
    avatarContextMenu: boolean;
    sidebarButton: boolean;
    autoPlayAnimation: boolean;
}

export interface SuperQQShow2DItem {
    partType: number;
    itemId: string;
    aigcId: string;
    occupiedParts: number[];
}

export interface SuperQQShow2DProfile {
    available: boolean;
    uin: string;
    dressKey: string;
    updateTime: number;
    actionId: string;
    firstFrameIcon: string;
    hdImage: string;
    items: SuperQQShow2DItem[];
    skinTone?: string;
    /** td4.b.c 枚举值（常见 0/1/2） */
    characterType?: number;
    /** 总开关（key 47237）：0=默认开, 1=开, 2=关 */
    globalSwitch?: number;
    /** 聊天展示开关（key 47257）：0=默认开, 1=开, 2=关 */
    aioSwitch?: number;
}

export interface SuperQQShowAioAvatarTarget {
    uin: string;
    uid?: string;
}

export interface SuperQQShowAioAvatarEntry {
    uin: string;
    /** 已开通且存在有效 2D 形象，且用户未关闭总开关或聊天展示开关 */
    show: boolean;
    /** 2D 形象首帧透明图地址（优先 firstFrameIcon 186×279，回退 hdImage） */
    imageUrl?: string;
    /** 经主进程磁盘缓存代理后的 data:image/png;base64,... */
    imageDataUrl?: string;
    /** 2D 动作 ID（用于聊天头像实时播放 Spine 4.2 动效） */
    actionId?: string;
    /** 2D 装扮部件列表（仅 show=true 时返回） */
    items?: SuperQQShow2DItem[];
    /** 总开关（scene 1 / 0xfe1 key 47237）：0=默认开, 1=开, 2=关 */
    globalSwitch?: number;
    /** 聊天展示开关（scene 4 / 0xfe1 key 47257）：0=默认开, 1=开, 2=关 */
    aioSwitch?: number;
    switchSource?: "fe1" | "default";
}

export interface SuperQQShowBatchAioAvatarsRequest {
    targets: SuperQQShowAioAvatarTarget[];
    forceRefresh?: boolean;
}

export interface SuperQQShowBatchAioAvatarsResult {
    ok: boolean;
    packetLocked?: boolean;
    error?: string;
    items: Record<string, SuperQQShowAioAvatarEntry>;
}

export interface SuperQQShowProfileRequest {
    targetUin?: string;
    targetUid?: string;
    displayName?: string;
    forceRefresh?: boolean;
}

export interface SuperQQShowProfileResult {
    ok: boolean;
    error?: string;
    packetLocked?: boolean;
    uin: string;
    uid: string;
    displayName: string;
    avatarUrl: string;
    profile2d: SuperQQShow2DProfile;
}

export interface SuperQQShow2DBundleRequest {
    uin: string;
    actionId?: string;
    items: SuperQQShow2DItem[];
    firstFrameIcon?: string;
    hdImage?: string;
    /** 聊天头像动效模式跳过拉取官方高清静图，减少带宽与 IPC 载荷 */
    skipStaticImages?: boolean;
}

export interface SuperQQShow2DBundleResult {
    ok: boolean;
    error?: string;
    actionId: string;
    animationNames: string[];
    mergedSkeletonJson: string;
    combinedAtlasText: string;
    /** key = atlas page name (e.g. "item_1002000002/BaseBody_Calf_Left.png"), value = data:image/png;base64,... */
    textures: Record<string, string>;
    hdImageDataUrl?: string;
    firstFrameDataUrl?: string;
    loadedItemCount: number;
    failedItems: string[];
}

export interface SuperQQShowImageRequest {
    url: string;
}

export interface SuperQQShowImageResult {
    ok: boolean;
    error?: string;
    dataUrl?: string;
}

export interface SuperQQShowCacheStatsResult {
    ok: boolean;
    fileCount: number;
    totalBytes: number;
}
