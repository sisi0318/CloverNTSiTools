import type { Cleanup, CloverVueInstance } from "clover:renderer";
import type { ShortVideoStatusEventPayload, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { vue, webpack } from "clover:renderer";
import { siToolsApi } from "../bridge-client";

const SUPPORTED_EXT_RE = /\.(?:mp4|m4v)$/i;
const BYPASS_TTL_MS = 4_000;
const COMPLETED_VIDEO_TTL_MS = 5 * 60_000;
const MAX_COMPLETED_VIDEOS = 96;

interface CompletedVideoRecord {
    sendStatus: number;
    at: number;
}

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
    private stopVideoHook: Cleanup | null = null;
    private unsubStatus: (() => void) | null = null;
    private statusSubGen = 0;
    private boundPointerDown: ((ev: PointerEvent) => void) | null = null;
    private readonly mountedVideos = new Map<number, CloverVueInstance>();
    private readonly completedVideos = new Map<string, CompletedVideoRecord>();
    private readonly pendingSweepTimers = new Set<number>();

    init(config: SiToolsConfig): void {
        this.applyConfig(config);
    }

    onConfigChange(next: SiToolsConfig): void {
        this.applyConfig(next);
    }

    dispose(): void {
        this.enabled = false;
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

        // 监控 QQNT 的 VideoElement Vue 组件：
        // PC 端 VideoElement 未监听上传完成事件且未 watch sendStatus，
        // 在发送完成（sendStatus=2）后进度圈会停留在 99% 直至切换会话重载；
        // 这里结合组件 updated 生命周期与主进程 onMsgInfoListUpdate 推送实时将其切换为 MediaStatus/success。
        if (!this.stopVideoHook) {
            this.stopVideoHook = vue.onComponent(
                {
                    where: inst => {
                        const proxy = inst.proxy;
                        return Boolean(
                            proxy
                            && typeof proxy.setInitialStatus === "function"
                            && typeof proxy.openVideo === "function"
                            && typeof proxy.onDownloadComplete === "function",
                        );
                    },
                    label: "SiTools.VideoElementProgressFix",
                },
                {
                    mounted: inst => {
                        this.pruneStaleVideos();
                        const uid = inst.uid;
                        this.mountedVideos.set(uid, inst);
                        this.syncVideoInstance(inst);
                        return () => {
                            if (this.mountedVideos.get(uid) === inst) {
                                this.mountedVideos.delete(uid);
                            }
                        };
                    },
                    updated: inst => {
                        this.syncVideoInstance(inst);
                    },
                    unmounted: inst => {
                        this.mountedVideos.delete(inst.uid);
                    },
                },
            );
        }

        if (!this.unsubStatus) {
            const gen = ++this.statusSubGen;
            void siToolsApi
                .subscribeShortVideoStatus(ev => {
                    if (gen !== this.statusSubGen || !this.enabled) {
                        return;
                    }
                    this.handleStatusEvent(ev);
                })
                .then(unsub => {
                    if (gen !== this.statusSubGen || !this.enabled) {
                        unsub();
                    }
                    else {
                        this.unsubStatus = unsub;
                    }
                })
                .catch(() => undefined);
        }
    }

    private recordCompletedVideo(ev: ShortVideoStatusEventPayload): void {
        const now = Date.now();
        const rec: CompletedVideoRecord = { sendStatus: ev.sendStatus, at: now };
        if (ev.msgId) {
            this.completedVideos.set(`msg:${ev.msgId}`, rec);
        }
        if (ev.elementId) {
            this.completedVideos.set(`el:${ev.elementId}`, rec);
        }
        if (ev.videoMd5) {
            this.completedVideos.set(`md5:${ev.videoMd5.toLowerCase()}`, rec);
        }
        if (this.completedVideos.size > MAX_COMPLETED_VIDEOS) {
            for (const [k, v] of this.completedVideos) {
                if (now - v.at > COMPLETED_VIDEO_TTL_MS || this.completedVideos.size > MAX_COMPLETED_VIDEOS) {
                    this.completedVideos.delete(k);
                }
            }
        }
    }

    private lookupCompletedStatus(msgId: string, elementId: string, videoMd5: string): number | null {
        const now = Date.now();
        for (const key of [
            msgId ? `msg:${msgId}` : "",
            elementId ? `el:${elementId}` : "",
            videoMd5 ? `md5:${videoMd5.toLowerCase()}` : "",
        ]) {
            if (!key) {
                continue;
            }
            const rec = this.completedVideos.get(key);
            if (!rec) {
                continue;
            }
            if (now - rec.at > COMPLETED_VIDEO_TTL_MS) {
                this.completedVideos.delete(key);
                continue;
            }
            return rec.sendStatus;
        }
        return null;
    }

    private handleStatusEvent(ev: ShortVideoStatusEventPayload): void {
        this.recordCompletedVideo(ev);
        this.sweepMountedVideos();
        // 兜底覆盖 NTKernel 晚于 onMsgInfoListUpdate 到达的尾包 99% 进度事件
        for (const delay of [150, 450]) {
            const tid = window.setTimeout(() => {
                this.pendingSweepTimers.delete(tid);
                if (this.enabled) {
                    this.sweepMountedVideos();
                }
            }, delay);
            this.pendingSweepTimers.add(tid);
        }
    }

    private isVideoInstanceStale(inst: CloverVueInstance): boolean {
        const raw = inst.raw as { isUnmounted?: boolean } | null | undefined;
        if (raw?.isUnmounted) {
            return true;
        }
        const el = inst.el;
        return Boolean(el && !el.isConnected);
    }

    private pruneStaleVideos(): void {
        for (const [uid, inst] of [...this.mountedVideos.entries()]) {
            if (this.isVideoInstanceStale(inst)) {
                this.mountedVideos.delete(uid);
            }
        }
    }

    private sweepMountedVideos(): void {
        for (const [uid, inst] of [...this.mountedVideos.entries()]) {
            if (this.isVideoInstanceStale(inst)) {
                this.mountedVideos.delete(uid);
                continue;
            }
            this.syncVideoInstance(inst);
        }
    }

    private syncVideoInstance(inst: CloverVueInstance): void {
        const proxy = inst.proxy;
        if (!proxy) {
            return;
        }
        try {
            const status = typeof proxy.status === "string" ? proxy.status : "";
            if (status !== "MediaStatus/uploading" && status !== "MediaStatus/downloading") {
                return;
            }

            const msgId = typeof proxy.msgId === "string" || typeof proxy.msgId === "number"
                ? String(proxy.msgId)
                : "";
            const rawEl = isRecord(proxy.msgElement) ? proxy.msgElement : null;
            const elementId = rawEl && (typeof rawEl.elementId === "string" || typeof rawEl.elementId === "number")
                ? String(rawEl.elementId)
                : "";
            const videoData = isRecord(proxy.videoData)
                ? proxy.videoData
                : (rawEl && isRecord(rawEl.videoElement) ? rawEl.videoElement : null);
            const videoMd5 = videoData && typeof videoData.videoMd5 === "string"
                ? videoData.videoMd5.trim().toLowerCase()
                : "";

            const trackedStatus = this.lookupCompletedStatus(msgId, elementId, videoMd5);
            const propSendStatus = Number(proxy.sendStatus);
            const effectiveSendStatus = trackedStatus !== null
                ? trackedStatus
                : (Number.isFinite(propSendStatus) ? propSendStatus : -1);

            if (effectiveSendStatus === 2) {
                const shouldClear = status === "MediaStatus/uploading" || trackedStatus === 2;
                if (shouldClear) {
                    proxy.status = "MediaStatus/success";
                    proxy.progress = 0;
                    inst.forceUpdate();
                }
                return;
            }

            if (effectiveSendStatus === 0 && (status === "MediaStatus/uploading" || trackedStatus === 0)) {
                proxy.status = "MediaStatus/failed";
                proxy.progress = 0;
                inst.forceUpdate();
            }
        }
        catch {}
    }

    private stopAll(): void {
        this.statusSubGen += 1;
        this.stopCalcPatch?.();
        this.stopCalcPatch = null;
        this.stopOnlinePatch?.();
        this.stopOnlinePatch = null;
        this.stopVideoHook?.();
        this.stopVideoHook = null;
        this.unsubStatus?.();
        this.unsubStatus = null;
        for (const tid of this.pendingSweepTimers) {
            window.clearTimeout(tid);
        }
        this.pendingSweepTimers.clear();
        this.mountedVideos.clear();
        this.completedVideos.clear();
        if (this.boundPointerDown) {
            document.removeEventListener("pointerdown", this.boundPointerDown, true);
            this.boundPointerDown = null;
        }
        this.bypassUntil = 0;
    }
}
