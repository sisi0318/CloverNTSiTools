import type { ForwardBuilderConfig, SiToolsConfig } from "../../shared";
import type { RendererFeature } from "./types";

import { DEFAULT_CONFIG } from "../../shared";
import { ToolbarForwardBuilderController } from "../ui/forward-builder-dialog";

export class ForwardBuilderRendererFeature implements RendererFeature {
    readonly id = "forward-builder";

    private config: ForwardBuilderConfig = structuredClone(
        DEFAULT_CONFIG.forwardBuilder,
    );

    private readonly controller = new ToolbarForwardBuilderController();

    init(config: SiToolsConfig): void {
        this.config = config.forwardBuilder;
        this.controller.setEnabled(this.config.enabled);
    }

    onConfigChange(next: SiToolsConfig): void {
        this.config = next.forwardBuilder;
        this.controller.setEnabled(this.config.enabled);
    }

    dispose(): void {
        this.controller.dispose();
    }
}
