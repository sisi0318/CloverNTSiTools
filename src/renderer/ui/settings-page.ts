import type {
    DeepPartial,
    FloatingDockEdge,
    FloatingWindowPlacement,
    GitHubLinkSettings,
    MarketEmojiClickMode,
    MarketEmojiPlatformMode,
    PluginStatus,
    QzoneDefaultTab,
    SiToolsConfig,
    SynthIdSettingsStatus,
} from "../../shared";

import { dom, ui } from "clover:renderer";
import {
    DEFAULT_CONFIG,
    PLUGIN_NAME,
    PLUGIN_VERSION,
    SITOOLS_CONTEXT_MENU_ITEMS,
    SYNTHID_BROWSER_EXTRACT_SNIPPET,
} from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";
import { isLinkPreviewProviderEnabled, LINK_PREVIEW_PROVIDERS } from "../link-preview";
import { disposeDockManager } from "./dockable-dialog";
import {
    closeSynthIdDialog,
    disposeSynthIdDialogHost,
    getSynthIdDialogGeneration,
    openSynthIdDialog,
} from "./synthid-dialog";

const { alert, button, group, input, numberInput, row, select, tag, toggle } = ui.components;

function splitCommaList(raw: string): string[] {
    return raw
        .split(/[,，\n]+/)
        .map(s => s.trim())
        .filter(Boolean);
}

function createValueSpan(text: string): HTMLSpanElement {
    const span = document.createElement("span");
    span.className = "clovernt-row__value";
    span.textContent = text;
    span.title = text;
    return span;
}

