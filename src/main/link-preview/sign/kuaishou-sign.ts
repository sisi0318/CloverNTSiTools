import { Buffer } from "node:buffer";
import { createCipheriv, createHash, createHmac, randomBytes } from "node:crypto";

const KUAISHOU_SIG_SALT = "382700b563f4";
const KUAISHOU_HMAC_KEY = "hnna6SanFd1n43zLjCRrdyvLqhyJBw4Ao8NpRcEfixVHSueTmOJDao4KsUDS2nkP";
const KUAISHOU_AES_KEY = "Rk2q0pvbUzZdCusk";

const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
        let c = i;
        for (let k = 0; k < 8; k += 1) {
            c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : (c >>> 1);
        }
        table[i] = c >>> 0;
    }
    return table;
})();

function crc32IEEE(data: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i += 1) {
        crc = (CRC32_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)) >>> 0;
    }
    return (crc ^ 0xffffffff) >>> 0;
}

export interface KuaishouParam {
    key: string;
    value: string;
}

function makeKuaishouSig3(path: string, sig: string, nonce: Buffer, nowMs: number): string {
    const plain = createHmac("sha256", KUAISHOU_HMAC_KEY)
        .update(`${path}${sig}`, "utf8")
        .digest();
    const padLen = 16 - (plain.length % 16);
    const padded = Buffer.concat([plain, Buffer.alloc(padLen, padLen)]);

    const cipher = createCipheriv("aes-128-ecb", Buffer.from(KUAISHOU_AES_KEY, "utf8"), null);
    cipher.setAutoPadding(false);
    const ciphertext = Buffer.concat([cipher.update(padded), cipher.final()]);

    const base = Buffer.alloc(24);
    base[0] = 0x41;
    base[1] = 0x51;
    base[2] = 0x27;
    base[3] = 0x00;
    nonce.copy(base, 4, 0, 4);
    base[8] = 0x01;
    base[9] = 0x00;
    base[10] = 0x00;
    base[11] = 0x00;
    base.writeUInt32LE(crc32IEEE(ciphertext), 12);
    base.writeUInt32LE(Math.floor(nowMs / 1000) >>> 0, 16);
    base[20] = 0x00;
    base[21] = 0x0d;
    base[22] = 0x00;

    let sum = 0;
    for (let i = 0; i < 23; i += 1) {
        sum += base[i]!;
    }
    const counter = sum > 0xff ? ((-sum) & 0xff) : (sum & 0xff);
    base[23] = counter;

    const raw = Buffer.alloc(24);
    for (let i = 0; i < 23; i += 1) {
        raw[i] = (base[i]! ^ counter ^ i) & 0xff;
    }
    raw[23] = counter;
    return raw.toString("hex");
}

/**
 * 为快手 `openShare` 接口生成离线 `sig` 与 `__NS_sig3` 签名参数
 */
export function signKuaishouRequest(
    apiPath: string,
    query: readonly KuaishouParam[],
    body: readonly KuaishouParam[],
    nowMs = Date.now(),
): { sig: string; sig3: string } {
    const items = [...query, ...body]
        .map(p => `${p.key}=${p.value}`)
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const sig = createHash("md5")
        .update(`${items.join("")}${KUAISHOU_SIG_SALT}`, "utf8")
        .digest("hex");
    const sig3 = makeKuaishouSig3(apiPath, sig, randomBytes(4), nowMs);
    return { sig, sig3 };
}
