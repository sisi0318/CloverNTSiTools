import type {
    GetGroupPollDetailResult,
    GroupPollDetail,
    GroupPollOptionItem,
    GroupPollStatus,
    GroupPollType,
} from "../../shared";

import { normalizeNumericId } from "../../shared";
import { siToolsApi } from "../bridge-client";

export interface PollArkSeed {
    groupId: string;
    pollId: string;
    reqKey: string;
    title: string;
    sponsorUin: string;
    sponsorName: string;
    sponsorText: string;
    labels: string[];
    kind: string;
    tag: string;
    status: GroupPollStatus;
    isVoted: boolean;
    showResult: boolean;
    isMultiple: boolean;
    isAnonymous: boolean;
    ctime: number;
    options: GroupPollOptionItem[];
}

interface CacheEntry {
    detail: GroupPollDetail;
    fetchedAt: number;
}

const CACHE_TTL_MS = 25_000;
const MAX_CACHE_ENTRIES = 80;

const detailCache = new Map<string, CacheEntry>();
const inflightRequests = new Map<string, Promise<GetGroupPollDetailResult>>();
const subscribers = new Map<string, Set<(detail: GroupPollDetail) => void>>();

/** 卸载渲染器插件时彻底清空模块级缓存，避免旧 ESM 模块被 Blink Modulator 滞留时连带持有投票数据与回调 */
export function clearGroupPollStore(): void {
    detailCache.clear();
    inflightRequests.clear();
    for (const set of subscribers.values()) {
        set.clear();
    }
    subscribers.clear();
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

function asNumber(value: unknown, fallback = 0): number {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string" && value.trim()) {
        const n = Number(value.trim());
        return Number.isFinite(n) ? n : fallback;
    }
    return fallback;
}

export function makePollReqKey(groupId: string, pollId: string): string {
    return `${groupId}_${pollId}`;
}

function parseJumpUrlParams(rawUrl: string): { groupId: string; pollId: string } {
    if (!rawUrl) {
        return { groupId: "", pollId: "" };
    }
    const queryIdx = rawUrl.indexOf("?");
    if (queryIdx < 0) {
        return { groupId: "", pollId: "" };
    }
    try {
        const params = new URLSearchParams(rawUrl.slice(queryIdx + 1));
        return {
            groupId: normalizeNumericId(params.get("group_code") || ""),
            pollId: (params.get("poll_id") || "").trim(),
        };
    }
    catch {
        return { groupId: "", pollId: "" };
    }
}

/**
 * 从 NTQQ 消息记录的 `elements` 中解析新版群投票 Ark 卡片 (`com.tencent.votepk.md`)。
 */
export function parseGroupPollArkFromMessage(
    message: Record<string, unknown> | null | undefined,
): PollArkSeed | null {
    if (!message) {
        return null;
    }
    const elements = Array.isArray(message.elements)
        ? message.elements
        : Array.isArray((message.rawMessage as Record<string, unknown> | undefined)?.elements)
            ? ((message.rawMessage as Record<string, unknown>).elements as unknown[])
            : [];

    for (const rawEl of elements) {
        if (!isRecord(rawEl)) {
            continue;
        }
        const arkEl = isRecord(rawEl.arkElement) ? rawEl.arkElement : null;
        if (!arkEl || typeof arkEl.bytesData !== "string") {
            continue;
        }
        const seed = parseGroupPollArkBytes(arkEl.bytesData, message);
        if (seed) {
            return seed;
        }
    }
    return null;
}

