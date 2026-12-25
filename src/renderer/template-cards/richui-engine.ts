import type {
    RichUiAttrNode,
    RichUiColorStateSpec,
    RichUiLayoutNode,
    RichUiRenderOptions,
    RichUiTemplate,
} from "./types";

import { RICHUI_TOKEN_CSS, resolveRichUiColor } from "./tokens";

export const DEFAULT_RICHUI_CARD_WIDTH = 286;

export const RICHUI_ENGINE_STYLES = `
${RICHUI_TOKEN_CSS}

[data-sitools-template-hidden="1"] {
    display: none !important;
}

.sitools-rui-host {
    display: inline-block;
    max-width: 100%;
    vertical-align: top;
    text-align: left;
}

.sitools-rui-root {
    box-sizing: border-box;
    font-family: inherit;
    text-align: left;
    line-height: 1.35;
    color: var(--rui-text-primary);
    -webkit-font-smoothing: antialiased;
    user-select: none;
    position: relative;
}

.sitools-rui-card-surface {
    box-shadow: var(--rui-card-shadow);
    border: 1px solid var(--rui-card-ring);
}

.sitools-rui-root,
.sitools-rui-root * {
    box-sizing: border-box;
}

.sitools-rui-node {
    min-width: 0;
    min-height: 0;
}

.sitools-rui-clickable {
    cursor: pointer;
    transition: opacity 0.14s ease, filter 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
}

.sitools-rui-clickable:active {
    opacity: 0.88;
}

.sitools-rui-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 10px;
    border-style: solid;
    border-width: 0;
    outline: none;
    font-family: inherit;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.sitools-rui-btn.sitools-rui-clickable:hover:not([data-disabled="1"]) {
    filter: brightness(0.96);
}

.sitools-rui-btn[data-disabled="1"] {
    cursor: default;
}

.sitools-rui-img {
    display: block;
    flex-shrink: 0;
    user-select: none;
    -webkit-user-drag: none;
}

body[q-theme="dark"] .sitools-rui-img[data-rui-id="bgImg"],
body.q-theme-tokens-dark .sitools-rui-img[data-rui-id="bgImg"],
html[theme="dark"] .sitools-rui-img[data-rui-id="bgImg"] {
    opacity: 0.45;
}

.sitools-rui-token-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    user-select: none;
}

.sitools-rui-token-icon svg {
    width: 100%;
    height: 100%;
    display: block;
}

.sitools-rui-avatar {
    display: block;
    flex-shrink: 0;
    object-fit: cover;
    user-select: none;
    -webkit-user-drag: none;
    background: var(--rui-fill-standard-primary);
}

.sitools-rui-labels {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    overflow: hidden;
}

.sitools-rui-label-chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 1px 6px;
    border-radius: 4px;
    white-space: nowrap;
    line-height: 1.4;
}

.sitools-rui-hscroll {
    display: flex;
    flex-direction: row;
    overflow-x: auto;
    scrollbar-width: none;
}

.sitools-rui-hscroll::-webkit-scrollbar {
    display: none;
}

/* 顶部轻微悬浮操作条（用于动态卡片刷新 / 查看详情入口，不破坏原生布局） */
.sitools-rui-card-wrap {
    position: relative;
    display: inline-block;
    max-width: 100%;
}

.sitools-rui-toolbar {
    position: absolute;
    top: 6px;
    right: 6px;
    z-index: 10;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.16s ease;
}

.sitools-rui-card-wrap:hover .sitools-rui-toolbar,
.sitools-rui-toolbar[data-busy="1"] {
    opacity: 1;
    pointer-events: auto;
}

.sitools-rui-tool-btn {
    width: 22px;
    height: 22px;
    padding: 0;
    border: 1px solid var(--rui-border-light);
    border-radius: 6px;
    background: color-mix(in srgb, var(--rui-bubble-guest) 88%, transparent);
    backdrop-filter: blur(6px);
    color: var(--rui-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-rui-tool-btn:hover {
    background: var(--rui-fill-standard-secondary);
    color: var(--rui-text-primary);
}

.sitools-rui-tool-btn[data-spinning="1"] svg {
    animation: sitools-rui-spin 0.8s linear infinite;
}

@keyframes sitools-rui-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
`;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readDataValue(data: Record<string, unknown>, key: string): unknown {
    if (key in data) {
        return data[key];
    }
    if (key.includes(".")) {
        const parts = key.split(".");
        let cur: unknown = data;
        for (const p of parts) {
            if (!isRecord(cur) || !(p in cur)) {
                return undefined;
            }
            cur = cur[p];
        }
        return cur;
    }
    return undefined;
}

function valueToString(val: unknown): string {
    if (val === null || val === undefined) {
        return "";
    }
    if (typeof val === "string") {
        return val;
    }
    if (typeof val === "number" || typeof val === "boolean") {
        return String(val);
    }
    return "";
}

