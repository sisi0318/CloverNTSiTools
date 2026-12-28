import type { CloverStyleHandle } from "clover:renderer";
import type {
    GroupBadgeIconItem,
    GroupBadgesConfig,
    GroupMemberBadgeProfile,
    SiToolsConfig,
} from "../../shared";
import type { RendererFeature } from "./types";

import { chat, dom } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { observeChatMessages } from "../utils/message-observer";

const STYLE_ID = "clovernt-sitools-group-badges-styles";
const BADGE_HOST_CLASS = "sitools-member-badges";
const SVIP_RED_CLASS = "sitools-svip-red-name";
const PAUSED_ROOT_CLASS = "sitools-badges-paused";
const OFFSCREEN_CLASS = "sitools-badges-offscreen";

const BATCH_DEBOUNCE_MS = 140;
const CACHE_TTL_MS = 10 * 60_000;
const FAILURE_BACKOFF_MS = 25_000;
const MAX_CACHED_GROUPS = 24;
const MAX_CACHED_MEMBERS_PER_GROUP = 300;
const MAX_FAILED_URLS = 200;
const MAX_FAILED_GROUPS = 64;

const GROUP_BADGES_CSS = `
.${BADGE_HOST_CLASS} {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin: 0 4px;
    flex-shrink: 0;
    vertical-align: middle;
    line-height: 1;
    user-select: none;
}

.sitools-badge-item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 16px;
    flex-shrink: 0;
    position: relative;
    line-height: 1;
}

.sitools-badge-img {
    display: block;
    height: 15px;
    width: auto;
    max-width: 68px;
    object-fit: contain;
    pointer-events: none;
    -webkit-user-drag: none;
}

.sitools-badge-item--vip-nameplate .sitools-badge-img {
    height: 15px;
    max-width: 74px;
}

.sitools-badge-item--vip-extend .sitools-badge-img {
    height: 16px;
    max-width: 24px;
}

.sitools-badge-item--group-honor .sitools-badge-img {
    height: 16px;
    max-width: 58px;
}

.sitools-badge-item--privilege .sitools-badge-img {
    height: 14px;
    max-width: 36px;
}

.${SVIP_RED_CLASS} {
    color: #e53935 !important;
}

body[q-theme="dark"] .${SVIP_RED_CLASS},
body.q-theme-tokens-dark .${SVIP_RED_CLASS} {
    color: #ff6b6b !important;
}

/* 窗口隐藏或消息滑出视口时暂停 APNG 重绘与解码，降低 GPU/CPU 占用 */
html.${PAUSED_ROOT_CLASS} .${BADGE_HOST_CLASS},
.${BADGE_HOST_CLASS}.${OFFSCREEN_CLASS} {
    visibility: hidden;
}
html.${PAUSED_ROOT_CLASS} .user-name .group-member-label[data-sitools-rich-title] {
    background-image: none !important;
}

/* 手机 QQ 9.3.95 官方 SVIP (1) / 大会员 (2) 炫彩群等级头衔底图 */
.user-name .group-member-label[data-sitools-rich-title] {
    color: #ffffff !important;
    background-size: 100% 100% !important;
    background-repeat: no-repeat !important;
    background-position: center !important;
    text-shadow: 0 0.5px 1px rgba(0, 0, 0, 0.22);
}
.user-name .group-member-label[data-sitools-rich-title] * {
    color: inherit !important;
}

/* SVIP (richTitleLevel = 1) 浅色 */
.user-name .group-member-label[data-sitools-rich-title="1"].q-tag--orange {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-0-1.png") !important;
}
.user-name .group-member-label[data-sitools-rich-title="1"].q-tag--blue,
.user-name .group-member-label[data-sitools-rich-title="1"].q-tag--green,
.user-name .group-member-label[data-sitools-rich-title="1"].q-tag--cyan {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-0-2.png") !important;
}
.user-name .group-member-label[data-sitools-rich-title="1"].q-tag--purple {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-0-3.png") !important;
}
.user-name .group-member-label[data-sitools-rich-title="1"].q-tag--grey {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-0-4.png") !important;
}

/* SVIP (richTitleLevel = 1) 深色 */
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--orange,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--orange {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-1-1.png") !important;
}
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--blue,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--blue,
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--green,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--green,
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--cyan,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--cyan {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-1-2.png") !important;
}
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--purple,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--purple {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-1-3.png") !important;
}
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--grey,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="1"].q-tag--grey {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-1-1-4.png") !important;
}

/* 大会员 (richTitleLevel = 2) 浅色 */
.user-name .group-member-label[data-sitools-rich-title="2"].q-tag--orange {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-0-1.png") !important;
}
.user-name .group-member-label[data-sitools-rich-title="2"].q-tag--blue,
.user-name .group-member-label[data-sitools-rich-title="2"].q-tag--green,
.user-name .group-member-label[data-sitools-rich-title="2"].q-tag--cyan {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-0-2.png") !important;
}
.user-name .group-member-label[data-sitools-rich-title="2"].q-tag--purple {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-0-3.png") !important;
}
.user-name .group-member-label[data-sitools-rich-title="2"].q-tag--grey {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-0-4.png") !important;
}

/* 大会员 (richTitleLevel = 2) 深色 */
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--orange,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--orange {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-1-1.png") !important;
}
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--blue,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--blue,
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--green,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--green,
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--cyan,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--cyan {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-1-2.png") !important;
}
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--purple,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--purple {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-1-3.png") !important;
}
body[q-theme="dark"] .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--grey,
body.q-theme-tokens-dark .user-name .group-member-label[data-sitools-rich-title="2"].q-tag--grey {
    background-image: url("https://tianquan.gtimg.cn/shoal/vaclient/groupinteract-aio-250915-2-1-4.png") !important;
}
`;

