import type {
    DetectedImageViewerItem,
    DetectImageViewersResult,
    ImageViewerConfig,
    PickImageViewerExecutableResult,
    TestImageViewerResult,
} from "../../shared";
import type { MainFeature, MainFeatureEnv } from "./types";

import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { BRIDGE_RPC } from "../../shared";

const BYPASS_TTL_MS = 4_000;
const IN_FLIGHT_TTL_MS = 12_000;
const DOWNLOAD_TIMEOUT_MS = 10_000;
const REMOTE_FETCH_TIMEOUT_MS = 12_000;
const LAUNCH_TIMEOUT_MS = 5_000;
const SPAWN_GRACE_MS = 180;
const MAX_REMOTE_IMAGE_BYTES = 50 * 1024 * 1024;
const CACHE_DIR_NAME = "image-viewer-cache";
const MAX_CACHE_FILES = 60;
const MAX_CACHE_BYTES = 150 * 1024 * 1024;

const POSIX_STRIPPED_ENV_KEYS = new Set([
    "LD_PRELOAD",
    "LD_AUDIT",
    "DYLD_INSERT_LIBRARIES",
    "DYLD_LIBRARY_PATH",
    "DYLD_FALLBACK_LIBRARY_PATH",
    "XDG_ACTIVATION_TOKEN",
    "DESKTOP_STARTUP_ID",
    "GIO_LAUNCHED_DESKTOP_FILE",
    "GIO_LAUNCHED_DESKTOP_FILE_PID",
    "NODE_OPTIONS",
    "ELECTRON_RUN_AS_NODE",
    "ELECTRON_NO_ATTACH_CONSOLE",
    "ELECTRON_NO_ASAR",
    "CHROME_DESKTOP",
    "CHROME_VERSION_EXTRA",
    "APPIMAGE",
    "APPDIR",
    "ARGV0",
    "OWD",
]);

/**
 * 为外部看图进程构造干净的 POSIX 环境变量：
 * 剥离 QQNT / CloverNT 注入的 `LD_PRELOAD`、`LD_LIBRARY_PATH`（QQ/AppImage 段）及一次性 Wayland/X11
 * 激活令牌（`XDG_ACTIVATION_TOKEN` / `DESKTOP_STARTUP_ID`），避免 Linux 下 `loupe` / `xdg-open`
 * 在首次或再次启动时因库冲突、CloverLoader 注入或令牌失效导致卡死或无法再次拉起。
 */
function buildCleanLaunchEnv(): NodeJS.ProcessEnv | undefined {
    if (process.platform === "win32") {
        return undefined;
    }
    const env: NodeJS.ProcessEnv = {};
    for (const [key, val] of Object.entries(process.env)) {
        if (val === undefined) {
            continue;
        }
        if (POSIX_STRIPPED_ENV_KEYS.has(key) || key.startsWith("CLOVERNT_")) {
            continue;
        }
        if (key === "LD_LIBRARY_PATH") {
            const kept = val
                .split(":")
                .filter(seg => seg && !/(?:qq|electron|clover|appimage|\/\.mount_)/i.test(seg));
            if (kept.length > 0) {
                env[key] = kept.join(":");
            }
            continue;
        }
        env[key] = val;
    }
    return env;
}

/**
 * 分离方式启动外部命令：
 * - 独立进程组（`detached: true`、`stdio: "ignore"`），绝不等待用户关闭看图窗口
 * - 观察极短启动宽限期（180ms）：若进程立刻以 0 退出（如 `xdg-open`/`gio open` D-Bus 交接完成）或持续存活，即判定启动成功
 * - 若进程启动失败或 180ms 内非零退出，返回错误字符串以便上层自动回退
 */
function spawnDetachedExternal(command: string, argv: string[]): Promise<string> {
    return new Promise<string>(resolve => {
        let settled = false;
        let graceTimer: ReturnType<typeof setTimeout> | null = null;
        let hardTimer: ReturnType<typeof setTimeout> | null = null;
        let child: ReturnType<typeof spawn> | null = null;

        const cleanup = (): void => {
            if (graceTimer) {
                clearTimeout(graceTimer);
                graceTimer = null;
            }
            if (hardTimer) {
                clearTimeout(hardTimer);
                hardTimer = null;
            }
            if (child) {
                child.removeListener("error", onError);
                child.removeListener("spawn", onSpawn);
                child.removeListener("exit", onExit);
            }
        };

        const finish = (errMsg: string): void => {
            if (settled) {
                return;
            }
            settled = true;
            cleanup();
            try {
                child?.unref();
            }
            catch {}
            resolve(errMsg);
        };

        const onError = (err: Error): void => {
            finish(err.message || String(err));
        };

        const onExit = (code: number | null, signal: NodeJS.Signals | null): void => {
            if (code === 0) {
                finish("");
                return;
            }
            finish(signal ? `进程异常终止 (${signal})` : `退出码 ${code ?? "unknown"}`);
        };

        const onSpawn = (): void => {
            try {
                child?.unref();
            }
            catch {}
            if (graceTimer) {
                clearTimeout(graceTimer);
            }
            graceTimer = setTimeout(() => finish(""), SPAWN_GRACE_MS);
        };

        hardTimer = setTimeout(() => finish(""), LAUNCH_TIMEOUT_MS);
        hardTimer.unref?.();

        try {
            child = spawn(command, argv, {
                detached: true,
                stdio: "ignore",
                windowsHide: false,
                shell: false,
                env: buildCleanLaunchEnv(),
            });
            child.once("error", onError);
            child.once("spawn", onSpawn);
            child.once("exit", onExit);
        }
        catch (err) {
            finish(err instanceof Error ? err.message : String(err));
        }
    });
}

