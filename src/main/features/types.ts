import type { CloverContext } from "@clovernt/sdk";
import type { SiToolsConfig } from "../../shared";
import type { ConfigStore } from "../config-store";

export interface SelfAccountState {
    uin: string;
    uid: string;
    nickname: string;
}

export interface MainFeatureEnv {
    ctx: CloverContext;
    config: ConfigStore;
    getSelf: () => SelfAccountState;
    refreshSelf: () => Promise<SelfAccountState>;
}

export interface MainFeature {
    readonly id: string;
    init: (env: MainFeatureEnv) => void;
    onConfigChange?: (next: SiToolsConfig, prev: SiToolsConfig) => void;
    dispose?: () => void;
}
