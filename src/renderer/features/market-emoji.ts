import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { LocalMarketEmojiPack, MarketEmojiConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, stores, vue, webpack } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeConfig } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { ToolbarLocalEmojiPopoverController } from "../ui/local-emoji-popover";
import {
    disposeMarketEmojiDialogHost,
    openMarketEmojiDetailDialog,
} from "../ui/market-emoji-dialog";
import { NativeEmojiPanelBridge } from "../ui/native-emoji-panel-bridge";

const FALLBACK_MENU_ITEM_ID = "clovernt-sitools:market-emoji-detail";
const MENU_ICON_NAME = "sitools_market_emoji";
const MENU_ICON_SVG_KEY = "sitools_market_emoji_16";

const MESSAGE_ROOT_SELECTOR = ".message-container, .ml-item";
const EXCLUDED_CLICK_SELECTOR = [
    "dialog",
    ".q-context-menu",
    ".q-popup-menu",
    ".avatar-span",
    ".message-container__avatar",
    ".q-avatar",
    ".avatar",
    ".user-name",
    ".message-tips",
    ".reply-element",
    ".reaction-panel",
    ".msg-reaction",
    ".q-checkbox",
    "a[href]",
    "button",
    "input",
    "textarea",
].join(", ");

const MARKET_EMOJI_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.2 5.4H12.8L12.1 13.2C12.05 13.7 11.63 14.1 11.12 14.1H4.88C4.37 14.1 3.95 13.7 3.9 13.2L3.2 5.4Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M5.6 5.4V4.4C5.6 3.07 6.67 2 8 2C9.33 2 10.4 3.07 10.4 4.4V5.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><circle cx="6.2" cy="9.2" r="0.7" fill="currentColor"/><circle cx="9.8" cy="9.2" r="0.7" fill="currentColor"/><path d="M6.4 11.2C6.85 11.75 7.4 12 8 12C8.6 12 9.15 11.75 9.6 11.2" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/></svg>`;

const PARCEL_URL_RE = /\/parcel\/\d\/(\d+)\//;

interface MarketFaceInfo {
    itemId: number;
    faceName?: string;
}

interface QqKitSvgConfigLike {
    base: string;
    isSameOrigin: boolean;
    iconMap: Record<string, string>;
    iconLoadingMap: Record<string, Promise<string>>;
}

interface ContextMenuContextLike {
    msgRecord?: Record<string, unknown>;
    element?: Record<string, unknown>;
    sense?: string;
    [key: string]: unknown;
}

interface ContextMenuItemLike {
    type?: number;
    text?: string;
    icon?: string;
    when?: (ctx: ContextMenuContextLike) => boolean;
    handler?: (
        msgRecord: Record<string, unknown>,
        element?: Record<string, unknown>,
        ...rest: unknown[]
    ) => unknown;
    __siToolsMarketEmoji?: boolean;
}

function ensureMenuSvgIcon(): void {
    const win = window as Window & {
        PCQQKIT_SVG_CONFIG?: QqKitSvgConfigLike;
    };
    if (!win.PCQQKIT_SVG_CONFIG) {
        win.PCQQKIT_SVG_CONFIG = {
            base: "",
            isSameOrigin: true,
            iconMap: {},
            iconLoadingMap: {},
        };
    }
    if (win.PCQQKIT_SVG_CONFIG.iconMap) {
        win.PCQQKIT_SVG_CONFIG.iconMap[MENU_ICON_SVG_KEY] = MARKET_EMOJI_ICON_SVG;
    }
}

function removeMenuSvgIcon(): void {
    const win = window as Window & {
        PCQQKIT_SVG_CONFIG?: QqKitSvgConfigLike;
    };
    if (win.PCQQKIT_SVG_CONFIG?.iconMap?.[MENU_ICON_SVG_KEY] === MARKET_EMOJI_ICON_SVG) {
        delete win.PCQQKIT_SVG_CONFIG.iconMap[MENU_ICON_SVG_KEY];
    }
}

function unwrapVueRaw<T>(val: T): T {
    let cur: unknown = val;
    while (cur && typeof cur === "object" && "__v_raw" in cur) {
        const next = (cur as { __v_raw?: unknown }).__v_raw;
        if (!next || next === cur) {
            break;
        }
        cur = next;
    }
    return cur as T;
}

function toPositiveInt(raw: unknown): number {
    if (typeof raw === "number" && Number.isSafeInteger(raw) && raw > 0) {
        return raw;
    }
    if (typeof raw === "bigint" && raw > 0n && raw <= BigInt(Number.MAX_SAFE_INTEGER)) {
        return Number(raw);
    }
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (/^\d+$/.test(trimmed)) {
            const n = Number(trimmed);
            if (Number.isSafeInteger(n) && n > 0) {
                return n;
            }
        }
    }
    return 0;
}

function pickName(...values: unknown[]): string | undefined {
    for (const v of values) {
        if (typeof v === "string") {
            const trimmed = v.trim();
            if (trimmed) {
                return trimmed;
            }
        }
    }
    return undefined;
}

function extractIdFromUrlString(raw: unknown): number {
    if (typeof raw !== "string") {
        return 0;
    }
    const match = PARCEL_URL_RE.exec(raw);
    return match ? toPositiveInt(match[1]) : 0;
}

function extractFromMarketFaceObj(raw: unknown): MarketFaceInfo | null {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const mf = unwrapVueRaw(raw as Record<string, unknown>);
    const itemId
        = toPositiveInt(
            mf.emojiPackageId
            ?? mf.epId
            ?? mf.packageId
            ?? mf.tabId
            ?? mf.emojiPackId,
        )
        || extractIdFromUrlString(mf.dynamicFacePath)
        || extractIdFromUrlString(mf.staticFacePath);

    if (itemId > 0) {
        return {
            itemId,
            faceName: pickName(mf.faceName, mf.summary, mf.name),
        };
    }
    return null;
}

function extractFromPicObj(raw: unknown): MarketFaceInfo | null {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const pic = unwrapVueRaw(raw as Record<string, unknown>);
    if (pic.emojiMall && typeof pic.emojiMall === "object") {
        const mall = unwrapVueRaw(pic.emojiMall as Record<string, unknown>);
        const itemId = toPositiveInt(
            mall.packageId ?? mall.emojiPackageId ?? mall.epId ?? mall.tabId,
        );
        if (itemId > 0) {
            return {
                itemId,
                faceName: pickName(pic.summary, mall.name),
            };
        }
    }

    const fromUrl
        = extractIdFromUrlString(pic.originImageUrl)
            || extractIdFromUrlString(pic.sourcePath);
    if (fromUrl > 0) {
        return {
            itemId: fromUrl,
            faceName: pickName(pic.summary),
        };
    }
    return null;
}

function extractFromMsgElement(raw: unknown): MarketFaceInfo | null {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const el = unwrapVueRaw(raw as Record<string, unknown>);

    if (el.marketFaceElement) {
        const hit = extractFromMarketFaceObj(el.marketFaceElement);
        if (hit) {
            return hit;
        }
    }

    if (el.picElement) {
        const hit = extractFromPicObj(el.picElement);
        if (hit) {
            return hit;
        }
    }

    // 某些组件直接传入 marketFaceElement 本体
    if ("emojiPackageId" in el || "dynamicFacePath" in el || "staticFacePath" in el) {
        const hit = extractFromMarketFaceObj(el);
        if (hit) {
            return hit;
        }
    }

    return null;
}

function extractFromMessageLike(
    source: unknown,
    depth = 0,
): MarketFaceInfo | null {
    if (!source || typeof source !== "object" || depth > 2) {
        return null;
    }
    const rec = unwrapVueRaw(source as Record<string, unknown>);

    const directEl = extractFromMsgElement(rec);
    if (directEl) {
        return directEl;
    }

    if (Array.isArray(rec.elements)) {
        for (const item of rec.elements) {
            const hit = extractFromMsgElement(item);
            if (hit) {
                return hit;
            }
        }
    }

    for (const key of [
        "msgElement",
        "element",
        "msgRecord",
        "message",
        "msg",
        "record",
        "msgData",
        "rawMsg",
        "data",
    ]) {
        const nested = rec[key];
        if (nested && typeof nested === "object") {
            const hit = extractFromMessageLike(nested, depth + 1);
            if (hit) {
                return hit;
            }
        }
    }

    return null;
}

function extractFromVueInstance(el: Element): MarketFaceInfo | null {
    const inst = vue.getInstance(el, { closest: false });
    if (!inst) {
        return null;
    }
    let walk: typeof inst | null = inst;
    for (let i = 0; walk && i < 8; i += 1) {
        const hit
            = extractFromMessageLike(walk.props)
                ?? extractFromMessageLike(walk.setupState)
                ?? extractFromMessageLike(walk.proxy);
        if (hit) {
            return hit;
        }
        walk = walk.parent;
    }
    return null;
}

function extractMarketFaceFromDom(
    targetEl: Element,
    msgEl: HTMLElement,
): MarketFaceInfo | null {
    // 1. 从点击目标向上遍历至消息容器及外层 ml-item 检查 Vue 实例
    let cur: Element | null = targetEl;
    for (let depth = 0; cur && depth < 14; depth += 1) {
        const hit = extractFromVueInstance(cur);
        if (hit) {
            return hit;
        }
        if (cur.classList.contains("ml-item")) {
            break;
        }
        cur = cur.parentElement;
    }

    // 2. 通过 CloverCore chat.getMessage 检查目标节点与消息容器
    const fromTargetMsg = extractFromMessageLike(chat.getMessage(targetEl));
    if (fromTargetMsg) {
        return fromTargetMsg;
    }
    const fromContainerMsg = extractFromMessageLike(chat.getMessage(msgEl));
    if (fromContainerMsg) {
        return fromContainerMsg;
    }

    // 3. 向下扫描消息内容节点内的 Vue 组件实例
    const contentRoot
        = msgEl.querySelector<HTMLElement>(".message-content__wrapper, .msg-content-container, .message-content")
            ?? msgEl;
    for (const child of contentRoot.querySelectorAll("*")) {
        const hit = extractFromVueInstance(child);
        if (hit) {
            return hit;
        }
    }

    // 4. 兜底匹配图片 URL 中的 /parcel/<tail>/<id>/
    if (targetEl instanceof HTMLImageElement) {
        const id = extractIdFromUrlString(targetEl.currentSrc || targetEl.src);
        if (id > 0) {
            return { itemId: id };
        }
    }
    for (const img of contentRoot.querySelectorAll<HTMLImageElement>("img[src]")) {
        const id = extractIdFromUrlString(img.currentSrc || img.src);
        if (id > 0) {
            return { itemId: id };
        }
    }

    return null;
}

function collectOwnedIdsFromValue(
    value: unknown,
    targetId: number,
    visited: WeakSet<object>,
    depth: number,
): boolean {
    if (depth > 4 || !value || typeof value !== "object") {
        return false;
    }
    const raw = unwrapVueRaw(value as object);
    if (visited.has(raw)) {
        return false;
    }
    visited.add(raw);

    if (Array.isArray(raw)) {
        for (const item of raw) {
            if (collectOwnedIdsFromValue(item, targetId, visited, depth + 1)) {
                return true;
            }
        }
        return false;
    }

    if (raw instanceof Map) {
        for (const [k, v] of raw.entries()) {
            if (toPositiveInt(k) === targetId) {
                return true;
            }
            if (collectOwnedIdsFromValue(v, targetId, visited, depth + 1)) {
                return true;
            }
        }
        return false;
    }

    const rec = raw as Record<string, unknown>;
    const candidateId = toPositiveInt(
        rec.epId ?? rec.tabId ?? rec.emojiPackageId ?? rec.packageId,
    );
    if (candidateId === targetId) {
        const tabType = toPositiveInt(rec.tabType);
        if (tabType !== 6) {
            return true;
        }
    }

    for (const [key, child] of Object.entries(rec)) {
        if (key.startsWith("$") || key.startsWith("_")) {
            continue;
        }
        if (
            depth === 0
            && !/emoji|emoticon|sticker|market|tab|pack|face/i.test(key)
        ) {
            continue;
        }
        if (collectOwnedIdsFromValue(child, targetId, visited, depth + 1)) {
            return true;
        }
    }

    return false;
}

/**
 * 兜底检查渲染进程 QQ 自身表情面板的 Pinia Store（当 Packet 未解锁时使用）。
 */
function checkRendererStoreOwned(itemId: number): boolean {
    if (itemId <= 0) {
        return false;
    }

    try {
        const visited = new WeakSet<object>();
        const matched = stores.get<Record<string, unknown>>({
            where: (s): s is Record<string, unknown> => {
                if (!s || typeof s !== "object") {
                    return false;
                }
                const rec = s as Record<string, unknown>;
                const id = typeof rec.$id === "string" ? rec.$id : "";
                if (id && !/emoji|emoticon|sticker|face|mall/i.test(id)) {
                    return false;
                }
                return collectOwnedIdsFromValue(rec, itemId, visited, 0);
            },
        });
        return Boolean(matched);
    }
    catch {}

    return false;
}

export class MarketEmojiRendererFeature implements RendererFeature {
    readonly id = "market-emoji-detail";

    private config: MarketEmojiConfig = structuredClone(
        DEFAULT_CONFIG.marketEmoji,
    );

    private hooked = false;
    private disposed = false;
    private nativeCtxMenuHooked = false;
    private readonly hookCleanups: Cleanup[] = [];
    private stopFallbackMenu: Cleanup | null = null;
    private stopLocalPacksStream: Cleanup | null = null;
    private clickHandler: ((ev: MouseEvent) => void) | null = null;
    private readonly toolbarPopover = new ToolbarLocalEmojiPopoverController();
    private readonly nativePanelBridge = new NativeEmojiPanelBridge();

    installHooks(): void {
        if (this.hooked || this.disposed) {
            return;
        }
        this.hooked = true;
        ensureMenuSvgIcon();

        const isMenuEnabled = (): boolean =>
            !this.disposed
            && this.config.enabled
            && this.config.contextMenuDetail;

        const openDetailFromArgs = (
            msgRecord: Record<string, unknown> | undefined,
            element: Record<string, unknown> | undefined,
        ): void => {
            const info
                = extractFromMsgElement(element)
                    ?? extractFromMessageLike(msgRecord);
            if (info) {
                this.openDetail(info);
            }
        };

        this.hookCleanups.push(
            webpack.onLoad(
                {
                    where: exportsObj =>
                        "CtxMenuConfig" in exportsObj
                        && "UserCtxMenuConfig" in exportsObj
                        && Array.isArray(exportsObj.CtxMenuConfig),
                },
                mod => {
                    const list = mod.exports.CtxMenuConfig;
                    if (!Array.isArray(list)) {
                        return;
                    }
                    if (
                        list.some(
                            entry =>
                                Boolean(
                                    entry
                                    && typeof entry === "object"
                                    && (entry as ContextMenuItemLike).__siToolsMarketEmoji,
                                ),
                        )
                    ) {
                        this.nativeCtxMenuHooked = true;
                        return;
                    }

                    ensureMenuSvgIcon();
                    const detailMenuItem: ContextMenuItemLike = {
                        type: 1,
                        text: "表情详情",
                        icon: MENU_ICON_NAME,
                        __siToolsMarketEmoji: true,
                        when(ctx: ContextMenuContextLike): boolean {
                            if (!isMenuEnabled()) {
                                return false;
                            }
                            ensureMenuSvgIcon();
                            const rawMsg = unwrapVueRaw(ctx?.msgRecord);
                            if (rawMsg && Boolean(rawMsg.__cloverRecalled)) {
                                return false;
                            }
                            const info
                                = extractFromMsgElement(ctx?.element)
                                    ?? extractFromMessageLike(rawMsg);
                            return Boolean(info);
                        },
                        handler(
                            msgRecord: Record<string, unknown>,
                            element?: Record<string, unknown>,
                        ): void {
                            openDetailFromArgs(msgRecord, element);
                        },
                    };

                    const addEmojiIdx = list.findIndex(entry =>
                        Boolean(
                            entry
                            && typeof entry === "object"
                            && (entry as ContextMenuItemLike).text === "添加到表情",
                        ),
                    );
                    const forwardIdx = list.findIndex(entry =>
                        Boolean(
                            entry
                            && typeof entry === "object"
                            && (entry as ContextMenuItemLike).text === "转发",
                        ),
                    );
                    const insertIdx = addEmojiIdx >= 0
                        ? addEmojiIdx + 1
                        : forwardIdx >= 0
                            ? forwardIdx
                            : 0;
                    list.splice(insertIdx, 0, detailMenuItem);
                    this.nativeCtxMenuHooked = true;
                    rendererLog.info(
                        `MarketEmoji hooked native CtxMenuConfig at index ${insertIdx}`,
                    );

                    return () => {
                        const idx = list.indexOf(detailMenuItem);
                        if (idx >= 0) {
                            list.splice(idx, 1);
                        }
                        this.nativeCtxMenuHooked = false;
                    };
                },
            ),
        );
    }

    init(config: SiToolsConfig): void {
        this.disposed = false;
        this.config = normalizeConfig(config).marketEmoji;
        this.installHooks();

        this.clickHandler = (ev: MouseEvent): void => {
            this.handleDocumentClick(ev);
        };
        document.addEventListener("click", this.clickHandler, true);

        this.syncLocalEntryModes();
        void this.bootstrapLocalPacks();

        // 仅当原生 CtxMenuConfig 未命中时作为兜底菜单
        this.stopFallbackMenu = chat.registerMenu(
            "message",
            ({ el, message }): CloverMenuItem | null => {
                if (
                    this.nativeCtxMenuHooked
                    || !this.config.enabled
                    || !this.config.contextMenuDetail
                ) {
                    return null;
                }
                const info
                    = extractFromMessageLike(message)
                        ?? extractMarketFaceFromDom(el, el);
                if (!info) {
                    return null;
                }

                return {
                    id: FALLBACK_MENU_ITEM_ID,
                    label: "表情详情",
                    icon: MARKET_EMOJI_ICON_SVG,
                    onClick: () => {
                        this.openDetail(info);
                    },
                };
            },
        );
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = normalizeConfig(next).marketEmoji;
        this.syncLocalEntryModes();
    }

    dispose(): void {
        this.disposed = true;
        if (this.clickHandler) {
            document.removeEventListener("click", this.clickHandler, true);
            this.clickHandler = null;
        }
        this.stopLocalPacksStream?.();
        this.stopLocalPacksStream = null;
        this.toolbarPopover.dispose();
        this.nativePanelBridge.dispose();
        this.stopFallbackMenu?.();
        this.stopFallbackMenu = null;
        for (const off of this.hookCleanups.splice(0).toReversed()) {
            try {
                off();
            }
            catch {}
        }
        this.hooked = false;
        this.nativeCtxMenuHooked = false;
        removeMenuSvgIcon();
        disposeMarketEmojiDialogHost();
    }

    private syncLocalEntryModes(): void {
        this.toolbarPopover.setEnabled(this.config.toolbarLocalButton);
        this.nativePanelBridge.setEnabled(this.config.embedNativeEmojiPanel);
    }

    private applyLocalPacks(packs: LocalMarketEmojiPack[]): void {
        this.toolbarPopover.setPacks(packs);
        this.nativePanelBridge.setPacks(packs);
    }

    private async bootstrapLocalPacks(): Promise<void> {
        try {
            const initial = await siToolsApi.getLocalMarketEmojis();
            if (!this.disposed && Array.isArray(initial)) {
                this.applyLocalPacks(initial);
            }
        }
        catch (err) {
            rendererLog.debug(`Initial local market emojis query skipped: ${String(err)}`);
        }

        if (this.disposed) {
            return;
        }

        try {
            const unsub = await siToolsApi.subscribeLocalMarketEmojis(packs => {
                if (!this.disposed) {
                    this.applyLocalPacks(packs);
                }
            });
            if (this.disposed) {
                unsub();
                return;
            }
            this.stopLocalPacksStream = unsub;
        }
        catch (err) {
            rendererLog.debug(`Local market emojis stream unavailable: ${String(err)}`);
        }
    }

    private handleDocumentClick(ev: MouseEvent): void {
        if (!this.config.enabled || this.config.clickMode === "off") {
            return;
        }
        if (ev.button !== 0 || ev.altKey || ev.shiftKey) {
            return;
        }

        const hasModifier = ev.ctrlKey || ev.metaKey;
        if (this.config.clickMode === "ctrl-click" && !hasModifier) {
            return;
        }
        if (this.config.clickMode === "click" && hasModifier) {
            return;
        }

        const rawTarget = ev.target;
        if (!(rawTarget instanceof Element)) {
            return;
        }
        if (rawTarget.closest(EXCLUDED_CLICK_SELECTOR)) {
            return;
        }

        const msgEl = rawTarget.closest<HTMLElement>(MESSAGE_ROOT_SELECTOR);
        if (!msgEl || rawTarget === msgEl) {
            return;
        }

        if (this.config.clickMode === "click") {
            // 避免多选模式或选中文本时误触发
            if (
                msgEl.querySelector(".q-checkbox, .message-container--selected")
                || window.getSelection()?.toString()
            ) {
                return;
            }
        }

        const info = extractMarketFaceFromDom(rawTarget, msgEl);
        if (!info) {
            if (hasModifier) {
                const msg = chat.getMessage(msgEl);
                const elems = Array.isArray(msg?.elements)
                    ? (msg.elements as Array<Record<string, unknown>>).map(e => ({
                            type: e?.elementType,
                            keys: e && typeof e === "object" ? Object.keys(unwrapVueRaw(e)) : [],
                        }))
                    : null;
                rendererLog.info(
                    `Ctrl+click inside message did not match MarketFace: target=<${rawTarget.tagName.toLowerCase()} class="${String(rawTarget.className ?? "").slice(0, 80)}">, msgKeys=${msg ? Object.keys(unwrapVueRaw(msg)).slice(0, 12).join(",") : "null"}, elems=${JSON.stringify(elems)}`,
                );
            }
            return;
        }

        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        this.openDetail(info);
    }

    private openDetail(info: MarketFaceInfo): void {
        openMarketEmojiDetailDialog({
            itemId: info.itemId,
            faceName: info.faceName,
            allowClickToSend: this.config.clickDetailStickerToSend,
            checkRendererOwned: checkRendererStoreOwned,
        });
    }
}