const IMAGE_EXTENSIONS = new Set([
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".bmp",
    ".avif",
    ".heic",
    ".heif",
    ".ico",
    ".tif",
    ".tiff",
    ".jfif",
    ".svg",
]);

const VIDEO_EXTENSIONS = new Set([
    ".mp4",
    ".m4v",
    ".mov",
    ".mkv",
    ".webm",
    ".avi",
    ".flv",
    ".wmv",
    ".ts",
]);

interface MediaViewerThumb {
    path?: string;
    level?: number;
}

interface MediaViewerContext {
    msgId?: string;
    peerUid?: string;
    chatType?: number;
    elementId?: string;
    sourcePath?: string;
    fileName?: string;
    fileSize?: number;
}

interface MediaViewerItem {
    id?: string;
    type?: string;
    subType?: string;
    originPath?: string;
    context?: MediaViewerContext;
    thumbs?: MediaViewerThumb[];
}

interface OpenMediaViewerPayload {
    index?: number;
    mediaList?: MediaViewerItem[];
    poster?: { src?: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function statFileSize(filePath: string): Promise<number> {
    if (!filePath) {
        return 0;
    }
    try {
        const st = await fs.stat(filePath);
        return st.isFile() ? st.size : 0;
    }
    catch {
        return 0;
    }
}

async function isExistingFile(filePath: string): Promise<boolean> {
    return (await statFileSize(filePath)) > 0;
}

function decodeMediaUrlToLocalPath(raw: string | undefined): string {
    if (typeof raw !== "string") {
        return "";
    }
    const trimmed = raw.trim();
    if (!trimmed || /^https?:\/\//i.test(trimmed) || /^data:/i.test(trimmed)) {
        return "";
    }
    let body = trimmed;
    const hadUriScheme = /^(?:appimg|file):\/\//i.test(body);
    if (/^appimg:\/\//i.test(body)) {
        body = body.slice("appimg://".length);
    }
    else if (/^file:\/\//i.test(body)) {
        body = body.slice("file://".length);
    }
    // 去掉 query / hash
    const qIdx = body.search(/[?#]/);
    if (qIdx >= 0) {
        body = body.slice(0, qIdx);
    }
    try {
        body = decodeURIComponent(body);
    }
    catch {}
    // Windows 下 `/D:/...` -> `D:/...`；POSIX 下 `appimg://home/...` 补齐前导 `/`
    if (process.platform === "win32" && /^\/[a-z]:/i.test(body)) {
        body = body.slice(1);
    }
    else if (process.platform !== "win32" && hadUriScheme && body && !body.startsWith("/")) {
        body = `/${body}`;
    }
    return body ? path.normalize(body) : "";
}

function extractRemoteUrl(raw: string | undefined): string {
    if (typeof raw !== "string") {
        return "";
    }
    const trimmed = raw.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : "";
}

function sniffImageExtFromHeader(buf: Buffer): string {
    if (buf.length >= 8
        && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
        && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
        return ".png";
    }
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        return ".jpg";
    }
    if (buf.length >= 6 && buf.subarray(0, 4).toString("ascii") === "GIF8") {
        return ".gif";
    }
    if (buf.length >= 12
        && buf.subarray(0, 4).toString("ascii") === "RIFF"
        && buf.subarray(8, 12).toString("ascii") === "WEBP") {
        return ".webp";
    }
    if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) {
        return ".bmp";
    }
    if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) {
        return ".ico";
    }
    if (buf.length >= 4
        && ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00)
            || (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a))) {
        return ".tiff";
    }
    if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
        const brand = buf.subarray(8, 12).toString("ascii").toLowerCase();
        if (brand === "avif" || brand === "avis") {
            return ".avif";
        }
        if (brand === "heic" || brand === "heix" || brand === "mif1" || brand === "msf1") {
            return ".heic";
        }
    }
    return "";
}