/**
 * 完整还原 com.tencent.android.androidbypass.richui.utils.a：
 * - 单值 "$$key" 从 dataJson 取值
 * - 含 "%" 的表达式按 "%" 拆段，逐段替换 "$$key" 后拼接（如 "picture_preview%$$preview"）
 */
export function resolveRichUiExpression(
    raw: unknown,
    data: Record<string, unknown>,
): string {
    if (typeof raw !== "string") {
        return valueToString(raw);
    }
    if (!raw.includes("$$")) {
        return raw;
    }
    if (raw.includes("%")) {
        const parts = raw.split("%");
        let out = "";
        for (const part of parts) {
            if (part.startsWith("$$")) {
                out += valueToString(readDataValue(data, part.slice(2)));
            }
            else {
                out += part;
            }
        }
        return out;
    }
    if (raw.startsWith("$$")) {
        return valueToString(readDataValue(data, raw.slice(2)));
    }
    return raw.replace(/\$\$([A-Za-z0-9_.-]+)/g, (_, k: string) =>
        valueToString(readDataValue(data, k)));
}

function isTruthyFlag(val: string): boolean {
    const trimmed = val.trim().toLowerCase();
    return trimmed === "true" || trimmed === "1";
}

function isVisibleValue(val: string): boolean {
    const trimmed = val.trim();
    if (!trimmed) {
        return false;
    }
    if (trimmed.toLowerCase() === "false") {
        return false;
    }
    return true;
}

type ParentMode = "root" | "vertical" | "horizontal" | "frame";

interface GravityFlags {
    center: boolean;
    centerVertical: boolean;
    centerHorizontal: boolean;
    left: boolean;
    right: boolean;
    top: boolean;
    bottom: boolean;
}

function parseGravity(raw?: string): GravityFlags {
    const tokens = new Set(
        (raw ?? "")
            .split(/[|,\s]+/)
            .map(t => t.trim().toLowerCase())
            .filter(Boolean),
    );
    return {
        center: tokens.has("center"),
        centerVertical: tokens.has("centervertical") || tokens.has("center_vertical"),
        centerHorizontal: tokens.has("centerhorizontal") || tokens.has("center_horizontal"),
        left: tokens.has("left") || tokens.has("start"),
        right: tokens.has("right") || tokens.has("end"),
        top: tokens.has("top"),
        bottom: tokens.has("bottom"),
    };
}

function getBorderColor(
    border: string | RichUiColorStateSpec | undefined,
    disabled: boolean,
): string {
    if (!border) {
        return "";
    }
    if (typeof border === "string") {
        return resolveRichUiColor(border);
    }
    if (disabled && border.disabledColor) {
        return resolveRichUiColor(border.disabledColor);
    }
    return resolveRichUiColor(border.normalColor ?? border.selectColor);
}

function getSolidColor(
    solid: RichUiColorStateSpec | undefined,
    disabled: boolean,
): { normal: string; hover: string } {
    if (!solid) {
        return { normal: "", hover: "" };
    }
    if (disabled && solid.disabledColor) {
        const c = resolveRichUiColor(solid.disabledColor);
        return { normal: c, hover: c };
    }
    const normal = resolveRichUiColor(solid.normalColor);
    const hover = resolveRichUiColor(solid.selectColor ?? solid.normalColor);
    return { normal, hover };
}

function buildAttrLookup(attrChildren: RichUiAttrNode[] | undefined): Map<string, RichUiAttrNode> {
    const map = new Map<string, RichUiAttrNode>();
    if (!Array.isArray(attrChildren)) {
        return map;
    }
    for (const child of attrChildren) {
        if (child && typeof child.viewId === "string" && child.viewId) {
            map.set(child.viewId, child);
        }
    }
    return map;
}

function resolveQqAvatarUrl(uinRaw: string): string {
    const trimmed = uinRaw.trim();
    if (!trimmed) {
        return "";
    }
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    const digits = trimmed.replace(/\D/g, "");
    if (!digits) {
        return "";
    }
    return `https://q1.qlogo.cn/g?b=qq&nk=${digits}&s=100`;
}

function safeImageUrl(raw: string, resolveImageUrl?: (url: string) => string): string {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:image/")) {
        return resolveImageUrl ? resolveImageUrl(trimmed) : trimmed;
    }
    if (trimmed.startsWith("//")) {
        const full = `https:${trimmed}`;
        return resolveImageUrl ? resolveImageUrl(full) : full;
    }
    return "";
}

function applyContentMode(img: HTMLImageElement, contentMode?: number): void {
    // RichUI contentMode: 0/1 = aspectFit (contain), 2 = aspectFill (cover), 3 = scaleToFill (fill)
    if (contentMode === 0 || contentMode === 1) {
        img.style.objectFit = "contain";
    }
    else if (contentMode === 3) {
        img.style.objectFit = "fill";
    }
    else {
        img.style.objectFit = "cover";
    }
}