export function parseGroupPollArkBytes(
    bytesData: string,
    msgRecord?: Record<string, unknown> | null,
): PollArkSeed | null {
    if (!bytesData || (!bytesData.includes("votepk") && !bytesData.includes("group_poll"))) {
        return null;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(bytesData);
    }
    catch {
        return null;
    }
    if (!isRecord(parsed)) {
        return null;
    }
    const app = asString(parsed.app);
    const bizsrc = asString(parsed.bizsrc);
    const meta = isRecord(parsed.meta) ? parsed.meta : null;
    const vote = meta && isRecord(meta.vote)
        ? meta.vote
        : meta && isRecord(meta.pk)
            ? meta.pk
            : null;
    if (!vote) {
        return null;
    }
    if (
        app !== "com.tencent.votepk.md"
        && app !== "com.tencent.votepk.pk.md"
        && bizsrc !== "group.group_poll"
    ) {
        return null;
    }

    const reqIdRaw = asString(vote.req_id);
    let groupId = "";
    let pollId = asString(vote.ark_reserved1);

    if (reqIdRaw.includes("_")) {
        const idx = reqIdRaw.indexOf("_");
        const g = normalizeNumericId(reqIdRaw.slice(0, idx));
        const p = reqIdRaw.slice(idx + 1).trim();
        if (g) {
            groupId = g;
        }
        if (p && !pollId) {
            pollId = p;
        }
    }

    const jumpObj = isRecord(vote.jumpUrl) ? vote.jumpUrl : null;
    const jumpStr = typeof vote.jumpUrl === "string"
        ? vote.jumpUrl
        : asString(jumpObj?.jumpUrl);
    if (!groupId || !pollId) {
        const fromJump = parseJumpUrlParams(jumpStr);
        if (!groupId && fromJump.groupId) {
            groupId = fromJump.groupId;
        }
        if (!pollId && fromJump.pollId) {
            pollId = fromJump.pollId;
        }
    }
    if (!groupId && msgRecord) {
        groupId = normalizeNumericId(msgRecord.peerUid) || normalizeNumericId(msgRecord.peerUin);
    }
    if (!groupId || !pollId) {
        return null;
    }

    const sponsorUin = normalizeNumericId(vote.sponsorUin)
        || (msgRecord ? normalizeNumericId(msgRecord.senderUin) : "");
    const senderDisplay = msgRecord
        ? (
            asString(msgRecord.sendRemarkName)
            || asString(msgRecord.sendMemberName)
            || asString(msgRecord.sendNickName)
        )
        : "";
    const sponsorName = senderDisplay || sponsorUin || "群成员";

    const rawSponsorText = asString(vote.sponsorText);
    const sponsorText = rawSponsorText
        ? rawSponsorText.replace(/\{sponsorName\}/g, sponsorName)
        : `${sponsorName} 发起了投票`;

    const labels = Array.isArray(vote.labels)
        ? vote.labels.map(item => asString(item)).filter(Boolean)
        : [];
    const isMultiple = labels.some(l => l.includes("多选"));
    const isAnonymous = labels.some(l => l.includes("匿名"));

    const rawOptions = Array.isArray(vote.options) ? vote.options : [];
    const options: GroupPollOptionItem[] = [];
    for (let i = 0; i < rawOptions.length; i += 1) {
        const item = rawOptions[i];
        if (!isRecord(item)) {
            continue;
        }
        const id = Math.trunc(asNumber(item.id, i + 1)) || (i + 1);
        const text = typeof item.text === "string" ? item.text : "";
        const count = Math.max(0, Math.trunc(asNumber(item.count ?? item.voteCount, 0)));
        const rawPct = asNumber(item.percent, 0);
        const percent = Math.max(
            0,
            Math.min(100, Math.round(rawPct > 100 ? rawPct / 100 : rawPct)),
        );
        const resultText = typeof item.resultText === "string" && item.resultText.trim()
            ? item.resultText.trim()
            : undefined;
        options.push({
            id,
            text,
            count,
            percent,
            resultText,
            isChecked: Boolean(item.isChecked),
            isPositive: typeof item.isPositive === "boolean" ? item.isPositive : undefined,
        });
    }

    const rawStatus = Math.trunc(asNumber(vote.status, 1));
    const status: GroupPollStatus
        = rawStatus === 1 || rawStatus === 2 || rawStatus === 3 || rawStatus === 4
            ? rawStatus
            : 1;
    const configObj = isRecord(parsed.config) ? parsed.config : null;
    const ctime = Math.trunc(asNumber(configObj?.ctime, 0));

    return {
        groupId,
        pollId,
        reqKey: makePollReqKey(groupId, pollId),
        title: typeof vote.title === "string" && vote.title.trim()
            ? vote.title.trim()
            : asString(parsed.prompt).replace(/^\[投票\]/, "").trim() || "群投票",
        sponsorUin,
        sponsorName,
        sponsorText,
        labels,
        kind: asString(vote.kind) || "vote",
        tag: asString(vote.tag) || "投票PK",
        status,
        isVoted: Boolean(vote.isVoted),
        showResult: Boolean(vote.showResult),
        isMultiple,
        isAnonymous,
        ctime,
        options,
    };
}

/**
 * 将 Ark 初始种子转为用于零延迟首屏展示的临时 `GroupPollDetail`。
 */
export function buildInitialDetailFromSeed(seed: PollArkSeed): GroupPollDetail {
    const isEnded = seed.status === 2 || seed.status === 3;
    const pollType: GroupPollType = seed.kind === "pk"
        ? 3
        : seed.isMultiple
            ? 2
            : 1;
    const selectedOptionIds = seed.options.filter(o => o.isChecked).map(o => o.id);
    const totalVotes = seed.options.reduce((sum, o) => sum + o.count, 0);

    return {
        groupId: seed.groupId,
        pollId: seed.pollId,
        arkReqId: seed.reqKey,
        title: seed.title,
        description: "",
        pollType,
        maxChoices: seed.isMultiple ? Math.max(2, seed.options.length) : 1,
        deadline: 0,
        visibility: 2,
        anonymous: seed.isAnonymous ? 2 : 1,
        canUpdateVote: 2,
        status: seed.status,
        securityStatus: 1,
        creator: {
            uin: seed.sponsorUin,
            nick: seed.sponsorName,
        },
        createdAt: seed.ctime,
        updatedAt: seed.ctime,
        canManage: false,
        hasVoted: seed.isVoted,
        selectedOptionIds,
        votedAt: 0,
        totalVoters: totalVotes,
        totalVotes,
        options: seed.options.map(o => ({ ...o })),
        showResult: seed.showResult || seed.isVoted || isEnded,
        isEnded,
        isAnonymous: seed.isAnonymous,
        isMultiple: seed.isMultiple,
        canVote: !isEnded && !seed.isVoted,
        canRevoke: false,
    };
}

