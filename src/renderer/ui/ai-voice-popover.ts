import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import type { AiVoiceCategory, AiVoiceCharacter, AiVoiceChatType } from "../../shared";

import { dom, ui } from "clover:renderer";
import { rendererLog, siToolsApi } from "../bridge-client";
import { resolveCurrentChatPeer } from "./current-peer";

const STYLE_ID = "clovernt-sitools-ai-voice-popover-styles";
const LAST_CHAR_STORAGE_KEY = "clovernt-sitools:last-ai-voice-char";

const TOOLBAR_GROUP_SELECTOR
    = ".func-bar-native.func-bar-shortcuts:first-child, .chat-func-bar__left, .func-bar-native:first-child";

const AI_VOICE_ICON_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="7.1" y="2.8" width="5.8" height="9.2" rx="2.9" stroke="currentColor" stroke-width="1.45"/><path d="M4.6 9.5C4.6 12.48 7.02 14.9 10 14.9C12.98 14.9 15.4 12.48 15.4 9.5" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M10 14.9V17.4M7.6 17.4H12.4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M16.2 3.2L16.7 4.5L18 5L16.7 5.5L16.2 6.8L15.7 5.5L14.4 5L15.7 4.5L16.2 3.2Z" fill="currentColor"/></svg>`;

const REFRESH_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3M13.2 2.8V5.6H10.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const PLAY_SVG = `<svg viewBox="0 0 14 14" width="12" height="12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M4.2 2.8L11.2 7L4.2 11.2V2.8Z" fill="currentColor"/></svg>`;

const STOP_SVG = `<svg viewBox="0 0 14 14" width="12" height="12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.2" fill="currentColor"/></svg>`;

