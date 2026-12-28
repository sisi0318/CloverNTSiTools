import type { CloverStyleHandle } from "clover:renderer";
import type { PokeCustomSettings } from "../../shared";
import type { DockableWindowHandle } from "./dockable-dialog";

import { dom, ui } from "clover:renderer";
import { siToolsApi } from "../bridge-client";
import { createDockableWindow } from "./dockable-dialog";

const STYLE_ID = "clovernt-sitools-poke-settings-styles";

const ICON_POKE = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 7.2V3.3a1.1 1.1 0 1 1 2.2 0v3.2"/><path d="M8.4 6.1a1.1 1.1 0 1 1 2.2 0v1.4"/><path d="M10.6 7a1.1 1.1 0 1 1 2.2 0v2.6a4 4 0 0 1-4 4H7.4a3.6 3.6 0 0 1-3-1.6L2.8 9.4a1.1 1.1 0 0 1 1.7-1.4l1.7 1.3V7.2Z"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;

const POKE_PRESETS = [
    "的头并说真聪明",
    "的小脑袋瓜",
    "的肩膀问在吗",
    "的咖啡并喝了一口",
    "的键盘并按下了 Ctrl+S",
    "并递了一杯奶茶",
] as const;

const POKE_CSS = `
dialog.sitools-poke-dialog {
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: transparent;
    color: var(--text_primary, #1f2329);
    width: min(420px, 92vw);
    overflow: visible;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
.sitools-poke-shell {
    display: flex;
    flex-direction: column;
    border-radius: 16px;
    overflow: hidden;
    background: var(--bg_bottom_light, #fff);
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.08));
}
.sitools-poke__topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
}
.sitools-poke__title { font-size: 14px; font-weight: 600; }
.sitools-poke__top-actions { display: flex; align-items: center; gap: 6px; }
.sitools-poke__body {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.sitools-poke__preview {
    padding: 12px;
    border-radius: 10px;
    background: var(--fill_light_secondary, rgba(0, 0, 0, 0.04));
    text-align: center;
    font-size: 12.5px;
    color: var(--text_secondary, #666);
}
.sitools-poke__preview strong {
    color: var(--text_primary, #1f2329);
    font-weight: 600;
}
.sitools-poke__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.sitools-poke__label {
    font-size: 12px;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    align-items: center;
}
.sitools-poke__input {
    height: 34px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.14));
    background: var(--bg_bottom_light, #fff);
    color: inherit;
    font-size: 13px;
}
.sitools-poke__presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}
.sitools-poke__chip {
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.1));
    background: var(--fill_light_secondary, rgba(0, 0, 0, 0.03));
    color: inherit;
    border-radius: 999px;
    padding: 3px 9px;
    font-size: 11.5px;
    cursor: pointer;
}
.sitools-poke__chip:hover {
    border-color: var(--brand_standard, #0099ff);
    color: var(--brand_standard, #0099ff);
}
.sitools-poke__toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12.5px;
    cursor: pointer;
}
.sitools-poke__switch {
    position: relative;
    width: 36px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: var(--fill_standard_primary, rgba(0, 0, 0, 0.2));
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 0.16s ease;
}
.sitools-poke__switch::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
    transition: transform 0.16s ease;
}
.sitools-poke__switch[aria-checked="true"] {
    background: var(--brand_standard, #0099ff);
}
.sitools-poke__switch[aria-checked="true"]::after {
    transform: translateX(16px);
}
.sitools-poke__footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 14px;
    border-top: 1px solid var(--border_standard, rgba(0, 0, 0, 0.07));
}
.sitools-poke__btn {
    border: 1px solid var(--border_standard, rgba(0, 0, 0, 0.12));
    background: var(--bg_bottom_light, #fff);
    color: inherit;
    border-radius: 8px;
    padding: 6px 14px;
    font-size: 12.5px;
    cursor: pointer;
}
.sitools-poke__btn--primary {
    border: 0;
    background: var(--brand_standard, #0099ff);
    color: #fff;
    font-weight: 600;
}
.sitools-poke__btn:disabled { opacity: 0.55; cursor: default; }
.sitools-poke__icon-btn {
    border: 0;
    background: transparent;
    color: inherit;
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}
`;

export class PokeSettingsDialog {
    private styleHandle: CloverStyleHandle | null = null;
    private dialogEl: HTMLDialogElement | null = null;
    private dockHandle: DockableWindowHandle | null = null;
    private bodyEl: HTMLElement | null = null;

