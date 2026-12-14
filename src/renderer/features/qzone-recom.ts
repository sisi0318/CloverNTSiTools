import type { SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { QzoneRecomDialog } from "../ui/qzone-recom-dialog";

const SIDEBAR_NAV_SELECTOR = ".sidebar .nav.sidebar__nav, .sidebar .nav";

const QZONE_RECOM_NAV_SVG = `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.45 5.15 5.68.78-4.12 3.98.99 5.65L12 16.05l-5 2.71.99-5.65-4.12-3.98 5.68-.78L12 3.2z"/></svg>`;

export class QzoneRecomRendererFeature implements RendererFeature {
    readonly id = "qzone-recom";

    private config!: SiToolsConfig;
    private dialog: QzoneRecomDialog | null = null;
    private navBtn: HTMLButtonElement | null = null;
    private observer: MutationObserver | null = null;
    private rafId = 0;
    private disposed = false;

    private readonly onKeyDown = (e: KeyboardEvent): void => {
        if (!this.config?.qzoneRecom.enabled) {
            return;
        }
        if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === "q") {
            const active = document.activeElement;
            if (
                active instanceof HTMLInputElement
                || active instanceof HTMLTextAreaElement
                || (active instanceof HTMLElement && active.isContentEditable)
            ) {
                return;
            }
            e.preventDefault();
            this.dialog?.toggle();
        }
    };

    init(config: SiToolsConfig): void {
        this.config = config;
        this.dialog = new QzoneRecomDialog(config.qzoneRecom, open => {
            this.syncNavActive(open);
        });
        this.dialog.ensureStyle();
        window.addEventListener("keydown", this.onKeyDown, true);
        this.startObserver();
        this.syncSidebarButton();
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next;
        this.dialog?.updateConfig(next.qzoneRecom);
        if (!next.qzoneRecom.enabled) {
            this.dialog?.close();
        }
        this.syncSidebarButton();
    }

    open(): void {
        if (!this.config?.qzoneRecom.enabled) {
            return;
        }
        this.dialog?.open();
    }

    dispose(): void {
        this.disposed = true;
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.observer?.disconnect();
        this.observer = null;
        window.removeEventListener("keydown", this.onKeyDown, true);
        this.navBtn?.remove();
        this.navBtn = null;
        this.dialog?.dispose();
        this.dialog = null;
    }

    private syncNavActive(open: boolean): void {
        if (!this.navBtn) {
            return;
        }
        if (open) {
            this.navBtn.dataset.folderActive = "true";
        }
        else {
            delete this.navBtn.dataset.folderActive;
        }
    }

    private startObserver(): void {
        if (this.observer || !document.body) {
            return;
        }
        this.observer = new MutationObserver(() => {
            if (this.disposed || this.rafId) {
                return;
            }
            const shouldMount = Boolean(
                this.config?.qzoneRecom.enabled && this.config?.qzoneRecom.sidebarButton,
            );
            if (shouldMount && this.navBtn && this.navBtn.isConnected) {
                return;
            }
            if (!shouldMount && !this.navBtn) {
                return;
            }
            this.rafId = requestAnimationFrame(() => {
                this.rafId = 0;
                if (!this.disposed) {
                    this.syncSidebarButton();
                }
            });
        });
        this.observer.observe(document.body, { childList: true, subtree: true });
    }

    private syncSidebarButton(): void {
        const shouldMount = Boolean(
            this.config?.qzoneRecom.enabled && this.config?.qzoneRecom.sidebarButton,
        );
        if (!shouldMount) {
            this.navBtn?.remove();
            this.navBtn = null;
            return;
        }

        const nav = document.querySelector<HTMLElement>(SIDEBAR_NAV_SELECTOR);
        if (!nav) {
            return;
        }

        if (this.navBtn && this.navBtn.isConnected && nav.contains(this.navBtn)) {
            this.syncNavActive(Boolean(this.dialog?.isOpen()));
            return;
        }

        this.navBtn?.remove();
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sitools-qzone-nav-btn";
        btn.dataset.cloverFolderItem = "1";
        btn.dataset.sitoolsQzoneEntry = "1";
        btn.title = "空友爱看 (Alt+Q)";
        btn.setAttribute("aria-label", "空友爱看");

        const iconSpan = document.createElement("span");
        iconSpan.className = "sitools-qzone-nav-btn__icon";
        iconSpan.innerHTML = QZONE_RECOM_NAV_SVG;

        const labelSpan = document.createElement("span");
        labelSpan.className = "sitools-qzone-nav-btn__label";
        labelSpan.textContent = "空友爱看";

        btn.append(iconSpan, labelSpan);
        btn.addEventListener("click", e => {
            e.preventDefault();
            e.stopPropagation();
            this.dialog?.toggle();
        });

        nav.append(btn);
        this.navBtn = btn;
        this.syncNavActive(Boolean(this.dialog?.isOpen()));
    }
}