export function getCachedPollDetail(reqKey: string): GroupPollDetail | null {
    const entry = detailCache.get(reqKey);
    return entry ? entry.detail : null;
}

export function publishPollDetail(detail: GroupPollDetail): void {
    const reqKey = makePollReqKey(detail.groupId, detail.pollId);
    if (detailCache.size >= MAX_CACHE_ENTRIES && !detailCache.has(reqKey)) {
        const oldestKey = detailCache.keys().next().value;
        if (oldestKey !== undefined) {
            detailCache.delete(oldestKey);
        }
    }
    detailCache.set(reqKey, {
        detail,
        fetchedAt: Date.now(),
    });

    const listeners = subscribers.get(reqKey);
    if (listeners) {
        for (const fn of [...listeners]) {
            try {
                fn(detail);
            }
            catch {}
        }
    }
}

export function subscribePollDetail(
    reqKey: string,
    listener: (detail: GroupPollDetail) => void,
): () => void {
    let set = subscribers.get(reqKey);
    if (!set) {
        set = new Set();
        subscribers.set(reqKey, set);
    }
    set.add(listener);
    return () => {
        const cur = subscribers.get(reqKey);
        if (!cur) {
            return;
        }
        cur.delete(listener);
        if (cur.size === 0) {
            subscribers.delete(reqKey);
        }
    };
}

export async function fetchPollDetailLive(
    groupId: string,
    pollId: string,
    options?: { force?: boolean },
): Promise<GetGroupPollDetailResult> {
    const reqKey = makePollReqKey(groupId, pollId);
    const cached = detailCache.get(reqKey);
    if (!options?.force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        return {
            ok: true,
            groupId,
            pollId,
            detail: cached.detail,
        };
    }

    const existing = inflightRequests.get(reqKey);
    if (existing) {
        return existing;
    }

    const promise = siToolsApi
        .getGroupPollDetail({ groupId, pollId })
        .then(res => {
            if (res.ok && res.detail) {
                publishPollDetail(res.detail);
            }
            return res;
        })
        .finally(() => {
            if (inflightRequests.get(reqKey) === promise) {
                inflightRequests.delete(reqKey);
            }
        });

    inflightRequests.set(reqKey, promise);
    return promise;
}

export function clearPollDetailStore(): void {
    detailCache.clear();
    inflightRequests.clear();
    subscribers.clear();
}

export function formatPollDeadlineLabel(deadlineSec: number): string {
    if (!Number.isFinite(deadlineSec) || deadlineSec <= 0) {
        return "";
    }
    const diff = deadlineSec - Math.floor(Date.now() / 1000);
    if (diff <= 0) {
        return "已截止";
    }
    const days = Math.floor(diff / 86_400);
    const hours = Math.floor((diff % 86_400) / 3_600);
    const minutes = Math.max(1, Math.ceil((diff % 3_600) / 60));
    if (days >= 1) {
        return hours > 0 ? `${days}天${hours}小时后截止` : `${days}天后截止`;
    }
    if (hours >= 1) {
        return `${hours}小时后截止`;
    }
    return `${minutes}分钟后截止`;
}

export function formatPollTimestamp(unixSec: number): string {
    if (!Number.isFinite(unixSec) || unixSec <= 0) {
        return "";
    }
    const d = new Date(unixSec * 1000);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const h = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${m}-${day} ${h}:${min}`;
}

export function buildPollRuleLabels(
    detail: GroupPollDetail,
    seedLabels?: readonly string[],
): string[] {
    if (detail.liveLabels && detail.liveLabels.length > 0) {
        return [...detail.liveLabels];
    }

    const labels: string[] = [];
    if (detail.pollType === 3) {
        labels.push("PK");
    }
    else if (detail.isMultiple) {
        if (detail.maxChoices > 1 && detail.maxChoices < detail.options.length) {
            labels.push(`多选·最多${detail.maxChoices}项`);
        }
        else {
            labels.push("多选");
        }
    }
    else {
        labels.push("单选");
    }

    if (detail.isAnonymous) {
        labels.push("匿名");
    }

    if (!detail.isEnded) {
        if (detail.deadline > 0) {
            const ddl = formatPollDeadlineLabel(detail.deadline);
            if (ddl) {
                labels.push(ddl);
            }
        }
        else if (seedLabels) {
            const fallbackDdl = seedLabels.find(l => l.includes("截止"));
            if (fallbackDdl) {
                labels.push(fallbackDdl);
            }
        }
    }

    return labels;
}
