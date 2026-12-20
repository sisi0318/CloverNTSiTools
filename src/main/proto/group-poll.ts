import type {
    GroupPollAnonymousMode,
    GroupPollResultVisibility,
    GroupPollStatus,
    GroupPollType,
    GroupPollVoteUpdatePolicy,
} from "../../shared";

import { Buffer } from "node:buffer";
import {
    encodeOidbPkg,
    parseProtoFields,
    writeBytesField,
    writeStringField,
    writeVarintField,
} from "./oidb";

export const GROUP_POLL_OIDB_CMD = {
    CREATE_POLL: 0x9f04,
    CAST_VOTE: 0x9f05,
    GET_DETAIL: 0x9f08,
    CLOSE_POLL: 0x9f0a,
    REVOKE_VOTE: 0x9f11,
    LIST_VOTERS: 0x9f25,
} as const;

export const GROUP_POLL_ARK_CALLBACK_CMD
    = "trpc.group_pro.ark_callback_proxy.ArkCallbackProxySSO.SsoCallback";

function bytesToUtf8(bytes: Uint8Array | undefined): string {
    return bytes ? Buffer.from(bytes).toString("utf8") : "";
}

function readPackedVarints(bytes: Uint8Array): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < bytes.length) {
        let val = 0n;
        let shift = 0n;
        let done = false;
        while (i < bytes.length && shift <= 63n) {
            const b = BigInt(bytes[i]!);
            i += 1;
            val |= (b & 0x7fn) << shift;
            if ((b & 0x80n) === 0n) {
                done = true;
                break;
            }
            shift += 7n;
        }
        if (!done) {
            break;
        }
        const num = Number(val);
        if (Number.isSafeInteger(num) && num >= 0) {
            out.push(num);
        }
    }
    return out;
}

function asPollType(raw: number): GroupPollType {
    return raw === 1 || raw === 2 || raw === 3 ? raw : 1;
}

function asPollStatus(raw: number): GroupPollStatus {
    return raw === 1 || raw === 2 || raw === 3 || raw === 4 ? raw : 0;
}

function asVisibility(raw: number): GroupPollResultVisibility {
    return raw === 1 || raw === 2 || raw === 3 || raw === 4 ? raw : 2;
}

function asAnonymousMode(raw: number): GroupPollAnonymousMode {
    return raw === 2 ? 2 : 1;
}

function asVoteUpdatePolicy(raw: number): GroupPollVoteUpdatePolicy {
    return raw === 2 ? 2 : 1;
}

export interface CreateGroupPollPayloadInput {
    groupCode: bigint;
    title: string;
    description: string;
    pollType: GroupPollType;
    maxChoices: number;
    deadline: number;
    visibility: GroupPollResultVisibility;
    anonymous: GroupPollAnonymousMode;
    canUpdateVote: GroupPollVoteUpdatePolicy;
    options: string[];
}

export interface DecodedCreateGroupPollRsp {
    pollId: string;
    options: { id: number; text: string }[];
}

export interface DecodedGroupPollDetailRaw {
    title: string;
    description: string;
    pollType: GroupPollType;
    maxChoices: number;
    deadline: number;
    visibility: GroupPollResultVisibility;
    anonymous: GroupPollAnonymousMode;
    canUpdateVote: GroupPollVoteUpdatePolicy;
    options: { id: number; text: string }[];
    pollId: string;
    groupCode: string;
    creatorUin: string;
    creatorNick: string;
    createdAt: number;
    updatedAt: number;
    securityStatus: number;
    pollStatus: GroupPollStatus;
    arkReqId: string;
    canManage: boolean;
    hasVoted: boolean;
    selectedOptionIds: number[];
    votedAt: number;
    voteUpdatedAt: number;
    totalCount: number;
    optionStats: { optionId: number; count: number }[];
}

export interface DecodedGroupPollVoterRaw {
    uin: string;
    nick: string;
    votedAt: number;
    optionId: number;
}