interface CachedMemberEntry {
    profile: GroupMemberBadgeProfile;
    /** null = 尚未拉取群荣誉；boolean = 拉取时的 preferRichHonorIcon 模式 */
    honorRichMode: boolean | null;
    /** null = 尚未拉取会员铭牌；boolean = 拉取时的 onlyWornVipBadges 模式 */
    vipWornMode: boolean | null;
    hasPrivileges: boolean;
    expiresAt: number;
}

interface TrackedRow {
    el: HTMLElement;
    msgId: string;
    groupId: string;
    uin: string;
    uid: string;
    isSelf: boolean;
    inView: boolean;
    badgeHost: HTMLSpanElement | null;
    redNickEl: HTMLElement | null;
    richTitleEl: HTMLElement | null;
    richTitleLevel: number;
    badgeSig: string;
    disposed: boolean;
}

function extractMsgId(msg: Record<string, unknown> | null): string {
    if (!msg) {
        return "";
    }
    if (msg.msgId != null && String(msg.msgId)) {
        return String(msg.msgId);
    }
    const seq = msg.msgSeq != null ? String(msg.msgSeq) : "";
    const sender = msg.senderUin != null ? String(msg.senderUin) : "";
    return seq || sender ? `${sender}:${seq}` : "";
}

function releaseHostImages(host: HTMLElement): void {
    for (const img of host.querySelectorAll("img")) {
        img.removeAttribute("src");
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function safeGetMessage(el: HTMLElement): Record<string, unknown> | null {
    try {
        const msg = chat.getMessage(el);
        return isRecord(msg) ? msg : null;
    }
    catch {
        return null;
    }
}

function findNicknameSpan(userNameEl: HTMLElement): HTMLElement | null {
    for (const child of userNameEl.children) {
        if (
            child instanceof HTMLElement
            && child.tagName === "SPAN"
            && !child.classList.contains("send-time")
            && !child.classList.contains(BADGE_HOST_CLASS)
            && !child.classList.contains("group-member-label")
            && !child.classList.contains("q-tag")
        ) {
            return child;
        }
    }
    return null;
}

function makeRowKey(groupId: string, uin: string): string {
    return `${groupId}:${uin}`;
}

function hasAnyDisplayFeature(cfg: GroupBadgesConfig): boolean {
    return Boolean(
        cfg.enabled
        && (
            cfg.groupHonor
            || cfg.richTitleBg
            || cfg.vipNameplate
            || cfg.privilegeIcons
            || cfg.svipRedName
        ),
    );
}

export class GroupBadgesRendererFeature implements RendererFeature {
    readonly id = "group-badges";

    private config: GroupBadgesConfig = structuredClone(DEFAULT_CONFIG.groupBadges);
    private disposed = false;
    private lifecycleGen = 0;
    private styleHandle: CloverStyleHandle | null = null;
    private stopObserve: (() => void) | null = null;
    private viewObserver: IntersectionObserver | null = null;
    private onVisibilityChange: (() => void) | null = null;

    private readonly allRows = new Set<TrackedRow>();
    private readonly rowByEl = new WeakMap<HTMLElement, TrackedRow>();
    private readonly rowsByKey = new Map<string, Set<TrackedRow>>();
    private readonly groupCaches = new Map<string, Map<string, CachedMemberEntry>>();
    private readonly pendingByGroup = new Map<string, Map<string, string>>();
    private readonly inFlightKeys = new Set<string>();
    private readonly failedUrls = new Set<string>();
    private readonly failedGroupUntil = new Map<string, number>();
    private flushTimer = 0;

    init(config: SiToolsConfig): void {
        this.config = structuredClone(config.groupBadges);
        this.syncLifecycle();
    }

    onConfigChange(next: SiToolsConfig, prev: SiToolsConfig): void {
        const prevCfg = prev.groupBadges;
        const nextCfg = next.groupBadges;
        this.config = structuredClone(nextCfg);

        const changed = (
            prevCfg.enabled !== nextCfg.enabled
            || prevCfg.groupHonor !== nextCfg.groupHonor
            || prevCfg.preferRichHonorIcon !== nextCfg.preferRichHonorIcon
            || prevCfg.richTitleBg !== nextCfg.richTitleBg
            || prevCfg.vipNameplate !== nextCfg.vipNameplate
            || prevCfg.onlyWornVipBadges !== nextCfg.onlyWornVipBadges
            || prevCfg.privilegeIcons !== nextCfg.privilegeIcons
            || prevCfg.svipRedName !== nextCfg.svipRedName
            || prevCfg.showOnSelfMessages !== nextCfg.showOnSelfMessages
        );
        if (!changed) {
            return;
        }

        const wasActive = Boolean(this.stopObserve);
        const shouldBeActive = hasAnyDisplayFeature(this.config);

        if (wasActive !== shouldBeActive) {
            this.syncLifecycle();
            return;
        }

        if (!shouldBeActive) {
            return;
        }

        for (const row of [...this.allRows]) {
            this.refreshRow(row);
        }
    }

    dispose(): void {
        this.disposed = true;
        this.stopObserving();
        this.groupCaches.clear();
        this.pendingByGroup.clear();
        this.inFlightKeys.clear();
        this.failedUrls.clear();
        this.failedGroupUntil.clear();
    }

    private syncLifecycle(): void {
        if (this.disposed) {
            return;
        }
        if (hasAnyDisplayFeature(this.config)) {
            this.startObserving();
        }
        else {
            this.stopObserving();
        }
    }

    private syncDocumentPauseClass(): void {
        const root = document.documentElement;
        if (!root) {
            return;
        }
        root.classList.toggle(PAUSED_ROOT_CLASS, Boolean(document.hidden));
    }

    private syncRowRichTitleAttr(row: TrackedRow): void {
        if (!row.richTitleEl) {
            return;
        }
        if (!row.richTitleEl.isConnected) {
            row.richTitleEl = null;
            return;
        }
        if (row.inView && (row.richTitleLevel === 1 || row.richTitleLevel === 2)) {
            const nextVal = String(row.richTitleLevel);
            if (row.richTitleEl.dataset.sitoolsRichTitle !== nextVal) {
                row.richTitleEl.dataset.sitoolsRichTitle = nextVal;
            }
        }
        else if (row.richTitleEl.dataset.sitoolsRichTitle !== undefined) {
            delete row.richTitleEl.dataset.sitoolsRichTitle;
        }
    }

    private syncRowVisibilityState(row: TrackedRow, inView: boolean): void {
        if (row.disposed || row.inView === inView) {
            return;
        }
        row.inView = inView;
        if (row.badgeHost && row.badgeHost.isConnected) {
            row.badgeHost.classList.toggle(OFFSCREEN_CLASS, !inView);
        }
        this.syncRowRichTitleAttr(row);
    }

    private startObserving(): void {
        if (this.stopObserve || this.disposed) {
            return;
        }
        this.lifecycleGen += 1;
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(GROUP_BADGES_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "record"],
            });
        }
        this.syncDocumentPauseClass();
        if (!this.onVisibilityChange) {
            this.onVisibilityChange = () => {
                this.syncDocumentPauseClass();
            };
            document.addEventListener("visibilitychange", this.onVisibilityChange);
        }
        if (!this.viewObserver && typeof IntersectionObserver !== "undefined") {
            this.viewObserver = new IntersectionObserver(
                entries => {
                    for (const entry of entries) {
                        const target = entry.target;
                        if (!(target instanceof HTMLElement)) {
                            continue;
                        }
                        const row = this.rowByEl.get(target);
                        if (!row || row.disposed) {
                            this.viewObserver?.unobserve(target);
                            continue;
                        }
                        if (!target.isConnected) {
                            this.cleanupRow(row);
                            continue;
                        }
                        this.syncRowVisibilityState(row, entry.isIntersecting);
                    }
                },
                { rootMargin: "160px 0px" },
            );
        }
        this.stopObserve = observeChatMessages({
            onEnter: ctx => this.handleMessageEnter(ctx.el, ctx.message),
        });
    }

    private stopObserving(): void {
        this.lifecycleGen += 1;
        if (this.flushTimer) {
            window.clearTimeout(this.flushTimer);
            this.flushTimer = 0;
        }
        this.pendingByGroup.clear();
        this.inFlightKeys.clear();
        this.failedGroupUntil.clear();

        this.stopObserve?.();
        this.stopObserve = null;

        this.viewObserver?.disconnect();
        this.viewObserver = null;

        if (this.onVisibilityChange) {
            document.removeEventListener("visibilitychange", this.onVisibilityChange);
            this.onVisibilityChange = null;
        }
        document.documentElement?.classList.remove(PAUSED_ROOT_CLASS);

        for (const row of [...this.allRows]) {
            this.cleanupRow(row);
        }
        this.allRows.clear();
        this.rowsByKey.clear();

        this.styleHandle?.();
        this.styleHandle = null;
    }

    private handleMessageEnter(
        el: HTMLElement,
        initialMessage: Record<string, unknown> | null,
    ): (() => void) | void {
        if (this.disposed || !hasAnyDisplayFeature(this.config)) {
            return;
        }

        let tracked: TrackedRow | null = null;
        let rafId = 0;
        let cancelled = false;

        const attachWithMessage = (msg: Record<string, unknown> | null): boolean => {
            if (cancelled || this.disposed || !el.isConnected || !msg) {
                return false;
            }
            if (Number(msg.chatType) !== 2) {
                return true;
            }
            const groupId = normalizeNumericId(msg.peerUid ?? msg.peerUin);
            const uin = normalizeNumericId(msg.senderUin);
            if (!groupId || !uin) {
                return true;
            }
            const userNameEl = el.querySelector<HTMLElement>(".user-name");
            if (!userNameEl) {
                return true;
            }

            const existing = this.rowByEl.get(el);
            if (existing && !existing.disposed) {
                this.cleanupRow(existing);
            }

            const uid = typeof msg.senderUid === "string" ? msg.senderUid.trim() : "";
            const isSelf = el.classList.contains("message-container--self");
            const row: TrackedRow = {
                el,
                msgId: extractMsgId(msg),
                groupId,
                uin,
                uid,
                isSelf,
                inView: true,
                badgeHost: null,
                redNickEl: null,
                richTitleEl: null,
                richTitleLevel: 0,
                badgeSig: "",
                disposed: false,
            };
            tracked = row;
            this.allRows.add(row);
            this.rowByEl.set(el, row);
            const key = makeRowKey(groupId, uin);
            let set = this.rowsByKey.get(key);
            if (!set) {
                set = new Set<TrackedRow>();
                this.rowsByKey.set(key, set);
            }
            set.add(row);
            this.viewObserver?.observe(el);
            this.refreshRow(row);
            return true;
        };

        if (!attachWithMessage(initialMessage)) {
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                if (cancelled || this.disposed || !el.isConnected) {
                    return;
                }
                attachWithMessage(safeGetMessage(el));
            });
        }

        if (!tracked && !rafId) {
            return;
        }

        return () => {
            cancelled = true;
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            if (tracked) {
                this.cleanupRow(tracked);
                tracked = null;
            }
        };
    }

    private cleanupRow(row: TrackedRow): void {
        if (row.disposed) {
            return;
        }
        row.disposed = true;
        this.viewObserver?.unobserve(row.el);
        if (this.rowByEl.get(row.el) === row) {
            this.rowByEl.delete(row.el);
        }
        this.clearRowDom(row);
        this.allRows.delete(row);
        const key = makeRowKey(row.groupId, row.uin);
        const set = this.rowsByKey.get(key);
        if (set) {
            set.delete(row);
            if (set.size === 0) {
                this.rowsByKey.delete(key);
            }
        }
    }

    private clearRowDom(row: TrackedRow): void {
        if (row.badgeHost) {
            releaseHostImages(row.badgeHost);
            row.badgeHost.remove();
            row.badgeHost = null;
        }
        if (row.redNickEl) {
            if (row.redNickEl.isConnected) {
                row.redNickEl.classList.remove(SVIP_RED_CLASS);
            }
            row.redNickEl = null;
        }
        if (row.richTitleEl) {
            if (row.richTitleEl.isConnected) {
                delete row.richTitleEl.dataset.sitoolsRichTitle;
            }
            row.richTitleEl = null;
        }
        row.richTitleLevel = 0;
        row.badgeSig = "";
    }

    private getCachedEntry(groupId: string, uin: string): CachedMemberEntry | null {
        const groupMap = this.groupCaches.get(groupId);
        if (!groupMap) {
            return null;
        }
        const entry = groupMap.get(uin);
        if (!entry) {
            return null;
        }
        if (entry.expiresAt <= Date.now()) {
            groupMap.delete(uin);
            return null;
        }
        return entry;
    }

    private setCachedEntry(
        groupId: string,
        uin: string,
        incoming: GroupMemberBadgeProfile,
        flags: {
            wantHonor: boolean;
            preferRichHonorIcon: boolean;
            wantVip: boolean;
            onlyWornVipBadges: boolean;
            wantPrivileges: boolean;
        },
    ): CachedMemberEntry {
        let groupMap = this.groupCaches.get(groupId);
        if (!groupMap) {
            if (this.groupCaches.size >= MAX_CACHED_GROUPS) {
                const oldestKey = this.groupCaches.keys().next().value;
                if (oldestKey !== undefined) {
                    this.groupCaches.delete(oldestKey);
                }
            }
            groupMap = new Map<string, CachedMemberEntry>();
        }
        else {
            this.groupCaches.delete(groupId);
        }
        this.groupCaches.set(groupId, groupMap);

        const now = Date.now();
        const prev = groupMap.get(uin);
        const prevValid = prev && prev.expiresAt > now ? prev : null;

        const mergedProfile: GroupMemberBadgeProfile = {
            uin: incoming.uin || uin,
            uid: incoming.uid || prevValid?.profile.uid,
            isSvipOrBigClub: flags.wantVip
                ? incoming.isSvipOrBigClub
                : (prevValid?.profile.isSvipOrBigClub ?? incoming.isSvipOrBigClub),
            vipLabel: flags.wantVip
                ? incoming.vipLabel
                : (prevValid?.profile.vipLabel ?? incoming.vipLabel),
            richTitleLevel: flags.wantHonor
                ? (incoming.richTitleLevel ?? 0)
                : (prevValid?.profile.richTitleLevel ?? 0),
            honors: flags.wantHonor
                ? incoming.honors
                : (prevValid?.profile.honors ?? []),
            vipBadges: flags.wantVip
                ? incoming.vipBadges
                : (prevValid?.profile.vipBadges ?? []),
            privileges: flags.wantPrivileges
                ? incoming.privileges
                : (prevValid?.profile.privileges ?? []),
        };

        const nextEntry: CachedMemberEntry = {
            profile: mergedProfile,
            honorRichMode: flags.wantHonor
                ? flags.preferRichHonorIcon
                : (prevValid?.honorRichMode ?? null),
            vipWornMode: flags.wantVip
                ? flags.onlyWornVipBadges
                : (prevValid?.vipWornMode ?? null),
            hasPrivileges: flags.wantPrivileges || Boolean(prevValid?.hasPrivileges),
            expiresAt: now + CACHE_TTL_MS,
        };

        if (groupMap.has(uin)) {
            groupMap.delete(uin);
        }
        else if (groupMap.size >= MAX_CACHED_MEMBERS_PER_GROUP) {
            const oldestUin = groupMap.keys().next().value;
            if (oldestUin !== undefined) {
                groupMap.delete(oldestUin);
            }
        }
        groupMap.set(uin, nextEntry);
        return nextEntry;
    }

    private needsFetch(entry: CachedMemberEntry | null): boolean {
        if (!entry) {
            return true;
        }
        const cfg = this.config;
        if ((cfg.groupHonor || cfg.richTitleBg) && entry.honorRichMode !== cfg.preferRichHonorIcon) {
            return true;
        }
        if ((cfg.vipNameplate || cfg.svipRedName) && entry.vipWornMode !== cfg.onlyWornVipBadges) {
            return true;
        }
        if (cfg.privilegeIcons && !entry.hasPrivileges) {
            return true;
        }
        return false;
    }

    private syncRowIdentity(row: TrackedRow): boolean {
        if (!row.el.isConnected) {
            this.cleanupRow(row);
            return false;
        }
        const curMsg = safeGetMessage(row.el);
        if (!curMsg) {
            return true;
        }
        const curMsgId = extractMsgId(curMsg);
        if (curMsgId && row.msgId && curMsgId === row.msgId) {
            return true;
        }
        const nextGroupId = Number(curMsg.chatType) === 2
            ? normalizeNumericId(curMsg.peerUid ?? curMsg.peerUin)
            : "";
        const nextUin = normalizeNumericId(curMsg.senderUin);
        if (!nextGroupId || !nextUin) {
            this.cleanupRow(row);
            return false;
        }
        if (nextGroupId !== row.groupId || nextUin !== row.uin) {
            const oldKey = makeRowKey(row.groupId, row.uin);
            const oldSet = this.rowsByKey.get(oldKey);
            if (oldSet) {
                oldSet.delete(row);
                if (oldSet.size === 0) {
                    this.rowsByKey.delete(oldKey);
                }
            }
            this.clearRowDom(row);
            row.groupId = nextGroupId;
            row.uin = nextUin;
            row.uid = typeof curMsg.senderUid === "string" ? curMsg.senderUid.trim() : "";
            row.isSelf = row.el.classList.contains("message-container--self");
            const newKey = makeRowKey(nextGroupId, nextUin);
            let newSet = this.rowsByKey.get(newKey);
            if (!newSet) {
                newSet = new Set<TrackedRow>();
                this.rowsByKey.set(newKey, newSet);
            }
            newSet.add(row);
        }
        if (curMsgId) {
            row.msgId = curMsgId;
        }
        return true;
    }

    private refreshRow(row: TrackedRow): void {
        if (row.disposed) {
            return;
        }
        if (!this.syncRowIdentity(row)) {
            return;
        }
        if (!hasAnyDisplayFeature(this.config) || (row.isSelf && !this.config.showOnSelfMessages)) {
            this.clearRowDom(row);
            return;
        }

        const cached = this.getCachedEntry(row.groupId, row.uin);
        if (cached) {
            this.applyProfileToRow(row, cached.profile);
        }
        if (this.needsFetch(cached)) {
            this.enqueueMember(row.groupId, row.uin, row.uid);
        }
    }

    private enqueueMember(groupId: string, uin: string, uid: string): void {
        const blockedUntil = this.failedGroupUntil.get(groupId);
        if (blockedUntil !== undefined) {
            if (blockedUntil > Date.now()) {
                return;
            }
            this.failedGroupUntil.delete(groupId);
        }
        const flightKey = makeRowKey(groupId, uin);
        if (this.inFlightKeys.has(flightKey)) {
            return;
        }
        let groupQueue = this.pendingByGroup.get(groupId);
        if (!groupQueue) {
            groupQueue = new Map<string, string>();
            this.pendingByGroup.set(groupId, groupQueue);
        }
        if (!groupQueue.has(uin) || (!groupQueue.get(uin) && uid)) {
            groupQueue.set(uin, uid);
        }
        if (!this.flushTimer) {
            this.flushTimer = window.setTimeout(() => {
                this.flushTimer = 0;
                this.flushPendingQueues();
            }, BATCH_DEBOUNCE_MS);
        }
    }

    private recordGroupFailure(groupId: string): void {
        if (this.failedGroupUntil.size >= MAX_FAILED_GROUPS && !this.failedGroupUntil.has(groupId)) {
            const oldest = this.failedGroupUntil.keys().next().value;
            if (oldest !== undefined) {
                this.failedGroupUntil.delete(oldest);
            }
        }
        this.failedGroupUntil.set(groupId, Date.now() + FAILURE_BACKOFF_MS);
    }

    private flushPendingQueues(): void {
        if (this.disposed || !hasAnyDisplayFeature(this.config)) {
            this.pendingByGroup.clear();
            return;
        }
        const gen = this.lifecycleGen;
        const entries = [...this.pendingByGroup.entries()];
        this.pendingByGroup.clear();

        const flags = {
            wantHonor: this.config.groupHonor || this.config.richTitleBg,
            preferRichHonorIcon: this.config.preferRichHonorIcon,
            wantVip: this.config.vipNameplate || this.config.svipRedName,
            onlyWornVipBadges: this.config.onlyWornVipBadges,
            wantPrivileges: this.config.privilegeIcons,
        };

        for (const [groupId, memberMap] of entries) {
            const members: Array<{ uin: string; uid?: string }> = [];
            const flightKeys: string[] = [];

            for (const [uin, uid] of memberMap.entries()) {
                const flightKey = makeRowKey(groupId, uin);
                if (this.inFlightKeys.has(flightKey)) {
                    continue;
                }
                this.inFlightKeys.add(flightKey);
                flightKeys.push(flightKey);
                members.push(uid ? { uin, uid } : { uin });
            }

            if (members.length === 0) {
                continue;
            }

            for (let offset = 0; offset < members.length; offset += 80) {
                const chunk = members.slice(offset, offset + 80);
                const chunkFlightKeys = flightKeys.slice(offset, offset + 80);
                void this.fetchChunk(groupId, chunk, chunkFlightKeys, flags, gen);
            }
        }
    }

    private async fetchChunk(
        groupId: string,
        members: Array<{ uin: string; uid?: string }>,
        flightKeys: string[],
        flags: {
            wantHonor: boolean;
            preferRichHonorIcon: boolean;
            wantVip: boolean;
            onlyWornVipBadges: boolean;
            wantPrivileges: boolean;
        },
        gen: number,
    ): Promise<void> {
        try {
            const res = await siToolsApi.batchGetGroupMemberBadges({
                groupId,
                members,
                wantHonor: flags.wantHonor,
                preferRichHonorIcon: flags.preferRichHonorIcon,
                wantVip: flags.wantVip,
                onlyWornVipBadges: flags.onlyWornVipBadges,
                wantPrivileges: flags.wantPrivileges,
            });
            if (this.disposed || gen !== this.lifecycleGen) {
                return;
            }
            if (!res?.ok) {
                this.recordGroupFailure(groupId);
                return;
            }
            this.failedGroupUntil.delete(groupId);
            const profiles = res.profiles ?? {};
            for (const member of members) {
                const uin = member.uin;
                const incoming: GroupMemberBadgeProfile = profiles[uin] ?? {
                    uin,
                    uid: member.uid,
                    isSvipOrBigClub: false,
                    honors: [],
                    vipBadges: [],
                    privileges: [],
                };
                const cached = this.setCachedEntry(groupId, uin, incoming, flags);
                const rows = this.rowsByKey.get(makeRowKey(groupId, uin));
                if (!rows || rows.size === 0) {
                    continue;
                }
                for (const row of [...rows]) {
                    if (row.disposed) {
                        continue;
                    }
                    if (!this.syncRowIdentity(row)) {
                        continue;
                    }
                    if (row.groupId !== groupId || row.uin !== uin) {
                        this.refreshRow(row);
                        continue;
                    }
                    if (!hasAnyDisplayFeature(this.config) || (row.isSelf && !this.config.showOnSelfMessages)) {
                        this.clearRowDom(row);
                    }
                    else {
                        this.applyProfileToRow(row, cached.profile);
                    }
                }
            }
        }
        catch (err) {
            if (!this.disposed && gen === this.lifecycleGen) {
                this.recordGroupFailure(groupId);
            }
            rendererLog.debug(`batchGetGroupMemberBadges failed: ${String(err)}`);
        }
        finally {
            for (const key of flightKeys) {
                this.inFlightKeys.delete(key);
            }
        }
    }

    private collectVisibleItems(profile: GroupMemberBadgeProfile): GroupBadgeIconItem[] {
        const items: GroupBadgeIconItem[] = [];
        const cfg = this.config;
        if (cfg.vipNameplate && profile.vipBadges.length > 0) {
            items.push(...profile.vipBadges);
        }
        if (cfg.groupHonor && profile.honors.length > 0) {
            items.push(...profile.honors);
        }
        if (cfg.privilegeIcons && profile.privileges.length > 0) {
            items.push(...profile.privileges);
        }

        const resolved: GroupBadgeIconItem[] = [];
        for (const item of items) {
            const primaryDead = this.failedUrls.has(item.iconUrl);
            if (!primaryDead) {
                resolved.push(item);
                continue;
            }
            if (item.fallbackUrl && !this.failedUrls.has(item.fallbackUrl)) {
                resolved.push({
                    ...item,
                    iconUrl: item.fallbackUrl,
                    fallbackUrl: undefined,
                });
            }
        }
        resolved.sort((a, b) => a.order - b.order);
        return resolved;
    }

    private recordFailedUrl(url: string): void {
        if (!url) {
            return;
        }
        if (this.failedUrls.size >= MAX_FAILED_URLS) {
            const first = this.failedUrls.values().next().value;
            if (first !== undefined) {
                this.failedUrls.delete(first);
            }
        }
        this.failedUrls.add(url);
    }

    private applyProfileToRow(row: TrackedRow, profile: GroupMemberBadgeProfile): void {
        const userNameEl = row.el.querySelector<HTMLElement>(".user-name");
        if (!userNameEl) {
            this.clearRowDom(row);
            return;
        }

        const nickSpan = findNicknameSpan(userNameEl);

        // 超级会员 / 大会员红名
        if (row.redNickEl && !row.redNickEl.isConnected) {
            row.redNickEl = null;
        }
        const shouldRed = Boolean(this.config.svipRedName && profile.isSvipOrBigClub);
        if (shouldRed && nickSpan) {
            if (row.redNickEl && row.redNickEl !== nickSpan) {
                row.redNickEl.classList.remove(SVIP_RED_CLASS);
            }
            nickSpan.classList.add(SVIP_RED_CLASS);
            row.redNickEl = nickSpan;
        }
        else if (row.redNickEl) {
            row.redNickEl.classList.remove(SVIP_RED_CLASS);
            row.redNickEl = null;
        }

        // 超级会员 / 大会员炫彩群等级头衔底图（滑出视口时移除属性以暂停 APNG 解码）
        if (row.richTitleEl && !row.richTitleEl.isConnected) {
            row.richTitleEl = null;
        }
        const titleLabelEl = userNameEl.querySelector<HTMLElement>(":scope > .group-member-label");
        const richTitleLevel = this.config.richTitleBg ? (profile.richTitleLevel ?? 0) : 0;
        if (titleLabelEl && (richTitleLevel === 1 || richTitleLevel === 2)) {
            if (row.richTitleEl && row.richTitleEl !== titleLabelEl) {
                delete row.richTitleEl.dataset.sitoolsRichTitle;
            }
            row.richTitleEl = titleLabelEl;
            row.richTitleLevel = richTitleLevel;
            this.syncRowRichTitleAttr(row);
        }
        else if (row.richTitleEl) {
            delete row.richTitleEl.dataset.sitoolsRichTitle;
            row.richTitleEl = null;
            row.richTitleLevel = 0;
        }

        const items = this.collectVisibleItems(profile);
        if (items.length === 0) {
            if (row.badgeHost) {
                releaseHostImages(row.badgeHost);
                row.badgeHost.remove();
                row.badgeHost = null;
            }
            row.badgeSig = "";
            return;
        }

        const sig = items
            .map(i => `${i.kind}|${i.iconUrl}|${i.tooltip}`)
            .join("\n");

        if (row.badgeHost && row.badgeHost.isConnected && row.badgeSig === sig) {
            row.badgeHost.classList.toggle(OFFSCREEN_CLASS, !row.inView);
            return;
        }

        const reuseHost = Boolean(row.badgeHost && row.badgeHost.isConnected);
        const host = reuseHost ? row.badgeHost! : document.createElement("span");
        if (reuseHost) {
            releaseHostImages(host);
        }
        else if (row.badgeHost) {
            releaseHostImages(row.badgeHost);
        }
        host.className = row.inView ? BADGE_HOST_CLASS : `${BADGE_HOST_CLASS} ${OFFSCREEN_CLASS}`;
        host.dataset.sitoolsUin = row.uin;

        const fragment = document.createDocumentFragment();
        for (const item of items) {
            const wrap = document.createElement("span");
            wrap.className = `sitools-badge-item sitools-badge-item--${item.kind}`;
            if (item.tooltip) {
                wrap.title = item.tooltip;
            }

            const img = document.createElement("img");
            img.className = "sitools-badge-img";
            img.alt = item.tooltip || "";
            img.decoding = "async";
            img.loading = "lazy";
            img.draggable = false;
            img.referrerPolicy = "no-referrer";

            img.addEventListener("error", () => {
                const currentSrc = img.getAttribute("src") ?? "";
                if (currentSrc) {
                    this.recordFailedUrl(currentSrc);
                }
                if (
                    item.fallbackUrl
                    && img.dataset.fallbackApplied !== "1"
                    && !this.failedUrls.has(item.fallbackUrl)
                ) {
                    img.dataset.fallbackApplied = "1";
                    img.src = item.fallbackUrl;
                    return;
                }
                img.removeAttribute("src");
                wrap.remove();
                if (host.childElementCount === 0) {
                    host.remove();
                    if (row.badgeHost === host) {
                        row.badgeHost = null;
                        row.badgeSig = "";
                    }
                }
            });

            img.src = item.iconUrl;
            wrap.appendChild(img);
            fragment.appendChild(wrap);
        }

        host.replaceChildren(fragment);

        if (!host.isConnected) {
            const sendTimeEl = userNameEl.querySelector<HTMLElement>(":scope > .send-time");
            if (nickSpan && nickSpan.parentElement === userNameEl) {
                nickSpan.insertAdjacentElement("afterend", host);
            }
            else if (sendTimeEl) {
                userNameEl.insertBefore(host, sendTimeEl);
            }
            else {
                userNameEl.appendChild(host);
            }
        }

        row.badgeHost = host;
        row.badgeSig = sig;
    }
}