async function sniffImageExtFromFile(filePath: string): Promise<string> {
    let fh: fs.FileHandle | null = null;
    try {
        fh = await fs.open(filePath, "r");
        const buf = Buffer.alloc(16);
        const { bytesRead } = await fh.read(buf, 0, 16, 0);
        return sniffImageExtFromHeader(buf.subarray(0, bytesRead));
    }
    catch {
        return "";
    }
    finally {
        await fh?.close().catch(() => {});
    }
}

/**
 * 将命令行参数模板拆分为 `spawn` 参数数组（支持引号与 `{path}` 占位符，绝不经过 shell 解析）。
 */
function buildViewerArgv(template: string, filePath: string): string[] {
    const raw = template.trim();
    if (!raw) {
        return [filePath];
    }

    const tokens: string[] = [];
    let current = "";
    let quote: "\"" | "'" | "" = "";

    for (let i = 0; i < raw.length; i += 1) {
        const ch = raw[i]!;
        if (quote) {
            if (ch === quote) {
                quote = "";
            }
            else if (ch === "\\" && quote === "\"" && i + 1 < raw.length && raw[i + 1] === "\"") {
                current += "\"";
                i += 1;
            }
            else {
                current += ch;
            }
        }
        else if (ch === "\"" || ch === "'") {
            quote = ch;
        }
        else if (/\s/.test(ch)) {
            if (current.length > 0) {
                tokens.push(current);
                current = "";
            }
        }
        else {
            current += ch;
        }
    }
    if (current.length > 0) {
        tokens.push(current);
    }

    let replaced = false;
    const argv = tokens.map(tok => {
        if (/\{path\}/i.test(tok)) {
            replaced = true;
            return tok.replace(/\{path\}/gi, filePath);
        }
        return tok;
    });
    if (!replaced) {
        argv.push(filePath);
    }
    return argv;
}

