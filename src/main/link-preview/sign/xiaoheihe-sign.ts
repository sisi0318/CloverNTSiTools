import { Buffer } from "node:buffer";
import {
    constants as cryptoConstants,
    createCipheriv,
    createHash,
    createPublicKey,
    publicEncrypt,
    randomBytes,
} from "node:crypto";
import { gzipSync } from "node:zlib";

export const XHH_ORGANIZATION = "0yD85BjYvGFAvHaSQ1mc";
export const XHH_APP_ID = "heybox_website";
const XHH_CHAR_TABLE = "AB45STUVWZEFGJ6CH01D237IXYPQRKLMN89";
const XHH_PUBLIC_KEY_B64
    = "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCXj9exmI4nQjmT52iwr+yf7hAQ06bfSZHTAHUfRBYiagCf/whhd8es0R79wBigpiHLd28TKA8b8mGR8OiiI1hV+qfynCWihvp3mdj8MiiH6SU3lhro2hkfYzImZB0RmWr2zE4Xt1+A6Oyp6bf+W7JSxYUXHw3nNv7Td4jw4jEFKQIDAQAB";

interface XhhDeviceRule {
    encrypted?: boolean;
    key?: string;
    output: string;
}

const XHH_DEVICE_RULES: Record<string, XhhDeviceRule> = {
    appId: { encrypted: true, key: "uy7mzc4h", output: "xx" },
    box: { output: "jf" },
    canvas: { encrypted: true, key: "snrn887t", output: "yk" },
    clientSize: { encrypted: true, key: "cpmjjgsu", output: "zx" },
    organization: { encrypted: true, key: "78moqjfc", output: "dp" },
    os: { encrypted: true, key: "je6vk6t4", output: "pj" },
    platform: { encrypted: true, key: "pakxhcd2", output: "gm" },
    plugins: { encrypted: true, key: "v51m3pzl", output: "kq" },
    pmf: { encrypted: true, key: "2mdeslu3", output: "vw" },
    protocol: { output: "protocol" },
    referer: { encrypted: true, key: "y7bmrjlc", output: "ab" },
    res: { encrypted: true, key: "whxqm2a7", output: "hf" },
    rtype: { encrypted: true, key: "x8o2h2bl", output: "lo" },
    sdkver: { encrypted: true, key: "9q3dcxp2", output: "sc" },
    status: { encrypted: true, key: "2jbrxxw4", output: "an" },
    subVersion: { encrypted: true, key: "eo3i2puh", output: "ns" },
    svm: { encrypted: true, key: "fzj3kaeh", output: "qr" },
    time: { encrypted: true, key: "q2t3odsk", output: "nb" },
    timezone: { encrypted: true, key: "1uv05lj5", output: "as" },
    tn: { encrypted: true, key: "x9nzj1bp", output: "py" },
    trees: { encrypted: true, key: "acfs0xo4", output: "pi" },
    ua: { encrypted: true, key: "k92crp1t", output: "bj" },
    url: { encrypted: true, key: "y95hjkoo", output: "cf" },
    version: { output: "version" },
    vpw: { encrypted: true, key: "r9924ab5", output: "ca" },
};

/* ==================== 纯 TS 标准 DES-ECB（3DES-EDE(K,K,K) ≡ DES(K)，无 OpenSSL 3 遗留算法依赖） ==================== */

const DES_IP = [
    58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
    62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
    57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
    61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];

const DES_FP = [
    40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
    38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
    36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
    34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];

const DES_PC1 = [
    57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
    10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
    63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
    14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];

const DES_PC2 = [
    14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
    23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
    41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
    44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];

const DES_SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const DES_E = [
    32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9,
    8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
    16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25,
    24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];

const DES_P = [
    16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
    2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25,
];

const DES_S = [
    [
        14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
        0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
        4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
        15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
    ],
    [
        15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
        3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
        0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
        13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
    ],
    [
        10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
        13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
        13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
        1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
    ],
    [
        7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
        13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
        10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
        3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
    ],
    [
        2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
        14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
        4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
        11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
    ],
    [
        12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
        10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
        9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
        4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
    ],
    [
        4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
        13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
        1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
        6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
    ],
    [
        13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
        1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
        7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
        2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
    ],
];

function permuteBig(input: bigint, inputWidth: number, table: readonly number[]): bigint {
    let out = 0n;
    for (let i = 0; i < table.length; i += 1) {
        const bit = (input >> BigInt(inputWidth - table[i]!)) & 1n;
        out = (out << 1n) | bit;
    }
    return out;
}

function generateDesSubkeys(key64: bigint): bigint[] {
    const key56 = permuteBig(key64, 64, DES_PC1);
    let c = (key56 >> 28n) & 0x0fffffffn;
    let d = key56 & 0x0fffffffn;
    const subkeys: bigint[] = [];
    for (let round = 0; round < 16; round += 1) {
        const shift = BigInt(DES_SHIFTS[round]!);
        c = ((c << shift) | (c >> (28n - shift))) & 0x0fffffffn;
        d = ((d << shift) | (d >> (28n - shift))) & 0x0fffffffn;
        subkeys.push(permuteBig((c << 28n) | d, 56, DES_PC2));
    }
    return subkeys;
}