const AI_VOICE_CSS = `
.sitools-aivoice-bar-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.sitools-aivoice-bar-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--icon_primary, rgba(0, 0, 0, 0.78));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-aivoice-bar-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-aivoice-bar-btn {
    color: var(--icon_primary, rgba(255, 255, 255, 0.8));
}

body[q-theme="dark"] .sitools-aivoice-bar-btn:hover {
    background: var(--overlay_hover, rgba(255, 255, 255, 0.09));
}

.sitools-aivoice-bar-btn svg {
    width: 20px;
    height: 20px;
    display: block;
}

.sitools-aivoice-popover[popover] {
    padding: 0;
    border: var(--border_secondary, 1px solid rgba(0, 0, 0, 0.06));
    border-radius: 16px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 92%, transparent));
    background-clip: padding-box;
    -webkit-backdrop-filter: blur(28px) saturate(180%);
    backdrop-filter: blur(28px) saturate(180%);
    color: var(--text_primary, #000000);
    box-shadow:
        var(--shadow_bg_middle_secondary, 0 14px 36px rgba(0, 0, 0, 0.14)),
        0 2px 8px rgba(0, 0, 0, 0.05),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.88));
    width: min(392px, calc(100vw - 24px));
    max-height: min(472px, calc(100vh - 96px));
    overflow: hidden;
    box-sizing: border-box;
    font-family: inherit;
    transform-origin: bottom left;
}

@keyframes sitools-aivoice-pop-in {
    from {
        opacity: 0;
        transform: translateY(6px) scale(0.97);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

.sitools-aivoice-popover[popover]:is(:popover-open, .\\:popover-open) {
    display: flex;
    flex-direction: column;
    animation: sitools-aivoice-pop-in 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.05);
}

@supports not selector(:popover-open) {
    .sitools-aivoice-popover[popover]:not(.\\:popover-open) {
        display: none;
    }
}

@supports (position-area: block-start) {
    .sitools-aivoice-popover[popover] {
        inset: auto;
        margin: 0 0 10px 0;
        position-area: block-start span-inline-end;
        position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
    }
}

body[q-theme="dark"] .sitools-aivoice-popover[popover],
body.q-theme-tokens-dark .sitools-aivoice-popover[popover] {
    background: color-mix(in srgb, var(--bg_top_light, #24262b) 92%, transparent);
    color: var(--text_primary, rgba(255, 255, 255, 0.92));
    border-color: rgba(255, 255, 255, 0.12);
    box-shadow:
        0 18px 44px rgba(0, 0, 0, 0.52),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
}

.sitools-aivoice__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px 10px;
    border-bottom: 1px solid rgba(0, 0, 0, 0.07);
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-aivoice__header {
    border-bottom-color: rgba(255, 255, 255, 0.09);
}

.sitools-aivoice__title {
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
}

.sitools-aivoice__controls {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.sitools-aivoice__seg {
    display: inline-flex;
    padding: 2px;
    border-radius: 7px;
    background: rgba(0, 0, 0, 0.06);
}

body[q-theme="dark"] .sitools-aivoice__seg {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-aivoice__seg-btn {
    border: none;
    border-radius: 5px;
    padding: 3px 9px;
    font-size: 12px;
    line-height: 16px;
    background: transparent;
    color: var(--text_secondary, rgba(0, 0, 0, 0.6));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-aivoice__seg-btn.is-active {
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #000000);
    font-weight: 500;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

body[q-theme="dark"] .sitools-aivoice__seg-btn {
    color: rgba(255, 255, 255, 0.65);
}

body[q-theme="dark"] .sitools-aivoice__seg-btn.is-active {
    background: rgba(255, 255, 255, 0.16);
    color: rgba(255, 255, 255, 0.94);
}

.sitools-aivoice__icon-btn {
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text_secondary, rgba(0, 0, 0, 0.6));
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-aivoice__icon-btn:hover {
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_primary, #000000);
}

body[q-theme="dark"] .sitools-aivoice__icon-btn {
    color: rgba(255, 255, 255, 0.65);
}

body[q-theme="dark"] .sitools-aivoice__icon-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.92);
}

.sitools-aivoice__cats {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px 4px;
    overflow-x: auto;
    scrollbar-width: none;
    flex-shrink: 0;
}

.sitools-aivoice__cats::-webkit-scrollbar {
    display: none;
}

.sitools-aivoice__cat {
    border: none;
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 12px;
    line-height: 18px;
    white-space: nowrap;
    background: rgba(0, 0, 0, 0.05);
    color: var(--text_secondary, rgba(0, 0, 0, 0.68));
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-aivoice__cat:hover {
    background: rgba(0, 0, 0, 0.09);
}

.sitools-aivoice__cat.is-active {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

body[q-theme="dark"] .sitools-aivoice__cat {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.75);
}

body[q-theme="dark"] .sitools-aivoice__cat.is-active {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

.sitools-aivoice__list {
    --sitools-scrollbar-thumb: color-mix(in srgb, var(--text_primary, #000000) 24%, transparent);
    --sitools-scrollbar-track: transparent;
    flex: 1 1 auto;
    min-height: 112px;
    max-height: 224px;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 8px 14px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    align-content: start;
    scrollbar-width: thin;
    scrollbar-color: var(--sitools-scrollbar-thumb) var(--sitools-scrollbar-track);
}

.sitools-aivoice__state {
    grid-column: 1 / -1;
    padding: 28px 12px;
    text-align: center;
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--text_secondary, rgba(0, 0, 0, 0.52));
}

body[q-theme="dark"] .sitools-aivoice__state {
    color: rgba(255, 255, 255, 0.56);
}

.sitools-aivoice__state.is-error {
    color: var(--feedback_error, #e5483b);
}

.sitools-aivoice__char {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 7px 8px 7px 10px;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.08);
    background: rgba(255, 255, 255, 0.6);
    color: inherit;
    cursor: pointer;
    box-sizing: border-box;
    min-width: 0;
    transition: border-color 0.14s ease, background-color 0.14s ease;
}

.sitools-aivoice__char:hover {
    background: rgba(255, 255, 255, 0.9);
    border-color: rgba(0, 0, 0, 0.16);
}

.sitools-aivoice__char.is-selected {
    border-color: var(--brand_standard, #0099ff);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, transparent);
}

body[q-theme="dark"] .sitools-aivoice__char {
    border-color: rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.05);
}

body[q-theme="dark"] .sitools-aivoice__char:hover {
    background: rgba(255, 255, 255, 0.09);
}

body[q-theme="dark"] .sitools-aivoice__char.is-selected {
    border-color: var(--brand_standard, #0099ff);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 20%, transparent);
}

.sitools-aivoice__char-name {
    font-size: 12.5px;
    line-height: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1 1 auto;
    min-width: 0;
    text-align: left;
}

.sitools-aivoice__preview {
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.06);
    color: var(--text_secondary, rgba(0, 0, 0, 0.7));
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-aivoice__preview:hover,
.sitools-aivoice__preview.is-playing {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}

body[q-theme="dark"] .sitools-aivoice__preview {
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.8);
}

.sitools-aivoice__composer {
    padding: 10px 14px 12px;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
}

body[q-theme="dark"] .sitools-aivoice__composer {
    border-top-color: rgba(255, 255, 255, 0.09);
}

.sitools-aivoice__input {
    width: 100%;
    min-height: 58px;
    max-height: 110px;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: rgba(255, 255, 255, 0.72);
    color: var(--text_primary, #000000);
    font-family: inherit;
    font-size: 13px;
    line-height: 1.45;
    resize: none;
    outline: none;
    box-sizing: border-box;
    transition: border-color 0.14s ease;
}

.sitools-aivoice__input:focus {
    border-color: var(--brand_standard, #0099ff);
}

body[q-theme="dark"] .sitools-aivoice__input {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.13);
    color: rgba(255, 255, 255, 0.92);
}

.sitools-aivoice__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.sitools-aivoice__picked {
    font-size: 12px;
    color: var(--text_secondary, rgba(0, 0, 0, 0.54));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
}

body[q-theme="dark"] .sitools-aivoice__picked {
    color: rgba(255, 255, 255, 0.56);
}

:where(.sitools-aivoice__send) {
    border: none;
    border-radius: 7px;
    padding: 6px 14px;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 18px;
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
    cursor: pointer;
}

.sitools-aivoice__send {
    flex-shrink: 0;
}
`;

