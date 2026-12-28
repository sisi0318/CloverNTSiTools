import type {
    DeepPartial,
    DetectedImageViewerItem,
    ExternalImageViewerMode,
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
import { KeywordAlertInboxDialog } from "./keyword-alert-inbox-dialog";
import { PokeSettingsDialog } from "./poke-settings-dialog";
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

interface LocalSynthIdHooks {
    onStatusUpdated: (() => void) | null;
    onBusyChange: ((busy: boolean, dlgGen: number) => void) | null;
}

let standaloneLocalDetectBusy = false;

function runStandaloneLocalSynthIdDetect(
    filePath?: string,
    forceRefresh = false,
    hooks?: LocalSynthIdHooks,
): void {
    if (standaloneLocalDetectBusy) {
        return;
    }
    standaloneLocalDetectBusy = true;
    const dlgGen = openSynthIdDialog({
        loading: true,
        loadingLabel: filePath
            ? "正在强制重新检测本地文件…"
            : "请选择本地媒体文件并等待 SynthID 检测…",
    });
    hooks?.onBusyChange?.(true, dlgGen);

    void siToolsApi.detectSynthIdLocalFile({ filePath, forceRefresh })
        .then(res => {
            if (getSynthIdDialogGeneration() !== dlgGen) {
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
                        ? () => runStandaloneLocalSynthIdDetect(targetPath, true, hooks)
                        : undefined,
                });
                hooks?.onStatusUpdated?.();
            }
            else {
                openSynthIdDialog({
                    error: res.error || "SynthID 检测失败",
                    notConfigured: res.notConfigured,
                });
            }
        })
        .catch(() => {
            if (getSynthIdDialogGeneration() !== dlgGen) {
                return;
            }
            openSynthIdDialog({ error: "本地文件检测失败" });
        })
        .finally(() => {
            standaloneLocalDetectBusy = false;
            hooks?.onBusyChange?.(false, dlgGen);
        });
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
.sitools-iv-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 4px 14px 10px;
}
.sitools-iv-chips__label {
    font-size: 11.5px;
    color: var(--text_secondary, #6b7280);
    margin-right: 2px;
}
.sitools-iv-chip {
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid var(--border_secondary, rgba(0, 0, 0, 0.1));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.03));
    color: var(--text_primary, #1f2937);
    font-size: 11.5px;
    line-height: 16px;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.sitools-iv-chip:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    border-color: var(--brand_standard, #0099ff);
    color: var(--brand_standard, #0099ff);
}
.sitools-iv-chip.is-active {
    background: var(--brand_standard, #0099ff);
    border-color: var(--brand_standard, #0099ff);
    color: #ffffff;
}
body[q-theme="dark"] .sitools-iv-chip:not(.is-active),
body.q-theme-tokens-dark .sitools-iv-chip:not(.is-active) {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.12);
    color: #e5e7eb;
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
        description: "QQ 空间、手机卡片、群聊徽章、第三方看图、多平台预览与群工具",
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
            const pokeSettingsDialog = new PokeSettingsDialog();
            const alertInboxDialog = new KeywordAlertInboxDialog();
            let localDetectBusy = standaloneLocalDetectBusy;
            let localDetectDlgGen = -1;
            let renderRafId = 0;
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
            let ivDetectedViewers: DetectedImageViewerItem[] = [];
            let ivDetectedLoaded = false;
            let ivBusy = false;
            let ivExeDraft = cfg.imageViewer.executablePath;
            let ivArgsDraft = cfg.imageViewer.arguments;
            let ivNotice: { text: string; tone: "info" | "error" } | null = null;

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
                if (disposed || renderRafId) {
                    return;
                }
                renderRafId = window.requestAnimationFrame(() => {
                    renderRafId = 0;
                    if (!disposed && container.isConnected) {
                        renderContentNow();
                    }
                });
            };

            const localSynthIdHooks: LocalSynthIdHooks = {
                onStatusUpdated: () => {
                    void loadSynthIdStatus().then(() => {
                        if (!disposed) {
                            renderContent();
                        }
                    });
                },
                onBusyChange: (busy, dlgGen) => {
                    localDetectBusy = busy;
                    localDetectDlgGen = busy ? dlgGen : -1;
                    if (!disposed) {
                        renderContent();
                    }
                },
            };

            const renderContentNow = (): void => {
                const st = cfg.specialTitle;
                const me = cfg.marketEmoji;
                const av = cfg.aiVoice;
                const pl = cfg.profileLike;
                const pt = cfg.pokeTools;
                const gb = cfg.groupBadges;
                const gt = cfg.groupTools;
                const mi = cfg.messageInspector;
                const iv = cfg.imageViewer;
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
                            text: "Packet 接口当前已锁定，部分群管理与文件直链能力需在开发者选项中解锁。",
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
                        title: "担任群主的群数",
                        tail: createValueSpan(
                            status ? `${status.ownedGroupCount} 个` : "—",
                        ),
                    }),
                ];

                nodes.push(group("运行状态", statusRows, { extra: refreshBtn }));

                const specialTitleGroup = group("群专属头衔", [
                    row({
                        title: "头像右键「修改群头衔」",
                        tip: "校验 18 字节上限，支持一键清空",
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
                        title: "仅群主群聊显示",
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
                        title: "群成员列表头像右键",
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
                        title: "点击表情看详情",
                        tip: "查看整套动图，支持云端增删与离线保存",
                        tail: select<MarketEmojiClickMode>({
                            value: me.enabled ? me.clickMode : "off",
                            options: [
                                { value: "ctrl-click", label: "Ctrl + 单击" },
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
                        title: "右键「表情详情」",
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
                        title: "云端同步平台",
                        disabled: !marketEmojiActive,
                        tail: select<MarketEmojiPlatformMode>({
                            value: me.platform,
                            disabled: !marketEmojiActive,
                            options: [
                                { value: "both", label: "全平台" },
                                { value: "2", label: "Win / Android" },
                                { value: "3", label: "iOS / Mac" },
                            ],
                            onChange: platform => {
                                void applyPatch({
                                    marketEmoji: { platform },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "嵌入原版表情面板",
                        tip: "在原生表情栏直接浏览发送本地套图",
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
                        title: "工具栏「本地表情」",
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
                        title: "详情页单击即发",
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
                        title: "工具栏「群 AI 语音」",
                        tip: "支持语音 / 唱歌双模式试听与合成发送",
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

                const profileLikeGroup = group("快捷点赞", [
                    row({
                        title: "头像右键「给 TA 点赞」",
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
                        title: "单次点赞数",
                        disabled: !pl.enabled,
                        tail: select<"10" | "20">({
                            value: String(pl.defaultCount) as "10" | "20",
                            disabled: !pl.enabled,
                            options: [
                                { value: "10", label: "10 次（普通）" },
                                { value: "20", label: "20 次（SVIP）" },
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
                        title: "群成员列表头像右键",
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

                const pokeToolsGroup = group("拍一拍", [
                    row({
                        title: "启用拍一拍",
                        tip: "快捷拍一拍与自定义后缀文案",
                        tail: toggle({
                            checked: pt.enabled,
                            onChange: enabled => {
                                void applyPatch({ pokeTools: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "头像右键「拍一拍 TA」",
                        disabled: !pt.enabled,
                        tail: toggle({
                            checked: pt.avatarContextMenu,
                            disabled: !pt.enabled,
                            onChange: avatarContextMenu => {
                                void applyPatch({ pokeTools: { avatarContextMenu } });
                            },
                        }),
                    }),
                    row({
                        title: "群成员列表头像右键",
                        disabled: !pt.enabled || !pt.avatarContextMenu,
                        tail: toggle({
                            checked: pt.enableMemberListAvatar,
                            disabled: !pt.enabled || !pt.avatarContextMenu,
                            onChange: enableMemberListAvatar => {
                                void applyPatch({ pokeTools: { enableMemberListAvatar } });
                            },
                        }),
                    }),
                    row({
                        title: "自定义文案",
                        tip: "读取并同步账号拍一拍后缀与开关",
                        disabled: !pt.enabled,
                        tail: button("编辑文案", {
                            variant: "secondary",
                            disabled: !pt.enabled,
                            onClick: () => {
                                pokeSettingsDialog.open();
                            },
                        }),
                    }),
                ]);

                const groupBadgesGroup = group("群聊徽章", [
                    row({
                        title: "启用群聊徽章",
                        tip: "在群聊昵称旁显示群荣誉、铭牌与头衔",
                        tail: toggle({
                            checked: gb.enabled,
                            onChange: enabled => {
                                void applyPatch({ groupBadges: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "群荣誉与火花",
                        tip: "龙王、炽焰 / 之火等，遵循群关闭开关",
                        disabled: !gb.enabled,
                        tail: toggle({
                            checked: gb.groupHonor,
                            disabled: !gb.enabled,
                            onChange: groupHonor => {
                                void applyPatch({ groupBadges: { groupHonor } });
                            },
                        }),
                    }),
                    row({
                        title: "会员炫彩动态图标",
                        tip: "按成员特权区分经典与炫彩样式",
                        disabled: !gb.enabled || !gb.groupHonor,
                        tail: toggle({
                            checked: gb.preferRichHonorIcon,
                            disabled: !gb.enabled || !gb.groupHonor,
                            onChange: preferRichHonorIcon => {
                                void applyPatch({ groupBadges: { preferRichHonorIcon } });
                            },
                        }),
                    }),
                    row({
                        title: "炫彩群头衔底图",
                        tip: "叠加 SVIP / 大会员头衔动效底图",
                        disabled: !gb.enabled,
                        tail: toggle({
                            checked: gb.richTitleBg,
                            disabled: !gb.enabled,
                            onChange: richTitleBg => {
                                void applyPatch({ groupBadges: { richTitleBg } });
                            },
                        }),
                    }),
                    row({
                        title: "会员铭牌与挂饰",
                        tip: "VIP / SVIP / 大会员铭牌及扩展挂饰",
                        disabled: !gb.enabled,
                        tail: toggle({
                            checked: gb.vipNameplate,
                            disabled: !gb.enabled,
                            onChange: vipNameplate => {
                                void applyPatch({ groupBadges: { vipNameplate } });
                            },
                        }),
                    }),
                    row({
                        title: "仅显示已佩戴",
                        tip: "遵循手机 QQ 佩戴与隐藏开关",
                        disabled: !gb.enabled || !gb.vipNameplate,
                        tail: toggle({
                            checked: gb.onlyWornVipBadges,
                            disabled: !gb.enabled || !gb.vipNameplate,
                            onChange: onlyWornVipBadges => {
                                void applyPatch({ groupBadges: { onlyWornVipBadges } });
                            },
                        }),
                    }),
                    row({
                        title: "额外特权徽章",
                        tip: "黄钻、绿钻等图标（默认关闭）",
                        disabled: !gb.enabled,
                        tail: toggle({
                            checked: gb.privilegeIcons,
                            disabled: !gb.enabled,
                            onChange: privilegeIcons => {
                                void applyPatch({ groupBadges: { privilegeIcons } });
                            },
                        }),
                    }),
                    row({
                        title: "SVIP / 大会员红名",
                        tip: "群聊昵称红色高亮（默认关闭）",
                        disabled: !gb.enabled,
                        tail: toggle({
                            checked: gb.svipRedName,
                            disabled: !gb.enabled,
                            onChange: svipRedName => {
                                void applyPatch({ groupBadges: { svipRedName } });
                            },
                        }),
                    }),
                    row({
                        title: "自己消息也显示",
                        disabled: !gb.enabled,
                        tail: toggle({
                            checked: gb.showOnSelfMessages,
                            disabled: !gb.enabled,
                            onChange: showOnSelfMessages => {
                                void applyPatch({ groupBadges: { showOnSelfMessages } });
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
                        title: "群投票",
                        tip: "聊天内投票、查结果与发起投票",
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
                        title: "群精华窗口增强",
                        tip: "搜索、筛选、加载全部与导出 Markdown",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.essencePanel,
                            disabled: !gt.enabled,
                            onChange: essencePanel => {
                                void applyPatch({
                                    groupTools: { essencePanel },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键「设为群精华」",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.contextMenuEssence,
                            disabled: !gt.enabled,
                            onChange: contextMenuEssence => {
                                void applyPatch({
                                    groupTools: { contextMenuEssence },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "群相册窗口增强",
                        tip: "原图复制保存与批量提取原图链接",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.groupAlbum,
                            disabled: !gt.enabled,
                            onChange: groupAlbum => {
                                void applyPatch({
                                    groupTools: { groupAlbum },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "潜水成员排查",
                        tip: "按未发言天数筛选、白名单与导出",
                        disabled: !gt.enabled,
                        tail: toggle({
                            checked: gt.inactiveAudit,
                            disabled: !gt.enabled,
                            onChange: inactiveAudit => {
                                void applyPatch({
                                    groupTools: { inactiveAudit },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "群数据中心",
                        tip: "活跃趋势、分层与群画像",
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
                        tip: "管理本群与跨群通用黑名单",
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
                        title: "头像右键拉黑",
                        tip: "二次确认后加入黑名单",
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
                        title: "顶栏「群打卡」",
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
                        title: "顶部「群待办」",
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
                        title: "工具栏「群工具箱」",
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
                        title: "右键「设为群待办」",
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

                /* ==================== 第三方图片查看器替换 ==================== */
                const runIvBusy = async (action: () => Promise<void>): Promise<void> => {
                    if (disposed || ivBusy) {
                        return;
                    }
                    ivBusy = true;
                    renderContent();
                    try {
                        await action();
                    }
                    catch (err) {
                        rendererLog.warn(`ImageViewer settings action failed: ${String(err)}`);
                        if (!disposed) {
                            ivNotice = { text: "操作失败，请检查程序路径后重试", tone: "error" };
                        }
                    }
                    finally {
                        if (!disposed) {
                            ivBusy = false;
                            renderContent();
                        }
                    }
                };

                const ivCustomMode = iv.mode === "custom";
                const ivExeInput = input({
                    value: ivExeDraft,
                    placeholder: "例如 C:\\Program Files\\BandiView\\BandiView.exe",
                    disabled: !iv.enabled || !ivCustomMode || ivBusy,
                    width: "260px",
                    onChange: val => {
                        ivExeDraft = val;
                        void applyPatch({ imageViewer: { executablePath: val.trim() } });
                    },
                });
                ivExeInput.autocomplete = "off";
                ivExeInput.spellcheck = false;
                ivExeInput.addEventListener("input", () => {
                    ivExeDraft = ivExeInput.value;
                });

                const ivArgsInput = input({
                    value: ivArgsDraft,
                    placeholder: "\"{path}\"",
                    disabled: !iv.enabled || !ivCustomMode || ivBusy,
                    width: "220px",
                    onChange: val => {
                        ivArgsDraft = val;
                        void applyPatch({ imageViewer: { arguments: val } });
                    },
                });
                ivArgsInput.autocomplete = "off";
                ivArgsInput.spellcheck = false;
                ivArgsInput.addEventListener("input", () => {
                    ivArgsDraft = ivArgsInput.value;
                });

                const ivActionsRow = document.createElement("div");
                ivActionsRow.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 14px 10px";
                ivActionsRow.append(
                    button("选择程序", {
                        variant: "secondary",
                        disabled: !iv.enabled || !ivCustomMode || ivBusy,
                        onClick: () => {
                            void runIvBusy(async () => {
                                const res = await siToolsApi.pickImageViewerExecutable();
                                if (disposed || res.cancelled) {
                                    return;
                                }
                                if (!res.ok || !res.executablePath) {
                                    ivNotice = { text: res.error || "选择程序失败", tone: "error" };
                                    return;
                                }
                                ivExeDraft = res.executablePath;
                                ivNotice = { text: `已选择：${res.executablePath}`, tone: "info" };
                                await applyPatch({
                                    imageViewer: {
                                        mode: "custom",
                                        executablePath: res.executablePath,
                                    },
                                });
                            });
                        },
                    }),
                    button("自动检测", {
                        variant: "secondary",
                        disabled: !iv.enabled || !ivCustomMode || ivBusy,
                        onClick: () => {
                            void runIvBusy(async () => {
                                const res = await siToolsApi.detectExternalImageViewers();
                                if (disposed) {
                                    return;
                                }
                                ivDetectedViewers = res.viewers ?? [];
                                ivDetectedLoaded = true;
                                ivNotice = ivDetectedViewers.length > 0
                                    ? { text: `检测到 ${ivDetectedViewers.length} 个看图软件，点击下方选用`, tone: "info" }
                                    : { text: "未检测到常见看图软件，请手动选择程序", tone: "info" };
                            });
                        },
                    }),
                    button("测试打开", {
                        variant: "primary",
                        disabled: !iv.enabled || ivBusy || (ivCustomMode && !ivExeDraft.trim()),
                        onClick: () => {
                            void runIvBusy(async () => {
                                if (ivCustomMode && ivExeDraft.trim() !== iv.executablePath) {
                                    await applyPatch({
                                        imageViewer: {
                                            executablePath: ivExeDraft.trim(),
                                            arguments: ivArgsDraft,
                                        },
                                    });
                                }
                                const res = await siToolsApi.testExternalImageViewer();
                                if (disposed) {
                                    return;
                                }
                                ivNotice = {
                                    text: res.ok ? (res.message || "已启动外部查看器") : (res.error || "启动失败"),
                                    tone: res.ok ? "info" : "error",
                                };
                            });
                        },
                    }),
                );

                const ivBody: HTMLElement[] = [
                    row({
                        title: "启用第三方查看器",
                        tip: "点击 QQ 图片改用外部软件打开",
                        tail: toggle({
                            checked: iv.enabled,
                            onChange: enabled => {
                                void applyPatch({ imageViewer: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "打开方式",
                        disabled: !iv.enabled,
                        tail: select<ExternalImageViewerMode>({
                            value: iv.mode,
                            disabled: !iv.enabled,
                            options: [
                                { value: "custom", label: "指定第三方程序" },
                                { value: "system", label: "系统默认应用" },
                            ],
                            onChange: mode => {
                                void applyPatch({ imageViewer: { mode } });
                            },
                        }),
                    }),
                ];

                if (ivNotice) {
                    ivBody.push(
                        alert({
                            text: ivNotice.text,
                            tone: ivNotice.tone === "error" ? "error" : undefined,
                            block: true,
                        }),
                    );
                }

                if (ivCustomMode) {
                    ivBody.push(
                        row({
                            title: "程序路径",
                            tip: "如 BandiView、Honeyview、ImageGlass",
                            disabled: !iv.enabled,
                            tail: ivExeInput,
                        }),
                        ivActionsRow,
                    );
                    if (ivDetectedLoaded && ivDetectedViewers.length > 0) {
                        const chipBar = document.createElement("div");
                        chipBar.className = "sitools-iv-chips";
                        const lbl = document.createElement("span");
                        lbl.className = "sitools-iv-chips__label";
                        lbl.textContent = "已检测到：";
                        chipBar.append(lbl);
                        for (const item of ivDetectedViewers) {
                            const chip = document.createElement("button");
                            chip.type = "button";
                            const isSelected = iv.executablePath.toLowerCase() === item.executablePath.toLowerCase();
                            chip.className = isSelected ? "sitools-iv-chip is-active" : "sitools-iv-chip";
                            chip.textContent = item.name;
                            chip.title = item.executablePath;
                            chip.disabled = !iv.enabled || ivBusy;
                            chip.addEventListener("click", () => {
                                ivExeDraft = item.executablePath;
                                ivArgsDraft = item.defaultArgs;
                                ivNotice = { text: `已选用 ${item.name}`, tone: "info" };
                                void applyPatch({
                                    imageViewer: {
                                        mode: "custom",
                                        executablePath: item.executablePath,
                                        arguments: item.defaultArgs,
                                    },
                                });
                            });
                            chipBar.append(chip);
                        }
                        ivBody.push(chipBar);
                    }
                    ivBody.push(
                        row({
                            title: "启动参数",
                            tip: "{path} 为图片路径，留空直传",
                            disabled: !iv.enabled,
                            tail: ivArgsInput,
                        }),
                    );
                }
                else {
                    ivBody.push(ivActionsRow);
                }

                ivBody.push(
                    row({
                        title: "仅替换图片",
                        tip: "视频仍用 QQ 内置播放器",
                        disabled: !iv.enabled,
                        tail: toggle({
                            checked: iv.onlyImages,
                            disabled: !iv.enabled,
                            onChange: onlyImages => {
                                void applyPatch({ imageViewer: { onlyImages } });
                            },
                        }),
                    }),
                    row({
                        title: "优先打开原图",
                        tip: "未落盘自动下载，失败回退缩略图",
                        disabled: !iv.enabled,
                        tail: toggle({
                            checked: iv.preferOriginal,
                            disabled: !iv.enabled,
                            onChange: preferOriginal => {
                                void applyPatch({ imageViewer: { preferOriginal } });
                            },
                        }),
                    }),
                    row({
                        title: "Shift 临时用原版",
                        tip: "按住 Shift 点击打开 QQ 原版查看器",
                        disabled: !iv.enabled,
                        tail: toggle({
                            checked: iv.shiftBypass,
                            disabled: !iv.enabled,
                            onChange: shiftBypass => {
                                void applyPatch({ imageViewer: { shiftBypass } });
                            },
                        }),
                    }),
                );

                const imageViewerGroup = group("图片查看器替换", ivBody);

                const mediaToolsGroup = group("语音、视频与文件", [
                    row({
                        title: "自定义音频发语音",
                        tip: "导入本地音频裁剪试听，直发原生语音条",
                        tail: toggle({
                            checked: mt.enabled && mt.customVoiceSend,
                            onChange: customVoiceSend => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || mt.contextMenuVoiceTools
                                            || mt.preferShortVideo
                                            || mt.fixNonStandardVoice
                                            || customVoiceSend,
                                        customVoiceSend,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "非标语音播放修复",
                        tip: "兼容 WAV / MP3 / OGG / M4A / FLAC / AMR",
                        tail: toggle({
                            checked: mt.enabled && mt.fixNonStandardVoice,
                            onChange: fixNonStandardVoice => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || mt.contextMenuVoiceTools
                                            || mt.preferShortVideo
                                            || mt.customVoiceSend
                                            || fixNonStandardVoice,
                                        fixNonStandardVoice,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "视频优先转小视频",
                        tip: "兼容 MP4 自动发小视频，Shift 点击发原文件",
                        tail: toggle({
                            checked: mt.enabled && mt.preferShortVideo,
                            onChange: preferShortVideo => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || mt.contextMenuVoiceTools
                                            || mt.fixNonStandardVoice
                                            || mt.customVoiceSend
                                            || preferShortVideo,
                                        preferShortVideo,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "小视频上限 (MB)",
                        tip: "超出体积保持以文件发送",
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
                        title: "右键复制文件直链",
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
                                            || mt.fixNonStandardVoice
                                            || mt.customVoiceSend,
                                        contextMenuFileUrl,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键语音工具",
                        tip: "语音转文字与按原格式保存音频",
                        tail: toggle({
                            checked: mt.enabled && mt.contextMenuVoiceTools,
                            onChange: contextMenuVoiceTools => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled:
                                            mt.contextMenuFileUrl
                                            || contextMenuVoiceTools
                                            || mt.preferShortVideo
                                            || mt.fixNonStandardVoice
                                            || mt.customVoiceSend,
                                        contextMenuVoiceTools,
                                    },
                                });
                            },
                        }),
                    }),
                ]);

                const forwardBuilderGroup = group("合并转发", [
                    row({
                        title: "工具栏「构造合并转发」",
                        tip: "自定义发言人与内容构造转发卡片",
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
                        title: "修复转发默认头像",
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

                const messageInspectorGroup = group("消息详情查看", [
                    row({
                        title: "右键「查看原始信息」",
                        tip: "查看消息结构、链接、MD5 与 JSON",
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

                const keywordAlertGroup = group("关键词与关注提醒", [
                    row({
                        title: "启用消息提醒",
                        tip: "监控免打扰群关键词与特别关注成员",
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
                        title: "监听关键词",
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
                        tip: "逗号分隔，发言即提醒",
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
                            placeholder: "留空监听全部群",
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
                        title: "提醒冷却（秒）",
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
                        title: "系统桌面通知",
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
                        title: "窗口内提醒横幅",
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
                        title: "提醒收件箱胶囊",
                        tip: "记录最近 100 条，未读时浮现胶囊",
                        disabled: !ka.enabled,
                        tail: toggle({
                            checked: ka.inboxEnabled,
                            disabled: !ka.enabled,
                            onChange: inboxEnabled => {
                                void applyPatch({
                                    keywordAlert: { inboxEnabled },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "收件箱与测试",
                        disabled: !ka.enabled,
                        tail: [
                            button("打开收件箱", {
                                variant: "secondary",
                                onClick: () => {
                                    alertInboxDialog.open();
                                },
                            }),
                            button("发送测试", {
                                variant: "secondary",
                                disabled: !ka.enabled,
                                onClick: () => {
                                    void siToolsApi.testKeywordAlert().catch(err => {
                                        rendererLog.error(`testKeywordAlert failed: ${String(err)}`);
                                        ui.toast("发送测试通知失败", "error");
                                    });
                                },
                            }),
                        ],
                    }),
                ]);

                const qzoneRecomGroup = group("QQ 空间与空友爱看", [
                    row({
                        title: "启用 QQ 空间",
                        tip: "内嵌空友爱看、好友动态与回忆（Alt+Q）",
                        tail: toggle({
                            checked: qr.enabled,
                            onChange: enabled => {
                                void applyPatch({ qzoneRecom: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "接管左侧「空间」",
                        tip: "左键开关、右键菜单、中键/Shift 原版",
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
                        title: "默认视图",
                        disabled: !qr.enabled,
                        tail: select<QzoneDefaultTab>({
                            value: qr.defaultTab,
                            disabled: !qr.enabled,
                            options: [
                                { value: "last", label: "记住上次" },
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
                        title: "头像右键看空间",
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
                        title: "备用侧边栏入口",
                        tip: "未接管或原版入口隐藏时显示",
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
                        title: "过滤推荐广告",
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
                        title: "触底自动加载",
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
                        title: "启用链接预览",
                        tip: `解析 ${LINK_PREVIEW_PROVIDERS.length} 个主流平台链接与分享卡片`,
                        tail: toggle({
                            checked: lc.enabled,
                            onChange: enabled => {
                                void applyPatch({ linkCards: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "隐藏原版预览",
                        tip: "仅隐藏插件已接管的原生预览块",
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

                const linkCardsGroup = group("多平台链接预览", linkCardsBody, {
                    note: "若同时启用了 clover-link-cards，请禁用其一避免卡片重复。",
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
                            if (disposed || localDetectBusy) {
                                return;
                            }
                            runStandaloneLocalSynthIdDetect(undefined, false, localSynthIdHooks);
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
                        title: "启用水印检测",
                        tip: "检测 SynthID / C2PA 水印与热力图",
                        tail: toggle({
                            checked: sid.enabled,
                            onChange: enabled => {
                                void applyPatch({ synthId: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "右键媒体检测",
                        tip: "支持图片、视频、语音、文件与封面",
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

                const synthIdGroup = group("AI 水印检测 (SynthID)", synthIdBody, {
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

                const floatingUiGroup = group("浮窗与菜单", [
                    row({
                        title: "右键菜单折叠",
                        tip: "收纳进「SiTools ›」，下方逐项设平铺/收折",
                        tail: toggle({
                            checked: fui.foldContextMenu,
                            onChange: foldContextMenu => {
                                void applyPatch({ floatingUi: { foldContextMenu } });
                            },
                        }),
                    }),
                    ctxMenuConfigPanel,
                    row({
                        title: "胶囊停靠位置",
                        tip: "收折胶囊默认停靠边，支持自由拖动",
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
                        title: "弹窗展开位置",
                        tip: "修改后重置各弹窗默认位置",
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

                const templateCardsGroup = group("手机卡片渲染", [
                    row({
                        title: "启用手机卡片",
                        tip: "还原投票、PK、群活动与图片卡片",
                        tail: toggle({
                            checked: tc.enabled,
                            onChange: enabled => {
                                void applyPatch({ templateCards: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "美化分享卡片",
                        tip: "轻量渲染图文、小程序、名片与视频卡",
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
                        title: "不支持卡片兜底",
                        tip: "自动提取标题摘要，避免白屏提示",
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
                        title: "动态卡片同步",
                        tip: "实时拉取投票、PK 与活动进度",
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

                const superQQShowGroup = group("2D QQ 秀", [
                    row({
                        title: "启用 2D QQ 秀",
                        tip: "默认关闭，支持全身形象与互动名片",
                        tail: toggle({
                            checked: sqs.enabled,
                            onChange: enabled => {
                                void applyPatch({ superQQShow: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "聊天头像替换",
                        tip: "对方已开启时自动替换为全身形象",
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
                        title: "聊天形象动效",
                        tip: "仅可视区播放，离屏自动暂停",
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
                        title: "单击弹出互动名片",
                        tip: "卡内可回原生资料卡，不影响双击拍一拍",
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
                        title: "头像右键入口",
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
                        title: "侧边栏快捷入口",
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
                        title: "弹窗自动播放",
                        tip: "收折或关闭时暂停并释放显存",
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
                        title: "本地素材缓存",
                        tip: "上限 300 MB",
                        disabled: !sqs.enabled,
                        tail: sqsCacheBtn,
                    }),
                ]);

                nodes.push(
                    floatingUiGroup,
                    imageViewerGroup,
                    groupBadgesGroup,
                    templateCardsGroup,
                    superQQShowGroup,
                    qzoneRecomGroup,
                    linkCardsGroup,
                    mediaToolsGroup,
                    marketEmojiGroup,
                    synthIdGroup,
                    groupToolsGroup,
                    specialTitleGroup,
                    pokeToolsGroup,
                    profileLikeGroup,
                    aiVoiceGroup,
                    keywordAlertGroup,
                    forwardBuilderGroup,
                    messageInspectorGroup,
                );
                container.replaceChildren(...nodes);
            };

            renderContentNow();

            void siToolsApi.subscribeConfig(next => {
                if (disposed) {
                    return;
                }
                const prev = cfg;
                cfg = next;
                if (next.imageViewer.executablePath !== prev.imageViewer.executablePath) {
                    ivExeDraft = next.imageViewer.executablePath;
                }
                if (next.imageViewer.arguments !== prev.imageViewer.arguments) {
                    ivArgsDraft = next.imageViewer.arguments;
                }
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
                if (renderRafId) {
                    window.cancelAnimationFrame(renderRafId);
                    renderRafId = 0;
                }
                localSynthIdHooks.onStatusUpdated = null;
                localSynthIdHooks.onBusyChange = null;
                if (localDetectBusy && localDetectDlgGen >= 0 && getSynthIdDialogGeneration() === localDetectDlgGen) {
                    closeSynthIdDialog();
                }
                unsubConfig?.();
                unsubConfig = null;
                pokeSettingsDialog.dispose();
                alertInboxDialog.dispose();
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
