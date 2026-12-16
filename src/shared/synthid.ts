export type SynthIdModality = "image" | "audio" | "video";

export type SynthIdStatus =
    | "detected"
    | "not_detected"
    | "uncertain"
    | "quota_exceeded"
    | "unknown";

export type SynthIdHeatmapLabel = "detected" | "not_detected" | "uncertain";

export interface SynthIdConfidence {
    level?: string;
    scorePercent?: number;
    rawFpRate?: number;
    enumCode?: number;
}

export interface SynthIdHeatmap {
    gridSize: number;
    probabilities: number[][];
    labels: SynthIdHeatmapLabel[][];
}

export interface SynthIdTimeSegment {
    startSec: number;
    endSec: number;
}

export interface SynthIdQuotaError {
    typeCode?: number;
    mediaType: string;
    retryAfterSeconds: number;
}

export type SynthIdC2paStatus = "detected" | "not_detected" | "invalid" | "error";
export type SynthIdC2paGenAiStatus = "created" | "altered" | "no" | "unknown";

export interface SynthIdC2paInfo {
    status: SynthIdC2paStatus;
    company?: string;
    system?: string;
    genAiStatus?: SynthIdC2paGenAiStatus;
    timestamp?: string;
}

export interface SynthIdDetectionData {
    modality: SynthIdModality;
    mimeType: string;
    fileName: string;
    fileSize: number;
    /** 仅图片检测且体积适中时附带，用于弹窗叠加空间热力图（不落盘） */
    previewDataUrl?: string;
    /** 被检测资源的 32 位小写 MD5 */
    md5?: string;
    /** 是否命中本地 MD5 缓存 */
    fromCache?: boolean;
    /** 缓存写入时间戳（ms） */
    cachedAt?: number;
    status: SynthIdStatus;
    statusCode?: number;
    detected: boolean;
    providerType?: "google" | "partner";
    partner?: string;
    abstentionCode?: number;
    abstentionReason?: string;
    abstentionMessage?: string;
    confidence?: SynthIdConfidence;
    heatmap?: SynthIdHeatmap;
    audioSegments: SynthIdTimeSegment[];
    videoSegments: SynthIdTimeSegment[];
    hasAudioTrack?: boolean;
    c2pa?: SynthIdC2paInfo;
    quotaError?: SynthIdQuotaError;
}

export interface SynthIdDetectMessageRequest {
    chatType: number;
    peerUid: string;
    guildId?: string;
    msgId?: string;
    elementId?: string;
    mediaKind: "image" | "video" | "voice" | "file";
    filePath?: string;
    /** 本地缩略图回退路径（仅用于缓存命中且原图尚未下载时展示预览与热力图） */
    previewPath?: string;
    fileName?: string;
    fileUuid?: string;
    fileId?: string;
    busId?: number;
    /** QQ 媒体资源返回的 md5HexStr（优先作为本地缓存键，命中后免下载免上传） */
    md5HexStr?: string;
    fileHash?: string;
    imageUrl?: string;
    /** 跳过本地 MD5 缓存，强制重新上传检测 */
    forceRefresh?: boolean;
}

export interface SynthIdDetectLocalFileRequest {
    filePath?: string;
    forceRefresh?: boolean;
}

export interface SynthIdDetectResult {
    ok: boolean;
    cancelled?: boolean;
    notConfigured?: boolean;
    error?: string;
    /** 本地文件检测时返回原始路径，便于弹窗内一键强制重新检测 */
    localFilePath?: string;
    data?: SynthIdDetectionData;
}

export interface SynthIdSettingsStatus {
    configured: boolean;
    userId: string;
    pushFilenamePreview: string;
    hasRefreshToken: boolean;
    hasBgToken: boolean;
    tokenValid: boolean;
    tokenExpiresAt?: number;
    proxyAddress: string;
    cacheCount: number;
}

export interface SynthIdSaveCredentialsRequest {
    /** 支持直接粘贴浏览器 F12 脚本输出的整段 JSON */
    rawJson?: string;
    refreshToken?: string;
    pushFilename?: string;
    bgToken?: string;
    idToken?: string;
}

