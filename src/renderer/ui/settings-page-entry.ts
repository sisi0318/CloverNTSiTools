import { ui } from "clover:renderer";

const PLUGIN_NAME = "CloverNTSiTools";

const PLUGIN_LOGO_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10 2.6C11.9 2.6 13.4 4.1 13.4 6C13.4 7.7 12.1 9.1 10.5 9.4C10.8 7.8 12.2 6.6 13.9 6.6C15.8 6.6 17.4 8.1 17.4 10C17.4 11.9 15.8 13.4 13.9 13.4C12.2 13.4 10.8 12.2 10.5 10.6C12.1 10.9 13.4 12.3 13.4 14C13.4 15.9 11.9 17.4 10 17.4C8.1 17.4 6.6 15.9 6.6 14C6.6 12.3 7.9 10.9 9.5 10.6C9.2 12.2 7.8 13.4 6.1 13.4C4.2 13.4 2.6 11.9 2.6 10C2.6 8.1 4.2 6.6 6.1 6.6C7.8 6.6 9.2 7.8 9.5 9.4C7.9 9.1 6.6 7.7 6.6 6C6.6 4.1 8.1 2.6 10 2.6Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><circle cx="10" cy="10" r="1.7" fill="currentColor"/></svg>`;

/**
 * 轻量注册设置页入口元数据：
 * 仅当用户真正打开设置面板触发 `render(container)` 时才按需加载完整的设置页模块，
 * 避免聊天、图片查看器、隐藏池等所有窗口启动时解析编译 120KB+ 设置页代码。
 */
export function registerSiToolsSettingsPage(): () => void {
    let loadedMod: typeof import("./settings-page") | null = null;
    const unregister = ui.registerSettingsPage({
        id: `${PLUGIN_NAME}:settings`,
        plugin: PLUGIN_NAME,
        title: PLUGIN_NAME,
        description: "QQ 空间、手机卡片、群聊徽章、第三方看图、多平台预览与群工具",
        icon: PLUGIN_LOGO_SVG,
        placement: "panel",
        order: 20,
        async render(container) {
            const mod = loadedMod ?? await import("./settings-page");
            loadedMod = mod;
            if (!container.isConnected) {
                return () => {};
            }
            return mod.renderSiToolsSettingsPage(container);
        },
    });
    return () => {
        unregister();
        loadedMod?.disposeSiToolsSettingsResources();
        loadedMod = null;
    };
}
