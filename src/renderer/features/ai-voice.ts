import type { AiVoiceConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { DEFAULT_CONFIG } from "../../shared";
import { ToolbarAiVoicePopoverController } from "../ui/ai-voice-popover";
import { CustomVoiceDialog } from "../ui/custom-voice-dialog";

export class AiVoiceRendererFeature implements RendererFeature {
    readonly id = "ai-voice";

    private config: AiVoiceConfig = structuredClone(DEFAULT_CONFIG.aiVoice);
    private customVoiceEnabled = true;
    private readonly popover = new ToolbarAiVoicePopoverController();
    private readonly customVoiceDialog = new CustomVoiceDialog();

    init(config: SiToolsConfig): void {
        this.applyConfig(config);
    }

    onConfigChange(next: SiToolsConfig): void {
        this.applyConfig(next);
    }

    openCustomVoiceDialog(): void {
        this.customVoiceDialog.open();
    }

    dispose(): void {
        this.popover.dispose();
        this.customVoiceDialog.dispose();
    }

    private applyConfig(config: SiToolsConfig): void {
        this.config = config.aiVoice;
        this.customVoiceEnabled = Boolean(config.mediaTools.enabled && config.mediaTools.customVoiceSend);
        this.popover.setAiVoiceEnabled(this.config.enabled);
        this.popover.setCustomVoiceHandler(this.customVoiceEnabled, () => {
            this.customVoiceDialog.open();
        });
        this.popover.setEnabled(this.config.enabled || this.customVoiceEnabled);
        if (!this.customVoiceEnabled) {
            this.customVoiceDialog.close();
        }
    }
}