export interface DecodedGroupPollVotersRsp {
    voters: DecodedGroupPollVoterRaw[];
    isEnd: boolean;
    cookie: Uint8Array;
    totalCount: number;
    optionStats: { optionId: number; count: number }[];
}

/* ==================== 0x9f04_0: 发布群投票 ==================== */

export function encodeCreateGroupPollReq(
    input: CreateGroupPollPayloadInput,
): Uint8Array {
    const base: number[] = [];
    writeStringField(base, 1, input.title);
    writeStringField(base, 2, input.description);
    writeVarintField(base, 3, input.pollType);
    writeVarintField(base, 4, Math.max(1, Math.trunc(input.maxChoices)));
    if (input.deadline > 0) {
        writeVarintField(base, 5, Math.trunc(input.deadline));
    }
    writeVarintField(base, 6, input.visibility);
    writeVarintField(base, 7, input.anonymous);
    writeVarintField(base, 8, input.canUpdateVote);

    const body: number[] = [];
    writeVarintField(body, 1, input.groupCode);
    writeBytesField(body, 2, Uint8Array.from(base));
    for (const opt of input.options) {
        writeStringField(body, 3, opt);
    }
    return encodeOidbPkg(
        GROUP_POLL_OIDB_CMD.CREATE_POLL,
        0,
        Uint8Array.from(body),
        { isUid: true },
    );
}

export function decodeCreateGroupPollRsp(
    body: Uint8Array,
): DecodedCreateGroupPollRsp | null {
    if (!body || body.length === 0) {
        return null;
    }
    const root = parseProtoFields(body);
    if (!root) {
        return null;
    }
    let pollId = "";
    const options: { id: number; text: string }[] = [];
    for (const f of root) {
        if (f.field === 1 && f.bytes) {
            pollId = bytesToUtf8(f.bytes).trim();
        }
        else if (f.field === 2 && f.bytes) {
            const optFields = parseProtoFields(f.bytes);
            if (!optFields) {
                continue;
            }
            let id = 0;
            let text = "";
            for (const ofld of optFields) {
                if (ofld.field === 1 && ofld.varint !== undefined) {
                    id = Number(ofld.varint);
                }
                else if (ofld.field === 2 && ofld.bytes) {
                    text = bytesToUtf8(ofld.bytes);
                }
            }
            if (id > 0) {
                options.push({ id, text });
            }
        }
    }
    if (!pollId) {
        return null;
    }
    return { pollId, options };
}

/* ==================== 0x9f08_0: 获取投票详情 ==================== */

export function encodeGetGroupPollDetailReq(
    groupCode: bigint,
    pollId: string,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    writeStringField(body, 2, pollId);
    return encodeOidbPkg(
        GROUP_POLL_OIDB_CMD.GET_DETAIL,
        0,
        Uint8Array.from(body),
        { isUid: true },
    );
}

function parseOptionStats(bytesList: Uint8Array[]): { optionId: number; count: number }[] {
    const out: { optionId: number; count: number }[] = [];
    for (const raw of bytesList) {
        const fields = parseProtoFields(raw);
        if (!fields) {
            continue;
        }
        let optionId = 0;
        let count = 0;
        for (const f of fields) {
            if (f.field === 1 && f.varint !== undefined) {
                optionId = Number(f.varint);
            }
            else if (f.field === 2 && f.varint !== undefined) {
                count = Number(f.varint);
            }
        }
        if (optionId > 0) {
            out.push({ optionId, count: Math.max(0, count) });
        }
    }
    return out;
}