let nextAiVoicePopoverSeq = 1;

function loadSavedCharacterId(): string {
    try {
        return window.localStorage.getItem(LAST_CHAR_STORAGE_KEY) || "";
    }
    catch {
        return "";
    }
}

function saveCharacterId(id: string): void {
    try {
        window.localStorage.setItem(LAST_CHAR_STORAGE_KEY, id);
    }
    catch {}
}

function positionPopoverFallback(
    trigger: HTMLElement,
    popover: HTMLElement,
): void {
    if (CSS.supports("position-area: block-start")) {
        return;
    }
    const rect = trigger.getBoundingClientRect();
    const popW = Math.min(392, window.innerWidth - 24);
    const popH = Math.min(440, window.innerHeight - 96);

    let left = rect.left;
    if (left + popW > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - popW - 12);
    }
    let top = rect.top - popH - 10;
    if (top < 12) {
        top = Math.min(window.innerHeight - popH - 12, rect.bottom + 10);
    }

    popover.style.position = "fixed";
    popover.style.inset = "auto";
    popover.style.margin = "0";
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(Math.max(12, top))}px`;
}

function clearPopoverFallbackStyles(popover: HTMLElement): void {
    if (CSS.supports("position-area: block-start")) {
        return;
    }
    popover.style.position = "";
    popover.style.inset = "";
    popover.style.margin = "";
    popover.style.left = "";
    popover.style.top = "";
}

interface MountedAiVoiceSlot {
    wrapper: HTMLElement;
    cleanup: () => void;
}

export class ToolbarAiVoicePopoverController {
    private enabled = false;
    private aiVoiceEnabled = true;
    private customVoiceEnabled = false;
    private onOpenCustomVoice: (() => void) | null = null;
    private styleHandle: CloverStyleHandle | null = null;
    private stopObserve: Cleanup | null = null;
    private readonly slots = new Set<MountedAiVoiceSlot>();
    private previewAudio: HTMLAudioElement | null = null;
    private playingCharId = "";

    setAiVoiceEnabled(enabled: boolean): void {
        this.aiVoiceEnabled = enabled;
    }

    setCustomVoiceHandler(enabled: boolean, onOpen: () => void): void {
        this.customVoiceEnabled = enabled;
        this.onOpenCustomVoice = onOpen;
    }

    setEnabled(next: boolean): void {
        if (this.enabled === next) {
            return;
        }
        this.enabled = next;
        if (next) {
            this.start();
        }
        else {
            this.stop();
        }
    }

    dispose(): void {
        this.enabled = false;
        this.onOpenCustomVoice = null;
        this.stop();
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private stopPreview(): void {
        const audio = this.previewAudio;
        this.previewAudio = null;
        this.playingCharId = "";
        if (audio) {
            try {
                audio.pause();
                audio.removeAttribute("src");
                audio.load();
            }
            catch {}
        }
    }

    private ensureStyle(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(AI_VOICE_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild"],
            });
        }
    }

    private start(): void {
        this.ensureStyle();
        if (this.stopObserve) {
            return;
        }
        this.stopObserve = dom.observe(".chat-func-bar", barEl => {
            if (!this.enabled) {
                return;
            }
            const host
                = barEl.querySelector<HTMLElement>(TOOLBAR_GROUP_SELECTOR) ?? barEl;
            if (!host || host.querySelector(".sitools-aivoice-bar-icon")) {
                return;
            }
            const slot = this.mountSlot(host);
            this.slots.add(slot);
            return () => {
                slot.cleanup();
                this.slots.delete(slot);
            };
        });
    }

    private stop(): void {
        this.stopPreview();
        this.stopObserve?.();
        this.stopObserve = null;
        for (const slot of [...this.slots]) {
            slot.cleanup();
            this.slots.delete(slot);
        }
    }

    private mountSlot(host: HTMLElement): MountedAiVoiceSlot {
        const popoverId = `sitools-aivoice-popover-${nextAiVoicePopoverSeq++}`;
        const hasNativePopover = Object.hasOwn(HTMLElement.prototype, "popover");

        const wrapper = document.createElement("div");
        wrapper.className = "bar-icon sitools-aivoice-bar-icon";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "icon-item sitools-aivoice-bar-btn";
        button.title = "语音工具（群 AI 语音 / 本地音频直发语音条）";
        button.setAttribute("aria-label", "语音工具");
        if (hasNativePopover) {
            button.setAttribute("popovertarget", popoverId);
        }
        button.innerHTML = AI_VOICE_ICON_SVG;

        const popover = document.createElement("div");
        popover.id = popoverId;
        popover.className = "sitools-aivoice-popover";
        popover.setAttribute("popover", "auto");

        const header = document.createElement("div");
        header.className = "sitools-aivoice__header";
        const titleEl = document.createElement("span");
        titleEl.className = "sitools-aivoice__title";
        titleEl.textContent = "群 AI 语音";

        const controls = document.createElement("div");
        controls.className = "sitools-aivoice__controls";

        const seg = document.createElement("div");
        seg.className = "sitools-aivoice__seg";
        const voiceModeBtn = document.createElement("button");
        voiceModeBtn.type = "button";
        voiceModeBtn.className = "sitools-aivoice__seg-btn is-active";
        voiceModeBtn.textContent = "语音";
        const songModeBtn = document.createElement("button");
        songModeBtn.type = "button";
        songModeBtn.className = "sitools-aivoice__seg-btn";
        songModeBtn.textContent = "唱歌";
        seg.append(voiceModeBtn, songModeBtn);

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "sitools-aivoice__icon-btn";
        refreshBtn.title = "刷新音色列表";
        refreshBtn.setAttribute("aria-label", "刷新音色列表");
        refreshBtn.innerHTML = REFRESH_SVG;

        const customAudioBtn = document.createElement("button");
        customAudioBtn.type = "button";
        customAudioBtn.className = "sitools-aivoice__seg-btn";
        customAudioBtn.style.border = "1px solid var(--border_standard, rgba(0,0,0,0.12))";
        customAudioBtn.style.borderRadius = "6px";
        customAudioBtn.style.padding = "2px 8px";
        customAudioBtn.textContent = "本地音频";
        customAudioBtn.title = "发送本地 MP3/WAV/OGG/SILK 等音频为原生语音条（群聊/私聊通用）";
        customAudioBtn.addEventListener("click", () => {
            closePopover();
            this.onOpenCustomVoice?.();
        });

        controls.append(customAudioBtn, seg, refreshBtn);
        header.append(titleEl, controls);

        const catsEl = document.createElement("div");
        catsEl.className = "sitools-aivoice__cats";
        catsEl.hidden = true;

        const listEl = document.createElement("div");
        listEl.className = "sitools-aivoice__list";

        const composerEl = document.createElement("div");
        composerEl.className = "sitools-aivoice__composer";

        const textarea = document.createElement("textarea");
        textarea.className = "sitools-aivoice__input";
        textarea.placeholder = "输入想让 AI 念出的内容…（Enter 发送，Shift+Enter 换行）";
        textarea.maxLength = 200;

        const footer = document.createElement("div");
        footer.className = "sitools-aivoice__footer";

        const pickedEl = document.createElement("span");
        pickedEl.className = "sitools-aivoice__picked";
        pickedEl.textContent = "未选择音色";

        const sendBtn = document.createElement("button");
        sendBtn.type = "button";
        sendBtn.className = "q-button q-button--primary q-button--small sitools-aivoice__send";
        const sendSpan = document.createElement("span");
        sendSpan.className = "q-button__slot-warp";
        sendSpan.textContent = "发送语音";
        sendBtn.append(sendSpan);
        sendBtn.disabled = true;

        footer.append(pickedEl, sendBtn);
        composerEl.append(textarea, footer);
        popover.append(header, catsEl, listEl, composerEl);
        wrapper.append(button, popover);
        host.append(wrapper);

        let chatType: AiVoiceChatType = 1;
        let currentGroupId = "";
        let categories: AiVoiceCategory[] = [];
        let activeCategory = "全部";
        let selectedChar: AiVoiceCharacter | null = null;
        let loading = false;
        let sending = false;
        let loadSeq = 0;
        let focusRafId = 0;
        let slotDisposed = false;

        const clearClosedPopover = (): void => {
            loadSeq += 1;
            loading = false;
            if (focusRafId) {
                window.cancelAnimationFrame(focusRafId);
                focusRafId = 0;
            }
            this.stopPreview();
            clearPopoverFallbackStyles(popover);
            categories = [];
            catsEl.replaceChildren();
            listEl.replaceChildren();
        };

        const closePopover = (): void => {
            this.stopPreview();
            if (hasNativePopover && typeof popover.hidePopover === "function") {
                try {
                    popover.hidePopover();
                }
                catch {}
            }
            else {
                popover.classList.remove(":popover-open");
                clearClosedPopover();
            }
        };

        const syncSelectionAndPlayDom = (): void => {
            for (const card of listEl.querySelectorAll<HTMLElement>(".sitools-aivoice__char")) {
                const cid = card.dataset.charId ?? "";
                const isSelected = Boolean(selectedChar && cid === selectedChar.id);
                card.classList.toggle("is-selected", isSelected);
                card.setAttribute("aria-pressed", String(isSelected));
                const playBtn = card.querySelector<HTMLButtonElement>(".sitools-aivoice__preview");
                if (playBtn) {
                    const isPlaying = this.playingCharId === cid;
                    playBtn.classList.toggle("is-playing", isPlaying);
                    const charName = card.dataset.charName ?? "";
                    playBtn.title = isPlaying ? "停止试听" : `试听 ${charName}`;
                    playBtn.setAttribute("aria-label", playBtn.title);
                    playBtn.innerHTML = isPlaying ? STOP_SVG : PLAY_SVG;
                }
            }
            syncComposerState();
        };

        const syncComposerState = (): void => {
            const textOk = textarea.value.trim().length > 0;
            pickedEl.textContent = selectedChar
                ? `音色：${selectedChar.name}`
                : "未选择音色";
            sendSpan.textContent = sending ? "合成中…" : (chatType === 2 ? "发送唱段" : "发送语音");
            sendBtn.disabled = sending || !this.aiVoiceEnabled || !currentGroupId || !selectedChar || !textOk;
        };

        const renderCharacters = (errorMsg?: string): void => {
            voiceModeBtn.classList.toggle("is-active", chatType === 1);
            songModeBtn.classList.toggle("is-active", chatType === 2);

            customAudioBtn.hidden = !this.customVoiceEnabled;

            if (!this.aiVoiceEnabled || !currentGroupId) {
                catsEl.hidden = true;
                listEl.replaceChildren();
                const msg = document.createElement("div");
                msg.className = "sitools-aivoice__state";
                msg.textContent = !this.aiVoiceEnabled
                    ? "当前未开启群 AI 语音，可直接发送本地音频语音条"
                    : "AI 语音仅支持群聊，私聊可直接发送本地音频语音条";
                listEl.append(msg);
                if (this.customVoiceEnabled && this.onOpenCustomVoice) {
                    const cta = document.createElement("button");
                    cta.type = "button";
                    cta.className = "q-button q-button--primary q-button--small";
                    cta.style.margin = "8px auto 0";
                    cta.style.display = "block";
                    cta.textContent = "选择本地音频发语音条";
                    cta.addEventListener("click", () => {
                        closePopover();
                        this.onOpenCustomVoice?.();
                    });
                    listEl.append(cta);
                }
                syncComposerState();
                return;
            }

            if (loading) {
                catsEl.hidden = true;
                listEl.replaceChildren();
                const msg = document.createElement("div");
                msg.className = "sitools-aivoice__state";
                msg.textContent = "正在拉取 AI 音色列表…";
                listEl.append(msg);
                syncComposerState();
                return;
            }

            if (errorMsg) {
                catsEl.hidden = true;
                listEl.replaceChildren();
                const msg = document.createElement("div");
                msg.className = "sitools-aivoice__state is-error";
                msg.textContent = errorMsg;
                listEl.append(msg);
                syncComposerState();
                return;
            }

            const allChars = categories.flatMap(c => c.characters);
            if (allChars.length === 0) {
                catsEl.hidden = true;
                listEl.replaceChildren();
                const msg = document.createElement("div");
                msg.className = "sitools-aivoice__state";
                msg.textContent = chatType === 2
                    ? "当前群暂无可用的 AI 唱歌音色"
                    : "当前群暂无可用的 AI 语音音色";
                listEl.append(msg);
                syncComposerState();
                return;
            }

            if (selectedChar && !allChars.some(c => c.id === selectedChar?.id)) {
                selectedChar = null;
            }
            if (!selectedChar) {
                const savedId = loadSavedCharacterId();
                selectedChar = allChars.find(c => c.id === savedId) ?? allChars[0] ?? null;
            }

            const catNames = ["全部", ...categories.map(c => c.type)];
            if (!catNames.includes(activeCategory)) {
                activeCategory = "全部";
            }

            catsEl.hidden = categories.length <= 1;
            const catFrag = document.createDocumentFragment();
            for (const name of catNames) {
                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = name === activeCategory
                    ? "sitools-aivoice__cat is-active"
                    : "sitools-aivoice__cat";
                chip.textContent = name;
                chip.addEventListener("click", () => {
                    activeCategory = name;
                    renderCharacters();
                });
                catFrag.append(chip);
            }
            catsEl.replaceChildren(catFrag);

            const visibleChars = activeCategory === "全部"
                ? allChars
                : (categories.find(c => c.type === activeCategory)?.characters ?? []);

            const charFrag = document.createDocumentFragment();
            for (const item of visibleChars) {
                const card = document.createElement("div");
                card.className = item.id === selectedChar?.id
                    ? "sitools-aivoice__char is-selected"
                    : "sitools-aivoice__char";
                card.dataset.charId = item.id;
                card.dataset.charName = item.name;
                card.tabIndex = 0;
                card.setAttribute("role", "button");
                card.setAttribute("aria-pressed", String(item.id === selectedChar?.id));

                const nameSpan = document.createElement("span");
                nameSpan.className = "sitools-aivoice__char-name";
                nameSpan.textContent = item.name;
                nameSpan.title = item.name;
                card.append(nameSpan);

                if (item.previewUrl) {
                    const playBtn = document.createElement("button");
                    playBtn.type = "button";
                    const isPlaying = this.playingCharId === item.id;
                    playBtn.className = isPlaying
                        ? "sitools-aivoice__preview is-playing"
                        : "sitools-aivoice__preview";
                    playBtn.title = isPlaying ? "停止试听" : `试听 ${item.name}`;
                    playBtn.setAttribute("aria-label", playBtn.title);
                    playBtn.innerHTML = isPlaying ? STOP_SVG : PLAY_SVG;
                    playBtn.addEventListener("click", ev => {
                        ev.stopPropagation();
                        if (this.playingCharId === item.id) {
                            this.stopPreview();
                            syncSelectionAndPlayDom();
                            return;
                        }
                        this.stopPreview();
                        const audio = new Audio(item.previewUrl);
                        this.previewAudio = audio;
                        this.playingCharId = item.id;
                        audio.addEventListener("ended", () => {
                            if (this.previewAudio !== audio) {
                                return;
                            }
                            this.stopPreview();
                            if (!slotDisposed && wrapper.isConnected) {
                                syncSelectionAndPlayDom();
                            }
                        });
                        audio.addEventListener("error", () => {
                            if (this.previewAudio !== audio) {
                                return;
                            }
                            this.stopPreview();
                            if (!slotDisposed && wrapper.isConnected) {
                                syncSelectionAndPlayDom();
                            }
                            ui.toast("试听音频加载失败", "error");
                        });
                        void audio.play().catch(() => {
                            if (this.previewAudio !== audio) {
                                return;
                            }
                            this.stopPreview();
                            if (!slotDisposed && wrapper.isConnected) {
                                syncSelectionAndPlayDom();
                            }
                        });
                        syncSelectionAndPlayDom();
                    });
                    card.append(playBtn);
                }

                const selectThis = (): void => {
                    selectedChar = item;
                    saveCharacterId(item.id);
                    syncSelectionAndPlayDom();
                };
                card.addEventListener("click", selectThis);
                card.addEventListener("keydown", ev => {
                    if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        selectThis();
                    }
                });

                charFrag.append(card);
            }
            listEl.replaceChildren(charFrag);
            syncComposerState();
        };

        const loadCharacters = async (forceRefresh: boolean): Promise<void> => {
            if (slotDisposed) {
                return;
            }
            const peer = resolveCurrentChatPeer();
            currentGroupId = peer?.chatType === 2 ? peer.peerUid : "";
            if (!this.aiVoiceEnabled || !currentGroupId) {
                loadSeq += 1;
                loading = false;
                categories = [];
                selectedChar = null;
                renderCharacters();
                return;
            }

            const token = ++loadSeq;
            loading = true;
            renderCharacters();

            try {
                const res = await siToolsApi.getAiCharacters({
                    groupId: currentGroupId,
                    chatType,
                    forceRefresh,
                });
                if (slotDisposed || token !== loadSeq) {
                    return;
                }
                loading = false;
                if (!res.ok) {
                    categories = [];
                    renderCharacters(res.error || "拉取 AI 音色列表失败");
                    return;
                }
                categories = res.categories;
                renderCharacters();
            }
            catch (err) {
                if (slotDisposed || token !== loadSeq) {
                    return;
                }
                loading = false;
                categories = [];
                rendererLog.error(`getAiCharacters threw: ${String(err)}`);
                renderCharacters("拉取 AI 音色列表失败");
            }
        };

        const submitVoice = async (): Promise<void> => {
            if (sending || !currentGroupId || !selectedChar) {
                return;
            }
            const text = textarea.value.trim();
            if (!text) {
                return;
            }
            const sentGroupId = currentGroupId;
            sending = true;
            syncComposerState();
            try {
                const res = await siToolsApi.sendGroupAiVoice({
                    groupId: sentGroupId,
                    characterId: selectedChar.id,
                    text,
                    chatType,
                });
                if (!wrapper.isConnected) {
                    return;
                }
                if (res.ok) {
                    if (currentGroupId === sentGroupId && textarea.value.trim() === text) {
                        textarea.value = "";
                        closePopover();
                    }
                }
                else {
                    ui.toast(res.error || "发送 AI 语音失败", "error");
                }
            }
            catch (err) {
                rendererLog.error(`sendGroupAiVoice threw: ${String(err)}`);
                if (wrapper.isConnected) {
                    ui.toast("发送 AI 语音失败", "error");
                }
            }
            finally {
                sending = false;
                if (wrapper.isConnected) {
                    syncComposerState();
                }
            }
        };

        voiceModeBtn.addEventListener("click", () => {
            if (chatType !== 1) {
                this.stopPreview();
                chatType = 1;
                selectedChar = null;
                void loadCharacters(false);
            }
        });
        songModeBtn.addEventListener("click", () => {
            if (chatType !== 2) {
                this.stopPreview();
                chatType = 2;
                selectedChar = null;
                void loadCharacters(false);
            }
        });
        refreshBtn.addEventListener("click", () => {
            this.stopPreview();
            void loadCharacters(true);
        });
        textarea.addEventListener("input", syncComposerState);
        textarea.addEventListener("keydown", ev => {
            if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
                ev.preventDefault();
                void submitVoice();
            }
        });
        sendBtn.addEventListener("click", () => {
            void submitVoice();
        });

        catsEl.addEventListener(
            "wheel",
            ev => {
                if (ev.deltaY !== 0 && catsEl.scrollWidth > catsEl.clientWidth) {
                    ev.preventDefault();
                    catsEl.scrollLeft += ev.deltaY;
                }
            },
            { passive: false },
        );

        const scheduleTextareaFocus = (): void => {
            if (focusRafId) {
                window.cancelAnimationFrame(focusRafId);
            }
            focusRafId = window.requestAnimationFrame(() => {
                focusRafId = 0;
                if (!slotDisposed && wrapper.isConnected) {
                    textarea.focus();
                }
            });
        };

        let fallbackDocCleanup: (() => void) | null = null;
        if (hasNativePopover) {
            popover.addEventListener("toggle", ev => {
                const state = (ev as ToggleEvent).newState;
                if (state === "open") {
                    positionPopoverFallback(button, popover);
                    void loadCharacters(false);
                    scheduleTextareaFocus();
                }
                else {
                    clearClosedPopover();
                }
            });
        }
        else {
            button.addEventListener("click", ev => {
                ev.stopPropagation();
                const opened = popover.classList.toggle(":popover-open");
                if (opened) {
                    positionPopoverFallback(button, popover);
                    void loadCharacters(false);
                    scheduleTextareaFocus();
                }
                else {
                    clearClosedPopover();
                }
            });
            const onDocClick = (ev: MouseEvent): void => {
                if (
                    popover.classList.contains(":popover-open")
                    && ev.target instanceof Node
                    && !wrapper.contains(ev.target)
                ) {
                    closePopover();
                }
            };
            document.addEventListener("click", onDocClick, true);
            fallbackDocCleanup = () => {
                document.removeEventListener("click", onDocClick, true);
            };
        }

        return {
            wrapper,
            cleanup: () => {
                slotDisposed = true;
                clearClosedPopover();
                fallbackDocCleanup?.();
                wrapper.remove();
            },
        };
    }
}