const PLUGIN_LOGO_SVG = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10 2.6C11.9 2.6 13.4 4.1 13.4 6C13.4 7.7 12.1 9.1 10.5 9.4C10.8 7.8 12.2 6.6 13.9 6.6C15.8 6.6 17.4 8.1 17.4 10C17.4 11.9 15.8 13.4 13.9 13.4C12.2 13.4 10.8 12.2 10.5 10.6C12.1 10.9 13.4 12.3 13.4 14C13.4 15.9 11.9 17.4 10 17.4C8.1 17.4 6.6 15.9 6.6 14C6.6 12.3 7.9 10.9 9.5 10.6C9.2 12.2 7.8 13.4 6.1 13.4C4.2 13.4 2.6 11.9 2.6 10C2.6 8.1 4.2 6.6 6.1 6.6C7.8 6.6 9.2 7.8 9.5 9.4C7.9 9.1 6.6 7.7 6.6 6C6.6 4.1 8.1 2.6 10 2.6Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><circle cx="10" cy="10" r="1.7" fill="currentColor"/></svg>`;

const SETTINGS_EXTRA_STYLE_ID = "clovernt-sitools-settings-extra-styles";
const SETTINGS_EXTRA_CSS = `
.sitools-ctx-cfg {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 14px 12px;
    border-top: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
}
.sitools-ctx-cfg.is-disabled {
    opacity: 0.48;
    pointer-events: none;
}
.sitools-ctx-cfg__sec {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.sitools-ctx-cfg__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.sitools-ctx-cfg__title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text_secondary, #6b7280);
}
.sitools-ctx-cfg__bulk {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.sitools-ctx-cfg__bulk-btn {
    padding: 2px 8px;
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.08));
    border-radius: 6px;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    font-size: 11px;
    line-height: 16px;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.sitools-ctx-cfg__bulk-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.05));
    color: var(--text_primary, #1c1a28);
    border-color: var(--border_primary, rgba(0, 0, 0, 0.14));
}
.sitools-ctx-cfg__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
}
.sitools-ctx-cfg__card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px 6px 10px;
    border-radius: 9px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.025));
    box-sizing: border-box;
    min-width: 0;
}
body[q-theme="dark"] .sitools-ctx-cfg__card,
body.q-theme-tokens-dark .sitools-ctx-cfg__card {
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(255, 255, 255, 0.08);
}
.sitools-ctx-cfg__name {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text_primary, #1f2937);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.sitools-ctx-cfg__name.is-danger {
    color: var(--feedback_error, #ef4444);
}
.sitools-ctx-cfg__seg {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: 7px;
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    flex-shrink: 0;
}
body[q-theme="dark"] .sitools-ctx-cfg__seg,
body.q-theme-tokens-dark .sitools-ctx-cfg__seg {
    background: rgba(255, 255, 255, 0.08);
}
.sitools-ctx-cfg__seg-btn {
    border: none;
    border-radius: 5px;
    padding: 2px 7px;
    background: transparent;
    color: var(--text_secondary, #6b7280);
    font-size: 11px;
    font-weight: 500;
    line-height: 16px;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}
.sitools-ctx-cfg__seg-btn.is-active {
    background: var(--bg_top_light, #ffffff);
    color: var(--text_primary, #111827);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}
.sitools-ctx-cfg__seg-btn.is-active[data-mode="flat"] {
    background: var(--brand_standard, #0099ff);
    color: #ffffff;
}
body[q-theme="dark"] .sitools-ctx-cfg__seg-btn.is-active:not([data-mode="flat"]),
body.q-theme-tokens-dark .sitools-ctx-cfg__seg-btn.is-active:not([data-mode="flat"]) {
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
}
`;

export function registerSiToolsSettingsPage(): () => void {
    const styleHandle = dom.injectStyle(SETTINGS_EXTRA_CSS, {
        id: SETTINGS_EXTRA_STYLE_ID,
        kinds: ["setting", "main"],
    });
    const unregister = ui.registerSettingsPage({
        id: `${PLUGIN_NAME}:settings`,
        plugin: PLUGIN_NAME,
        title: PLUGIN_NAME,
        description: "QQ 空间、手机卡片、多平台预览、SynthID、语音/视频增强与群管理工具集",
        icon: PLUGIN_LOGO_SVG,
        placement: "panel",
        order: 20,
        async render(container) {
            let disposed = false;
            let cfg: SiToolsConfig;
            try {
                cfg = await siToolsApi.getConfig();
            }
            catch (err) {
                rendererLog.error(`Failed to load settings config: ${String(err)}`);
                cfg = structuredClone(DEFAULT_CONFIG);
            }
            if (!container.isConnected) {
                return () => {
                    disposed = true;
                };
            }
            let status: PluginStatus | null = null;
            let unsubConfig: (() => void) | null = null;
            let localDetectBusy = false;
            let localDetectSeq = 0;
            let sqsCacheStats: { loaded: boolean; fileCount: number; totalBytes: number } = {
                loaded: false,
                fileCount: 0,
                totalBytes: 0,
            };
            let sqsCacheBusy = false;
            let ghSettings: GitHubLinkSettings = {
                hasToken: false,
                enhanced: false,
                proxyAddress: "",
                rateLimitedUntil: null,
            };
            let ghLoaded = false;
            let ghBusy = false;
            let ghTokenDraft = "";
            let ghTestedToken = "";
            let ghProxyDraft = "";
            let sharedProxyDraft = cfg.linkCards.proxyAddress;
            let sharedProxyBusy = false;
            let ghNotice: { text: string; tone: "info" | "error" } | null = null;
            let synthIdStatus: SynthIdSettingsStatus = {
                configured: false,
                userId: "",
                pushFilenamePreview: "",
                hasRefreshToken: false,
                hasBgToken: false,
                tokenValid: false,
                proxyAddress: cfg.synthId.proxyAddress,
                cacheCount: 0,
            };
            let synthIdJsonDraft = "";
            let synthIdProxyDraft = cfg.synthId.proxyAddress;
            let synthIdBusy = false;
            let synthIdNotice: { text: string; tone: "info" | "error" } | null = null;

            const loadStatus = async (): Promise<void> => {
                try {
                    status = await siToolsApi.getStatus();
                }
                catch (err) {
                    rendererLog.warn(`Failed to load status: ${String(err)}`);
                }
            };

            const loadGithubSettings = async (): Promise<void> => {
                try {
                    ghSettings = await siToolsApi.getGithubLinkSettings();
                    ghProxyDraft = ghSettings.proxyAddress;
                    ghLoaded = true;
                }
                catch (err) {
                    rendererLog.warn(`Failed to load GitHub link settings: ${String(err)}`);
                    ghLoaded = false;
                }
            };

            const loadSynthIdStatus = async (): Promise<void> => {
                try {
                    synthIdStatus = await siToolsApi.getSynthIdSettings();
                    synthIdProxyDraft = synthIdStatus.proxyAddress;
                }
                catch (err) {
                    rendererLog.warn(`Failed to load SynthID status: ${String(err)}`);
                }
            };

            const loadSqsCacheStats = async (): Promise<void> => {
                try {
                    const st = await siToolsApi.getSuperQQShowCacheStats();
                    if (st.ok) {
                        sqsCacheStats = {
                            loaded: true,
                            fileCount: st.fileCount,
                            totalBytes: st.totalBytes,
                        };
                    }
                }
                catch {}
            };

            await Promise.all([loadStatus(), loadGithubSettings(), loadSynthIdStatus(), loadSqsCacheStats()]);
            if (disposed || !container.isConnected) {
                return () => {
                    disposed = true;
                };
            }

            const runGithubBusy = async (action: () => Promise<void>): Promise<void> => {
                if (disposed || ghBusy) {
                    return;
                }
                ghBusy = true;
                renderContent();
                try {
                    await action();
                }
                catch (err) {
                    rendererLog.warn(`GitHub link settings action failed: ${String(err)}`);
                    if (!disposed) {
                        ghNotice = { text: "操作失败，请检查网络连接后重试", tone: "error" };
                    }
                }
                finally {
                    if (!disposed) {
                        ghBusy = false;
                        renderContent();
                    }
                }
            };

            const applyPatch = async (
                partial: DeepPartial<SiToolsConfig>,
            ): Promise<void> => {
                try {
                    cfg = await siToolsApi.patchConfig(partial);
                    if (!disposed) {
                        renderContent();
                    }
                }
                catch (err) {
                    rendererLog.error(`Failed to patch config: ${String(err)}`);
                    ui.toast("保存设置失败", "error");
                }
            };

            const renderContent = (): void => {
                const st = cfg.specialTitle;
                const me = cfg.marketEmoji;
                const av = cfg.aiVoice;
                const pl = cfg.profileLike;
                const gt = cfg.groupTools;
                const mi = cfg.messageInspector;
                const mt = cfg.mediaTools;
                const fb = cfg.forwardBuilder;
                const ka = cfg.keywordAlert;
                const qr = cfg.qzoneRecom;
                const lc = cfg.linkCards;
                const tc = cfg.templateCards;
                const nodes: HTMLElement[] = [];

                if (status?.packetLocked) {
                    nodes.push(
                        alert({
                            tone: "warn",
                            block: true,
                            text: "Packet 未解锁，部分群管理与文件直链功能需在开发者选项中解锁。",
                        }),
                    );
                }

                const refreshBtn = document.createElement("button");
                refreshBtn.type = "button";
                refreshBtn.className = "clovernt-group__action";
                refreshBtn.textContent = "刷新";
                refreshBtn.addEventListener("click", () => {
                    void loadStatus().then(() => {
                        if (!disposed) {
                            renderContent();
                        }
                    });
                });

                const statusRows: HTMLElement[] = [
                    row({
                        title: [
                            "版本与环境",
                            tag(`v${status?.pluginVersion ?? PLUGIN_VERSION}`, "blue"),
                            tag(status?.mode ?? "desktop", "grey"),
                        ],
                        tip: status
                            ? `CloverCore ${status.coreVersion} / QQ ${status.qqVersion}`
                            : "正在读取运行环境...",
                        tail: tag(
                            status?.selfUin ? "已登录" : "未登录",
                            status?.selfUin ? "ok" : "warn",
                        ),
                    }),
                    row({
                        title: "当前账号",
                        tail: createValueSpan(
                            status?.selfUin
                                ? `${status.selfNickname || "QQ"} (${status.selfUin})`
                                : "未登录",
                        ),
                    }),
                    row({
                        title: "Packet 接口",
                        tail: [
                            tag(
                                status?.packetLocked ? "已锁定" : "已解锁",
                                status?.packetLocked ? "warn" : "ok",
                            ),
                            status?.packetLocked && ui.isDeveloperMode()
                                ? button("前往解锁", {
                                        variant: "secondary",
                                        onClick: () => {
                                            ui.openSettings("developer");
                                        },
                                    })
                                : null,
                        ],
                    }),
                    row({
                        title: "我担任群主的群数",
                        tail: createValueSpan(
                            status ? `${status.ownedGroupCount} 个` : "—",
                        ),
                    }),
                ];

                nodes.push(group("运行状态", statusRows, { extra: refreshBtn }));

                const specialTitleGroup = group("群专属头衔", [
                    row({
                        title: "右键头像显示「修改群头衔」",
                        tail: toggle({
                            checked: st.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    specialTitle: { enabled },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "仅在我是群主的群聊显示",
                        disabled: !st.enabled,
                        tail: toggle({
                            checked: st.onlyShowWhenOwner,
                            disabled: !st.enabled,
                            onChange: onlyShowWhenOwner => {
                                void applyPatch({
                                    specialTitle: { onlyShowWhenOwner },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "支持群成员列表右键头像",
                        disabled: !st.enabled,
                        tail: toggle({
                            checked: st.enableMemberListAvatar,
                            disabled: !st.enabled,
                            onChange: enableMemberListAvatar => {
                                void applyPatch({
                                    specialTitle: { enableMemberListAvatar },
                                });
                            },
                        }),
                    }),
                ]);

                const marketEmojiActive = me.enabled && (me.clickMode !== "off" || me.contextMenuDetail);

                const marketEmojiGroup = group("商城表情", [
                    row({
                        title: "点击商城表情打开详情",
                        tail: select<MarketEmojiClickMode>({
                            value: me.enabled ? me.clickMode : "off",
                            options: [
                                { value: "ctrl-click", label: "Ctrl + 点击" },
                                { value: "click", label: "直接单击" },
                                { value: "off", label: "关闭" },
                            ],
                            onChange: clickMode => {
                                void applyPatch({
                                    marketEmoji: {
                                        enabled: clickMode !== "off" || me.contextMenuDetail,
                                        clickMode,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键商城表情显示「表情详情」",
                        tail: toggle({
                            checked: me.enabled && me.contextMenuDetail,
                            onChange: contextMenuDetail => {
                                void applyPatch({
                                    marketEmoji: {
                                        enabled: me.clickMode !== "off" || contextMenuDetail,
                                        contextMenuDetail,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "添加目标平台",
                        disabled: !marketEmojiActive,
                        tail: select<MarketEmojiPlatformMode>({
                            value: me.platform,
                            disabled: !marketEmojiActive,
                            options: [
                                { value: "both", label: "双端 (Win/Android + iOS/Mac)" },
                                { value: "2", label: "Win / Android (2)" },
                                { value: "3", label: "iOS / Mac (3)" },
                            ],
                            onChange: platform => {
                                void applyPatch({
                                    marketEmoji: { platform },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "嵌入 QQ 原生表情面板底部标签栏",
                        tail: toggle({
                            checked: me.embedNativeEmojiPanel,
                            onChange: embedNativeEmojiPanel => {
                                void applyPatch({
                                    marketEmoji: { embedNativeEmojiPanel },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "聊天工具栏显示独立「本地表情」按钮",
                        tail: toggle({
                            checked: me.toolbarLocalButton,
                            onChange: toolbarLocalButton => {
                                void applyPatch({
                                    marketEmoji: { toolbarLocalButton },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "在「表情详情」中点击单张直接发送",
                        tail: toggle({
                            checked: me.clickDetailStickerToSend,
                            onChange: clickDetailStickerToSend => {
                                void applyPatch({
                                    marketEmoji: { clickDetailStickerToSend },
                                });
                            },
                        }),
                    }),
                ]);

                const aiVoiceGroup = group("群 AI 语音", [
                    row({
                        title: "聊天工具栏显示「群 AI 语音」按钮",
                        tail: toggle({
                            checked: av.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    aiVoice: { enabled },
                                });
                            },
                        }),
                    }),
                ]);

                const profileLikeGroup = group("右键头像点赞", [
                    row({
                        title: "右键头像显示「给 TA 点赞」",
                        tail: toggle({
                            checked: pl.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    profileLike: { enabled },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "单次点赞次数",
                        disabled: !pl.enabled,
                        tail: select<"10" | "20">({
                            value: String(pl.defaultCount) as "10" | "20",
                            disabled: !pl.enabled,
                            options: [
                                { value: "10", label: "10 次（普通用户）" },
                                { value: "20", label: "20 次（超级会员）" },
                            ],
                            onChange: val => {
                                void applyPatch({
                                    profileLike: {
                                        defaultCount: val === "20" ? 20 : 10,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "支持群成员列表右键头像",
                        disabled: !pl.enabled,
                        tail: toggle({
                            checked: pl.enableMemberListAvatar,
                            disabled: !pl.enabled,
                            onChange: enableMemberListAvatar => {
                                void applyPatch({
                                    profileLike: { enableMemberListAvatar },
                                });
                            },
                        }),
                    }),
                ]);

                const groupToolsGroup = group("群工具箱", [
                    row({
                        title: "启用群工具箱",
                        tail: toggle({
                            checked: gt.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    groupTools: { enabled },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "群投票卡片与发起",
                        tip: "解析新版群投票卡片，支持聊天内投票、撤销、结束、查看结果及发起投票",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.groupPoll,
                            disabled: !gt.enabled,
                            onChange: groupPoll => {
                                void applyPatch({
                                    groupTools: { groupPoll },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "群数据中心",
                        tip: "成员趋势、活跃分层与群画像",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.dataCenter,
                            disabled: !gt.enabled,
                            onChange: dataCenter => {
                                void applyPatch({
                                    groupTools: { dataCenter },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "黑名单管理",
                        tip: "管理本群与通用黑名单",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.universalBlacklist,
                            disabled: !gt.enabled,
                            onChange: universalBlacklist => {
                                void applyPatch({
                                    groupTools: { universalBlacklist },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键头像加入黑名单",
                        tip: "二次确认后加入本群或通用黑名单",
                        disabled: !gt.enabled || !gt.universalBlacklist,
                        tail: toggle({
                            checked: gt.contextMenuBlacklist,
                            disabled: !gt.enabled || !gt.universalBlacklist,
                            onChange: contextMenuBlacklist => {
                                void applyPatch({
                                    groupTools: { contextMenuBlacklist },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右上角「群打卡」按钮",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.headerClockInButton,
                            disabled: !gt.enabled,
                            onChange: headerClockInButton => {
                                void applyPatch({
                                    groupTools: { headerClockInButton },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "顶部悬浮「群待办」横幅",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.floatingTodoBanner,
                            disabled: !gt.enabled,
                            onChange: floatingTodoBanner => {
                                void applyPatch({
                                    groupTools: { floatingTodoBanner },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "工具栏「群工具箱」按钮",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.toolbarButton,
                            disabled: !gt.enabled,
                            onChange: toolbarButton => {
                                void applyPatch({
                                    groupTools: { toolbarButton },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键消息「设为群待办」",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.contextMenuSetTodo,
                            disabled: !gt.enabled,
                            onChange: contextMenuSetTodo => {
                                void applyPatch({
                                    groupTools: { contextMenuSetTodo },
                                });
                            },
                        }),
                    }),
                ]);

                const mediaToolsGroup = group("文件直链、语音与视频工具", [
                    row({
                        title: "修复非标准语音消息播放",
                        tip: "自动兼容 WAV、MP3、OGG、M4A、AAC、FLAC、WebM、AMR 及裸 SILK 等非标语音，原生气泡直接点击播放",
                        wrapTip: true,
                        tail: toggle({
                            checked: mt.enabled && mt.fixNonStandardVoice,
                            onChange: fixNonStandardVoice => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || mt.contextMenuVoiceTools
                                            || mt.preferShortVideo
                                            || fixNonStandardVoice,
                                        fixNonStandardVoice,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "发视频优先转为小视频",
                        tip: "兼容 MP4 视频自动以小视频发送，超大或不兼容格式自动回退文件；按住 Shift 点击发送可临时走原文件",
                        wrapTip: true,
                        tail: toggle({
                            checked: mt.enabled && mt.preferShortVideo,
                            onChange: preferShortVideo => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || mt.contextMenuVoiceTools
                                            || mt.fixNonStandardVoice
                                            || preferShortVideo,
                                        preferShortVideo,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "小视频体积上限 (MB)",
                        tip: "超过该体积的视频保持以文件发送（默认 100 MB）",
                        disabled: !(mt.enabled && mt.preferShortVideo),
                        tail: numberInput({
                            value: mt.shortVideoMaxSizeMB,
                            min: 5,
                            max: 500,
                            step: 5,
                            width: "96px",
                            disabled: !(mt.enabled && mt.preferShortVideo),
                            onChange: shortVideoMaxSizeMB => {
                                void applyPatch({
                                    mediaTools: { shortVideoMaxSizeMB },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键文件「复制文件直链」",
                        tip: "支持群文件与私聊文件",
                        tail: toggle({
                            checked: mt.enabled && mt.contextMenuFileUrl,
                            onChange: contextMenuFileUrl => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            contextMenuFileUrl
                                            || mt.contextMenuVoiceTools
                                            || mt.preferShortVideo
                                            || mt.fixNonStandardVoice,
                                        contextMenuFileUrl,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键语音「转文字 / 保存音频」",
                        tip: "支持语音转文字，保存音频时自动识别真实格式后缀",
                        tail: toggle({
                            checked: mt.enabled && mt.contextMenuVoiceTools,
                            onChange: contextMenuVoiceTools => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || contextMenuVoiceTools
                                            || mt.preferShortVideo
                                            || mt.fixNonStandardVoice,
                                        contextMenuVoiceTools,
                                    },
                                });
                            },
                        }),
                    }),
                ]);

                const forwardBuilderGroup = group("合并转发增强", [
                    row({
                        title: "工具栏「构造合并转发」按钮",
                        tip: "自定义发言人、昵称与消息内容构造合并转发卡片",
                        tail: toggle({
                            checked: fb.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    forwardBuilder: { enabled },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "修复合并转发默认企鹅头像",
                        tip: "加载转发消息中的真实头像",
                        tail: toggle({
                            checked: fb.fixForwardAvatar,
                            onChange: fixForwardAvatar => {
                                void applyPatch({
                                    forwardBuilder: { fixForwardAvatar },
                                });
                            },
                        }),
                    }),
                ]);

                const messageInspectorGroup = group("消息原始信息", [
                    row({
                        title: "右键消息「查看原始信息」",
                        tip: "解析消息结构、媒体链接、MD5 与原始 JSON 数据",
                        tail: toggle({
                            checked: mi.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    messageInspector: { enabled },
                                });
                            },
                        }),
                    }),
                ]);

                const keywordAlertGroup = group("关键词 & 特别关注提醒", [
                    row({
                        title: "启用关键词 / 特别关注提醒",
                        tail: toggle({
                            checked: ka.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    keywordAlert: { enabled },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "命中关键词",
                        tip: "逗号分隔，支持 /正则/i",
                        disabled: !ka.enabled,
                        tail: input({
                            value: ka.keywords.join(", "),
                            placeholder: "如：抽奖, 红包, /紧急/i",
                            disabled: !ka.enabled,
                            width: "220px",
                            onChange: val => {
                                void applyPatch({
                                    keywordAlert: { keywords: splitCommaList(val) },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "特别关注 QQ 号",
                        tip: "逗号分隔，群内发言即提醒",
                        disabled: !ka.enabled,
                        tail: input({
                            value: ka.watchUins.join(", "),
                            placeholder: "如：123456, 654321",
                            disabled: !ka.enabled,
                            width: "220px",
                            onChange: val => {
                                void applyPatch({
                                    keywordAlert: { watchUins: splitCommaList(val) },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "限定监听群号",
                        tip: "留空监听全部群",
                        disabled: !ka.enabled,
                        tail: input({
                            value: ka.groupIds.join(", "),
                            placeholder: "留空=全部群，逗号分隔",
                            disabled: !ka.enabled,
                            width: "220px",
                            onChange: val => {
                                void applyPatch({
                                    keywordAlert: { groupIds: splitCommaList(val) },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "同群提醒冷却（秒）",
                        disabled: !ka.enabled,
                        tail: numberInput({
                            value: ka.cooldownSeconds,
                            min: 0,
                            max: 3600,
                            step: 1,
                            disabled: !ka.enabled,
                            width: "88px",
                            onChange: cooldownSeconds => {
                                void applyPatch({
                                    keywordAlert: { cooldownSeconds },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "发送系统桌面通知",
                        disabled: !ka.enabled,
                        tail: toggle({
                            checked: ka.systemNotification,
                            disabled: !ka.enabled,
                            onChange: systemNotification => {
                                void applyPatch({
                                    keywordAlert: { systemNotification },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "窗口内弹出提醒 Toast",
                        disabled: !ka.enabled,
                        tail: toggle({
                            checked: ka.inAppToast,
                            disabled: !ka.enabled,
                            onChange: inAppToast => {
                                void applyPatch({
                                    keywordAlert: { inAppToast },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "验证提醒通道",
                        disabled: !ka.enabled,
                        tail: button("发送测试通知", {
                            variant: "secondary",
                            disabled: !ka.enabled,
                            onClick: () => {
                                void siToolsApi.testKeywordAlert().catch(err => {
                                    rendererLog.error(`testKeywordAlert failed: ${String(err)}`);
                                    ui.toast("发送测试通知失败", "error");
                                });
                            },
                        }),
                    }),
                ]);

                const qzoneRecomGroup = group("QQ 空间 & 空友爱看", [
                    row({
                        title: "启用 QQ 空间 / 空友爱看",
                        tip: "内嵌空友爱看、好友动态、空间回忆、亲密空间、话题广场与留言板（快捷键 Alt+Q）",
                        tail: toggle({
                            checked: qr.enabled,
                            onChange: enabled => {
                                void applyPatch({ qzoneRecom: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "接管原版「空间」侧边栏入口",
                        tip: "左键打开/还原面板，右键呼出快捷跳转菜单，中键或 Shift+点击打开原版",
                        disabled: !qr.enabled,
                        tail: toggle({
                            checked: qr.replaceNativeEntry,
                            disabled: !qr.enabled,
                            onChange: replaceNativeEntry => {
                                void applyPatch({ qzoneRecom: { replaceNativeEntry } });
                            },
                        }),
                    }),
                    row({
                        title: "默认打开标签页",
                        tip: "从侧边栏或快捷键打开空间窗口时的默认视图",
                        disabled: !qr.enabled,
                        tail: select<QzoneDefaultTab>({
                            value: qr.defaultTab,
                            disabled: !qr.enabled,
                            options: [
                                { value: "last", label: "记住上次停留" },
                                { value: "public", label: "空友爱看" },
                                { value: "friend", label: "好友动态" },
                                { value: "memory", label: "空间回忆" },
                                { value: "intimate", label: "亲密空间" },
                            ],
                            onChange: defaultTab => {
                                void applyPatch({ qzoneRecom: { defaultTab } });
                            },
                        }),
                    }),
                    row({
                        title: "右键头像显示「查看 TA 的空间」",
                        tip: "在群聊、私聊及群成员头像右键菜单直达对方 QQ 空间主页",
                        disabled: !qr.enabled,
                        tail: toggle({
                            checked: qr.avatarContextMenu,
                            disabled: !qr.enabled,
                            onChange: avatarContextMenu => {
                                void applyPatch({ qzoneRecom: { avatarContextMenu } });
                            },
                        }),
                    }),
                    row({
                        title: "左侧导航栏独立入口（备用）",
                        tip: "仅在关闭接管或原版「空间」入口被隐藏时显示",
                        disabled: !qr.enabled,
                        tail: toggle({
                            checked: qr.sidebarButton,
                            disabled: !qr.enabled,
                            onChange: sidebarButton => {
                                void applyPatch({ qzoneRecom: { sidebarButton } });
                            },
                        }),
                    }),
                    row({
                        title: "自动过滤推荐流广告",
                        disabled: !qr.enabled,
                        tail: toggle({
                            checked: qr.filterAds,
                            disabled: !qr.enabled,
                            onChange: filterAds => {
                                void applyPatch({ qzoneRecom: { filterAds } });
                            },
                        }),
                    }),
                    row({
                        title: "触底自动加载更多",
                        disabled: !qr.enabled,
                        tail: toggle({
                            checked: qr.autoLoadMore,
                            disabled: !qr.enabled,
                            onChange: autoLoadMore => {
                                void applyPatch({ qzoneRecom: { autoLoadMore } });
                            },
                        }),
                    }),
                ]);

                const ghProviderEnabled = isLinkPreviewProviderEnabled(lc, {
                    id: "github",
                    defaultEnabled: true,
                });
                const ghActive = lc.enabled && ghProviderEnabled;

                const ghTokenInput = input({
                    value: ghTokenDraft,
                    placeholder: "GitHub Personal Access Token",
                    disabled: !ghActive || ghBusy,
                    width: "240px",
                    onChange: val => {
                        ghTokenDraft = val;
                        if (val.trim() !== ghTestedToken) {
                            ghTestedToken = "";
                        }
                    },
                });
                ghTokenInput.type = "password";
                ghTokenInput.autocomplete = "new-password";
                ghTokenInput.setAttribute("aria-label", "GitHub Token");

                const ghSaveTokenBtn = button("保存 Token", {
                    variant: "primary",
                    disabled: !ghActive || ghBusy || !(ghTokenDraft.trim().length > 0 && ghTokenDraft.trim() === ghTestedToken),
                    onClick: () => {
                        void runGithubBusy(async () => {
                            const candidate = ghTokenDraft.trim();
                            if (!candidate || candidate !== ghTestedToken) {
                                ghNotice = { text: "请先测试当前输入的 Token", tone: "error" };
                                return;
                            }
                            const res = await siToolsApi.saveGithubToken(candidate);
                            if (disposed) {
                                return;
                            }
                            ghNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                            if (res.ok) {
                                ghTokenDraft = "";
                                ghTestedToken = "";
                                await loadGithubSettings();
                            }
                        });
                    },
                });

                ghTokenInput.addEventListener("input", () => {
                    ghTokenDraft = ghTokenInput.value;
                    if (ghTokenDraft.trim() !== ghTestedToken) {
                        ghTestedToken = "";
                    }
                    const canSave = ghActive && !ghBusy && ghTokenDraft.trim().length > 0 && ghTokenDraft.trim() === ghTestedToken;
                    ghSaveTokenBtn.disabled = !canSave;
                    ghSaveTokenBtn.setAttribute("aria-disabled", String(!canSave));
                });

                const ghTokenActions = document.createElement("div");
                ghTokenActions.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 14px";
                ghTokenActions.append(
                    button("测试 Token", {
                        variant: "secondary",
                        disabled: !ghActive || ghBusy,
                        onClick: () => {
                            void runGithubBusy(async () => {
                                const candidate = ghTokenDraft.trim();
                                if (!candidate) {
                                    ghNotice = { text: "请先输入 GitHub Token", tone: "error" };
                                    return;
                                }
                                const res = await siToolsApi.testGithubToken(candidate);
                                if (disposed) {
                                    return;
                                }
                                ghTestedToken = res.ok ? candidate : "";
                                ghNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                            });
                        },
                    }),
                    ghSaveTokenBtn,
                    button("清除 Token", {
                        variant: "secondary",
                        disabled: !ghActive || ghBusy || !ghSettings.hasToken,
                        onClick: () => {
                            void runGithubBusy(async () => {
                                ghSettings = await siToolsApi.clearGithubToken();
                                if (disposed) {
                                    return;
                                }
                                ghTokenDraft = "";
                                ghTestedToken = "";
                                ghNotice = { text: "已清除本地 Token 和增强识别设置", tone: "info" };
                            });
                        },
                    }),
                );

                const ghProxyInput = input({
                    value: ghProxyDraft,
                    placeholder: "127.0.0.1:7890 或 socks5://...",
                    disabled: !ghActive || ghBusy,
                    width: "240px",
                    onChange: val => {
                        ghProxyDraft = val;
                    },
                });
                ghProxyInput.autocomplete = "off";
                ghProxyInput.spellcheck = false;
                ghProxyInput.addEventListener("input", () => {
                    ghProxyDraft = ghProxyInput.value;
                });

                const ghProxyActions = document.createElement("div");
                ghProxyActions.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 14px";
                ghProxyActions.append(
                    button("保存代理", {
                        variant: "primary",
                        disabled: !ghActive || ghBusy,
                        onClick: () => {
                            void runGithubBusy(async () => {
                                const res = await siToolsApi.setGithubProxy(ghProxyDraft);
                                if (disposed) {
                                    return;
                                }
                                ghNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.ok) {
                                    await loadGithubSettings();
                                }
                            });
                        },
                    }),
                    button("清除代理", {
                        variant: "secondary",
                        disabled: !ghActive || ghBusy || !ghSettings.proxyAddress,
                        onClick: () => {
                            void runGithubBusy(async () => {
                                const res = await siToolsApi.setGithubProxy("");
                                if (disposed) {
                                    return;
                                }
                                ghNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.ok) {
                                    await loadGithubSettings();
                                }
                            });
                        },
                    }),
                );

                const ghStatusTag = !ghLoaded
                    ? tag("暂不可用", "error")
                    : ghSettings.hasToken
                        ? tag("已保存", "ok")
                        : tag("未保存", "grey");
                const ghStatusTip = !ghLoaded
                    ? "读取配置失败，请重试"
                    : ghSettings.rateLimitedUntil && ghSettings.rateLimitedUntil > Date.now()
                        ? "API 限流中，普通链接仍可直接打开"
                        : ghSettings.hasToken
                            ? "已本地加密保存（含 Token 时不落盘缓存）"
                            : "可选，用于提高限额与启用增强识别";

                const sharedProxyInput = input({
                    value: sharedProxyDraft,
                    placeholder: "127.0.0.1:7890 或 socks5://...",
                    disabled: !lc.enabled || sharedProxyBusy,
                    width: "240px",
                    onChange: val => {
                        sharedProxyDraft = val;
                    },
                });
                sharedProxyInput.autocomplete = "off";
                sharedProxyInput.spellcheck = false;
                sharedProxyInput.addEventListener("input", () => {
                    sharedProxyDraft = sharedProxyInput.value;
                });

                const runSharedProxyAction = async (address: string): Promise<void> => {
                    if (disposed || sharedProxyBusy) {
                        return;
                    }
                    sharedProxyBusy = true;
                    renderContent();
                    try {
                        const res = await siToolsApi.setLinkPreviewProxy(address);
                        if (disposed) {
                            return;
                        }
                        ghNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                        if (res.ok) {
                            cfg = await siToolsApi.getConfig();
                            sharedProxyDraft = cfg.linkCards.proxyAddress;
                        }
                    }
                    catch (err) {
                        rendererLog.warn(`setLinkPreviewProxy failed: ${String(err)}`);
                        if (!disposed) {
                            ghNotice = { text: "保存通用代理失败，请稍后重试", tone: "error" };
                        }
                    }
                    finally {
                        if (!disposed) {
                            sharedProxyBusy = false;
                            renderContent();
                        }
                    }
                };

                const sharedProxyActions = document.createElement("div");
                sharedProxyActions.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 14px";
                sharedProxyActions.append(
                    button("保存通用代理", {
                        variant: "primary",
                        disabled: !lc.enabled || sharedProxyBusy,
                        onClick: () => {
                            void runSharedProxyAction(sharedProxyDraft);
                        },
                    }),
                    button("清除通用代理", {
                        variant: "secondary",
                        disabled: !lc.enabled || sharedProxyBusy || !lc.proxyAddress,
                        onClick: () => {
                            void runSharedProxyAction("");
                        },
                    }),
                );

                const providerToggleRows = LINK_PREVIEW_PROVIDERS.map(provider => {
                    const providerChecked = isLinkPreviewProviderEnabled(lc, provider);
                    return row({
                        title: [
                            provider.name,
                            tag(provider.id, "grey"),
                        ],
                        tip: provider.description,
                        disabled: !lc.enabled,
                        tail: toggle({
                            checked: providerChecked,
                            disabled: !lc.enabled,
                            onChange: enabled => {
                                void applyPatch({
                                    linkCards: {
                                        providers: { [provider.id]: enabled },
                                    },
                                });
                            },
                        }),
                    });
                });

                const linkCardsBody: HTMLElement[] = [
                    row({
                        title: "启用链接预览卡片",
                        tip: "自动解析 16 个主流平台的普通链接、Markdown 及图文/音乐/小程序分享卡片",
                        tail: toggle({
                            checked: lc.enabled,
                            onChange: enabled => {
                                void applyPatch({ linkCards: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "隐藏 QQ 原生链接预览",
                        tip: "仅隐藏已接管链接的原生预览块",
                        disabled: !lc.enabled,
                        tail: toggle({
                            checked: lc.hideNativePreview,
                            disabled: !lc.enabled,
                            onChange: hideNativePreview => {
                                void applyPatch({ linkCards: { hideNativePreview } });
                            },
                        }),
                    }),
                    row({
                        title: "通用代理",
                        tip: "海外平台共用，留空走系统网络",
                        disabled: !lc.enabled || sharedProxyBusy,
                        tail: sharedProxyInput,
                    }),
                    sharedProxyActions,
                    ...providerToggleRows,
                    row({
                        title: ["GitHub Token 状态", ghStatusTag],
                        tip: ghStatusTip,
                        disabled: !ghActive,
                    }),
                    row({
                        title: "GitHub Token",
                        tip: "需先测试通过后再保存",
                        disabled: !ghActive || ghBusy,
                        tail: ghTokenInput,
                    }),
                    ghTokenActions,
                    row({
                        title: "GitHub 增强识别",
                        tip: "识别裸域名、owner/repo、#编号、@SHA",
                        disabled: !ghActive || ghBusy || !ghSettings.hasToken,
                        tail: toggle({
                            checked: ghSettings.enhanced,
                            disabled: !ghActive || ghBusy || !ghSettings.hasToken,
                            onChange: enabled => {
                                void runGithubBusy(async () => {
                                    ghSettings = await siToolsApi.setGithubEnhanced(enabled);
                                    if (!disposed) {
                                        ghNotice = {
                                            text: ghSettings.enhanced ? "已启用增强链接识别" : "已关闭增强链接识别",
                                            tone: "info",
                                        };
                                    }
                                });
                            },
                        }),
                    }),
                    row({
                        title: "GitHub 专属代理",
                        tip: "可选覆盖，留空沿用通用代理",
                        disabled: !ghActive || ghBusy,
                        tail: ghProxyInput,
                    }),
                    ghProxyActions,
                ];
                if (ghNotice) {
                    linkCardsBody.splice(
                        2,
                        0,
                        alert({
                            text: ghNotice.text,
                            tone: ghNotice.tone === "error" ? "error" : undefined,
                            block: true,
                        }),
                    );
                }

                const linkCardsGroup = group("链接预览卡片", linkCardsBody, {
                    note: "若同时启用了 clover-link-cards，请禁用其一避免重复。",
                    extra: tag(`${LINK_PREVIEW_PROVIDERS.length} 个平台`, "blue"),
                });

                const runSynthIdBusy = async (action: () => Promise<void>): Promise<void> => {
                    if (disposed || synthIdBusy) {
                        return;
                    }
                    synthIdBusy = true;
                    renderContent();
                    try {
                        await action();
                    }
                    catch (err) {
                        rendererLog.warn(`SynthID action failed: ${String(err)}`);
                        if (!disposed) {
                            synthIdNotice = { text: "操作失败，请检查网络或代理后重试", tone: "error" };
                        }
                    }
                    finally {
                        if (!disposed) {
                            synthIdBusy = false;
                            renderContent();
                        }
                    }
                };

                const sid = cfg.synthId;
                const sidJsonTextarea = document.createElement("textarea");
                sidJsonTextarea.rows = 4;
                sidJsonTextarea.value = synthIdJsonDraft;
                sidJsonTextarea.disabled = !sid.enabled || synthIdBusy;
                sidJsonTextarea.placeholder = "{\"refresh_token\":\"...\",\"push_filename\":\"users/.../files/...\",\"bg_token\":\"!...\"}";
                sidJsonTextarea.spellcheck = false;
                sidJsonTextarea.autocomplete = "off";
                sidJsonTextarea.style.cssText = "width:100%;min-height:84px;resize:vertical;padding:8px 10px;border-radius:8px;border:1px solid var(--border_dark,rgba(128,128,128,.24));background:var(--fill_standard_secondary,rgba(128,128,128,.06));color:var(--text_primary,#222);font-family:Consolas,monospace;font-size:11.5px;line-height:1.45;box-sizing:border-box";
                sidJsonTextarea.addEventListener("input", () => {
                    synthIdJsonDraft = sidJsonTextarea.value;
                });

                const sidJsonWrap = document.createElement("div");
                sidJsonWrap.style.cssText = "padding:6px 14px 4px";
                sidJsonWrap.append(sidJsonTextarea);

                const sidCredActions = document.createElement("div");
                sidCredActions.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 14px 10px";
                sidCredActions.append(
                    button("验证并加密保存", {
                        variant: "primary",
                        disabled: !sid.enabled || synthIdBusy,
                        onClick: () => {
                            void runSynthIdBusy(async () => {
                                const raw = synthIdJsonDraft.trim();
                                if (!raw) {
                                    synthIdNotice = { text: "请先粘贴浏览器 F12 控制台输出的 JSON 配置", tone: "error" };
                                    return;
                                }
                                const res = await siToolsApi.saveSynthIdCredentials({ rawJson: raw });
                                if (disposed) {
                                    return;
                                }
                                synthIdNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.ok) {
                                    synthIdJsonDraft = "";
                                    if (res.status) {
                                        synthIdStatus = res.status;
                                    }
                                    else {
                                        await loadSynthIdStatus();
                                    }
                                }
                            });
                        },
                    }),
                    button("复制 F12 提取脚本", {
                        variant: "secondary",
                        disabled: !sid.enabled || synthIdBusy,
                        onClick: () => {
                            void navigator.clipboard.writeText(SYNTHID_BROWSER_EXTRACT_SNIPPET)
                                .then(() => ui.toast("已复制 F12 提取脚本，请登录 synthid.com 后粘贴到控制台运行", "success"))
                                .catch(() => ui.toast("复制脚本失败", "error"));
                        },
                    }),
                    button("打开 synthid.com", {
                        variant: "secondary",
                        disabled: synthIdBusy,
                        onClick: () => {
                            void siToolsApi.openExternalUrl("https://synthid.com/");
                        },
                    }),
                    button("刷新 Token", {
                        variant: "secondary",
                        disabled: !sid.enabled || synthIdBusy || !synthIdStatus.configured,
                        onClick: () => {
                            void runSynthIdBusy(async () => {
                                const res = await siToolsApi.refreshSynthIdToken();
                                if (disposed) {
                                    return;
                                }
                                synthIdNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.status) {
                                    synthIdStatus = res.status;
                                }
                                else {
                                    await loadSynthIdStatus();
                                }
                            });
                        },
                    }),
                    button("检测本地文件", {
                        variant: "secondary",
                        disabled: !sid.enabled || synthIdBusy || localDetectBusy || (!synthIdStatus.configured && synthIdStatus.cacheCount === 0),
                        onClick: () => {
                            const runLocal = (filePath?: string, forceRefresh = false): void => {
                                if (disposed || localDetectBusy) {
                                    return;
                                }
                                localDetectBusy = true;
                                const seq = ++localDetectSeq;
                                renderContent();
                                const dlgGen = openSynthIdDialog({
                                    loading: true,
                                    loadingLabel: filePath
                                        ? "正在强制重新检测本地文件…"
                                        : "请选择本地媒体文件并等待 SynthID 检测…",
                                });
                                void siToolsApi.detectSynthIdLocalFile({ filePath, forceRefresh })
                                    .then(res => {
                                        if (disposed || seq !== localDetectSeq || getSynthIdDialogGeneration() !== dlgGen) {
                                            return;
                                        }
                                        if (res.cancelled) {
                                            closeSynthIdDialog();
                                            return;
                                        }
                                        if (res.ok && res.data) {
                                            const targetPath = res.localFilePath || filePath;
                                            openSynthIdDialog({
                                                data: res.data,
                                                onForceRefresh: targetPath
                                                    ? () => runLocal(targetPath, true)
                                                    : undefined,
                                            });
                                            void loadSynthIdStatus().then(() => {
                                                if (!disposed) {
                                                    renderContent();
                                                }
                                            });
                                        }
                                        else {
                                            openSynthIdDialog({
                                                error: res.error || "SynthID 检测失败",
                                                notConfigured: res.notConfigured,
                                            });
                                        }
                                    })
                                    .catch(() => {
                                        if (disposed || seq !== localDetectSeq || getSynthIdDialogGeneration() !== dlgGen) {
                                            return;
                                        }
                                        openSynthIdDialog({ error: "本地文件检测失败" });
                                    })
                                    .finally(() => {
                                        if (seq === localDetectSeq) {
                                            localDetectBusy = false;
                                            if (!disposed) {
                                                renderContent();
                                            }
                                        }
                                    });
                            };
                            runLocal();
                        },
                    }),
                    button(`清空缓存 (${synthIdStatus.cacheCount})`, {
                        variant: "secondary",
                        disabled: !sid.enabled || synthIdBusy || synthIdStatus.cacheCount === 0,
                        onClick: () => {
                            void runSynthIdBusy(async () => {
                                const res = await siToolsApi.clearSynthIdCache();
                                if (disposed) {
                                    return;
                                }
                                synthIdNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.status) {
                                    synthIdStatus = res.status;
                                }
                                else {
                                    await loadSynthIdStatus();
                                }
                            });
                        },
                    }),
                    button("清除凭证", {
                        variant: "secondary",
                        disabled: !sid.enabled || synthIdBusy || !synthIdStatus.configured,
                        onClick: () => {
                            void runSynthIdBusy(async () => {
                                const res = await siToolsApi.clearSynthIdCredentials();
                                if (disposed) {
                                    return;
                                }
                                synthIdJsonDraft = "";
                                synthIdNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.status) {
                                    synthIdStatus = res.status;
                                }
                                else {
                                    await loadSynthIdStatus();
                                }
                            });
                        },
                    }),
                );

                const sidProxyInput = input({
                    value: synthIdProxyDraft,
                    placeholder: "留空沿用通用代理",
                    disabled: !sid.enabled || synthIdBusy,
                    width: "240px",
                    onChange: val => {
                        synthIdProxyDraft = val;
                    },
                });
                sidProxyInput.autocomplete = "off";
                sidProxyInput.spellcheck = false;
                sidProxyInput.addEventListener("input", () => {
                    synthIdProxyDraft = sidProxyInput.value;
                });

                const sidProxyActions = document.createElement("div");
                sidProxyActions.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 14px";
                sidProxyActions.append(
                    button("保存代理", {
                        variant: "primary",
                        disabled: !sid.enabled || synthIdBusy,
                        onClick: () => {
                            void runSynthIdBusy(async () => {
                                const res = await siToolsApi.setSynthIdProxy(synthIdProxyDraft);
                                if (disposed) {
                                    return;
                                }
                                synthIdNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.ok) {
                                    cfg = await siToolsApi.getConfig();
                                    await loadSynthIdStatus();
                                }
                            });
                        },
                    }),
                    button("清除代理", {
                        variant: "secondary",
                        disabled: !sid.enabled || synthIdBusy || !sid.proxyAddress,
                        onClick: () => {
                            void runSynthIdBusy(async () => {
                                const res = await siToolsApi.setSynthIdProxy("");
                                if (disposed) {
                                    return;
                                }
                                synthIdNotice = { text: res.message, tone: res.ok ? "info" : "error" };
                                if (res.ok) {
                                    cfg = await siToolsApi.getConfig();
                                    await loadSynthIdStatus();
                                }
                            });
                        },
                    }),
                );

                const sidExpiryText = synthIdStatus.tokenExpiresAt
                    ? `Token 至 ${new Date(synthIdStatus.tokenExpiresAt).toLocaleTimeString()}`
                    : "首次检测自动刷新";
                const sidCredTip = synthIdStatus.configured
                    ? `${synthIdStatus.pushFilenamePreview || "已加密保存"} · ${sidExpiryText} · 缓存 ${synthIdStatus.cacheCount} 条`
                    : `复制 F12 脚本 → 在 synthid.com 运行并上传任意图 → 粘贴 JSON 保存（缓存 ${synthIdStatus.cacheCount} 条）`;

                const synthIdBody: HTMLElement[] = [
                    row({
                        title: "启用 SynthID 水印检测",
                        tip: "检测图片/音视频 AI 水印及空间热力图",
                        tail: toggle({
                            checked: sid.enabled,
                            onChange: enabled => {
                                void applyPatch({ synthId: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "右键媒体菜单检测",
                        tip: "支持图片、视频、语音、文件与卡片封面",
                        disabled: !sid.enabled,
                        tail: toggle({
                            checked: sid.contextMenuDetect,
                            disabled: !sid.enabled,
                            onChange: contextMenuDetect => {
                                void applyPatch({ synthId: { contextMenuDetect } });
                            },
                        }),
                    }),
                    row({
                        title: [
                            "账号凭证",
                            synthIdStatus.configured ? tag("已配置", "ok") : tag("未配置", "grey"),
                            synthIdStatus.configured
                                ? tag(synthIdStatus.tokenValid ? "Token 有效" : "自动续期", synthIdStatus.tokenValid ? "blue" : "grey")
                                : null,
                        ],
                        tip: sidCredTip,
                        wrapTip: true,
                        disabled: !sid.enabled,
                    }),
                    sidJsonWrap,
                    sidCredActions,
                    row({
                        title: "SynthID 专属代理",
                        tip: "留空沿用通用代理或系统网络",
                        disabled: !sid.enabled || synthIdBusy,
                        tail: sidProxyInput,
                    }),
                    sidProxyActions,
                ];
                if (synthIdNotice) {
                    synthIdBody.splice(
                        2,
                        0,
                        alert({
                            text: synthIdNotice.text,
                            tone: synthIdNotice.tone === "error" ? "error" : undefined,
                            block: true,
                        }),
                    );
                }

                const synthIdGroup = group("SynthID AI 水印检测", synthIdBody, {
                    note: "凭证本地加密保存，建议仅用测试小号，检测结果仅供参考。",
                    extra: tag("本地加密", "ok"),
                });

                const fui = cfg.floatingUi;
                const buildContextMenuScopeSection = (
                    scope: "avatar" | "message",
                    sectionTitle: string,
                ): HTMLElement => {
                    const items = SITOOLS_CONTEXT_MENU_ITEMS.filter(it => it.scope === scope);
                    const sec = document.createElement("div");
                    sec.className = "sitools-ctx-cfg__sec";

                    const head = document.createElement("div");
                    head.className = "sitools-ctx-cfg__head";
                    const titleEl = document.createElement("span");
                    titleEl.className = "sitools-ctx-cfg__title";
                    titleEl.textContent = sectionTitle;

                    const bulk = document.createElement("div");
                    bulk.className = "sitools-ctx-cfg__bulk";
                    const foldAllBtn = document.createElement("button");
                    foldAllBtn.type = "button";
                    foldAllBtn.className = "sitools-ctx-cfg__bulk-btn";
                    foldAllBtn.disabled = !fui.foldContextMenu;
                    foldAllBtn.textContent = "全部收折";
                    foldAllBtn.addEventListener("click", () => {
                        const patchMap: Record<string, boolean> = {};
                        for (const it of items) {
                            patchMap[it.id] = false;
                        }
                        void applyPatch({ floatingUi: { contextMenuPinned: patchMap } });
                    });
                    const flatAllBtn = document.createElement("button");
                    flatAllBtn.type = "button";
                    flatAllBtn.className = "sitools-ctx-cfg__bulk-btn";
                    flatAllBtn.disabled = !fui.foldContextMenu;
                    flatAllBtn.textContent = "全部平铺";
                    flatAllBtn.addEventListener("click", () => {
                        const patchMap: Record<string, boolean> = {};
                        for (const it of items) {
                            patchMap[it.id] = true;
                        }
                        void applyPatch({ floatingUi: { contextMenuPinned: patchMap } });
                    });
                    bulk.append(foldAllBtn, flatAllBtn);
                    head.append(titleEl, bulk);
                    sec.append(head);

                    const grid = document.createElement("div");
                    grid.className = "sitools-ctx-cfg__grid";
                    for (const it of items) {
                        const isFlat = fui.contextMenuPinned[it.id] === true;
                        const card = document.createElement("div");
                        card.className = "sitools-ctx-cfg__card";

                        const nameEl = document.createElement("span");
                        nameEl.className = it.danger
                            ? "sitools-ctx-cfg__name is-danger"
                            : "sitools-ctx-cfg__name";
                        nameEl.textContent = it.label;
                        nameEl.title = it.label;

                        const seg = document.createElement("div");
                        seg.className = "sitools-ctx-cfg__seg";

                        const flatBtn = document.createElement("button");
                        flatBtn.type = "button";
                        flatBtn.dataset.mode = "flat";
                        flatBtn.disabled = !fui.foldContextMenu;
                        flatBtn.className = isFlat
                            ? "sitools-ctx-cfg__seg-btn is-active"
                            : "sitools-ctx-cfg__seg-btn";
                        flatBtn.textContent = "平铺";
                        flatBtn.addEventListener("click", () => {
                            if (isFlat)
                                return;
                            void applyPatch({
                                floatingUi: {
                                    contextMenuPinned: { [it.id]: true },
                                },
                            });
                        });

                        const foldBtn = document.createElement("button");
                        foldBtn.type = "button";
                        foldBtn.dataset.mode = "fold";
                        foldBtn.disabled = !fui.foldContextMenu;
                        foldBtn.className = !isFlat
                            ? "sitools-ctx-cfg__seg-btn is-active"
                            : "sitools-ctx-cfg__seg-btn";
                        foldBtn.textContent = "收折";
                        foldBtn.addEventListener("click", () => {
                            if (!isFlat)
                                return;
                            void applyPatch({
                                floatingUi: {
                                    contextMenuPinned: { [it.id]: false },
                                },
                            });
                        });

                        seg.append(flatBtn, foldBtn);
                        card.append(nameEl, seg);
                        grid.append(card);
                    }
                    sec.append(grid);
                    return sec;
                };

                const ctxMenuConfigPanel = document.createElement("div");
                ctxMenuConfigPanel.className = fui.foldContextMenu
                    ? "sitools-ctx-cfg"
                    : "sitools-ctx-cfg is-disabled";
                ctxMenuConfigPanel.inert = !fui.foldContextMenu;
                ctxMenuConfigPanel.append(
                    buildContextMenuScopeSection("avatar", "头像右键菜单"),
                    buildContextMenuScopeSection("message", "消息右键菜单"),
                );

                const floatingUiGroup = group("浮窗与菜单交互", [
                    row({
                        title: "右键菜单折叠为二级菜单",
                        tip: "开启后可在下方逐项决定「平铺」在主菜单或「收折」进 SiTools › 子菜单",
                        tail: toggle({
                            checked: fui.foldContextMenu,
                            onChange: foldContextMenu => {
                                void applyPatch({ floatingUi: { foldContextMenu } });
                            },
                        }),
                    }),
                    ctxMenuConfigPanel,
                    row({
                        title: "收折停靠位置",
                        tip: "收折后的胶囊也可直接按住拖动到任意位置",
                        tail: select<FloatingDockEdge>({
                            value: fui.dockEdge,
                            options: [
                                { value: "bottom-right", label: "右下角" },
                                { value: "right", label: "窗口右侧" },
                                { value: "left", label: "窗口左侧" },
                            ],
                            onChange: dockEdge => {
                                void applyPatch({ floatingUi: { dockEdge } });
                            },
                        }),
                    }),
                    row({
                        title: "弹窗默认位置",
                        tip: "修改后会重置各弹窗的默认展开位置",
                        tail: select<FloatingWindowPlacement>({
                            value: fui.defaultPlacement,
                            options: [
                                { value: "center", label: "居中" },
                                { value: "right", label: "贴右侧" },
                                { value: "left", label: "贴左侧" },
                                { value: "bottom-right", label: "右下角" },
                            ],
                            onChange: defaultPlacement => {
                                void applyPatch({ floatingUi: { defaultPlacement } });
                            },
                        }),
                    }),
                ]);

                const templateCardsGroup = group("手机 QQ 卡片渲染引擎", [
                    row({
                        title: "启用手机 QQ 卡片渲染",
                        tip: "还原新版群投票、PK、群活动、图片卡等手机端卡片",
                        tail: toggle({
                            checked: tc.enabled,
                            onChange: enabled => {
                                void applyPatch({ templateCards: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "接管普通分享卡片",
                        tip: "以轻量原生样式渲染图文、小程序、名片与视频分享卡片",
                        disabled: !tc.enabled,
                        tail: toggle({
                            checked: tc.takeoverCommonCards,
                            disabled: !tc.enabled,
                            onChange: takeoverCommonCards => {
                                void applyPatch({ templateCards: { takeoverCommonCards } });
                            },
                        }),
                    }),
                    row({
                        title: "未知 / 失败卡片自动兜底",
                        tip: "PC 无法直接显示的卡片自动提取为可读图文卡片",
                        disabled: !tc.enabled,
                        tail: toggle({
                            checked: tc.fallbackUnsupportedArk,
                            disabled: !tc.enabled,
                            onChange: fallbackUnsupportedArk => {
                                void applyPatch({ templateCards: { fallbackUnsupportedArk } });
                            },
                        }),
                    }),
                    row({
                        title: "动态卡片实时同步",
                        tip: "自动拉取投票、PK、群活动最新状态",
                        disabled: !tc.enabled,
                        tail: toggle({
                            checked: tc.liveUpdate,
                            disabled: !tc.enabled,
                            onChange: liveUpdate => {
                                void applyPatch({ templateCards: { liveUpdate } });
                            },
                        }),
                    }),
                ]);

                const sqs = cfg.superQQShow;
                const sqsCacheLabel = sqsCacheStats.loaded
                    ? `清空缓存 (${sqsCacheStats.fileCount} 项 · ${(sqsCacheStats.totalBytes / (1024 * 1024)).toFixed(1)} MB)`
                    : "清空图集缓存";
                const sqsCacheBtn = button(sqsCacheLabel, {
                    variant: "secondary",
                    disabled: !sqs.enabled || sqsCacheBusy,
                    onClick: () => {
                        if (disposed || sqsCacheBusy) {
                            return;
                        }
                        sqsCacheBusy = true;
                        renderContent();
                        void siToolsApi.clearSuperQQShowCache()
                            .then(() => {
                                sqsCacheStats = { loaded: true, fileCount: 0, totalBytes: 0 };
                                ui.toast("已清空 2D QQ 秀本地缓存", "success");
                            })
                            .catch(() => {
                                ui.toast("清空缓存失败", "error");
                            })
                            .finally(() => {
                                sqsCacheBusy = false;
                                if (!disposed) {
                                    renderContent();
                                }
                            });
                    },
                });

                const superQQShowGroup = group("新版 2D QQ 秀", [
                    row({
                        title: "启用 2D QQ 秀",
                        tip: "默认关闭；开启后支持聊天形象替换、动效名片查看与高清形象导出",
                        tail: toggle({
                            checked: sqs.enabled,
                            onChange: enabled => {
                                void applyPatch({ superQQShow: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "聊天头像自动替换为 QQ 秀形象",
                        tip: "识别到发送者已开启且存在 2D QQ 秀时，在聊天消息中直接替换为全身形象",
                        disabled: !sqs.enabled,
                        tail: toggle({
                            checked: sqs.replaceChatAvatar,
                            disabled: !sqs.enabled,
                            onChange: replaceChatAvatar => {
                                void applyPatch({ superQQShow: { replaceChatAvatar } });
                            },
                        }),
                    }),
                    row({
                        title: "聊天头像播放 2D 动效",
                        tip: "仅对当前可见消息播放动效，滚出屏幕或隐藏窗口时自动暂停以节省内存",
                        disabled: !sqs.enabled || !sqs.replaceChatAvatar,
                        tail: toggle({
                            checked: sqs.animateChatAvatar,
                            disabled: !sqs.enabled || !sqs.replaceChatAvatar,
                            onChange: animateChatAvatar => {
                                void applyPatch({ superQQShow: { animateChatAvatar } });
                            },
                        }),
                    }),
                    row({
                        title: "点击聊天 QQ 秀头像弹出互动名片",
                        tip: "单击聊天中的 2D QQ 秀形象打开手机同款互动卡片（卡内可点「查看资料」回原生资料卡，双击拍一拍不受影响）",
                        disabled: !sqs.enabled || !sqs.replaceChatAvatar,
                        tail: toggle({
                            checked: sqs.clickChatAvatarToOpen,
                            disabled: !sqs.enabled || !sqs.replaceChatAvatar,
                            onChange: clickChatAvatarToOpen => {
                                void applyPatch({ superQQShow: { clickChatAvatarToOpen } });
                            },
                        }),
                    }),
                    row({
                        title: "右键头像菜单入口",
                        tip: "在消息与群成员头像右键显示「查看 2D QQ 秀」",
                        disabled: !sqs.enabled,
                        tail: toggle({
                            checked: sqs.avatarContextMenu,
                            disabled: !sqs.enabled,
                            onChange: avatarContextMenu => {
                                void applyPatch({ superQQShow: { avatarContextMenu } });
                            },
                        }),
                    }),
                    row({
                        title: "左侧栏快捷按钮",
                        tip: "在主窗口左侧导航栏显示「QQ秀」入口，可查自己或任意 QQ 号",
                        disabled: !sqs.enabled,
                        tail: toggle({
                            checked: sqs.sidebarButton,
                            disabled: !sqs.enabled,
                            onChange: sidebarButton => {
                                void applyPatch({ superQQShow: { sidebarButton } });
                            },
                        }),
                    }),
                    row({
                        title: "打开时自动播放动画",
                        tip: "收折或关闭弹窗时自动暂停动画并释放显存",
                        disabled: !sqs.enabled,
                        tail: toggle({
                            checked: sqs.autoPlayAnimation,
                            disabled: !sqs.enabled,
                            onChange: autoPlayAnimation => {
                                void applyPatch({ superQQShow: { autoPlayAnimation } });
                            },
                        }),
                    }),
                    row({
                        title: "本地资产缓存",
                        tip: "缓存已下载的 2D 形象素材与首帧图（磁盘上限 300 MB）",
                        disabled: !sqs.enabled,
                        tail: sqsCacheBtn,
                    }),
                ]);

                nodes.push(
                    floatingUiGroup,
                    superQQShowGroup,
                    templateCardsGroup,
                    qzoneRecomGroup,
                    linkCardsGroup,
                    synthIdGroup,
                    specialTitleGroup,
                    marketEmojiGroup,
                    aiVoiceGroup,
                    profileLikeGroup,
                    groupToolsGroup,
                    mediaToolsGroup,
                    forwardBuilderGroup,
                    messageInspectorGroup,
                    keywordAlertGroup,
                );
                container.replaceChildren(...nodes);
            };

            renderContent();

            void siToolsApi.subscribeConfig(next => {
                if (disposed) {
                    return;
                }
                cfg = next;
                renderContent();
            }).then(unsub => {
                if (disposed) {
                    unsub();
                }
                else {
                    unsubConfig = unsub;
                }
            }).catch(() => {});

            return () => {
                disposed = true;
                localDetectSeq += 1;
                unsubConfig?.();
                unsubConfig = null;
                ghTokenDraft = "";
                ghTestedToken = "";
                synthIdJsonDraft = "";
            };
        },
    });
    return () => {
        unregister();
        styleHandle();
        disposeSynthIdDialogHost();
        disposeDockManager();
    };
}