export function decodeGetGroupPollDetailRsp(
    body: Uint8Array,
): DecodedGroupPollDetailRaw | null {
    if (!body || body.length === 0) {
        return null;
    }
    const root = parseProtoFields(body);
    if (!root) {
        return null;
    }

    const out: DecodedGroupPollDetailRaw = {
        title: "",
        description: "",
        pollType: 1,
        maxChoices: 1,
        deadline: 0,
        visibility: 2,
        anonymous: 1,
        canUpdateVote: 1,
        options: [],
        pollId: "",
        groupCode: "",
        creatorUin: "",
        creatorNick: "",
        createdAt: 0,
        updatedAt: 0,
        securityStatus: 1,
        pollStatus: 0,
        arkReqId: "",
        canManage: false,
        hasVoted: false,
        selectedOptionIds: [],
        votedAt: 0,
        voteUpdatedAt: 0,
        totalCount: 0,
        optionStats: [],
    };

    let hasPollInfo = false;

    for (const f of root) {
        if (f.field === 1 && f.bytes) {
            const infoFields = parseProtoFields(f.bytes);
            if (!infoFields) {
                continue;
            }
            hasPollInfo = true;
            for (const inf of infoFields) {
                if (inf.field === 1 && inf.bytes) {
                    const baseFields = parseProtoFields(inf.bytes);
                    if (!baseFields) {
                        continue;
                    }
                    for (const bf of baseFields) {
                        if (bf.field === 1 && bf.bytes) {
                            out.title = bytesToUtf8(bf.bytes);
                        }
                        else if (bf.field === 2 && bf.bytes) {
                            out.description = bytesToUtf8(bf.bytes);
                        }
                        else if (bf.field === 3 && bf.varint !== undefined) {
                            out.pollType = asPollType(Number(bf.varint));
                        }
                        else if (bf.field === 4 && bf.varint !== undefined) {
                            out.maxChoices = Math.max(1, Number(bf.varint));
                        }
                        else if (bf.field === 5 && bf.varint !== undefined) {
                            out.deadline = Number(bf.varint);
                        }
                        else if (bf.field === 6 && bf.varint !== undefined) {
                            out.visibility = asVisibility(Number(bf.varint));
                        }
                        else if (bf.field === 7 && bf.varint !== undefined) {
                            out.anonymous = asAnonymousMode(Number(bf.varint));
                        }
                        else if (bf.field === 8 && bf.varint !== undefined) {
                            out.canUpdateVote = asVoteUpdatePolicy(Number(bf.varint));
                        }
                    }
                }
                else if (inf.field === 2 && inf.bytes) {
                    const contentFields = parseProtoFields(inf.bytes);
                    if (!contentFields) {
                        continue;
                    }
                    for (const cf of contentFields) {
                        if (cf.field !== 1 || !cf.bytes) {
                            continue;
                        }
                        const optFields = parseProtoFields(cf.bytes);
                        if (!optFields) {
                            continue;
                        }
                        let id = 0;
                        let text = "";
                        for (const ofld of optFields) {
                            if (ofld.field === 1 && ofld.varint !== undefined) {
                                id = Number(ofld.varint);
                            }
                            else if (ofld.field === 2 && ofld.bytes) {
                                text = bytesToUtf8(ofld.bytes);
                            }
                        }
                        if (id > 0) {
                            out.options.push({ id, text });
                        }
                    }
                }
                else if (inf.field === 3 && inf.bytes) {
                    const adminFields = parseProtoFields(inf.bytes);
                    if (!adminFields) {
                        continue;
                    }
                    for (const af of adminFields) {
                        if (af.field === 1 && af.bytes) {
                            out.pollId = bytesToUtf8(af.bytes).trim();
                        }
                        else if (af.field === 2 && af.varint !== undefined) {
                            out.groupCode = af.varint.toString();
                        }
                        else if (af.field === 3 && af.bytes) {
                            const creatorFields = parseProtoFields(af.bytes);
                            if (creatorFields) {
                                for (const crf of creatorFields) {
                                    if (crf.field === 1 && crf.varint !== undefined) {
                                        out.creatorUin = crf.varint.toString();
                                    }
                                    else if (crf.field === 2 && crf.bytes) {
                                        out.creatorNick = bytesToUtf8(crf.bytes).trim();
                                    }
                                }
                            }
                        }
                        else if (af.field === 4 && af.varint !== undefined) {
                            out.createdAt = Number(af.varint);
                        }
                        else if (af.field === 5 && af.varint !== undefined) {
                            out.updatedAt = Number(af.varint);
                        }
                        else if (af.field === 6 && af.varint !== undefined) {
                            out.securityStatus = Number(af.varint);
                        }
                        else if (af.field === 7 && af.varint !== undefined) {
                            out.pollStatus = asPollStatus(Number(af.varint));
                        }
                        else if (af.field === 8 && af.bytes) {
                            out.arkReqId = bytesToUtf8(af.bytes).trim();
                        }
                    }
                }
                else if (inf.field === 4 && inf.varint !== undefined) {
                    out.canManage = inf.varint !== 0n;
                }
            }
        }
        else if (f.field === 2 && f.bytes && f.bytes.length > 0) {
            const userFields = parseProtoFields(f.bytes);
            if (!userFields) {
                continue;
            }
            const selectedSet = new Set<number>();
            for (const uf of userFields) {
                if (uf.field === 1 && uf.varint !== undefined) {
                    out.hasVoted = uf.varint !== 0n;
                }
                else if (uf.field === 2) {
                    if (uf.wire === 2 && uf.bytes) {
                        for (const id of readPackedVarints(uf.bytes)) {
                            if (id > 0) {
                                selectedSet.add(id);
                            }
                        }
                    }
                    else if (uf.wire === 0 && uf.varint !== undefined) {
                        const id = Number(uf.varint);
                        if (id > 0) {
                            selectedSet.add(id);
                        }
                    }
                }
                else if (uf.field === 3 && uf.varint !== undefined) {
                    out.votedAt = Number(uf.varint);
                }
                else if (uf.field === 4 && uf.varint !== undefined) {
                    out.voteUpdatedAt = Number(uf.varint);
                }
            }
            out.selectedOptionIds = [...selectedSet];
            if (out.selectedOptionIds.length > 0) {
                out.hasVoted = true;
            }
        }
        else if (f.field === 3 && f.bytes && f.bytes.length > 0) {
            const statFields = parseProtoFields(f.bytes);
            if (!statFields) {
                continue;
            }
            const statBytes: Uint8Array[] = [];
            for (const sf of statFields) {
                if (sf.field === 1 && sf.bytes && !out.pollId) {
                    out.pollId = bytesToUtf8(sf.bytes).trim();
                }
                else if (sf.field === 2 && sf.varint !== undefined) {
                    out.totalCount = Math.max(0, Number(sf.varint));
                }
                else if (sf.field === 3 && sf.bytes) {
                    statBytes.push(sf.bytes);
                }
            }
            out.optionStats = parseOptionStats(statBytes);
        }
    }

    if (!hasPollInfo) {
        return null;
    }
    return out;
}