function desFeistel(r: bigint, subkey: bigint): bigint {
    const expanded = permuteBig(r, 32, DES_E) ^ subkey;
    let sOut = 0n;
    for (let i = 0; i < 8; i += 1) {
        const chunk = Number((expanded >> BigInt((7 - i) * 6)) & 0x3fn);
        const row = ((chunk & 0x20) >>> 4) | (chunk & 0x01);
        const col = (chunk >>> 1) & 0x0f;
        sOut = (sOut << 4n) | BigInt(DES_S[i]![row * 16 + col]!);
    }
    return permuteBig(sOut, 32, DES_P);
}

function desEncryptBlock(block64: bigint, subkeys: readonly bigint[]): bigint {
    const ip = permuteBig(block64, 64, DES_IP);
    let l = (ip >> 32n) & 0xffffffffn;
    let r = ip & 0xffffffffn;
    for (let round = 0; round < 16; round += 1) {
        const nextR = l ^ desFeistel(r, subkeys[round]!);
        l = r;
        r = nextR;
    }
    return permuteBig((r << 32n) | l, 64, DES_FP);
}

export function xhhTripleDesEcbEncrypt(value: Buffer, key8: Buffer): Buffer {
    const subkeys = generateDesSubkeys(key8.readBigUInt64BE(0));
    const fullLen = Math.floor((value.length + 8) / 8) * 8;
    const padded = Buffer.alloc(fullLen);
    value.copy(padded, 0);
    const out = Buffer.alloc(fullLen);
    for (let offset = 0; offset < fullLen; offset += 8) {
        const enc = desEncryptBlock(padded.readBigUInt64BE(offset), subkeys);
        out.writeBigUInt64BE(enc, offset);
    }
    return out;
}

/* ==================== 小黑盒 hkey & 设备指纹负载 ==================== */

function md5Hex(data: Buffer | string): string {
    return createHash("md5").update(data).digest("hex");
}

function xhhAV(value: string, table: string): string {
    let out = "";
    const bytes = Buffer.from(value, "utf8");
    for (let i = 0; i < bytes.length; i += 1) {
        out += table[bytes[i]! % table.length]!;
    }
    return out;
}

function xhhXTime(value: number): number {
    const b = value & 0xff;
    return ((b & 0x80) !== 0 ? ((b << 1) ^ 27) : (b << 1)) & 0xff;
}

function xhhMul3(v: number): number { return (xhhXTime(v) ^ v) & 0xff; }
function xhhMul6(v: number): number { return xhhMul3(xhhXTime(v)); }
function xhhMul12(v: number): number { return xhhMul6(xhhMul3(xhhXTime(v))); }
function xhhMul14(v: number): number { return (xhhMul12(v) ^ xhhMul6(v) ^ xhhMul3(v)) & 0xff; }

function xhhMixColumns(input: Buffer): number[] {
    const v = [input[0] ?? 0, input[1] ?? 0, input[2] ?? 0, input[3] ?? 0];
    const out = [
        (xhhMul14(v[0]!) ^ xhhMul12(v[1]!) ^ xhhMul6(v[2]!) ^ xhhMul3(v[3]!)) & 0xff,
        (xhhMul3(v[0]!) ^ xhhMul14(v[1]!) ^ xhhMul12(v[2]!) ^ xhhMul6(v[3]!)) & 0xff,
        (xhhMul6(v[0]!) ^ xhhMul3(v[1]!) ^ xhhMul14(v[2]!) ^ xhhMul12(v[3]!)) & 0xff,
        (xhhMul12(v[0]!) ^ xhhMul6(v[1]!) ^ xhhMul3(v[2]!) ^ xhhMul14(v[3]!)) & 0xff,
    ];
    for (let i = 4; i < input.length; i += 1) {
        out.push(input[i]!);
    }
    return out;
}

export function xhhHKey(requestPath: string, nowMs = Date.now()): { hkey: string; nonce: string; unixSec: number } {
    const unixSec = Math.floor(nowMs / 1000);
    const nonce = md5Hex(`${unixSec}${randomBytes(16).toString("hex")}`).toUpperCase();
    const cleanPath = `/${requestPath.split("/").filter(Boolean).join("/")}/`;

    const mapped = [
        xhhAV(String(unixSec + 1), XHH_CHAR_TABLE.slice(0, -2)),
        xhhAV(cleanPath, XHH_CHAR_TABLE),
        xhhAV(nonce, XHH_CHAR_TABLE),
    ];
    const maxLen = Math.max(...mapped.map(s => s.length));
    let interleaved = "";
    for (let idx = 0; idx < maxLen; idx += 1) {
        for (const item of mapped) {
            if (idx < item.length) {
                interleaved += item[idx]!;
            }
        }
    }
    const digestHex = md5Hex(interleaved.slice(0, 20));
    const tail = Buffer.from(digestHex.slice(-6), "utf8");
    const total = xhhMixColumns(tail).reduce((acc, cur) => acc + cur, 0);
    const prefix = xhhAV(digestHex.slice(0, 5), XHH_CHAR_TABLE.slice(0, -4));
    const hkey = `${prefix}${String(total % 100).padStart(2, "0")}`;
    return { hkey, nonce, unixSec };
}

