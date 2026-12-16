import { Buffer } from "node:buffer";
import { createCipheriv, createHash, randomBytes } from "node:crypto";

const MASK64 = 0xffffffffffffffffn;

function md5Hex(data: Buffer | string): string {
    return createHash("md5").update(data).digest("hex");
}

function md5Bytes(data: Buffer | string): Buffer {
    return createHash("md5").update(data).digest();
}

function reverse8(value: number): number {
    let x = value & 0xff;
    x = ((x & 0xf0) >>> 4) | ((x & 0x0f) << 4);
    x = ((x & 0xcc) >>> 2) | ((x & 0x33) << 2);
    x = ((x & 0xaa) >>> 1) | ((x & 0x55) << 1);
    return x & 0xff;
}

function rol32(x: number, n: number): number {
    const s = n & 31;
    return s === 0 ? x >>> 0 : (((x << s) | (x >>> (32 - s))) >>> 0);
}

function rol64(x: bigint, n: bigint): bigint {
    const s = ((n % 64n) + 64n) % 64n;
    if (s === 0n) {
        return x & MASK64;
    }
    return (((x << s) | (x >> (64n - s))) & MASK64);
}

function ror64(x: bigint, n: bigint): bigint {
    return rol64(x, 64n - (n % 64n));
}

function pkcs7Pad(data: Buffer, blockSize: number): Buffer {
    const rem = data.length % blockSize;
    const count = rem === 0 ? blockSize : blockSize - rem;
    const pad = Buffer.alloc(count, count);
    return Buffer.concat([data, pad]);
}

function fourGorgon(query: string, unix: number): Record<string, string> {
    const base = md5Hex(query) + "0".repeat(64);
    const key = [
        0xdf, 0x77, 0xb9, 0x40, 0xb9, 0x9b, 0x84, 0x83, 0xd1, 0xb9,
        0xcb, 0xd1, 0xf7, 0xc2, 0xb9, 0x85, 0xc3, 0xd0, 0xfb, 0xc3,
    ];
    const params: number[] = [];
    for (const offset of [0, 4, 8]) {
        const part = base.slice(offset * 8, (offset + 1) * 8);
        for (let i = 0; i < 4; i += 1) {
            params.push(Number.parseInt(part.slice(i * 2, i * 2 + 2), 16) & 0xff);
        }
    }
    params.push(0, 6, 11, 28);
    const stamp = Buffer.alloc(4);
    stamp.writeUInt32BE(unix >>> 0, 0);
    params.push(stamp[0]!, stamp[1]!, stamp[2]!, stamp[3]!);

    const out = Buffer.alloc(20);
    for (let i = 0; i < 20; i += 1) {
        out[i] = (params[i]! ^ key[i]!) & 0xff;
    }
    for (let i = 0; i < 20; i += 1) {
        const cur = out[i]!;
        const reversedNibble = ((cur << 4) | (cur >>> 4)) & 0xff;
        const mixed = reversedNibble ^ out[(i + 1) % 20]!;
        out[i] = ((reverse8(mixed) ^ 0xff) ^ 20) & 0xff;
    }

    return {
        "x-ss-req-ticket": String(unix * 1000),
        "x-khronos": String(unix),
        "x-gorgon": `0404b0d30000${out.toString("hex")}`,
    };
}