/* ==================== 0x9f05_0: 提交投票 ==================== */

export function encodeSubmitGroupPollVoteReq(
    groupCode: bigint,
    pollId: string,
    optionIds: readonly number[],
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    writeStringField(body, 2, pollId);
    for (const id of optionIds) {
        const clean = Math.trunc(id);
        if (clean > 0) {
            writeVarintField(body, 3, clean);
        }
    }
    return encodeOidbPkg(
        GROUP_POLL_OIDB_CMD.CAST_VOTE,
        0,
        Uint8Array.from(body),
        { isUid: true },
    );
}

export function decodeSubmitGroupPollVoteRsp(body: Uint8Array): string {
    if (!body || body.length === 0) {
        return "";
    }
    const root = parseProtoFields(body);
    if (!root) {
        return "";
    }
    for (const f of root) {
        if (f.field === 2 && f.bytes) {
            return bytesToUtf8(f.bytes).trim();
        }
    }
    for (const f of root) {
        if (f.field === 1 && f.bytes) {
            return bytesToUtf8(f.bytes).trim();
        }
    }
    return "";
}

/* ==================== 0x9f11_0: 撤销投票 ==================== */

export function encodeRevokeGroupPollVoteReq(
    groupCode: bigint,
    pollId: string,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    writeStringField(body, 2, pollId);
    return encodeOidbPkg(
        GROUP_POLL_OIDB_CMD.REVOKE_VOTE,
        0,
        Uint8Array.from(body),
        { isUid: true },
    );
}