export interface SynthIdActionResult {
    ok: boolean;
    message: string;
    status?: SynthIdSettingsStatus;
}

export const SYNTHID_SUPPORTED_EXTENSIONS = new Set<string>([
    // Image
    ".jpg",
    ".jpeg",
    ".png",
    ".bmp",
    ".webp",
    ".avif",
    ".heic",
    ".heif",
    ".tiff",
    ".tif",
    ".gif",
    // Audio
    ".wav",
    ".mp3",
    ".ogg",
    ".flac",
    ".aac",
    ".m4a",
    // Video
    ".mp4",
    ".mov",
    ".webm",
]);

/**
 * 供用户在浏览器 https://synthid.com/ 登录后粘贴到 F12 Console 的一键提取脚本。
 */
export const SYNTHID_BROWSER_EXTRACT_SNIPPET = `(async () => {
  const user = await new Promise((resolve, reject) => {
    const req = indexedDB.open("firebaseLocalStorageDb");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("firebaseLocalStorage", "readonly");
      const all = tx.objectStore("firebaseLocalStorage").getAll();
      all.onsuccess = () => resolve(all.result.find(r => r?.value?.stsTokenManager)?.value || null);
    };
  });
  if (!user) return console.error("未检测到登录状态，请先登录 https://synthid.com/ ！");

  let pushFilename = "", bgToken = "", lastBgToken = "";
  const tryOutput = () => {
    if (!pushFilename || !bgToken || bgToken === lastBgToken) return;
    lastBgToken = bgToken;
    const cfg = JSON.stringify({
      refresh_token: user.stsTokenManager.refreshToken,
      push_filename: pushFilename,
      bg_token: bgToken
    }, null, 2);
    console.log("%c====== 提取成功！请复制以下 JSON 粘贴到 CloverNTSiTools 设置页 ======\\n" + cfg, "color: #10b981; font-weight: bold;");
  };

  const checkHeader = (k, v) => {
    const key = String(k).toLowerCase();
    if (key === "push-filename" && v) {
      pushFilename = String(v).trim();
      console.log("[1/2] 已捕获 push_filename:", pushFilename);
      tryOutput();
    } else if (key === "x-goog-ext-525006476-jspb" && v) {
      try {
        const arr = JSON.parse(v);
        if (typeof arr?.[5] === "string" && arr[5].startsWith("!")) {
          bgToken = arr[5];
          console.log("[2/2] 已捕获 bg_token:", bgToken.slice(0, 24) + "...");
          tryOutput();
        }
      } catch {}
    }
  };

  const checkBody = (bodyStr) => {
    if (typeof bodyStr === "string" && (bodyStr.includes("vZ4jac") || bodyStr.includes("TZRKo"))) {
      const m = decodeURIComponent(bodyStr).match(/users\\/[^"\\\\&\\s]+\\/files\\/[0-9a-f-]+/i);
      if (m) {
        pushFilename = m[0];
        tryOutput();
      }
    }
  };

  for (const fn of ["append", "set"]) {
    const orig = Headers.prototype[fn];
    Headers.prototype[fn] = function(k, v) {
      checkHeader(k, v);
      return orig.apply(this, arguments);
    };
  }
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.setRequestHeader = function(k, v) {
    checkHeader(k, v);
    return origSetHeader.apply(this, arguments);
  };
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function(body) {
    if (typeof body === "string") checkBody(body);
    return origSend.apply(this, arguments);
  };
  const origFetch = window.fetch;
  window.fetch = function(input, init) {
    try {
      const headers = input instanceof Request ? input.headers : init?.headers;
      if (headers instanceof Headers) headers.forEach((v, k) => checkHeader(k, v));
      else if (headers && typeof headers === "object") {
        for (const [k, v] of Object.entries(headers)) checkHeader(k, v);
      }
      if (typeof init?.body === "string") checkBody(init.body);
      else if (input instanceof Request) input.clone().text().then(checkBody).catch(() => {});
    } catch {}
    return origFetch.apply(this, arguments);
  };

  console.log("已读取账号:", user.email || user.uid, "-> 请在页面随便上传一张图片触发一次检测...");
})();`;