function fourLadon(khronos: bigint, licenseId: bigint, aid: bigint): string {
    const random = randomBytes(4);
    const data = Buffer.from(`${khronos}-${licenseId}-${aid}`, "utf8");
    const seed = Buffer.concat([random, Buffer.from(String(aid), "utf8")]);
    const table = Buffer.alloc(288);
    Buffer.from(md5Hex(seed), "utf8").copy(table, 0);

    const words: bigint[] = [];
    for (let i = 0; i < 4; i += 1) {
        words.push(table.readBigUInt64LE(i * 8));
    }
    let b0 = words[0]!;
    let b8 = words[1]!;
    const queue: bigint[] = [words[2]!, words[3]!];

    for (let round = 0n; round < 0x22n; round += 1n) {
        const x9 = b0;
        let x8 = (ror64(b8, 8n) + x9) & MASK64;
        x8 ^= round;
        queue.push(x8);
        x8 ^= ror64(x9, 61n);
        table.writeBigUInt64LE(x8, Number(round + 1n) * 8);
        b0 = x8;
        b8 = queue.shift()!;
    }

    const padded = pkcs7Pad(data, 16);
    const encrypted = Buffer.alloc(padded.length);
    for (let offset = 0; offset < padded.length; offset += 16) {
        let d0 = padded.readBigUInt64LE(offset);
        let d1 = padded.readBigUInt64LE(offset + 8);
        for (let round = 0; round < 0x22; round += 1) {
            const hash = table.readBigUInt64LE(round * 8);
            d1 = hash ^ ((d0 + ror64(d1, 8n)) & MASK64);
            d0 = d1 ^ ror64(d0, 61n);
        }
        encrypted.writeBigUInt64LE(d0, offset);
        encrypted.writeBigUInt64LE(d1, offset + 8);
    }

    return Buffer.concat([random, encrypted]).toString("base64");
}

type FourProtoField =
    | { key: number; kind: "int"; value: bigint }
    | { key: number; kind: "bytes"; value: Buffer }
    | { key: number; kind: "map"; value: FourProto };

class FourProto {
    private readonly fields: FourProtoField[] = [];

    addInt(key: number, value: number | bigint): void {
        this.fields.push({ key, kind: "int", value: BigInt(value) });
    }

    addString(key: number, value: string): void {
        this.addBytes(key, Buffer.from(value, "utf8"));
    }

    addBytes(key: number, value: Buffer): void {
        this.fields.push({ key, kind: "bytes", value: Buffer.from(value) });
    }

    addMap(key: number, value: FourProto): void {
        this.fields.push({ key, kind: "map", value });
    }

    toBytes(): Buffer {
        const out: number[] = [];
        for (const field of this.fields) {
            if (field.kind === "int") {
                pushVarint32(BigInt(field.key << 3), out);
                pushVarint32(field.value, out);
                continue;
            }
            pushVarint32(BigInt((field.key << 3) | 2), out);
            const data = field.kind === "map" ? field.value.toBytes() : field.value;
            pushVarint32(BigInt(data.length), out);
            for (let i = 0; i < data.length; i += 1) {
                out.push(data[i]!);
            }
        }
        return Buffer.from(out);
    }
}

function pushVarint32(rawValue: bigint, out: number[]): void {
    let value = Number(rawValue & 0xffffffffn) >>> 0;
    while (value >= 0x80) {
        out.push((value & 0x7f) | 0x80);
        value >>>= 7;
    }
    out.push(value & 0x7f);
}

