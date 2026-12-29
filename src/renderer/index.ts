import type { Cleanup, CloverPageInfo } from "clover:renderer";

import { page } from "clover:renderer";
import { registerSiToolsSettingsPage } from "./ui/settings-page-entry";

type PooledRouteMode = "forward" | "group-native" | "idle";

function shouldSkipChatFeatures(kind: string, url: string): boolean {
    if (kind === "setting" || kind === "login" || kind === "profile") {
        return true;
    }
    const lowerUrl = url.toLowerCase();
    return (
        lowerUrl.includes("login.html")
        || lowerUrl.includes("screenshot.html")
        || lowerUrl.includes("qqbrowser")
        || lowerUrl.includes("av-plugin")
        || lowerUrl.includes("hiddenpoolbasewin=1")
        || lowerUrl.startsWith("http://")
        || lowerUrl.startsWith("https://")
    );
}

function isFullChatKind(kind: string): boolean {
    return (
        kind === "main"
        || kind === "chat"
        || kind === "guild"
        || kind === "record"
    );
}

function classifyPooledRoute(info: CloverPageInfo): PooledRouteMode {
    if (info.kind === "record" || info.name === "ForwardMsgWindow") {
        return "forward";
    }
    const route = (info.route || "").toLowerCase();
    const url = (info.url || "").toLowerCase();
    if (
        route.startsWith("/forward")
        || route.startsWith("/record")
        || url.includes("#/forward")
        || url.includes("#/record")
    ) {
        return "forward";
    }
    if (
        route.startsWith("/group-essence")
        || route.startsWith("/group-photo")
        || url.includes("#/group-essence")
        || url.includes("#/group-photo")
    ) {
        return "group-native";
    }
    return "idle";
}

function isPooledCandidateWindow(info: CloverPageInfo): boolean {
    if (classifyPooledRoute(info) !== "idle") {
        return true;
    }
    const route = (info.route || "").toLowerCase();
    const url = (info.url || "").toLowerCase();
    return (
        route === "/blank"
        || url.includes("createblankwindow")
        || url.includes("#/blank")
    );
}

/**
 * 极简渲染入口壳（仅 ~3 KB）：
 * - 非聊天窗口（#/image-viewer、#/blank、#/setting、#/files、hiddenWindow、screenshot 等）绝不加载聊天功能代码与任何 chunk；
 * - 复用池窗口通过轻量 `page.onRouteChange` 按需动态加载对应子运行时，切离时彻底卸载；
 * - 主聊天 / 独立聊天窗口按需动态加载完整聊天运行时。
 */
export function initRenderer(): () => void {
    const unregisterSettings = registerSiToolsSettingsPage();
    const initialPage = page.info();

    if (shouldSkipChatFeatures(initialPage.kind, initialPage.url)) {
        return () => {
            unregisterSettings();
        };
    }

    let disposed = false;
    let disposeMountedRuntime: (() => void) | null = null;
    let stopPooledRouteWatch: Cleanup | null = null;
    let activePooledMode: PooledRouteMode = "idle";
    let mountGen = 0;

    const teardownRuntime = (): void => {
        disposeMountedRuntime?.();
        disposeMountedRuntime = null;
    };

    const cleanupAll = (): void => {
        if (disposed) {
            return;
        }
        disposed = true;
        mountGen += 1;
        window.removeEventListener("beforeunload", cleanupAll);
        stopPooledRouteWatch?.();
        stopPooledRouteWatch = null;
        activePooledMode = "idle";
        teardownRuntime();
        unregisterSettings();
    };

    const mountFullChat = (): void => {
        const gen = ++mountGen;
        void import("./full-chat-runtime")
            .then(({ mountFullChatRuntime }) => {
                if (disposed || gen !== mountGen) {
                    return;
                }
                disposeMountedRuntime = mountFullChatRuntime();
            })
            .catch(() => {});
    };

    const syncPooledRoute = (info: CloverPageInfo): void => {
        if (disposed) {
            return;
        }
        if (isFullChatKind(info.kind)) {
            if (activePooledMode !== "idle") {
                activePooledMode = "idle";
                teardownRuntime();
            }
            stopPooledRouteWatch?.();
            stopPooledRouteWatch = null;
            mountFullChat();
            return;
        }
        const nextMode: PooledRouteMode = shouldSkipChatFeatures(info.kind, info.url)
            ? "idle"
            : classifyPooledRoute(info);
        if (nextMode === activePooledMode) {
            return;
        }
        activePooledMode = nextMode;
        const gen = ++mountGen;
        teardownRuntime();

        if (nextMode === "idle") {
            return;
        }

        if (nextMode === "group-native") {
            void import("./pooled-group-native-runtime")
                .then(({ mountPooledGroupNativeRuntime }) => {
                    if (disposed || gen !== mountGen) {
                        return;
                    }
                    disposeMountedRuntime = mountPooledGroupNativeRuntime();
                })
                .catch(() => {});
            return;
        }

        void import("./pooled-forward-runtime")
            .then(({ mountPooledForwardRuntime }) => {
                if (disposed || gen !== mountGen) {
                    return;
                }
                disposeMountedRuntime = mountPooledForwardRuntime();
            })
            .catch(() => {});
    };

    const bootstrap = async (): Promise<void> => {
        const readyInfo = await page.whenReady();
        if (disposed) {
            return;
        }
        if (shouldSkipChatFeatures(readyInfo.kind, readyInfo.url)) {
            window.removeEventListener("beforeunload", cleanupAll);
            return;
        }

        if (isFullChatKind(readyInfo.kind)) {
            mountFullChat();
            return;
        }

        if (isPooledCandidateWindow(readyInfo)) {
            stopPooledRouteWatch = page.onRouteChange(
                info => {
                    syncPooledRoute(info);
                },
                { immediate: true },
            );
            return;
        }

        window.removeEventListener("beforeunload", cleanupAll);
    };

    window.addEventListener("beforeunload", cleanupAll, { once: true });
    void bootstrap();

    return cleanupAll;
}