function applyNodeSizing(
    el: HTMLElement,
    parentMode: ParentMode,
    width: number,
    height: number,
    ratio: number | undefined,
    gravity: GravityFlags,
    margins: { l: number; t: number; r: number; b: number },
    cardWidth: number,
    isReplacedImg: boolean,
): void {
    if (margins.l !== 0)
        el.style.marginLeft = `${margins.l}px`;
    if (margins.t !== 0)
        el.style.marginTop = `${margins.t}px`;
    if (margins.r !== 0)
        el.style.marginRight = `${margins.r}px`;
    if (margins.b !== 0)
        el.style.marginBottom = `${margins.b}px`;

    const hasRatio = typeof ratio === "number" && Number.isFinite(ratio) && ratio > 0;
    if (hasRatio) {
        el.style.aspectRatio = String(ratio);
    }

    if (parentMode === "root") {
        if (width === -1) {
            el.style.width = `${cardWidth}px`;
            el.style.maxWidth = "calc(100vw - 110px)";
        }
        else if (width > 0) {
            el.style.width = `${width}px`;
            el.style.maxWidth = "calc(100vw - 110px)";
        }
        else {
            el.style.width = "fit-content";
            el.style.maxWidth = `${cardWidth}px`;
        }
        if (height > 0) {
            el.style.height = `${height}px`;
        }
        else {
            el.style.height = "auto";
        }
        return;
    }

    if (parentMode === "vertical") {
        // 主轴为 Y，交叉轴为 X
        if (width === -1) {
            if (isReplacedImg && hasRatio) {
                const hMargin = margins.l + margins.r;
                el.style.width = hMargin !== 0 ? `calc(100% - ${hMargin}px)` : "100%";
            }
            else {
                el.style.alignSelf = "stretch";
                el.style.width = "auto";
            }
        }
        else if (width >= 0) {
            el.style.width = `${width}px`;
            if (gravity.center || gravity.centerHorizontal) {
                el.style.alignSelf = "center";
            }
            else if (gravity.right) {
                el.style.alignSelf = "flex-end";
            }
            else {
                el.style.alignSelf = "flex-start";
            }
        }
        else {
            // -2 wrap_content
            el.style.width = "fit-content";
            el.style.maxWidth = "100%";
            if (gravity.center || gravity.centerHorizontal) {
                el.style.alignSelf = "center";
            }
            else if (gravity.right) {
                el.style.alignSelf = "flex-end";
            }
            else {
                el.style.alignSelf = "flex-start";
            }
        }

        if (height === -1) {
            el.style.flex = "1 1 0%";
            el.style.minHeight = "0";
        }
        else if (height >= 0) {
            el.style.flex = "0 0 auto";
            el.style.height = `${height}px`;
        }
        else {
            el.style.flex = "0 0 auto";
            el.style.height = "auto";
        }
        return;
    }

    if (parentMode === "horizontal") {
        // 主轴为 X，交叉轴为 Y
        if (width === -1) {
            el.style.flex = "1 1 0%";
            el.style.minWidth = "0";
        }
        else if (width >= 0) {
            el.style.flex = `0 0 ${width}px`;
            el.style.width = `${width}px`;
        }
        else {
            el.style.flex = "0 0 auto";
            el.style.width = "auto";
        }

        if (height === -1) {
            el.style.alignSelf = "stretch";
            el.style.height = "auto";
        }
        else if (height >= 0) {
            el.style.height = `${height}px`;
            if (gravity.center || gravity.centerVertical) {
                el.style.alignSelf = "center";
            }
            else if (gravity.bottom) {
                el.style.alignSelf = "flex-end";
            }
            else {
                el.style.alignSelf = "flex-start";
            }
        }
        else {
            el.style.height = "auto";
            if (gravity.center || gravity.centerVertical) {
                el.style.alignSelf = "center";
            }
            else if (gravity.bottom) {
                el.style.alignSelf = "flex-end";
            }
            else {
                el.style.alignSelf = "flex-start";
            }
        }
        return;
    }

    // FrameLayout (CSS Grid 1/1 叠层)
    el.style.gridArea = "1 / 1";

    if (width === -1) {
        if (isReplacedImg && hasRatio) {
            const hMargin = margins.l + margins.r;
            el.style.width = hMargin !== 0 ? `calc(100% - ${hMargin}px)` : "100%";
            el.style.justifySelf = "start";
        }
        else {
            el.style.justifySelf = "stretch";
            el.style.width = "auto";
        }
    }
    else if (width >= 0) {
        el.style.width = `${width}px`;
        if (gravity.center || gravity.centerHorizontal) {
            el.style.justifySelf = "center";
        }
        else if (gravity.right) {
            el.style.justifySelf = "end";
        }
        else {
            el.style.justifySelf = "start";
        }
    }
    else {
        el.style.width = "max-content";
        el.style.maxWidth = "100%";
        if (gravity.center || gravity.centerHorizontal) {
            el.style.justifySelf = "center";
        }
        else if (gravity.right) {
            el.style.justifySelf = "end";
        }
        else {
            el.style.justifySelf = "start";
        }
    }

    if (height === -1) {
        el.style.alignSelf = "stretch";
        el.style.height = "auto";
    }
    else if (height >= 0) {
        el.style.height = `${height}px`;
        if (gravity.center || gravity.centerVertical) {
            el.style.alignSelf = "center";
        }
        else if (gravity.bottom) {
            el.style.alignSelf = "end";
        }
        else {
            el.style.alignSelf = "start";
        }
    }
    else {
        el.style.height = "auto";
        if (gravity.center || gravity.centerVertical) {
            el.style.alignSelf = "center";
        }
        else if (gravity.bottom) {
            el.style.alignSelf = "end";
        }
        else {
            el.style.alignSelf = "start";
        }
    }
}

