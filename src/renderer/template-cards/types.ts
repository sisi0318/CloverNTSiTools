export interface RichUiColorStateSpec {
    normalColor?: string;
    selectColor?: string;
    disabledColor?: string;
}

export interface RichUiGradientSpec {
    startColor?: string;
    endColor?: string;
    isVertical?: boolean;
    orientation?: string;
}

export interface RichUiColorTokenObject {
    type?: string;
    token?: string;
}

export interface RichUiInitEvents {
    visibleCtr?: {
        visible?: string | boolean | number;
        visibleBehave?: string;
        src?: string;
    };
    resetLayout?: {
        needReset?: string | boolean | number;
        width?: number;
        height?: number;
        ratio?: number;
    };
    resetWidth?: {
        width?: string | number;
    };
    resetHeight?: {
        height?: string | number;
    };
    resetRadius?: {
        needReset?: string | boolean | number;
        radius?: number;
    };
}

export interface RichUiLayoutNode {
    viewId?: string;
    viewType?: string;
    direction?: "vertical" | "horizontal" | "horizontalScroll" | string;
    width?: number;
    height?: number;
    ratio?: number;
    gravity?: string;
    marginLeft?: number;
    marginTop?: number;
    marginRight?: number;
    marginBottom?: number;
    borderRadius?: number;
    backgroundColor?: string;
    layout?: RichUiLayoutNode[];
}

export interface RichUiAttrNode {
    viewId?: string;
    radius?: number;
    borderRadius?: number;
    backgroundColor?: string;
    borderWidth?: number;
    border?: string | RichUiColorStateSpec;
    solid?: RichUiColorStateSpec;
    gradient?: RichUiGradientSpec;
    clickable?: boolean;
    enabled?: boolean;
    visibility?: string;
    schema?: string;
    pcSchema?: string;
    minHeight?: number;
    blur?: number | string;
    // text
    text?: string;
    textSize?: number;
    textColor?: string | RichUiColorTokenObject;
    textColorDisabled?: string | RichUiColorTokenObject;
    maxLine?: number;
    ellipsize?: string;
    fontBold?: boolean;
    lineHeightRatio?: number;
    textGravity?: string;
    // image / animatedImage
    src?: string;
    failedSrc?: string;
    contentMode?: number;
    // avatar / multiAvatar
    uin?: string;
    space?: number;
    contentList?: string[];
    // labels
    labelItems?: unknown;
    labels?: unknown;
    labelsMaxLine?: number;
    // progress / toggle
    progress?: number | string;
    checked?: boolean | string;
    // events
    event?: {
        init?: RichUiInitEvents;
        update?: RichUiInitEvents;
    };
    attributes?: RichUiAttrNode[];
}

export interface RichUiTemplateExtra {
    dynamicParams?: string[];
    arrays?: string[];
    urlObjects?: string[];
}

export interface RichUiTemplate {
    version?: number;
    templateId?: string;
    extra?: RichUiTemplateExtra;
    layout: RichUiLayoutNode;
    attributes: RichUiAttrNode;
}

export interface RichUiClickPayload {
    viewId: string;
    schema: string;
    pcSchema: string;
    data: Record<string, unknown>;
    event: MouseEvent;
}

export interface RichUiRenderOptions {
    /** 默认卡片宽度（当根节点 width === -1 时生效），单位 px */
    cardWidth?: number;
    /** 当前是否深色主题 */
    isDark?: boolean;
    /** 节点点击回调 */
    onSchemaClick?: (payload: RichUiClickPayload) => void;
    /** 图片代理加载回退（应对防盗链或跨域加载失败的图片） */
    resolveImageUrl?: (url: string) => string;
}

export interface ParsedArkCardSeed {
    app: string;
    view: string;
    bizsrc: string;
    prompt: string;
    ver: string;
    rawJson: Record<string, unknown>;
    /** 从 meta[view] 或 meta 首个对象解出的核心业务数据 */
    metaData: Record<string, unknown>;
    /** 群号或会话 peerUid（来自消息记录） */
    groupId: string;
    peerUid: string;
    chatType: number;
    msgId: string;
    senderUin: string;
    senderNick: string;
    /** 用于动态更新的唯一 req_id / biz_data（如 "<groupId>_<pollId>"） */
    reqId: string;
    /** 唯一去重键 */
    dedupeKey: string;
}
