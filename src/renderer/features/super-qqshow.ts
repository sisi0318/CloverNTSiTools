import type { Cleanup, CloverMenuItem } from "clover:renderer";
import type { SiToolsConfig, SuperQQShowConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { chat, page } from "clover:renderer";
import { DEFAULT_CONFIG } from "../../shared";
import { SuperQQShowAioAvatarReplacer } from "../super-qqshow/aio-avatar-replacer";
import {
    extractAvatarTargetFromMemberElement,
    extractAvatarTargetFromMessage,
} from "../ui/avatar-target";
import { SuperQQShowDialog } from "../ui/super-qqshow-dialog";

const MENU_ITEM_ID = "clovernt-sitools:super-qqshow";
const SIDEBAR_NAV_SELECTOR = ".sidebar .nav.sidebar__nav, .sidebar .nav";

const MENU_ICON_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.2" r="2.4"/><path d="M3.6 13.4c.6-2.4 2.2-3.7 4.4-3.7s3.8 1.3 4.4 3.7"/><path d="M12.6 2.2l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z" fill="currentColor" stroke="none"/></svg>`;
const NAV_ICON_SVG = `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.6"/><path d="M5.5 19.5c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M18.4 4.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill="currentColor" stroke="none"/></svg>`;

export class SuperQQShowRendererFeature implements RendererFeature {
    readonly id = "super-qqshow";

    private config: SuperQQShowConfig = structuredClone(DEFAULT_CONFIG.superQQShow);
    private dialog: SuperQQShowDialog | null = null;
    private aioAvatarReplacer: SuperQQShowAioAvatarReplacer | null = null;
    private stopAvatarMenu: Cleanup | null = null;
    private navBtn: HTMLButtonElement | null = null;
    private observer: MutationObserver | null = null;
    private observerTarget: Node | null = null;
    private rafId = 0;
    private disposed = false;

    init(config: SiToolsConfig): void {
        this.config = config.superQQShow;
        this.aioAvatarReplacer = new SuperQQShowAioAvatarReplacer(payload => {
            if (!this.config.enabled || !this.config.clickChatAvatarToOpen) {
                return;
            }
            this.dialog?.open({
                targetUin: payload.targetUin,
                targetUid: payload.targetUid,
                displayName: payload.displayName,
                groupId: payload.groupId,
                openNativeProfile: payload.openNativeProfile,
            });
        });
        this.dialog = new SuperQQShowDialog(
            this.config,
            open => {
                this.syncNavActive(open);
            },
            uin => Boolean(this.aioAvatarReplacer?.openNativeProfileForUin(uin)),
        );
        this.dialog.ensureStyle();

        this.stopAvatarMenu = chat.registerMenu(
            "avatar",
            ({ el, message }): CloverMenuItem | null => {
                if (!this.config.enabled || !this.config.avatarContextMenu) {
                    return null;
                }
                let target = extractAvatarTargetFromMessage(message, {
                    groupOnly: false,
                });
                if (!target) {
                    target = extractAvatarTargetFromMemberElement(el);
                }
                if (!target) {
                    return null;
                }
                const resolved = target;
                return {
                    id: MENU_ITEM_ID,
                    label: "查看 2D QQ 秀",
                    icon: MENU_ICON_SVG,
                    onClick: () => {
                        this.dialog?.open({
                            targetUin: resolved.targetUin,
                            targetUid: resolved.targetUid,
                            displayName: resolved.displayName,
                            groupId: resolved.groupId,
                        });
                    },
                };
            },
        );

        this.syncSidebarButton();
        this.syncAioAvatarReplacer();
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.superQQShow;
        this.dialog?.updateConfig(next.superQQShow);
        if (!next.superQQShow.enabled) {
            this.dialog?.close();
        }
        this.syncSidebarButton();
        this.syncAioAvatarReplacer();
    }

    openForTarget(target?: { targetUin?: string; targetUid?: string; displayName?: string }): void {
        if (!this.config.enabled) {
            return;
        }
        this.dialog?.open(target);
    }

    dispose(): void {
        this.disposed = true;
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.observer?.disconnect();
        this.observer = null;
        this.observerTarget = null;
        this.stopAvatarMenu?.();
        this.stopAvatarMenu = null;
        this.navBtn?.remove();
        this.navBtn = null;
        this.aioAvatarReplacer?.dispose();
        this.aioAvatarReplacer = null;
        this.dialog?.dispose();
        this.dialog = null;
    }

    private syncAioAvatarReplacer(): void {
        if (!this.aioAvatarReplacer) {
            return;
        }
        this.aioAvatarReplacer.setAnimateEnabled(this.config.animateChatAvatar);
        this.aioAvatarReplacer.setClickToOpenEnabled(this.config.clickChatAvatarToOpen);
        if (this.config.enabled && this.config.replaceChatAvatar) {
            this.aioAvatarReplacer.start();
        }
        else {
            this.aioAvatarReplacer.stop();
        }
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

    private startObserver(target: Node = document.body): void {
        if (!target) {
            return;
        }
        if (this.observer && this.observerTarget === target) {
            return;
        }
        this.observer?.disconnect();
        this.observerTarget = target;
        this.observer = new MutationObserver(() => {
            if (this.disposed || this.rafId) {
                return;
            }
            const shouldMount = Boolean(
                page.info().kind === "main"
                && this.config.enabled
                && this.config.sidebarButton,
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
        this.observer.observe(target, { childList: true, subtree: true });
    }

    private stopObserver(): void {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.observer?.disconnect();
        this.observer = null;
        this.observerTarget = null;
    }

    private syncSidebarButton(): void {
        const shouldMount = Boolean(
            page.info().kind === "main"
            && this.config.enabled
            && this.config.sidebarButton,
        );
        if (!shouldMount) {
            this.stopObserver();
            this.navBtn?.remove();
            this.navBtn = null;
            return;
        }

        const sidebar = document.querySelector<HTMLElement>(".sidebar");
        const nav = document.querySelector<HTMLElement>(SIDEBAR_NAV_SELECTOR);
        if (!nav) {
            if (document.body) {
                this.startObserver(document.body);
            }
            return;
        }
        // 找到 .sidebar 后收缩观察范围，避免在 document.body 上响应每条聊天消息的 DOM 变更
        if (sidebar) {
            this.startObserver(sidebar);
        }

        if (this.navBtn && this.navBtn.isConnected && nav.contains(this.navBtn)) {
            this.syncNavActive(Boolean(this.dialog?.isOpen()));
            return;
        }

        this.navBtn?.remove();
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sitools-sqs-nav-btn";
        btn.dataset.cloverFolderItem = "1";
        btn.dataset.sitoolsSuperQqshowEntry = "1";
        btn.title = "新版 2D QQ 秀 (Spine 4.2 实时动效)";
        btn.setAttribute("aria-label", "2D QQ 秀");

        const iconSpan = document.createElement("span");
        iconSpan.className = "sitools-sqs-nav-btn__icon";
        iconSpan.innerHTML = NAV_ICON_SVG;

        const labelSpan = document.createElement("span");
        labelSpan.className = "sitools-sqs-nav-btn__label";
        labelSpan.textContent = "QQ秀";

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