    private settings: PokeCustomSettings = {
        enabled: true,
        customText: "",
        actionId: 0,
        effectId: 0,
        source: "local",
    };
    private loading = false;
    private saving = false;
    private loadSeq = 0;
    private disposed = false;
    private saveBtnEl: HTMLButtonElement | null = null;

    open(): void {
        if (this.disposed) {
            return;
        }
        this.ensureMounted();
        this.dockHandle?.open();
        void this.loadSettings();
    }

    close(): void {
        this.loadSeq += 1;
        this.saving = false;
        this.saveBtnEl = null;
        this.bodyEl?.replaceChildren();
        if (this.dialogEl?.open) {
            this.dialogEl.close();
        }
        this.dockHandle?.notifyClosed();
    }

    dispose(): void {
        this.disposed = true;
        this.close();
        this.dockHandle?.destroy();
        this.dockHandle = null;
        this.dialogEl?.remove();
        this.dialogEl = null;
        this.bodyEl = null;
        this.saveBtnEl = null;
        this.styleHandle?.();
        this.styleHandle = null;
    }

    private ensureMounted(): void {
        if (!this.styleHandle) {
            this.styleHandle = dom.injectStyle(POKE_CSS, {
                id: STYLE_ID,
                kinds: ["main", "chat", "guild", "setting"],
            });
        }
        if (this.dialogEl && this.dialogEl.isConnected) {
            return;
        }
        if (this.dockHandle) {
            this.dockHandle.destroy();
            this.dockHandle = null;
        }
        this.dialogEl?.remove();

        const dialog = document.createElement("dialog");
        dialog.className = "sitools-poke-dialog";
        const shell = document.createElement("div");
        shell.className = "sitools-poke-shell";

        const topbar = document.createElement("div");
        topbar.className = "sitools-poke__topbar";
        const title = document.createElement("span");
        title.className = "sitools-poke__title";
        title.textContent = "拍一拍自定义文案";
        const topActions = document.createElement("div");
        topActions.className = "sitools-poke__top-actions";
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "sitools-poke__icon-btn";
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.addEventListener("click", () => this.close());
        topActions.append(closeBtn);
        topbar.append(title, topActions);

        const bodyEl = document.createElement("div");
        bodyEl.className = "sitools-poke__body";
        this.bodyEl = bodyEl;

        shell.append(topbar, bodyEl);
        dialog.append(shell);
        dialog.addEventListener("close", () => {
            this.loadSeq += 1;
            this.saving = false;
            this.saveBtnEl = null;
            bodyEl.replaceChildren();
            this.dockHandle?.notifyClosed();
        });

        document.body.append(dialog);
        this.dialogEl = dialog;
        this.dockHandle = createDockableWindow({
            id: "poke-settings",
            title: "拍一拍设置",
            iconSvg: ICON_POKE,
            element: dialog,
            sideWidth: "410px",
            cornerWidth: "390px",
            compact: true,
            onClose: () => this.close(),
        });
        this.dockHandle.mountControls({
            container: topActions,
            closeButton: closeBtn,
            dragHandle: topbar,
        });
    }

    private async loadSettings(): Promise<void> {
        const token = ++this.loadSeq;
        this.loading = true;
        this.renderBody();
        try {
            const res = await siToolsApi.getPokeSettings();
            if (token !== this.loadSeq)
                return;
            if (res.settings) {
                this.settings = { ...res.settings };
            }
        }
        catch {}
        finally {
            if (token === this.loadSeq) {
                this.loading = false;
                this.renderBody();
            }
        }
    }

