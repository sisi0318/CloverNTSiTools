import * as dns from "node:dns";
import * as net from "node:net";

const WINDOWS_RESERVED_BASENAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function parseIpv4Quad(ip: string): [number, number, number, number] | null {
    const parts = ip.split(".");
    if (parts.length !== 4) {
        return null;
    }
    const nums = parts.map(p => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
    if (nums.some(n => n < 0 || n > 255)) {
        return null;
    }
    return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

function isPrivateOrReservedIpv4(ip: string): boolean {
    const quad = parseIpv4Quad(ip);
    if (!quad) {
        return true;
    }
    const [a, b, c] = quad;
    if (a === 0 || a === 10 || a === 127) {
        return true;
    }
    if (a === 100 && b >= 64 && b <= 127) {
        return true; // CGNAT 100.64.0.0/10
    }
    if (a === 169 && b === 254) {
        return true; // Link-local 169.254.0.0/16
    }
    if (a === 172 && b >= 16 && b <= 31) {
        return true; // RFC1918
    }
    if (a === 192 && b === 168) {
        return true; // RFC1918
    }
    if (a === 192 && b === 0 && (c === 0 || c === 2)) {
        return true;
    }
    if (a === 198 && (b === 18 || b === 19)) {
        return true; // Benchmarking
    }
    if (a === 198 && b === 51 && c === 100) {
        return true;
    }
    if (a === 203 && b === 0 && c === 113) {
        return true;
    }
    if (a >= 224) {
        return true; // Multicast & reserved
    }
    return false;
}

function extractMappedIpv4FromIpv6(rawIpv6: string): string | null {
    const lower = rawIpv6.toLowerCase();
    // Dotted IPv4-mapped form: ::ffff:127.0.0.1
    const dotted = lower.match(/^(?:0{0,4}:){0,5}:ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (dotted?.[1]) {
        return dotted[1];
    }
    // Hex IPv4-mapped form produced by WHATWG URL parser: ::ffff:7f00:1 or 0:0:0:0:0:ffff:7f00:1
    const hex = lower.match(/^(?:(?:0{1,4}:){5}|::)ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex?.[1] && hex[2]) {
        const hi = Number.parseInt(hex[1], 16);
        const lo = Number.parseInt(hex[2], 16);
        return `${(hi >> 8) & 0xFF}.${hi & 0xFF}.${(lo >> 8) & 0xFF}.${lo & 0xFF}`;
    }
    return null;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
    const cleaned = rawIp.trim().replace(/^\[|\]$/g, "").replace(/%.+$/, "");
    const ver = net.isIP(cleaned);
    if (ver === 4) {
        return isPrivateOrReservedIpv4(cleaned);
    }
    if (ver !== 6) {
        return true;
    }
    const lower = cleaned.toLowerCase();
    if (lower === "::" || lower === "::1" || lower === "0:0:0:0:0:0:0:0" || lower === "0:0:0:0:0:0:0:1") {
        return true;
    }
    const mappedV4 = extractMappedIpv4FromIpv6(lower);
    if (mappedV4) {
        return isPrivateOrReservedIpv4(mappedV4);
    }
    // Extract first 16-bit group (if not starting with ::)
    if (!lower.startsWith("::")) {
        const firstHex = lower.split(":")[0] || "";
        const firstWord = Number.parseInt(firstHex, 16);
        if (!Number.isNaN(firstWord)) {
            if ((firstWord & 0xFE00) === 0xFC00) {
                return true; // fc00::/7 ULA
            }
            if ((firstWord & 0xFFC0) === 0xFE80) {
                return true; // fe80::/10 Link-local
            }
            if ((firstWord & 0xFFC0) === 0xFEC0) {
                return true; // fec0::/10 Deprecated site-local
            }
            if ((firstWord & 0xFF00) === 0xFF00) {
                return true; // ff00::/8 Multicast
            }
            if (firstWord === 0x0100 && lower.startsWith("100::")) {
                return true; // Discard prefix 100::/64
            }
            if (firstWord === 0x2001 && /^2001:0?db8:/i.test(lower)) {
                return true; // Documentation
            }
        }
    }
    return false;
}

export function isBlockedHostname(rawHost: string): boolean {
    const clean = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
    if (!clean) {
        return true;
    }
    if (
        clean === "localhost"
        || clean.endsWith(".localhost")
        || clean.endsWith(".local")
        || clean.endsWith(".internal")
        || clean.endsWith(".home.arpa")
        || clean.endsWith(".lan")
    ) {
        return true;
    }
    const ipVer = net.isIP(clean);
    if (ipVer !== 0) {
        return isPrivateOrReservedIp(clean);
    }
    if (!clean.includes(".")) {
        return true; // Bare intranet hostname
    }
    return false;
}

export interface SafeUrlOptions {
    httpsOnly?: boolean;
    allowedHostSuffixes?: readonly string[];
    allowedExactHosts?: ReadonlySet<string>;
}

export function parseSafeExternalUrl(rawUrl: string, options?: SafeUrlOptions): URL | null {
    const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
    if (!trimmed) {
        return null;
    }
    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    }
    catch {
        return null;
    }
    const protoOk = options?.httpsOnly
        ? parsed.protocol === "https:"
        : parsed.protocol === "https:" || parsed.protocol === "http:";
    if (!protoOk) {
        return null;
    }
    if (parsed.username || parsed.password) {
        return null;
    }
    const cleanHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
    if (isBlockedHostname(cleanHost)) {
        return null;
    }
    if (options?.allowedExactHosts || options?.allowedHostSuffixes) {
        const exactHit = Boolean(options.allowedExactHosts?.has(cleanHost));
        const suffixHit = Boolean(
            options.allowedHostSuffixes?.some(
                suffix => cleanHost === suffix || cleanHost.endsWith(`.${suffix}`),
            ),
        );
        if (!exactHit && !suffixHit) {
            return null;
        }
    }
    return parsed;
}

export async function assertPublicDnsHost(rawHost: string): Promise<void> {
    const clean = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
    if (isBlockedHostname(clean)) {
        throw new Error("目标地址属于受限内网或本地主机，已拒绝访问");
    }
    if (net.isIP(clean) !== 0) {
        return;
    }
    let records: dns.LookupAddress[];
    try {
        records = await dns.promises.lookup(clean, { all: true, verbatim: true });
    }
    catch {
        // 交由后续网络栈报明确的网络错误（或兼容仅走代理的环境）
        return;
    }
    if (records.length === 0) {
        return;
    }
    for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
            throw new Error("目标域名解析到内网或本机地址，已拒绝访问");
        }
    }
}

export function sanitizeSafeFileName(rawName: string, fallback: string, maxLen = 64): string {
    const cleaned = (rawName || "")
        .replace(/[\x00-\x1F\x7F]+/g, "")
        .replace(/[\\/:*?"<>|]+/g, "_")
        .replace(/^\.+/, "")
        .replace(/[\s.]+$/g, "")
        .trim()
        .slice(0, maxLen);
    if (!cleaned) {
        return fallback;
    }
    const baseWithoutExt = cleaned.replace(/\.[^.]+$/, "");
    if (WINDOWS_RESERVED_BASENAME_RE.test(cleaned) || WINDOWS_RESERVED_BASENAME_RE.test(baseWithoutExt)) {
        return `_${cleaned}`;
    }
    return cleaned;
}
