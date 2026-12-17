import type { Cleanup } from "clover:renderer";
import type { SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { webpack } from "clover:renderer";
import { siToolsApi } from "../bridge-client";

const SUPPORTED_EXT_RE = /\.(?:mp4|m4v)$/i;
const BYPASS_TTL_MS = 4_000;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEligibleVideoItem(item: unknown, maxSizeBytes: number): boolean {
    if (!isRecord(item)) {
        return false;
    }
    if (item.isDirectory === true || item.folderId) {
        return false;
    }
    const rawPath = typeof item.path === "string"
        ? item.path
        : typeof item.filePath === "string"
            ? item.filePath
            : typeof item.name === "string"
                ? item.name
                : "";
    if (!rawPath || !SUPPORTED_EXT_RE.test(rawPath.trim())) {
        return false;
    }
    const size = Number(item.size ?? item.fileSize ?? 0);
    if (Number.isFinite(size) && size > maxSizeBytes) {
        return false;
    }
    return true;
}

function stripOnlineTypeForEligibleVideos(
    items: unknown,
    maxSizeBytes: number,
): unknown {
    if (!Array.isArray(items)) {
        return items;
    }
    for (const item of items) {
        if (isRecord(item) && isEligibleVideoItem(item, maxSizeBytes) && "onlineType" in item) {
            delete item.onlineType;
        }
    }
    return items;
}

/**
 * 渲染进程发视频优先小视频配合层：
 * - 在私聊对方在线场景下，避免 QQNT 把符合条件的 MP4 视频强制转成在线文件（onlineType）或闪传弹窗，
 *   统一经由标准 `sendMsg` 通道交给主进程转为原生小视频发送
 * - 支持按住 `Shift` 点击发送按钮临时以原文件发送一次
 */
export class ShortVideoRendererFeature implements RendererFeature {
    readonly id = "short-video";

    private enabled = false;
    private maxSizeBytes = 100 * 1024 * 1024;
    private bypassUntil = 0;
    private stopCalcPatch: Cleanup | null = null;
    private stopOnlinePatch: Cleanup | null = null;
    private boundPointerDown: ((ev: PointerEvent) => void) | null = null;

    init(config: SiToolsConfig): void {
        this.applyConfig(config);
    }

    onConfigChange(next: SiToolsConfig): void {
        this.applyConfig(next);
    }

    dispose(): void {
        this.stopAll();
    }

    private applyConfig(config: SiToolsConfig): void {
        const mt = config.mediaTools;
        this.maxSizeBytes = Math.max(5, Math.min(500, Math.trunc(mt.shortVideoMaxSizeMB || 100))) * 1024 * 1024;
        const nextEnabled = mt.enabled && mt.preferShortVideo;
        if (nextEnabled === this.enabled) {
            return;
        }
        this.enabled = nextEnabled;
        if (nextEnabled) {
            this.startAll();
        }
        else {
            this.stopAll();
        }
    }

    private isActiveNow(): boolean {
        if (!this.enabled) {
            return false;
        }
        return Date.now() >= this.bypassUntil;
    }

    private startAll(): void {
        const target = {
            proto: [
                "calcSendFileType",
                "convertMsgFileItemToOnlineFilesIfNeed",
                "sendOnlineFileMsg",
            ] as const,
            label: "SiTools.MessageSendService",
        };

        if (!this.stopCalcPatch) {
            this.stopCalcPatch = webpack.patchProto(
                target,
                "calcSendFileType",
                orig => {
                    const selfFeature = this;
                    return function (this: unknown, items: unknown, ...rest: unknown[]) {
                        if (
                            selfFeature.isActiveNow()
                            && Array.isArray(items)
                            && items.length > 0
                            && items.every(item => isEligibleVideoItem(item, selfFeature.maxSizeBytes))
                        ) {
                            return Promise.resolve("normal");
                        }
                        return orig.call(this, items, ...rest);
                    };
                },
            );
        }

        if (!this.stopOnlinePatch) {
            this.stopOnlinePatch = webpack.patchProto(
                target,
                "convertMsgFileItemToOnlineFilesIfNeed",
                orig => {
                    const selfFeature = this;
                    return function (this: unknown, items: unknown, ...rest: unknown[]) {
                        const result = orig.call(this, items, ...rest);
                        if (!selfFeature.isActiveNow()) {
                            return result;
                        }
                        if (result && typeof (result as PromiseLike<unknown>).then === "function") {
                            return (result as Promise<unknown>).then(resolved =>
                                stripOnlineTypeForEligibleVideos(resolved, selfFeature.maxSizeBytes),
                            );
                        }
                        return stripOnlineTypeForEligibleVideos(result, selfFeature.maxSizeBytes);
                    };
                },
            );
        }

        if (!this.boundPointerDown) {
            this.boundPointerDown = (ev: PointerEvent) => {
                if (!this.enabled || !ev.shiftKey || ev.button !== 0) {
                    return;
                }
                const el = ev.target instanceof Element ? ev.target : null;
                if (!el?.closest(".send-btn-wrap")) {
                    return;
                }
                this.bypassUntil = Date.now() + BYPASS_TTL_MS;
                void siToolsApi.bypassShortVideoOnce().catch(() => undefined);
            };
            document.addEventListener("pointerdown", this.boundPointerDown, true);
        }
    }

    private stopAll(): void {
        this.stopCalcPatch?.();
        this.stopCalcPatch = null;
        this.stopOnlinePatch?.();
        this.stopOnlinePatch = null;
        if (this.boundPointerDown) {
            document.removeEventListener("pointerdown", this.boundPointerDown, true);
            this.boundPointerDown = null;
        }
        this.bypassUntil = 0;
    }
}