function fourSM3(message: Buffer): Buffer {
    const state = new Uint32Array([
        1937774191,
        1226093241,
        388252375,
        3666478592,
        2842636476,
        372324522,
        3817729613,
        2969243214,
    ]);
    const bitLen = BigInt(message.length) * 8n;
    const rem = (message.length + 1) % 64;
    const zeroPadLen = rem <= 56 ? 56 - rem : 64 + 56 - rem;
    const padded = Buffer.alloc(message.length + 1 + zeroPadLen + 8);
    message.copy(padded, 0);
    padded[message.length] = 0x80;
    padded.writeBigUInt64BE(bitLen, padded.length - 8);

    const words = new Uint32Array(68);
    const derived = new Uint32Array(64);
    const p0 = (x: number): number => (x ^ rol32(x, 9) ^ rol32(x, 17)) >>> 0;
    const p1 = (x: number): number => (x ^ rol32(x, 15) ^ rol32(x, 23)) >>> 0;

    for (let offset = 0; offset < padded.length; offset += 64) {
        for (let i = 0; i < 16; i += 1) {
            words[i] = padded.readUInt32BE(offset + i * 4);
        }
        for (let i = 16; i < 68; i += 1) {
            words[i] = (
                p1((words[i - 16]! ^ words[i - 9]! ^ rol32(words[i - 3]!, 15)) >>> 0)
                ^ rol32(words[i - 13]!, 7)
                ^ words[i - 6]!
            ) >>> 0;
        }
        for (let i = 0; i < 64; i += 1) {
            derived[i] = (words[i]! ^ words[i + 4]!) >>> 0;
        }

        let a = state[0]!;
        let b = state[1]!;
        let c = state[2]!;
        let d = state[3]!;
        let e = state[4]!;
        let f = state[5]!;
        let g = state[6]!;
        let h = state[7]!;

        for (let i = 0; i < 64; i += 1) {
            const constant = i < 16 ? 2043430169 : 2055708042;
            const ss1 = rol32((rol32(a, 12) + e + rol32(constant, i % 32)) >>> 0, 7);
            const ss2 = (ss1 ^ rol32(a, 12)) >>> 0;
            const ff = i < 16
                ? (a ^ b ^ c) >>> 0
                : ((a & b) | (a & c) | (b & c)) >>> 0;
            const gg = i < 16
                ? (e ^ f ^ g) >>> 0
                : ((e & f) | ((~e >>> 0) & g)) >>> 0;
            const tt1 = (ff + d + ss2 + derived[i]!) >>> 0;
            const tt2 = (gg + h + ss1 + words[i]!) >>> 0;
            d = c;
            c = rol32(b, 9);
            b = a;
            a = tt1;
            h = g;
            g = rol32(f, 19);
            f = e;
            e = p0(tt2);
        }

        state[0] = (a ^ state[0]!) >>> 0;
        state[1] = (b ^ state[1]!) >>> 0;
        state[2] = (c ^ state[2]!) >>> 0;
        state[3] = (d ^ state[3]!) >>> 0;
        state[4] = (e ^ state[4]!) >>> 0;
        state[5] = (f ^ state[5]!) >>> 0;
        state[6] = (g ^ state[6]!) >>> 0;
        state[7] = (h ^ state[7]!) >>> 0;
    }

    const out = Buffer.alloc(32);
    for (let i = 0; i < 8; i += 1) {
        out.writeUInt32BE(state[i]!, i * 4);
    }
    return out;
}

function fourSimon(xInit: bigint, yInit: bigint, inputKeys: bigint[]): [bigint, bigint] {
    const keys: bigint[] = new Array(72).fill(0n);
    for (let i = 0; i < 4; i += 1) {
        keys[i] = inputKeys[i]!;
    }
    for (let i = 4; i < 72; i += 1) {
        let temp = ror64(keys[i - 1]!, 3n) ^ keys[i - 3]!;
        temp ^= ror64(temp, 1n);
        const bit = (0x3dc94c3a046d678bn >> BigInt((i - 4) % 62)) & 1n;
        keys[i] = (((~keys[i - 4]!) & MASK64) ^ temp ^ bit ^ 3n) & MASK64;
    }

    let x = xInit & MASK64;
    let y = yInit & MASK64;
    for (let i = 0; i < 72; i += 1) {
        const temp = y;
        y = (x ^ (rol64(y, 1n) & rol64(y, 8n)) ^ rol64(y, 2n) ^ keys[i]!) & MASK64;
        x = temp;
    }
    return [x, y];
}