function isImageMediaItem(item: MediaViewerItem): boolean {
    const kind = String(item.type ?? "").toLowerCase();
    if (kind === "image" || kind === "pic" || kind === "photo") {
        return true;
    }
    if (kind === "video" || kind === "audio" || kind === "file") {
        return false;
    }
    const candidatePath = item.context?.sourcePath || item.originPath || item.context?.fileName || "";
    const clean = candidatePath.split(/[?#]/)[0] ?? "";
    const ext = path.extname(clean).toLowerCase();
    if (ext && VIDEO_EXTENSIONS.has(ext)) {
        return false;
    }
    if (ext && IMAGE_EXTENSIONS.has(ext)) {
        return true;
    }
    return false;
}

function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
        crc ^= buf[i]!;
        for (let b = 0; b < 8; b += 1) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/** 纯 Node 生成一张 360×200 渐变测试 PNG，供设置页「测试打开」验证外部图片查看器 */
function buildTestPreviewPng(): Buffer {
    const width = 360;
    const height = 200;
    const stride = width * 4 + 1;
    const raw = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y += 1) {
        const rowOff = y * stride;
        raw[rowOff] = 0; // filter = None
        for (let x = 0; x < width; x += 1) {
            const p = rowOff + 1 + x * 4;
            const nx = x / width;
            const ny = y / height;
            const dx = (x - width / 2) / 56;
            const dy = (y - height / 2) / 56;
            const dist = Math.hypot(dx, dy);
            if (dist < 1 && dist > 0.72) {
                raw[p] = 255;
                raw[p + 1] = 255;
                raw[p + 2] = 255;
                raw[p + 3] = 255;
            }
            else if (dist <= 0.36) {
                raw[p] = 255;
                raw[p + 1] = 255;
                raw[p + 2] = 255;
                raw[p + 3] = 255;
            }
            else {
                raw[p] = Math.round(58 + 92 * nx);
                raw[p + 1] = Math.round(130 + 70 * (1 - ny));
                raw[p + 2] = Math.round(235 - 40 * nx);
                raw[p + 3] = 255;
            }
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        makePngChunk("IHDR", ihdr),
        makePngChunk("IDAT", zlib.deflateSync(raw)),
        makePngChunk("IEND", Buffer.alloc(0)),
    ]);
}

interface ViewerCandidateSpec {
    id: string;
    name: string;
    paths: string[];
    defaultArgs?: string;
}

function getKnownWindowsViewerSpecs(): ViewerCandidateSpec[] {
    const pf = process.env.ProgramFiles || "C:\\Program Files";
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    const scoopApps = path.join(os.homedir(), "scoop", "apps");

    return [
        {
            id: "bandiview",
            name: "BandiView",
            paths: [
                path.join(pf, "BandiView", "BandiView.exe"),
                path.join(pf86, "BandiView", "BandiView.exe"),
                path.join(local, "Programs", "BandiView", "BandiView.exe"),
                path.join(scoopApps, "bandiview", "current", "BandiView.exe"),
            ],
        },
        {
            id: "honeyview",
            name: "Honeyview",
            paths: [
                path.join(pf, "Honeyview", "Honeyview.exe"),
                path.join(pf86, "Honeyview", "Honeyview.exe"),
                path.join(scoopApps, "honeyview", "current", "Honeyview.exe"),
            ],
        },
        {
            id: "imageglass",
            name: "ImageGlass",
            paths: [
                path.join(pf, "ImageGlass", "ImageGlass.exe"),
                path.join(local, "Programs", "ImageGlass", "ImageGlass.exe"),
                path.join(scoopApps, "imageglass", "current", "ImageGlass.exe"),
            ],
        },
        {
            id: "quicklook",
            name: "QuickLook",
            paths: [
                path.join(local, "Programs", "QuickLook", "QuickLook.exe"),
                path.join(pf, "QuickLook", "QuickLook.exe"),
                path.join(scoopApps, "quicklook", "current", "QuickLook.exe"),
            ],
        },
        {
            id: "irfanview",
            name: "IrfanView",
            paths: [
                path.join(pf, "IrfanView", "i_view64.exe"),
                path.join(pf86, "IrfanView", "i_view32.exe"),
                path.join(scoopApps, "irfanview", "current", "i_view64.exe"),
            ],
        },
        {
            id: "faststone",
            name: "FastStone Image Viewer",
            paths: [
                path.join(pf86, "FastStone Image Viewer", "FSViewer.exe"),
                path.join(pf, "FastStone Image Viewer", "FSViewer.exe"),
                path.join(scoopApps, "faststone", "current", "FSViewer.exe"),
            ],
        },
        {
            id: "xnviewmp",
            name: "XnView MP",
            paths: [
                path.join(pf, "XnViewMP", "xnviewmp.exe"),
                path.join(pf86, "XnViewMP", "xnviewmp.exe"),
                path.join(scoopApps, "xnviewmp", "current", "xnviewmp.exe"),
            ],
        },
        {
            id: "neeview",
            name: "NeeView",
            paths: [
                path.join(pf, "NeeView", "NeeView.exe"),
                path.join(local, "Programs", "NeeView", "NeeView.exe"),
                path.join(scoopApps, "neeview", "current", "NeeView.exe"),
            ],
        },
        {
            id: "picview",
            name: "PicView",
            paths: [
                path.join(pf, "PicView", "PicView.exe"),
                path.join(local, "Programs", "PicView", "PicView.exe"),
                path.join(scoopApps, "picview", "current", "PicView.exe"),
            ],
        },
        {
            id: "nomacs",
            name: "nomacs",
            paths: [
                path.join(pf, "nomacs", "bin", "nomacs.exe"),
                path.join(pf, "nomacs", "nomacs.exe"),
                path.join(scoopApps, "nomacs", "current", "nomacs.exe"),
            ],
        },
        {
            id: "jpegview",
            name: "JPEGView",
            paths: [
                path.join(pf, "JPEGView", "JPEGView.exe"),
                path.join(scoopApps, "jpegview", "current", "JPEGView.exe"),
            ],
        },
        {
            id: "2345pic",
            name: "2345 看图王",
            paths: [
                path.join(pf86, "2345Soft", "2345Pic", "2345Pic.exe"),
                path.join(pf, "2345Soft", "2345Pic", "2345Pic.exe"),
            ],
        },
    ];
}

function getKnownLinuxViewerSpecs(): ViewerCandidateSpec[] {
    const binDirs = ["/usr/bin", "/usr/local/bin", path.join(os.homedir(), ".local", "bin")];
    const at = (bin: string): string[] => binDirs.map(d => path.join(d, bin));

    return [
        { id: "loupe", name: "Loupe (GNOME 图像查看器)", paths: at("loupe") },
        { id: "eog", name: "Eye of GNOME", paths: at("eog") },
        { id: "gwenview", name: "Gwenview (KDE)", paths: at("gwenview") },
        { id: "imv", name: "imv", paths: [...at("imv"), ...at("imv-wayland"), ...at("imv-x11")] },
        { id: "swayimg", name: "swayimg", paths: at("swayimg") },
        { id: "qimgv", name: "qimgv", paths: at("qimgv") },
        { id: "qview", name: "qView", paths: at("qview") },
        { id: "oculante", name: "Oculante", paths: at("oculante") },
        { id: "nomacs", name: "nomacs", paths: at("nomacs") },
        { id: "geeqie", name: "Geeqie", paths: at("geeqie") },
        { id: "feh", name: "feh", paths: at("feh") },
        { id: "nsxiv", name: "nsxiv", paths: [...at("nsxiv"), ...at("sxiv")] },
        { id: "ristretto", name: "Ristretto", paths: at("ristretto") },
        { id: "viewnior", name: "Viewnior", paths: at("viewnior") },
    ];
}

/**
 * 第三方图片查看器替换主进程服务：
 * - 拦截 `BusinessApi/openMediaViewer`，按配置改用系统默认或指定第三方看图程序打开图片
 * - 自动按需拉取未落盘原图、回退最高清本地缩略图，并为无后缀缓存文件补齐正确扩展名
 * - 支持按住 `Shift` 点击临时回退 QQ 原版图片查看器，以及一键检测本地常见看图软件与测试启动
 */
export class ImageViewerFeature implements MainFeature {
    readonly id = "image-viewer";

    private env!: MainFeatureEnv;
    private disposed = false;
    private stopIpc: (() => void) | null = null;
    private bypassUntil = 0;
    private flightSeq = 0;
    private readonly inFlightKeys = new Map<string, { token: number; expiresAt: number }>();
    private readonly activeAborts = new Set<AbortController>();
    private readonly bridgeHandlerIds: number[] = [];
    private pruningCache = false;

    init(env: MainFeatureEnv): void {
        this.env = env;
        this.disposed = false;
        void this.pruneCacheDir();

        this.stopIpc = env.ctx.ipc.intercept(
            /(?:^|\/)openMediaViewer$/i,
            {
                onRequest: async (args, ipcCtx) => {
                    const cfg = this.getConfig();
                    if (!cfg.enabled) {
                        return;
                    }
                    if (this.bypassUntil > Date.now()) {
                        this.bypassUntil = 0;
                        return;
                    }
                    if (cfg.mode === "custom" && !cfg.executablePath.trim()) {
                        return;
                    }

                    const payload = (args[0] && isRecord(args[0]) ? args[0] : null) as OpenMediaViewerPayload | null;
                    const mediaList = Array.isArray(payload?.mediaList) ? payload.mediaList : [];
                    if (mediaList.length === 0) {
                        return;
                    }
                    const rawIdx = typeof payload?.index === "number" && Number.isFinite(payload.index)
                        ? Math.trunc(payload.index)
                        : 0;
                    const safeIdx = Math.max(0, Math.min(mediaList.length - 1, rawIdx));
                    const rawItem = mediaList[safeIdx];
                    if (!rawItem || !isRecord(rawItem)) {
                        return;
                    }
                    const item = rawItem as MediaViewerItem;

                    if (cfg.onlyImages && !isImageMediaItem(item)) {
                        return;
                    }

                    const dedupeKey = String(
                        item.id
                        || item.context?.sourcePath
                        || item.originPath
                        || payload?.poster?.src
                        || "",
                    );
                    const now = Date.now();
                    if (dedupeKey) {
                        const existing = this.inFlightKeys.get(dedupeKey);
                        if (existing && existing.expiresAt > now) {
                            this.env.ctx.logger.debug(`ImageViewer: skipping concurrent duplicate open (${dedupeKey})`);
                            ipcCtx.respond(undefined);
                            return;
                        }
                    }
                    const flightToken = ++this.flightSeq;
                    if (dedupeKey) {
                        this.inFlightKeys.set(dedupeKey, {
                            token: flightToken,
                            expiresAt: now + IN_FLIGHT_TTL_MS,
                        });
                    }

                    try {
                        const filePath = await this.resolveOpenableFilePath(
                            item,
                            payload?.poster?.src,
                            cfg.preferOriginal,
                        );
                        if (this.disposed || !filePath) {
                            if (!filePath) {
                                this.env.ctx.logger.debug(
                                    "ImageViewer: failed to resolve local image path, falling back to QQ viewer",
                                );
                            }
                            return;
                        }

                        const launchErr = await this.launchExternalViewer(cfg, filePath);
                        if (launchErr) {
                            this.env.ctx.logger.warn(
                                `ImageViewer: external launch failed (${launchErr}), falling back to QQ viewer`,
                            );
                            return;
                        }

                        this.env.ctx.logger.debug(
                            `ImageViewer: opened externally (${cfg.mode}) -> ${filePath}`,
                        );
                        // 成功交由外部查看器打开，拦截原版 ImageViewerWindow 弹出
                        ipcCtx.respond(undefined);
                    }
                    catch (err) {
                        this.env.ctx.logger.warn(`ImageViewer intercept error: ${String(err)}`);
                    }
                    finally {
                        if (dedupeKey && this.inFlightKeys.get(dedupeKey)?.token === flightToken) {
                            this.inFlightKeys.delete(dedupeKey);
                        }
                    }
                },
            },
        );

        this.bridgeHandlerIds.push(
            env.ctx.bridge.handle(
                BRIDGE_RPC.BYPASS_IMAGE_VIEWER_ONCE,
                (): { ok: boolean } => {
                    this.bypassUntil = Date.now() + BYPASS_TTL_MS;
                    return { ok: true };
                },
                { exposure: "renderer" },
            ),
            env.ctx.bridge.handle(
                BRIDGE_RPC.PICK_IMAGE_VIEWER_EXECUTABLE,
                (): Promise<PickImageViewerExecutableResult> => this.pickViewerExecutable(),
                { exposure: "renderer" },
            ),
            env.ctx.bridge.handle(
                BRIDGE_RPC.DETECT_EXTERNAL_IMAGE_VIEWERS,
                (): Promise<DetectImageViewersResult> => this.detectInstalledViewers(),
                { exposure: "renderer" },
            ),
            env.ctx.bridge.handle(
                BRIDGE_RPC.TEST_EXTERNAL_IMAGE_VIEWER,
                (): Promise<TestImageViewerResult> => this.testConfiguredViewer(),
                { exposure: "renderer" },
            ),
        );
    }

    dispose(): void {
        this.disposed = true;
        this.stopIpc?.();
        this.stopIpc = null;
        for (const id of this.bridgeHandlerIds) {
            try {
                this.env.ctx.bridge.unhandle(id);
            }
            catch {}
        }
        this.bridgeHandlerIds.length = 0;
        for (const ac of this.activeAborts) {
            try {
                ac.abort();
            }
            catch {}
        }
        this.activeAborts.clear();
        this.bypassUntil = 0;
        this.inFlightKeys.clear();
    }

    private getConfig(): ImageViewerConfig {
        return this.env.config.peek().imageViewer;
    }

    private getCacheDir(): string {
        return path.join(this.env.ctx.dataDir, CACHE_DIR_NAME);
    }

    private async ensureCacheDir(): Promise<string> {
        const dir = this.getCacheDir();
        await fs.mkdir(dir, { recursive: true });
        return dir;
    }

    private async pruneCacheDir(): Promise<void> {
        if (this.pruningCache) {
            return;
        }
        this.pruningCache = true;
        try {
            const dir = this.getCacheDir();
            const names = await fs.readdir(dir);
            if (names.length === 0) {
                return;
            }
            const stats: Array<{ file: string; mtimeMs: number; size: number }> = [];
            let totalBytes = 0;
            for (const name of names) {
                const full = path.join(dir, name);
                try {
                    const st = await fs.stat(full);
                    if (st.isFile()) {
                        stats.push({ file: full, mtimeMs: st.mtimeMs, size: st.size });
                        totalBytes += st.size;
                    }
                }
                catch {}
            }
            if (stats.length <= MAX_CACHE_FILES && totalBytes <= MAX_CACHE_BYTES) {
                return;
            }
            stats.sort((a, b) => a.mtimeMs - b.mtimeMs);
            while (stats.length > MAX_CACHE_FILES || totalBytes > MAX_CACHE_BYTES) {
                const victim = stats.shift();
                if (!victim) {
                    break;
                }
                totalBytes -= victim.size;
                await fs.unlink(victim.file).catch(() => {});
            }
        }
        catch {}
        finally {
            this.pruningCache = false;
        }
    }

    private async ensureRecognizedExtension(localPath: string): Promise<string> {
        const ext = path.extname(localPath).toLowerCase();
        if (ext && IMAGE_EXTENSIONS.has(ext)) {
            return localPath;
        }
        const sniffed = await sniffImageExtFromFile(localPath);
        if (!sniffed) {
            return localPath;
        }
        const dir = await this.ensureCacheDir();
        const hash = crypto.createHash("sha1").update(localPath).digest("hex").slice(0, 16);
        const dest = path.join(dir, `${hash}${sniffed}`);
        if (!(await isExistingFile(dest))) {
            const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
            try {
                await fs.copyFile(localPath, tmp);
                await fs.rename(tmp, dest);
                void this.pruneCacheDir();
            }
            catch {
                await fs.unlink(tmp).catch(() => {});
                if (!(await isExistingFile(dest))) {
                    return localPath;
                }
            }
        }
        return dest;
    }

    private async downloadRemoteImageToCache(url: string): Promise<string> {
        if (this.disposed) {
            return "";
        }
        const hash = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);
        try {
            const cacheDir = this.getCacheDir();
            for (const ext of [".png", ".jpg", ".webp", ".gif", ".avif"]) {
                const cached = path.join(cacheDir, `remote_${hash}${ext}`);
                if (await isExistingFile(cached)) {
                    return cached;
                }
            }
        }
        catch {}
        const controller = new AbortController();
        this.activeAborts.add(controller);
        const timer = setTimeout(() => controller.abort(), REMOTE_FETCH_TIMEOUT_MS);
        timer.unref?.();
        try {
            const res = await fetch(url, {
                signal: controller.signal,
                headers: { "User-Agent": "Mozilla/5.0" },
            });
            if (!res.ok) {
                await res.body?.cancel().catch(() => {});
                return "";
            }
            const contentLen = Number(res.headers.get("content-length") || 0);
            if (contentLen > MAX_REMOTE_IMAGE_BYTES) {
                await res.body?.cancel().catch(() => {});
                return "";
            }
            const reader = res.body?.getReader();
            if (!reader) {
                return "";
            }
            const chunks: Uint8Array[] = [];
            let total = 0;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        break;
                    }
                    if (!value || value.byteLength === 0) {
                        continue;
                    }
                    total += value.byteLength;
                    if (total > MAX_REMOTE_IMAGE_BYTES || this.disposed) {
                        await reader.cancel().catch(() => {});
                        return "";
                    }
                    chunks.push(value);
                }
            }
            finally {
                reader.releaseLock();
            }
            if (total === 0) {
                return "";
            }
            const buf = Buffer.concat(chunks, total);
            const ext = sniffImageExtFromHeader(buf) || ".png";
            const dir = await this.ensureCacheDir();
            const dest = path.join(dir, `remote_${hash}${ext}`);
            const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
            try {
                await fs.writeFile(tmp, buf);
                await fs.rename(tmp, dest);
            }
            catch {
                await fs.unlink(tmp).catch(() => {});
                if (await isExistingFile(dest)) {
                    return dest;
                }
                return "";
            }
            void this.pruneCacheDir();
            return dest;
        }
        catch {
            return "";
        }
        finally {
            clearTimeout(timer);
            this.activeAborts.delete(controller);
        }
    }

    private async tryDownloadOriginalMessageImage(ctxInfo: MediaViewerContext | undefined): Promise<string> {
        if (this.disposed || !ctxInfo?.peerUid || !ctxInfo.msgId || !this.env.ctx.nt.isReady()) {
            return "";
        }
        const chatType = typeof ctxInfo.chatType === "number" && Number.isFinite(ctxInfo.chatType)
            ? ctxInfo.chatType
            : 2;

        let timer: ReturnType<typeof setTimeout> | null = null;
        try {
            const dlPromise = this.env.ctx.nt.richMedia.downloadMessageMedia(
                { chatType, peerUid: String(ctxInfo.peerUid), guildId: "" },
                String(ctxInfo.msgId),
                ctxInfo.elementId ? String(ctxInfo.elementId) : undefined,
                1,
                0,
            ).catch(() => "");
            const timeoutPromise = new Promise<string>(resolve => {
                timer = setTimeout(() => resolve(""), DOWNLOAD_TIMEOUT_MS);
                timer.unref?.();
            });
            const downloaded = await Promise.race([dlPromise, timeoutPromise]);
            if (this.disposed) {
                return "";
            }
            if (downloaded && await isExistingFile(downloaded)) {
                return downloaded;
            }
            if (ctxInfo.sourcePath && await isExistingFile(ctxInfo.sourcePath)) {
                return ctxInfo.sourcePath;
            }
        }
        catch {}
        finally {
            if (timer) {
                clearTimeout(timer);
            }
        }
        return "";
    }

    private async resolveOpenableFilePath(
        item: MediaViewerItem,
        posterSrc: string | undefined,
        preferOriginal: boolean,
    ): Promise<string> {
        // 1. 优先检查本地已存在的原图路径
        const originCandidates = [
            decodeMediaUrlToLocalPath(item.context?.sourcePath),
            decodeMediaUrlToLocalPath(item.originPath),
        ].filter(Boolean);

        for (const cand of originCandidates) {
            if (await isExistingFile(cand)) {
                return this.ensureRecognizedExtension(cand);
            }
        }

        // 2. 若原图尚未落盘且开启「优先下载原图」，先静默拉取原图
        if (preferOriginal && item.context?.msgId && item.context?.peerUid) {
            const downloaded = await this.tryDownloadOriginalMessageImage(item.context);
            if (downloaded) {
                return this.ensureRecognizedExtension(downloaded);
            }
        }

        // 3. 若来源是远程 HTTPS 图片（如头像/网络图），缓存到本地后再交给第三方查看器
        const remoteUrl = extractRemoteUrl(item.originPath) || extractRemoteUrl(posterSrc);
        if (remoteUrl) {
            const cached = await this.downloadRemoteImageToCache(remoteUrl);
            if (cached) {
                return cached;
            }
        }

        // 4. 回退到本地最高清晰度（体积最大）的缩略图或封面图
        const fallbackCandidates: string[] = [];
        const thumbs = Array.isArray(item.thumbs) ? [...item.thumbs] : [];
        thumbs.sort((a, b) => {
            const la = a.level === 0 ? 999_999 : (a.level ?? 0);
            const lb = b.level === 0 ? 999_999 : (b.level ?? 0);
            return lb - la;
        });
        for (const t of thumbs) {
            const p = decodeMediaUrlToLocalPath(t.path);
            if (p && !fallbackCandidates.includes(p)) {
                fallbackCandidates.push(p);
            }
        }
        const posterLocal = decodeMediaUrlToLocalPath(posterSrc);
        if (posterLocal && !fallbackCandidates.includes(posterLocal)) {
            fallbackCandidates.push(posterLocal);
        }

        let bestPath = "";
        let bestSize = 0;
        for (const cand of fallbackCandidates) {
            const sz = await statFileSize(cand);
            if (sz > bestSize) {
                bestSize = sz;
                bestPath = cand;
            }
        }
        if (bestPath) {
            return this.ensureRecognizedExtension(bestPath);
        }

        return "";
    }

    private async openPathWithTimeout(filePath: string): Promise<string> {
        let timer: ReturnType<typeof setTimeout> | null = null;
        try {
            const openPromise = this.env.ctx.electron.shell.openPath(filePath)
                .then(errStr => (errStr ? errStr.trim() : ""))
                .catch(err => (err instanceof Error ? err.message : String(err)));
            const timeoutPromise = new Promise<string>(resolve => {
                // shell.openPath 超时仅解除等待，避免 Windows DDE / Linux xdg-open 阻塞永久锁死 inFlightKeys
                timer = setTimeout(() => resolve(""), LAUNCH_TIMEOUT_MS);
                timer.unref?.();
            });
            return await Promise.race([openPromise, timeoutPromise]);
        }
        finally {
            if (timer) {
                clearTimeout(timer);
            }
        }
    }

    private async launchExternalViewer(cfg: ImageViewerConfig, filePath: string): Promise<string> {
        if (cfg.mode === "system") {
            if (process.platform === "linux") {
                // Linux 下绕开 Electron shell.openPath：后者既继承 QQNT/CloverLoader 的 LD_PRELOAD/LD_LIBRARY_PATH，
                // 又会阻塞等待 xdg-open/gio 返回（遇 GNOME Loupe / portal 卡顿会锁死同一张图的二次打开）
                const xdgErr = await spawnDetachedExternal("xdg-open", [filePath]);
                if (!xdgErr) {
                    return "";
                }
                const gioErr = await spawnDetachedExternal("gio", ["open", filePath]);
                if (!gioErr) {
                    return "";
                }
                this.env.ctx.logger.debug(
                    `ImageViewer: xdg-open (${xdgErr}) and gio (${gioErr}) failed, falling back to shell.openPath`,
                );
            }
            return this.openPathWithTimeout(filePath);
        }

        const exe = cfg.executablePath.trim();
        if (!exe) {
            return "未配置第三方图片查看器程序路径";
        }
        const checkPathOnDisk = process.platform === "win32"
            || path.isAbsolute(exe)
            || exe.includes("/")
            || exe.includes("\\");
        if (checkPathOnDisk && !(await isExistingFile(exe))) {
            return `未找到指定的程序：${exe}`;
        }

        const argv = buildViewerArgv(cfg.arguments, filePath);
        return spawnDetachedExternal(exe, argv);
    }

    private async pickViewerExecutable(): Promise<PickImageViewerExecutableResult> {
        try {
            const filters = process.platform === "win32"
                ? [
                        { name: "应用程序", extensions: ["exe", "bat", "cmd"] },
                        { name: "所有文件", extensions: ["*"] },
                    ]
                : [{ name: "所有文件", extensions: ["*"] }];
            const res = await this.env.ctx.electron.dialog.showOpenDialog({
                title: "选择第三方图片查看器程序",
                properties: ["openFile"],
                filters,
            });
            if (res.canceled || !res.filePaths?.length) {
                return { ok: true, cancelled: true };
            }
            return { ok: true, executablePath: res.filePaths[0]! };
        }
        catch (err) {
            return {
                ok: false,
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }

    private async detectInstalledViewers(): Promise<DetectImageViewersResult> {
        const specs = process.platform === "win32"
            ? getKnownWindowsViewerSpecs()
            : process.platform === "linux"
                ? getKnownLinuxViewerSpecs()
                : [];
        if (specs.length === 0) {
            return { ok: true, viewers: [] };
        }
        const found: DetectedImageViewerItem[] = [];
        await Promise.all(
            specs.map(async spec => {
                for (const p of spec.paths) {
                    if (await isExistingFile(p)) {
                        found.push({
                            id: spec.id,
                            name: spec.name,
                            executablePath: p,
                            defaultArgs: spec.defaultArgs ?? "\"{path}\"",
                        });
                        break;
                    }
                }
            }),
        );
        found.sort((a, b) => a.name.localeCompare(b.name));
        return { ok: true, viewers: found };
    }

    private async testConfiguredViewer(): Promise<TestImageViewerResult> {
        const cfg = this.getConfig();
        try {
            const dir = await this.ensureCacheDir();
            const testFile = path.join(dir, "sitools-viewer-test.png");
            if (!(await isExistingFile(testFile))) {
                await fs.writeFile(testFile, buildTestPreviewPng());
            }
            const err = await this.launchExternalViewer(cfg, testFile);
            if (err) {
                return { ok: false, error: err };
            }
            return {
                ok: true,
                message: cfg.mode === "system"
                    ? "已使用系统默认图片查看器打开测试图片"
                    : `已启动 ${path.basename(cfg.executablePath)} 打开测试图片`,
            };
        }
        catch (err) {
            return {
                ok: false,
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }
}
