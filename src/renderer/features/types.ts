import type { SiToolsConfig } from "../../shared";

export interface RendererFeature {
    readonly id: string;
    installHooks?: () => void;
    init: (config: SiToolsConfig, ownedGroups: ReadonlySet<string>) => void;
    onConfigChange: (next: SiToolsConfig, prev: SiToolsConfig) => void;
    onOwnedGroupsChange?: (ownedGroups: ReadonlySet<string>) => void;
    dispose: () => void;
}