function generateUuidV4(): string {
    const b = randomBytes(16);
    b[6] = (b[6]! & 0x0f) | 0x40;
    b[8] = (b[8]! & 0x3f) | 0x80;
    const h = b.toString("hex");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function xhhSMID(now: Date, uuid: string): string {
    const pad = (n: number): string => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const value = `${stamp}${md5Hex(uuid)}00`;
    const smsk = md5Hex(`smsk_web_${value}`);
    return `${value}${smsk.slice(0, 14)}0`;
}

function xhhTN(obj: Record<string, unknown>): string {
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    let out = "";
    for (const key of keys) {
        const cur = obj[key];
        if (cur !== null && typeof cur === "object" && !Array.isArray(cur)) {
            out += xhhTN(cur as Record<string, unknown>);
        }
        else if (typeof cur === "number" && Number.isInteger(cur)) {
            // 使用 BigInt 精确对齐 Go int64 * 10000（避免毫秒时间戳 * 10000 超出 MAX_SAFE_INTEGER 丢精度）
            out += String(BigInt(cur) * 10000n);
        }
        else {
            out += String(cur ?? "");
        }
    }
    return out;
}

function xhhAesZeroPadHex(value: Buffer, key16: Buffer): string {
    const padLen = 16 - (value.length % 16);
    const padded = Buffer.concat([value, Buffer.alloc(padLen)]);
    const cipher = createCipheriv("aes-128-cbc", key16, Buffer.from("0102030405060708", "utf8"));
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(padded), cipher.final()]).toString("hex");
}

export function xhhBuildDeviceRequestPayload(): Record<string, unknown> {
    const uuid = generateUuidV4();
    const priId = md5Hex(uuid).slice(0, 16);
    const pubKey = createPublicKey({
        key: Buffer.from(XHH_PUBLIC_KEY_B64, "base64"),
        format: "der",
        type: "spki",
    });
    const encryptedUuid = publicEncrypt(
        { key: pubKey, padding: cryptoConstants.RSA_PKCS1_PADDING },
        Buffer.from(uuid, "utf8"),
    );

    const now = new Date();
    const millis = now.getTime();
    const target: Record<string, unknown> = {
        plugins: "MicrosoftEdgePDFPluginPortableDocumentFormatinternal-pdf-viewer1,MicrosoftEdgePDFViewermhjfbmdgcfjbbpaeojofohoefgiehjai1",
        ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0",
        canvas: "259ffe69",
        timezone: -480,
        platform: "Win32",
        url: "https://www.skland.com/",
        referer: "",
        res: "1920_1080_24_1.25",
        clientSize: "0_0_1080_1920_1920_1080_1920_1080",
        status: "0011",
        vpw: generateUuidV4(),
        svm: millis,
        trees: generateUuidV4(),
        pmf: millis,
        protocol: 102,
        organization: XHH_ORGANIZATION,
        appId: XHH_APP_ID,
        os: "web",
        version: "3.0.0",
        sdkver: "3.0.0",
        box: "",
        rtype: "all",
        smid: xhhSMID(now, uuid),
        subVersion: "1.0.0",
        time: 0,
    };
    target.tn = md5Hex(xhhTN(target));

    const obfuscated: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(target)) {
        const rule = XHH_DEVICE_RULES[key];
        if (!rule) {
            obfuscated[key] = value;
            continue;
        }
        if (!rule.encrypted || !rule.key) {
            obfuscated[rule.output] = value;
            continue;
        }
        const encrypted = xhhTripleDesEcbEncrypt(
            Buffer.from(String(value), "utf8"),
            Buffer.from(rule.key, "utf8"),
        );
        obfuscated[rule.output] = encrypted.toString("base64");
    }

    const compressed = gzipSync(Buffer.from(JSON.stringify(obfuscated), "utf8"), { level: 2 });
    if (compressed.length >= 8) {
        compressed.writeUInt32LE(0, 4);
    }
    const compressedBase64 = Buffer.from(compressed.toString("base64"), "utf8");
    const encryptedData = xhhAesZeroPadHex(compressedBase64, Buffer.from(priId, "utf8"));

    return {
        appId: XHH_APP_ID,
        compress: 2,
        data: encryptedData,
        encode: 5,
        ep: encryptedUuid.toString("base64"),
        organization: XHH_ORGANIZATION,
        os: "web",
    };
}