function renderNode(
    layoutNode: RichUiLayoutNode,
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    parentMode: ParentMode,
    options: RichUiRenderOptions,
    cardWidth: number,
): HTMLElement | null {
    const viewId = layoutNode.viewId ?? attrNode?.viewId ?? "";
    const viewType = layoutNode.viewType ?? "";
    const initEvents = attrNode?.event?.init;

    // 1. 初始可见性判断（visibility + event.init.visibleCtr）
    let invisiblePlaceholder = false;
    const baseVisibility = (attrNode?.visibility ?? "").trim().toUpperCase();
    if (initEvents?.visibleCtr) {
        const resolvedVisible = resolveRichUiExpression(initEvents.visibleCtr.visible, data);
        const shown = isVisibleValue(resolvedVisible);
        if (!shown) {
            const behave = (initEvents.visibleCtr.visibleBehave ?? "GONE").trim().toUpperCase();
            if (behave === "INVISIBLE") {
                invisiblePlaceholder = true;
            }
            else {
                return null;
            }
        }
    }
    else if (baseVisibility === "GONE") {
        return null;
    }
    else if (baseVisibility === "INVISIBLE") {
        invisiblePlaceholder = true;
    }

    // 2. 尺寸与圆角（含 resetLayout / resetWidth / resetHeight / resetRadius）
    let width = typeof layoutNode.width === "number" ? layoutNode.width : -2;
    let height = typeof layoutNode.height === "number" ? layoutNode.height : -2;
    let ratio = typeof layoutNode.ratio === "number" ? layoutNode.ratio : undefined;
    let radius = typeof attrNode?.radius === "number"
        ? attrNode.radius
        : typeof attrNode?.borderRadius === "number"
            ? attrNode.borderRadius
            : typeof layoutNode.borderRadius === "number"
                ? layoutNode.borderRadius
                : 0;

    if (initEvents?.resetLayout) {
        const need = resolveRichUiExpression(initEvents.resetLayout.needReset, data);
        if (isTruthyFlag(need)) {
            if (typeof initEvents.resetLayout.width === "number" && !Number.isNaN(initEvents.resetLayout.width)) {
                width = initEvents.resetLayout.width;
            }
            if (typeof initEvents.resetLayout.height === "number" && !Number.isNaN(initEvents.resetLayout.height)) {
                height = initEvents.resetLayout.height;
            }
            if (typeof initEvents.resetLayout.ratio === "number" && initEvents.resetLayout.ratio > 0) {
                ratio = initEvents.resetLayout.ratio;
            }
        }
    }

    if (initEvents?.resetWidth) {
        const resolvedW = resolveRichUiExpression(initEvents.resetWidth.width, data);
        const parsedW = Number.parseFloat(resolvedW);
        if (Number.isFinite(parsedW) && parsedW > 0) {
            width = parsedW;
        }
    }

    if (initEvents?.resetHeight) {
        const resolvedH = resolveRichUiExpression(initEvents.resetHeight.height, data);
        const parsedH = Number.parseFloat(resolvedH);
        if (Number.isFinite(parsedH) && parsedH > 0) {
            height = parsedH;
        }
    }

    if (initEvents?.resetRadius) {
        const need = resolveRichUiExpression(initEvents.resetRadius.needReset, data);
        if (isTruthyFlag(need) && typeof initEvents.resetRadius.radius === "number") {
            radius = initEvents.resetRadius.radius;
        }
    }

    const margins = {
        l: typeof layoutNode.marginLeft === "number" ? layoutNode.marginLeft : 0,
        t: typeof layoutNode.marginTop === "number" ? layoutNode.marginTop : 0,
        r: typeof layoutNode.marginRight === "number" ? layoutNode.marginRight : 0,
        b: typeof layoutNode.marginBottom === "number" ? layoutNode.marginBottom : 0,
    };
    const gravity = parseGravity(layoutNode.gravity);

    let el: HTMLElement;
    let isReplacedImg = false;

    // 3. 按 viewType 创建具体节点
    if (viewType === "text") {
        el = createTextElement(attrNode, data, width, height, parentMode);
    }
    else if (viewType === "image" || viewType === "animatedImage") {
        const created = createImageElement(attrNode, data, options);
        el = created.el;
        isReplacedImg = created.isImg;
    }
    else if (viewType === "avatar") {
        el = createAvatarElement(attrNode, data, options);
        isReplacedImg = el.tagName === "IMG";
    }
    else if (viewType === "multiAvatar") {
        el = createMultiAvatarElement(attrNode, data, height > 0 ? height : 18, options);
    }
    else if (viewType === "btn") {
        el = createButtonElement(attrNode, data);
    }
    else if (viewType === "labels") {
        el = createLabelsElement(attrNode, data, options);
    }
    else if (viewType === "gradient") {
        el = createGradientElement(attrNode);
    }
    else if (viewType === "circularProgress") {
        el = createCircularProgressElement(attrNode, data, width > 0 ? width : 24);
    }
    else {
        // ViewGroupNode（vertical / horizontal / horizontalScroll / FrameLayout 叠层）或纯色占位块
        el = document.createElement("div");
        const dir = layoutNode.direction;
        let childParentMode: ParentMode = "frame";
        if (dir === "vertical") {
            el.style.display = "flex";
            el.style.flexDirection = "column";
            childParentMode = "vertical";
        }
        else if (dir === "horizontal") {
            el.style.display = "flex";
            el.style.flexDirection = "row";
            childParentMode = "horizontal";
        }
        else if (dir === "horizontalScroll") {
            el.classList.add("sitools-rui-hscroll");
            childParentMode = "horizontal";
        }
        else {
            el.style.display = "grid";
            el.style.gridTemplateColumns = width === -2 ? "auto" : "minmax(0, 1fr)";
            el.style.gridTemplateRows = height === -2 ? "auto" : "minmax(0, 1fr)";
            childParentMode = "frame";
        }

        const children = Array.isArray(layoutNode.layout) ? layoutNode.layout : [];
        if (children.length > 0) {
            const attrMap = buildAttrLookup(attrNode?.attributes);
            const attrArr = Array.isArray(attrNode?.attributes) ? attrNode.attributes : [];
            for (let i = 0; i < children.length; i += 1) {
                const childLayout = children[i];
                const childAttr = (childLayout.viewId && attrMap.get(childLayout.viewId))
                    || attrArr[i];
                const childEl = renderNode(
                    childLayout,
                    childAttr,
                    data,
                    childParentMode,
                    options,
                    cardWidth,
                );
                if (childEl) {
                    el.append(childEl);
                }
            }
        }
    }

    el.classList.add("sitools-rui-node");
    if (viewId) {
        el.dataset.ruiId = viewId;
    }
    if (parentMode === "root") {
        el.classList.add("sitools-rui-root");
        if (attrNode?.backgroundColor || layoutNode.backgroundColor || radius > 0) {
            el.classList.add("sitools-rui-card-surface");
        }
    }

    // 4. 通用视觉属性（backgroundColor / radius / border / minHeight / blur / visibility）
    const rawBg = attrNode?.backgroundColor ?? layoutNode.backgroundColor;
    if (rawBg && viewType !== "btn" && viewType !== "gradient") {
        const bgColor = resolveRichUiColor(resolveRichUiExpression(rawBg, data));
        if (bgColor) {
            el.style.backgroundColor = bgColor;
        }
    }

    if (radius > 0) {
        el.style.borderRadius = `${radius}px`;
        if (!isReplacedImg && viewType !== "text") {
            el.style.overflow = "hidden";
        }
    }

    if (viewType !== "btn") {
        const borderW = typeof attrNode?.borderWidth === "number" ? attrNode.borderWidth : 0;
        const borderCol = getBorderColor(attrNode?.border, false);
        if (borderW > 0 && borderCol) {
            el.style.border = `${borderW}px solid ${borderCol}`;
        }
    }

    if (typeof attrNode?.minHeight === "number" && attrNode.minHeight > 0) {
        el.style.minHeight = `${attrNode.minHeight}px`;
    }

    if (attrNode?.blur !== undefined && attrNode.blur !== null && attrNode.blur !== "") {
        const blurNum = Number(attrNode.blur);
        if (Number.isFinite(blurNum) && blurNum > 0) {
            el.style.filter = `blur(${Math.min(24, blurNum)}px)`;
        }
    }

    if (invisiblePlaceholder) {
        el.style.visibility = "hidden";
        el.style.pointerEvents = "none";
    }

    // 5. 布局定位与尺寸
    applyNodeSizing(
        el,
        parentMode,
        width,
        height,
        ratio,
        gravity,
        margins,
        cardWidth,
        isReplacedImg,
    );

    // 6. 点击事件绑定（schema / pcSchema / clickable）
    const schema = attrNode?.schema ? resolveRichUiExpression(attrNode.schema, data).trim() : "";
    const pcSchema = attrNode?.pcSchema ? resolveRichUiExpression(attrNode.pcSchema, data).trim() : "";
    const isEnabled = attrNode?.enabled !== false;
    const isClickable = isEnabled && (Boolean(attrNode?.clickable) || Boolean(schema) || Boolean(pcSchema));

    if (isClickable && (schema || pcSchema) && options.onSchemaClick) {
        el.classList.add("sitools-rui-clickable");
        el.dataset.ruiSchema = pcSchema || schema;
        el.addEventListener("click", ev => {
            ev.stopPropagation();
            options.onSchemaClick?.({
                viewId,
                schema,
                pcSchema,
                data,
                event: ev,
            });
        });
    }

    return el;
}

function createTextElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    width: number,
    height: number,
    parentMode: ParentMode,
): HTMLElement {
    const text = resolveRichUiExpression(attrNode?.text ?? "", data);
    const textSize = typeof attrNode?.textSize === "number" && attrNode.textSize > 0
        ? attrNode.textSize
        : 14;
    const textColor = resolveRichUiColor(
        typeof attrNode?.textColor === "string"
            ? resolveRichUiExpression(attrNode.textColor, data)
            : attrNode?.textColor,
    );
    const maxLine = typeof attrNode?.maxLine === "number" && attrNode.maxLine > 0
        ? attrNode.maxLine
        : 0;
    const fontBold = Boolean(attrNode?.fontBold);
    const lineHeightRatio = typeof attrNode?.lineHeightRatio === "number" && attrNode.lineHeightRatio > 0
        ? attrNode.lineHeightRatio
        : 1.35;
    const tg = parseGravity(attrNode?.textGravity);

    const needsFlexAlign = height === -1 || height > 0 || tg.center || tg.centerVertical || tg.bottom;

    const span = document.createElement("span");
    span.textContent = text;
    span.style.fontSize = `${textSize}px`;
    span.style.lineHeight = String(lineHeightRatio);
    span.style.fontWeight = fontBold ? "600" : "400";
    if (textColor) {
        span.style.color = textColor;
    }

    if (tg.center || tg.centerHorizontal) {
        span.style.textAlign = "center";
    }
    else if (tg.right) {
        span.style.textAlign = "right";
    }
    else {
        span.style.textAlign = "left";
    }

    if (maxLine === 1) {
        span.style.display = "block";
        span.style.whiteSpace = "nowrap";
        span.style.overflow = "hidden";
        span.style.textOverflow = "ellipsis";
        if (width === -1 || width > 0) {
            span.style.maxWidth = "100%";
        }
    }
    else if (maxLine > 1) {
        span.style.display = "-webkit-box";
        span.style.webkitBoxOrient = "vertical";
        span.style.webkitLineClamp = String(maxLine);
        span.style.overflow = "hidden";
        span.style.textOverflow = "ellipsis";
        span.style.wordBreak = "break-word";
        span.style.maxWidth = "100%";
    }
    else {
        span.style.display = "block";
        span.style.wordBreak = "break-word";
        if (width === -2 && parentMode === "horizontal") {
            span.style.whiteSpace = "nowrap";
        }
    }

    if (!needsFlexAlign) {
        return span;
    }

    const wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.overflow = "hidden";
    if (tg.center || tg.centerVertical || (height === -1 && !tg.top && !tg.bottom)) {
        wrap.style.alignItems = "center";
    }
    else if (tg.bottom) {
        wrap.style.alignItems = "flex-end";
    }
    else {
        wrap.style.alignItems = "flex-start";
    }

    if (tg.center || tg.centerHorizontal) {
        wrap.style.justifyContent = "center";
    }
    else if (tg.right) {
        wrap.style.justifyContent = "flex-end";
    }
    else {
        wrap.style.justifyContent = "flex-start";
    }

    span.style.minWidth = "0";
    if (width === -1 || width > 0) {
        span.style.width = "100%";
    }
    wrap.append(span);
    return wrap;
}