export function decodeSimplePollReqIdRsp(body: Uint8Array): string {
    if (!body || body.length === 0) {
        return "";
    }
    const root = parseProtoFields(body);
    if (!root) {
        return "";
    }
    for (const f of root) {
        if ((f.field === 1 || f.field === 2) && f.bytes) {
            const s = bytesToUtf8(f.bytes).trim();
            if (s) {
                return s;
            }
        }
    }
    return "";
}

/* ==================== 0x9f0a_0: 结束投票 ==================== */

export function encodeCloseGroupPollReq(
    groupCode: bigint,
    pollId: string,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    writeStringField(body, 2, pollId);
    return encodeOidbPkg(
        GROUP_POLL_OIDB_CMD.CLOSE_POLL,
        0,
        Uint8Array.from(body),
        { isUid: true },
    );
}

/* ==================== 0x9f25_0: 获取参与者与投票明细 ==================== */

export function encodeGetGroupPollVotersReq(
    groupCode: bigint,
    pollId: string,
    pageSize = 50,
    cookie?: Uint8Array,
): Uint8Array {
    const body: number[] = [];
    writeVarintField(body, 1, groupCode);
    writeStringField(body, 2, pollId);
    writeVarintField(body, 3, Math.max(1, Math.min(200, Math.trunc(pageSize))));
    writeBytesField(body, 4, cookie ?? new Uint8Array(0));
    return encodeOidbPkg(
        GROUP_POLL_OIDB_CMD.LIST_VOTERS,
        0,
        Uint8Array.from(body),
        { isUid: true },
    );
}

export function decodeGetGroupPollVotersRsp(
    body: Uint8Array,
): DecodedGroupPollVotersRsp | null {
    if (!body || body.length === 0) {
        return {
            voters: [],
            isEnd: true,
            cookie: new Uint8Array(0),
            totalCount: 0,
            optionStats: [],
        };
    }
    const root = parseProtoFields(body);
    if (!root) {
        return null;
    }

    const voters: DecodedGroupPollVoterRaw[] = [];
    let isEnd = false;
    let cookie: Uint8Array = new Uint8Array(0);
    let totalCount = 0;
    const statBytes: Uint8Array[] = [];

    for (const f of root) {
        if (f.field === 1 && f.bytes) {
            const vf = parseProtoFields(f.bytes);
            if (!vf) {
                continue;
            }
            let uin = "";
            let nick = "";
            let votedAt = 0;
            let optionId = 0;
            for (const item of vf) {
                if (item.field === 1 && item.varint !== undefined) {
                    uin = item.varint.toString();
                }
                else if (item.field === 2 && item.bytes) {
                    nick = bytesToUtf8(item.bytes).trim();
                }
                else if (item.field === 3 && item.varint !== undefined) {
                    votedAt = Number(item.varint);
                }
                else if (item.field === 4 && item.varint !== undefined) {
                    optionId = Number(item.varint);
                }
            }
            if (uin || nick) {
                voters.push({ uin, nick: nick || uin, votedAt, optionId });
            }
        }
        else if (f.field === 2 && f.varint !== undefined) {
            isEnd = f.varint !== 0n;
        }
        else if (f.field === 3 && f.bytes) {
            cookie = f.bytes;
        }
        else if (f.field === 4 && f.varint !== undefined) {
            totalCount = Math.max(0, Number(f.varint));
        }
        else if (f.field === 5 && f.bytes) {
            statBytes.push(f.bytes);
        }
    }

    return {
        voters,
        isEnd: isEnd || cookie.length === 0,
        cookie,
        totalCount,
        optionStats: parseOptionStats(statBytes),
    };
}

/* ==================== ArkCallbackProxySSO.SsoCallback (JSON) ==================== */