function fourArgus(query: string, stub: string, timestamp: number, aid: number, license: number): string {
    const params = new URLSearchParams(query);
    const root = new FourProto();
    root.addInt(1, BigInt(0x20200929) << 1n);
    root.addInt(2, 2);
    const rnd = randomBytes(4);
    root.addInt(3, rnd.readUInt32LE(0) & 0x7fffffff);
    root.addString(4, String(aid));
    root.addString(5, params.get("device_id") ?? "");
    root.addString(6, String(license));
    root.addString(8, "v04.04.05-ov-android");
    root.addInt(9, 134744640);
    root.addBytes(10, Buffer.alloc(8));
    root.addInt(11, 0);
    root.addInt(12, BigInt(timestamp) << 1n);

    const stubBuf = stub && /^[0-9a-f]+$/i.test(stub) && stub.length % 2 === 0
        ? Buffer.from(stub, "hex")
        : Buffer.alloc(16);
    root.addBytes(13, fourSM3(stubBuf).subarray(0, 6));
    root.addBytes(14, fourSM3(query ? Buffer.from(query, "utf8") : Buffer.alloc(16)).subarray(0, 6));

    const flags = new FourProto();
    flags.addInt(1, 1);
    flags.addInt(2, 1);
    flags.addInt(3, 1);
    flags.addInt(7, 3348294860);
    root.addMap(15, flags);
    root.addString(16, "");
    root.addString(20, "none");
    root.addInt(21, 738);

    const device = new FourProto();
    device.addString(1, "NX551J");
    device.addInt(2, 8196);
    device.addInt(4, 2162219008);
    root.addMap(23, device);
    root.addInt(25, 2);

    const payload = pkcs7Pad(root.toBytes(), 16);
    const signKey = Buffer.from([
        0xac, 0x1a, 0xda, 0xae, 0x95, 0xa7, 0xaf, 0x94,
        0xa5, 0x11, 0x4a, 0xb3, 0xb3, 0xa9, 0x7d, 0xd8,
        0x00, 0x50, 0xaa, 0x0a, 0x39, 0x31, 0x4c, 0x40,
        0x52, 0x8c, 0xae, 0xc9, 0x52, 0x56, 0xc2, 0x8c,
    ]);
    const sm3Out = Buffer.from([
        0xfc, 0x78, 0xe0, 0xa9, 0x65, 0x7a, 0x0c, 0x74,
        0x8c, 0xe5, 0x15, 0x59, 0x90, 0x3c, 0xcf, 0x03,
        0x51, 0x0e, 0x51, 0xd3, 0xcf, 0xf2, 0x32, 0xd7,
        0x13, 0x43, 0xe8, 0x8a, 0x32, 0x1c, 0x53, 0x04,
    ]);
    const simonKeys: bigint[] = [];
    for (let i = 0; i < 4; i += 1) {
        simonKeys.push(sm3Out.readBigUInt64LE(i * 8));
    }

    const encrypted = Buffer.alloc(payload.length);
    for (let offset = 0; offset < payload.length; offset += 16) {
        const [x, y] = fourSimon(
            payload.readBigUInt64LE(offset),
            payload.readBigUInt64LE(offset + 8),
            simonKeys,
        );
        encrypted.writeBigUInt64LE(x, offset);
        encrypted.writeBigUInt64LE(y, offset + 8);
    }

    const prefixed = Buffer.concat([
        Buffer.from([0xf2, 0xf7, 0xfc, 0xff, 0xf2, 0xf7, 0xfc, 0xff]),
        encrypted,
    ]);
    const xorKey = Buffer.from(prefixed.subarray(0, 8));
    for (let i = 8; i < prefixed.length; i += 1) {
        prefixed[i] = (prefixed[i]! ^ xorKey[i % 8]!) & 0xff;
    }
    prefixed.reverse();

    const data = Buffer.concat([
        Buffer.from([0xa6, 0x6e, 0xad, 0x9f, 0x77, 0x01, 0xd0, 0x0c, 0x18]),
        prefixed,
        Buffer.from("ao", "ascii"),
    ]);

    const aesKey = md5Bytes(signKey.subarray(0, 16));
    const aesIv = md5Bytes(signKey.subarray(16));
    const cipher = createCipheriv("aes-128-cbc", aesKey, aesIv);
    const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);

    return Buffer.concat([Buffer.from([0xf2, 0x81]), ciphertext]).toString("base64");
}

/**
 * 为抖音 Android Detail API 生成 `x-gorgon` / `x-khronos` / `x-ss-req-ticket` / `x-ladon` / `x-argus` 签名头
 */
export function fourSign(rawUrl: string, aid: number): Record<string, string> {
    const parsed = new URL(rawUrl);
    const query = parsed.search.startsWith("?") ? parsed.search.slice(1) : "";
    const now = Math.floor(Date.now() / 1000);
    const headers = fourGorgon(query, now);
    headers["x-ladon"] = fourLadon(BigInt(now), 1611921764n, BigInt(aid));
    headers["x-argus"] = fourArgus(query, "", now, aid, 1611921764);
    return headers;
}
