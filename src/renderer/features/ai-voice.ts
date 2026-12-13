import type { AiVoiceConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { DEFAULT_CONFIG } from "../../shared";
import { ToolbarAiVoicePopoverController } from "../ui/ai-voice-popover";

export class AiVoiceRendererFeature implements RendererFeature {
    readonly id = "ai-voice";

    private config: AiVoiceConfig = structuredClone(DEFAULT_CONFIG.aiVoice);
    private readonly popover = new ToolbarAiVoicePopoverController();

    init(config: SiToolsConfig): void {
        this.config = config.aiVoice;
        this.popover.setEnabled(this.config.enabled);
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.aiVoice;
        this.popover.setEnabled(this.config.enabled);
    }

    dispose(): void {
        this.popover.dispose();
    }
}