    private renderBody(): void {
        if (!this.bodyEl)
            return;
        this.bodyEl.replaceChildren();

        if (this.loading) {
            const msg = document.createElement("div");
            msg.className = "sitools-poke__preview";
            msg.textContent = "正在读取当前拍一拍设置…";
            this.bodyEl.append(msg);
            return;
        }

        const preview = document.createElement("div");
        preview.className = "sitools-poke__preview";
        const updatePreview = (): void => {
            preview.replaceChildren();
            if (!this.settings.enabled) {
                preview.textContent = "已关闭双击头像拍一拍";
                return;
            }
            const suffix = this.settings.customText.trim();
            preview.append(
                document.createTextNode("朋友 拍了拍我 "),
                Object.assign(document.createElement("strong"), {
                    textContent: suffix || "（默认无后缀）",
                }),
            );
        };
        updatePreview();

        const toggleRow = document.createElement("div");
        toggleRow.className = "sitools-poke__toggle-row";
        const toggleText = document.createElement("span");
        toggleText.textContent = "允许他人双击头像拍一拍我";
        const toggleSwitch = document.createElement("button");
        toggleSwitch.type = "button";
        toggleSwitch.role = "switch";
        toggleSwitch.className = "sitools-poke__switch";
        toggleSwitch.setAttribute("aria-checked", String(this.settings.enabled));
        const flipToggle = (): void => {
            this.settings.enabled = !this.settings.enabled;
            toggleSwitch.setAttribute("aria-checked", String(this.settings.enabled));
            updatePreview();
        };
        toggleSwitch.addEventListener("click", ev => {
            ev.stopPropagation();
            flipToggle();
        });
        toggleRow.addEventListener("click", flipToggle);
        toggleRow.append(toggleText, toggleSwitch);

        const field = document.createElement("div");
        field.className = "sitools-poke__field";
        const label = document.createElement("div");
        label.className = "sitools-poke__label";
        const labelLeft = document.createElement("span");
        labelLeft.textContent = "拍一拍后缀文案（最多 20 字）";
        const counter = document.createElement("span");
        counter.style.fontWeight = "400";
        counter.style.color = "var(--text_secondary, #8c8c8c)";
        counter.textContent = `${this.settings.customText.length}/20`;
        label.append(labelLeft, counter);

        const input = document.createElement("input");
        input.type = "text";
        input.className = "sitools-poke__input";
        input.maxLength = 20;
        input.placeholder = "例如：的头并说真聪明（留空恢复默认）";
        input.value = this.settings.customText;
        input.addEventListener("input", () => {
            this.settings.customText = input.value;
            counter.textContent = `${input.value.length}/20`;
            updatePreview();
        });
        field.append(label, input);

        const presetsWrap = document.createElement("div");
        presetsWrap.className = "sitools-poke__presets";
        for (const preset of POKE_PRESETS) {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "sitools-poke__chip";
            chip.textContent = preset;
            chip.addEventListener("click", () => {
                this.settings.customText = preset;
                input.value = preset;
                counter.textContent = `${preset.length}/20`;
                updatePreview();
            });
            presetsWrap.append(chip);
        }

        const footer = document.createElement("div");
        footer.className = "sitools-poke__footer";
        footer.style.padding = "8px 0 0";

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "sitools-poke__btn";
        clearBtn.textContent = "清空后缀";
        clearBtn.addEventListener("click", () => {
            this.settings.customText = "";
            input.value = "";
            counter.textContent = "0/20";
            updatePreview();
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "sitools-poke__btn sitools-poke__btn--primary";
        saveBtn.disabled = this.saving;
        saveBtn.textContent = this.saving ? "保存中…" : "保存生效";
        saveBtn.addEventListener("click", () => {
            void this.save();
        });
        this.saveBtnEl = saveBtn;

        footer.append(clearBtn, saveBtn);
        this.bodyEl.append(preview, toggleRow, field, presetsWrap, footer);
    }

    private syncSaveButton(): void {
        if (!this.saveBtnEl) {
            return;
        }
        this.saveBtnEl.disabled = this.saving;
        this.saveBtnEl.textContent = this.saving ? "保存中…" : "保存生效";
    }

    private async save(): Promise<void> {
        if (this.disposed || this.saving)
            return;
        const seq = this.loadSeq;
        this.saving = true;
        this.syncSaveButton();
        try {
            const res = await siToolsApi.setPokeSettings({
                enabled: this.settings.enabled,
                customText: this.settings.customText.trim(),
                effectId: this.settings.effectId,
            });
            if (this.disposed || seq !== this.loadSeq) {
                return;
            }
            if (res.ok) {
                if (res.settings) {
                    this.settings = { ...res.settings };
                }
                ui.toast(res.message || "拍一拍设置已保存", "success");
                this.close();
            }
            else {
                ui.toast(res.error || "保存拍一拍设置失败", "error");
            }
        }
        catch (err) {
            if (!this.disposed && seq === this.loadSeq) {
                ui.toast(`保存失败：${err instanceof Error ? err.message : String(err)}`, "error");
            }
        }
        finally {
            if (seq === this.loadSeq) {
                this.saving = false;
                if (!this.disposed && this.dialogEl?.open) {
                    this.syncSaveButton();
                }
            }
        }
    }
}
