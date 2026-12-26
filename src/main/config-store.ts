import type { CloverContext } from "@clovernt/sdk";
import type { DeepPartial, SiToolsConfig } from "../shared";

import {
    BRIDGE_RPC,
    BRIDGE_STREAM,
    DEFAULT_CONFIG,
    normalizeConfig,
} from "../shared";

export type ConfigChangeListener = (
    next: SiToolsConfig,
    prev: SiToolsConfig,
) => void;

export class ConfigStore {
    private readonly rawCfg: ReturnType<CloverContext["config"]>;
    private current: SiToolsConfig;
    private readonly listeners = new Set<ConfigChangeListener>();
    private readonly ctx: CloverContext;

    constructor(ctx: CloverContext) {
        this.ctx = ctx;
        this.rawCfg = ctx.config(
            DEFAULT_CONFIG as unknown as Record<string, unknown>,
        );
        this.current = normalizeConfig(this.rawCfg.all());
        this.rawCfg.patch(this.current as unknown as Record<string, unknown>);
        this.rawCfg.save();

        this.setupBridge();
    }

    private setupBridge(): void {
        this.ctx.bridge.createStream(BRIDGE_STREAM.CONFIG_CHANGED, {
            exposure: "renderer",
            capacity: 32,
            maxBatchSize: 8,
            overflow: "coalesceLatest",
        });

        this.ctx.bridge.handle(
            BRIDGE_RPC.GET_CONFIG,
            (): SiToolsConfig => this.get(),
            { exposure: "renderer" },
        );

        this.ctx.bridge.handle(
            BRIDGE_RPC.PATCH_CONFIG,
            (partial: DeepPartial<SiToolsConfig>): SiToolsConfig =>
                this.patch(partial),
            { exposure: "renderer" },
        );

        this.ctx.bridge.handle(
            BRIDGE_RPC.RESET_CONFIG,
            (): SiToolsConfig => this.reset(),
            { exposure: "renderer" },
        );
    }

    get(): SiToolsConfig {
        return structuredClone(this.current);
    }

    /** 只读热路径访问当前配置快照（避免高频事件循环反复 structuredClone）。 */
    peek(): Readonly<SiToolsConfig> {
        return this.current;
    }

    dispose(): void {
        this.listeners.clear();
        try {
            this.ctx.bridge.closeStream(BRIDGE_STREAM.CONFIG_CHANGED);
        }
        catch {}
    }

    patch(partial: DeepPartial<SiToolsConfig>): SiToolsConfig {
        const prev = this.current;
        const next = normalizeConfig(partial, prev);
        this.current = next;
        this.rawCfg.patch(next as unknown as Record<string, unknown>);
        this.rawCfg.save();
        this.notify(next, prev);
        return this.get();
    }

    reset(): SiToolsConfig {
        const prev = this.current;
        const next = structuredClone(DEFAULT_CONFIG);
        this.current = next;
        this.rawCfg.patch(next as unknown as Record<string, unknown>);
        this.rawCfg.save();
        this.notify(next, prev);
        return this.get();
    }

    onChange(listener: ConfigChangeListener): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    private notify(next: SiToolsConfig, prev: SiToolsConfig): void {
        try {
            this.ctx.bridge.pushStream(
                BRIDGE_STREAM.CONFIG_CHANGED,
                structuredClone(next),
            );
        }
        catch (err) {
            this.ctx.logger.warn(
                `Failed to push config-changed stream: ${String(err)}`,
            );
        }

        for (const listener of this.listeners) {
            try {
                listener(structuredClone(next), structuredClone(prev));
            }
            catch (err) {
                this.ctx.logger.error(
                    `Config change listener error: ${String(err)}`,
                );
            }
        }
    }
}
