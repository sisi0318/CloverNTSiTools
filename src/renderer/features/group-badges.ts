import type { CloverStyleHandle } from "clover:renderer";
import type {
    GroupBadgeIconItem,
    GroupBadgesConfig,
    GroupBadgesInvalidatedEvent,
    GroupMemberBadgeProfile,
    SiToolsConfig,
} from "../../shared";
import type { RendererFeature } from "./types";

import { chat, dom } from "clover:renderer";
import { DEFAULT_CONFIG, normalizeNumericId, normalizeUid } from "../../shared";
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
    private unsubInvalidated: (() => void) | null = null;
    private viewObserver: IntersectionObserver | null = null;
    private onVisibilityChange: (() => void) | null = null;

    private readonly allRows = new Set<TrackedRow>();
    private readonly rowByEl = new WeakMap<HTMLElement, TrackedRow>();
    private readonly rowsByKey = new Map<string, Set<TrackedRow>>();
    private readonly groupCaches = new Map<string, Map<string, CachedMemberEntry>>();
    private readonly pendingByGroup = new Map<string, Map<string, string>>();
    private readonly pendingForcedByGroup = new Map<
        string,
        Map<string, { uid: string; vas: boolean; honor: boolean }>
    >();
    private readonly deferredForce = new Map<
        string,
        { groupId: string; uin: string; uid: string; vas: boolean; honor: boolean }
    >();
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

    private syncRowVisibilityState(row: TrackedRow, inView: boolean): void {
        if (row.disposed || row.inView === inView) {
            return;
        }
        row.inView = inView;
        if (row.badgeHost && row.badgeHost.isConnected) {
            row.badgeHost.classList.toggle(OFFSCREEN_CLASS, !inView);
        }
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

        const subGen = this.lifecycleGen;
        void siToolsApi.subscribeGroupBadgesInvalidated(ev => {
            this.handleInvalidatedEvent(ev);
        }).then(unsub => {
            if (this.disposed || subGen !== this.lifecycleGen) {
                try {
                    unsub();
                }
                catch {}
                return;
            }
            this.unsubInvalidated = unsub;
        }).catch(err => {
            rendererLog.debug(`subscribeGroupBadgesInvalidated failed: ${String(err)}`);
        });
    }

    private stopObserving(): void {
        this.lifecycleGen += 1;
        if (this.flushTimer) {
            window.clearTimeout(this.flushTimer);
            this.flushTimer = 0;
        }
        this.pendingByGroup.clear();
        this.pendingForcedByGroup.clear();
        this.deferredForce.clear();
        this.inFlightKeys.clear();
        this.failedGroupUntil.clear();

        if (this.unsubInvalidated) {
            const unsub = this.unsubInvalidated;
            this.unsubInvalidated = null;
            try {
                unsub();
            }
            catch {}
        }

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
        if (cfg.groupHonor && entry.honorRichMode !== cfg.preferRichHonorIcon) {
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

    private handleInvalidatedEvent(ev: GroupBadgesInvalidatedEvent): void {
        if (this.disposed || !hasAnyDisplayFeature(this.config)) {
            return;
        }
        const vasUins = new Set(
            (ev.vasUins ?? []).map(u => normalizeNumericId(u)).filter(Boolean),
        );
        const vasUids = new Set(
            (ev.vasUids ?? []).map(u => normalizeUid(u)).filter(Boolean),
        );
        const honorGroups = new Set(
            (ev.honorGroupIds ?? []).map(g => normalizeNumericId(g)).filter(Boolean),
        );
        if (vasUins.size === 0 && vasUids.size === 0 && honorGroups.size === 0) {
            return;
        }

        const force = ev.forceRefresh !== false;

        if (vasUins.size > 0 || vasUids.size > 0) {
            for (const [groupId, groupMap] of this.groupCaches.entries()) {
                for (const [uin, entry] of groupMap.entries()) {
                    const uid = entry.profile.uid ? normalizeUid(entry.profile.uid) : "";
                    if (vasUins.has(uin) || (uid && vasUids.has(uid))) {
                        entry.vipWornMode = null;
                        entry.hasPrivileges = false;
                        this.failedGroupUntil.delete(groupId);
                    }
                }
            }
        }

        if (honorGroups.size > 0) {
            for (const groupId of honorGroups) {
                this.failedGroupUntil.delete(groupId);
                const groupMap = this.groupCaches.get(groupId);
                if (groupMap) {
                    for (const entry of groupMap.values()) {
                        entry.honorRichMode = null;
                    }
                }
            }
        }

        const wantVas = Boolean(
            this.config.vipNameplate || this.config.svipRedName || this.config.privilegeIcons,
        );
        const wantHonor = Boolean(this.config.groupHonor);

        for (const row of [...this.allRows]) {
            if (row.disposed) {
                continue;
            }
            if (!this.syncRowIdentity(row)) {
                continue;
            }
            if (row.isSelf && !this.config.showOnSelfMessages) {
                continue;
            }
            const rowUid = row.uid ? normalizeUid(row.uid) : "";
            const vasHit = wantVas && (vasUins.has(row.uin) || (Boolean(rowUid) && vasUids.has(rowUid)));
            const honorHit = wantHonor && honorGroups.has(row.groupId);
            if (!vasHit && !honorHit) {
                continue;
            }
            this.failedGroupUntil.delete(row.groupId);
            if (force) {
                this.enqueueForcedMember(row.groupId, row.uin, row.uid, vasHit, honorHit);
            }
            else {
                this.enqueueMember(row.groupId, row.uin, row.uid);
            }
        }
    }

    private enqueueForcedMember(
        groupId: string,
        uin: string,
        uid: string,
        vas: boolean,
        honor: boolean,
    ): void {
        if (!vas && !honor) {
            return;
        }
        const flightKey = makeRowKey(groupId, uin);
        if (this.inFlightKeys.has(flightKey)) {
            const prev = this.deferredForce.get(flightKey);
            this.deferredForce.set(flightKey, {
                groupId,
                uin,
                uid: uid || prev?.uid || "",
                vas: vas || Boolean(prev?.vas),
                honor: honor || Boolean(prev?.honor),
            });
            return;
        }
        let groupMap = this.pendingForcedByGroup.get(groupId);
        if (!groupMap) {
            groupMap = new Map();
            this.pendingForcedByGroup.set(groupId, groupMap);
        }
        const prev = groupMap.get(uin);
        groupMap.set(uin, {
            uid: uid || prev?.uid || "",
            vas: vas || Boolean(prev?.vas),
            honor: honor || Boolean(prev?.honor),
        });
        if (!this.flushTimer) {
            this.flushTimer = window.setTimeout(() => {
                this.flushTimer = 0;
                this.flushPendingQueues();
            }, BATCH_DEBOUNCE_MS);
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
            this.pendingForcedByGroup.clear();
            return;
        }
        const gen = this.lifecycleGen;
        const forcedEntries = [...this.pendingForcedByGroup.entries()];
        this.pendingForcedByGroup.clear();
        const entries = [...this.pendingByGroup.entries()];
        this.pendingByGroup.clear();

        const baseFlags = {
            wantHonor: this.config.groupHonor,
            preferRichHonorIcon: this.config.preferRichHonorIcon,
            wantVip: this.config.vipNameplate || this.config.svipRedName,
            onlyWornVipBadges: this.config.onlyWornVipBadges,
            wantPrivileges: this.config.privilegeIcons,
        };

        // 优先派发实时失效触发的强制刷新，按 VAS / 群荣誉精准拆分避免冗余拉取
        for (const [groupId, forcedMap] of forcedEntries) {
            const vasOnly: Array<{ uin: string; uid?: string }> = [];
            const vasOnlyKeys: string[] = [];
            const honorOnly: Array<{ uin: string; uid?: string }> = [];
            const honorOnlyKeys: string[] = [];
            const both: Array<{ uin: string; uid?: string }> = [];
            const bothKeys: string[] = [];

            for (const [uin, spec] of forcedMap.entries()) {
                const flightKey = makeRowKey(groupId, uin);
                if (this.inFlightKeys.has(flightKey)) {
                    this.deferredForce.set(flightKey, {
                        groupId,
                        uin,
                        uid: spec.uid,
                        vas: spec.vas,
                        honor: spec.honor,
                    });
                    continue;
                }
                this.inFlightKeys.add(flightKey);
                const item = spec.uid ? { uin, uid: spec.uid } : { uin };
                if (spec.vas && spec.honor) {
                    both.push(item);
                    bothKeys.push(flightKey);
                }
                else if (spec.vas) {
                    vasOnly.push(item);
                    vasOnlyKeys.push(flightKey);
                }
                else if (spec.honor) {
                    honorOnly.push(item);
                    honorOnlyKeys.push(flightKey);
                }
            }

            const dispatchForced = (
                list: Array<{ uin: string; uid?: string }>,
                keys: string[],
                flags: typeof baseFlags,
            ): void => {
                for (let offset = 0; offset < list.length; offset += 80) {
                    void this.fetchChunk(
                        groupId,
                        list.slice(offset, offset + 80),
                        keys.slice(offset, offset + 80),
                        flags,
                        gen,
                        true,
                    );
                }
            };

            if (vasOnly.length > 0) {
                dispatchForced(vasOnly, vasOnlyKeys, {
                    ...baseFlags,
                    wantHonor: false,
                });
            }
            if (honorOnly.length > 0) {
                dispatchForced(honorOnly, honorOnlyKeys, {
                    ...baseFlags,
                    wantVip: false,
                    wantPrivileges: false,
                });
            }
            if (both.length > 0) {
                dispatchForced(both, bothKeys, baseFlags);
            }
        }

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
                void this.fetchChunk(groupId, chunk, chunkFlightKeys, baseFlags, gen, false);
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
        forceRefresh: boolean,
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
                ...(forceRefresh ? { forceRefresh: true } : {}),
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
                const deferred = this.deferredForce.get(key);
                if (deferred) {
                    this.deferredForce.delete(key);
                    if (!this.disposed && gen === this.lifecycleGen) {
                        this.enqueueForcedMember(
                            deferred.groupId,
                            deferred.uin,
                            deferred.uid,
                            deferred.vas,
                            deferred.honor,
                        );
                    }
                }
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