const TOKEN_ICON_SVGS: Record<string, string> = {
    ranking_list: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7.5" width="3.2" height="6.2" rx="0.8"/><rect x="6.4" y="2.6" width="3.2" height="11.1" rx="0.8"/><rect x="10.8" y="5.4" width="3.2" height="8.3" rx="0.8"/></svg>`,
    chevron_right: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8L6 12.5"/></svg>`,
    check: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.2L6.5 11.7L13 4.8"/></svg>`,
    play: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.4L13 8L5 12.6V3.4Z"/></svg>`,
};

function createTokenDrawableElement(rawTokenUrl: string): HTMLElement {
    const body = rawTokenUrl.slice("token://".length);
    const qIdx = body.indexOf("?");
    const name = (qIdx >= 0 ? body.slice(0, qIdx) : body).trim().toLowerCase();
    let colorToken = "icon_secondary";
    if (qIdx >= 0) {
        try {
            const params = new URLSearchParams(body.slice(qIdx + 1));
            const ct = params.get("colorToken") ?? params.get("color");
            if (ct) {
                colorToken = ct.trim();
            }
        }
        catch {}
    }

    const span = document.createElement("span");
    span.className = "sitools-rui-token-icon";
    span.style.color = resolveRichUiColor(colorToken) || "var(--rui-text-secondary)";
    span.innerHTML = Object.hasOwn(TOKEN_ICON_SVGS, name)
        ? TOKEN_ICON_SVGS[name]!
        : TOKEN_ICON_SVGS.ranking_list;
    return span;
}

function createImageElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    options: RichUiRenderOptions,
): { el: HTMLElement; isImg: boolean } {
    const rawSrc = resolveRichUiExpression(attrNode?.src ?? "", data).trim();
    if (rawSrc.startsWith("token://")) {
        return { el: createTokenDrawableElement(rawSrc), isImg: false };
    }
    const rawFail = resolveRichUiExpression(attrNode?.failedSrc ?? "", data);
    const primaryUrl = safeImageUrl(rawSrc, options.resolveImageUrl);
    const fallbackUrl = safeImageUrl(rawFail, options.resolveImageUrl);

    // 许多模板里的 divider / 占位色块声明为 viewType: "image" 但无 src，此时用纯 div 渲染避免碎图图标
    if (!primaryUrl && !fallbackUrl) {
        const div = document.createElement("div");
        return { el: div, isImg: false };
    }

    const img = document.createElement("img");
    img.className = "sitools-rui-img";
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    applyContentMode(img, attrNode?.contentMode);

    let triedFallback = false;
    img.src = primaryUrl || fallbackUrl;
    img.addEventListener("error", () => {
        if (!triedFallback && fallbackUrl && img.src !== fallbackUrl) {
            triedFallback = true;
            img.src = fallbackUrl;
            return;
        }
        img.style.visibility = "hidden";
    });

    return { el: img, isImg: true };
}

function createAvatarElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    options: RichUiRenderOptions,
): HTMLElement {
    const uinRaw = resolveRichUiExpression(attrNode?.uin ?? attrNode?.src ?? "", data);
    const url = resolveQqAvatarUrl(uinRaw);
    if (!url) {
        const div = document.createElement("div");
        div.className = "sitools-rui-avatar";
        return div;
    }
    const img = document.createElement("img");
    img.className = "sitools-rui-avatar";
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.src = options.resolveImageUrl ? options.resolveImageUrl(url) : url;
    img.addEventListener("error", () => {
        img.style.visibility = "hidden";
    });
    return img;
}

function createMultiAvatarElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    sizePx: number,
    options: RichUiRenderOptions,
): HTMLElement {
    const wrap = document.createElement("div");
    wrap.style.display = "inline-flex";
    wrap.style.alignItems = "center";
    const space = typeof attrNode?.space === "number" ? attrNode.space : -4;
    const list = Array.isArray(attrNode?.contentList) ? attrNode.contentList : [];
    for (let i = 0; i < list.length; i += 1) {
        const val = resolveRichUiExpression(list[i], data);
        const url = resolveQqAvatarUrl(val);
        if (!url) {
            continue;
        }
        const img = document.createElement("img");
        img.className = "sitools-rui-avatar";
        img.alt = "";
        img.width = sizePx;
        img.height = sizePx;
        img.style.width = `${sizePx}px`;
        img.style.height = `${sizePx}px`;
        img.style.borderRadius = "50%";
        img.style.border = "1px solid var(--rui-bubble-guest)";
        if (i > 0) {
            img.style.marginLeft = `${space}px`;
        }
        img.src = options.resolveImageUrl ? options.resolveImageUrl(url) : url;
        wrap.append(img);
    }
    return wrap;
}

function createButtonElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
): HTMLElement {
    const btn = document.createElement("div");
    btn.className = "sitools-rui-btn";
    const enabled = attrNode?.enabled !== false;
    if (!enabled) {
        btn.dataset.disabled = "1";
    }
    const text = resolveRichUiExpression(attrNode?.text ?? "", data);
    btn.textContent = text;

    const textSize = typeof attrNode?.textSize === "number" && attrNode.textSize > 0
        ? attrNode.textSize
        : 13;
    btn.style.fontSize = `${textSize}px`;
    btn.style.fontWeight = attrNode?.fontBold ? "600" : "500";

    const colorRaw = !enabled && attrNode?.textColorDisabled
        ? attrNode.textColorDisabled
        : attrNode?.textColor;
    const textColor = resolveRichUiColor(
        typeof colorRaw === "string" ? resolveRichUiExpression(colorRaw, data) : colorRaw,
    );
    if (textColor) {
        btn.style.color = textColor;
    }

    const solid = getSolidColor(attrNode?.solid, !enabled);
    if (solid.normal) {
        btn.style.backgroundColor = solid.normal;
    }
    else if (attrNode?.backgroundColor) {
        const bg = resolveRichUiColor(resolveRichUiExpression(attrNode.backgroundColor, data));
        if (bg) {
            btn.style.backgroundColor = bg;
        }
    }

    const borderW = typeof attrNode?.borderWidth === "number" ? attrNode.borderWidth : 0;
    const borderCol = getBorderColor(attrNode?.border, !enabled);
    if (borderW > 0 && borderCol) {
        btn.style.borderWidth = `${borderW}px`;
        btn.style.borderColor = borderCol;
    }

    return btn;
}

function createLabelsElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    options: RichUiRenderOptions,
): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "sitools-rui-labels";

    const rawItems = attrNode?.labelItems ?? attrNode?.labels;
    let items: unknown[] = [];
    if (Array.isArray(rawItems)) {
        items = rawItems;
    }
    else if (typeof rawItems === "string") {
        const resolved = resolveRichUiExpression(rawItems, data);
        try {
            const parsed = JSON.parse(resolved);
            if (Array.isArray(parsed)) {
                items = parsed;
            }
        }
        catch {}
    }

    const topTextColor = resolveRichUiColor(attrNode?.textColor) || "var(--rui-text-secondary)";
    const topTextSize = typeof attrNode?.textSize === "number" && attrNode.textSize > 0
        ? attrNode.textSize
        : 10;

    for (const rawItem of items) {
        if (!isRecord(rawItem)) {
            continue;
        }
        const text = resolveRichUiExpression(rawItem.text ?? "", data).trim();
        if (!text) {
            continue;
        }
        const chip = document.createElement("span");
        chip.className = "sitools-rui-label-chip";
        const bg = resolveRichUiColor(typeof rawItem.backgroundColor === "string" ? rawItem.backgroundColor : "")
            || "var(--rui-fill-standard-primary)";
        const tc = resolveRichUiColor(typeof rawItem.textColor === "string" ? rawItem.textColor : "")
            || topTextColor;
        const ts = typeof rawItem.textSize === "number" && rawItem.textSize > 0
            ? rawItem.textSize
            : topTextSize;
        chip.style.backgroundColor = bg;
        chip.style.color = tc;
        chip.style.fontSize = `${ts}px`;

        const iconUrl = typeof rawItem.icon === "string"
            ? safeImageUrl(resolveRichUiExpression(rawItem.icon, data), options.resolveImageUrl)
            : "";
        if (iconUrl) {
            const iconImg = document.createElement("img");
            iconImg.src = iconUrl;
            iconImg.alt = "";
            iconImg.style.width = `${ts}px`;
            iconImg.style.height = `${ts}px`;
            iconImg.style.objectFit = "contain";
            chip.append(iconImg);
        }
        chip.append(document.createTextNode(text));
        wrap.append(chip);
    }

    return wrap;
}

function createGradientElement(attrNode: RichUiAttrNode | undefined): HTMLElement {
    const div = document.createElement("div");
    const g = attrNode?.gradient;
    if (g) {
        const start = resolveRichUiColor(g.startColor) || "transparent";
        const end = resolveRichUiColor(g.endColor) || "transparent";
        const dir = g.isVertical !== false ? "to bottom" : "to right";
        div.style.background = `linear-gradient(${dir}, ${start}, ${end})`;
    }
    return div;
}

function createCircularProgressElement(
    attrNode: RichUiAttrNode | undefined,
    data: Record<string, unknown>,
    sizePx: number,
): HTMLElement {
    const wrap = document.createElement("div");
    const pctRaw = Number(resolveRichUiExpression(attrNode?.progress ?? 0, data));
    const pct = Number.isFinite(pctRaw) ? Math.max(0, Math.min(100, pctRaw)) : 0;
    wrap.style.width = `${sizePx}px`;
    wrap.style.height = `${sizePx}px`;
    wrap.style.borderRadius = "50%";
    wrap.style.background = `conic-gradient(var(--rui-brand-standard) ${pct}%, var(--rui-fill-standard-secondary) 0)`;
    return wrap;
}

/**
 * 将手机 QQ RichUI 声明式模板 JSON + 预处理后的业务数据渲染为高还原 DOM 树。
 */
export function renderRichUiTemplate(
    template: RichUiTemplate,
    data: Record<string, unknown>,
    options: RichUiRenderOptions = {},
): HTMLElement | null {
    if (!template || !template.layout) {
        return null;
    }
    const cardWidth = typeof options.cardWidth === "number" && options.cardWidth > 120
        ? options.cardWidth
        : DEFAULT_RICHUI_CARD_WIDTH;

    return renderNode(
        template.layout,
        template.attributes,
        data,
        "root",
        options,
        cardWidth,
    );
}
