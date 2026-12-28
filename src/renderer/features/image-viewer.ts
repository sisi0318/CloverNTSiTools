import type { ImageViewerConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { DEFAULT_CONFIG } from "../../shared";
import { siToolsApi } from "../bridge-client";

const BYPASS_THROTTLE_MS = 400;

/**
 * 第三方图片查看器渲染层辅助模块：
 * 当用户开启「按住 Shift 临时使用原版查看器」时，在捕获阶段检测 Shift + 左键点击，
 * 通知主进程本次放行 `BusinessApi/openMediaViewer`，方便随时使用 QQ 内置 OCR / 翻译 / 扫码。
 */
export class ImageViewerRendererFeature implements RendererFeature {
    readonly id = "image-viewer";

    private config: ImageViewerConfig = structuredClone(DEFAULT_CONFIG.imageViewer);
    private disposed = false;
    private listening = false;
    private lastBypassAt = 0;

    private readonly handlePointerDown = (ev: MouseEvent): void => {
        if (this.disposed || !this.config.enabled || !this.config.shiftBypass) {
            return;
        }
        if (!ev.shiftKey || ev.button !== 0) {
            return;
        }
        if (
            !(ev.target instanceof Element)
            || !ev.target.closest("img, video, canvas, .image, .pic-element, .message-content, .msg-content-container, .ark-view-message, .feed-detail__content-photo, .img-wrapper")
        ) {
            return;
        }
        const now = Date.now();
        if (now - this.lastBypassAt < BYPASS_THROTTLE_MS) {
            return;
        }
        this.lastBypassAt = now;
        void siToolsApi.bypassImageViewerOnce().catch(() => {});
    };

    init(config: SiToolsConfig): void {
        this.config = structuredClone(config.imageViewer);
        this.syncListener();
    }

    onConfigChange(next: SiToolsConfig, prev: SiToolsConfig): void {
        if (
            next.imageViewer.enabled === prev.imageViewer.enabled
            && next.imageViewer.shiftBypass === prev.imageViewer.shiftBypass
        ) {
            this.config = structuredClone(next.imageViewer);
            return;
        }
        this.config = structuredClone(next.imageViewer);
        this.syncListener();
    }

    dispose(): void {
        this.disposed = true;
        this.detachListener();
    }

    private syncListener(): void {
        if (this.disposed) {
            return;
        }
        const need = Boolean(this.config.enabled && this.config.shiftBypass);
        if (need && !this.listening) {
            document.addEventListener("pointerdown", this.handlePointerDown, true);
            this.listening = true;
        }
        else if (!need && this.listening) {
            this.detachListener();
        }
    }

    private detachListener(): void {
        if (!this.listening) {
            return;
        }
        document.removeEventListener("pointerdown", this.handlePointerDown, true);
        this.listening = false;
    }
}