export interface DecodedGroupPollArkVote {
    reqId: string;
    pollId: string;
    poll: boolean;
    status: GroupPollStatus;
    kind: string;
    showResult: boolean;
    isVoted: boolean;
    sponsorUin: string;
    sponsorText: string;
    title: string;
    labels: string[];
    tag: string;
    seqNum: number;
    updateInterval: number;
    options: {
        id: number;
        text: string;
        isChecked: boolean;
        isPositive: boolean;
        count: number;
        percent: number;
        resultText: string;
    }[];
}

export function encodeGroupPollArkCallbackReq(
    groupId: string,
    pollId: string,
): Uint8Array {
    return Buffer.from(
        JSON.stringify({
            ark_info: {
                app_id: "com.tencent.votepk.md",
                biz_src: "group.group_poll",
            },
            biz_data: `${groupId}_${pollId}`,
        }),
        "utf8",
    );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function decodeGroupPollArkCallbackRsp(
    data: Uint8Array,
): DecodedGroupPollArkVote | null {
    if (!data || data.length === 0) {
        return null;
    }
    let outer: unknown;
    try {
        outer = JSON.parse(Buffer.from(data).toString("utf8"));
    }
    catch {
        return null;
    }
    if (!isPlainRecord(outer)) {
        return null;
    }
    const rawBiz = outer.rsp_biz_data;
    if (typeof rawBiz !== "string" || !rawBiz.trim()) {
        return null;
    }
    let inner: unknown;
    try {
        inner = JSON.parse(rawBiz);
    }
    catch {
        return null;
    }
    if (!isPlainRecord(inner)) {
        return null;
    }

    const rawOptions = Array.isArray(inner.options) ? inner.options : [];
    const options: DecodedGroupPollArkVote["options"] = [];
    for (let i = 0; i < rawOptions.length; i += 1) {
        const item = rawOptions[i];
        if (!isPlainRecord(item)) {
            continue;
        }
        const id = Math.trunc(Number(item.id)) || (i + 1);
        const text = typeof item.text === "string" ? item.text : "";
        const count = Math.max(0, Math.trunc(Number(item.count) || 0));
        const rawPct = Number(item.percent) || 0;
        // ArkCallback 返回万分比（如 10000 = 100%），兼容 0..100 百分数
        const percent = rawPct > 100
            ? Math.max(0, Math.min(100, Math.round(rawPct / 100)))
            : Math.max(0, Math.min(100, Math.round(rawPct)));
        const resultText = typeof item.resultText === "string" ? item.resultText.trim() : "";
        options.push({
            id,
            text,
            isChecked: Boolean(item.isChecked),
            isPositive: Boolean(item.isPositive),
            count,
            percent,
            resultText,
        });
    }

    const labels = Array.isArray(inner.labels)
        ? inner.labels
            .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
            .map(x => x.trim())
        : [];

    const rawStatus = Math.trunc(Number(inner.status) || 1);
    return {
        reqId: typeof inner.req_id === "string" ? inner.req_id.trim() : "",
        pollId: typeof inner.ark_reserved1 === "string" ? inner.ark_reserved1.trim() : "",
        poll: Boolean(inner.poll),
        status: asPollStatus(rawStatus),
        kind: typeof inner.kind === "string" ? inner.kind.trim() : "vote",
        showResult: Boolean(inner.showResult),
        isVoted: Boolean(inner.isVoted),
        sponsorUin: typeof inner.sponsorUin === "string"
            ? inner.sponsorUin.trim()
            : typeof inner.sponsorUin === "number"
                ? String(inner.sponsorUin)
                : "",
        sponsorText: typeof inner.sponsorText === "string" ? inner.sponsorText.trim() : "",
        title: typeof inner.title === "string" ? inner.title.trim() : "",
        labels,
        tag: typeof inner.tag === "string" ? inner.tag.trim() : "投票",
        seqNum: Math.trunc(Number(inner.seqNum) || 0),
        updateInterval: Math.trunc(Number(outer.update_interval) || 0),
        options,
    };
}
