import type {
    DeepPartial,
    GitHubLinkSettings,
    MarketEmojiClickMode,
    MarketEmojiPlatformMode,
    PluginStatus,
    SiToolsConfig,
} from "../../shared";

import { ui } from "clover:renderer";
import { PLUGIN_NAME, PLUGIN_VERSION } from "../../shared";
import { rendererLog, siToolsApi } from "../bridge-client";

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

export function registerSiToolsSettingsPage(): () => void {
    return ui.registerSettingsPage({
        id: `${PLUGIN_NAME}:settings`,
        plugin: PLUGIN_NAME,
        title: PLUGIN_NAME,
        description: "QQNT 实用工具集",
        icon: PLUGIN_LOGO_SVG,
        placement: "panel",
        order: 20,
        async render(container) {
            let disposed = false;
            let cfg: SiToolsConfig = await siToolsApi.getConfig();
            let status: PluginStatus | null = null;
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
            let ghNotice: { text: string; tone: "info" | "error" } | null = null;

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

            await Promise.all([loadStatus(), loadGithubSettings()]);
            if (disposed) {
                return;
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
                const nodes: HTMLElement[] = [];

                if (status?.packetLocked) {
                    nodes.push(
                        alert({
                            tone: "warn",
                            block: true,
                            text: "Packet 接口未解锁，请在 CloverNT 开发者选项中解锁后使用修改群头衔、群 AI 语音、群打卡与待办、文件直链等功能。",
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

                const groupToolsGroup = group("群工具箱（打卡 / 待办 / 禁言 / 荣誉）", [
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
                        title: "群聊右上角显示「群打卡」按钮",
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
                        title: "群聊顶部悬浮显示「群待办」横幅",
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
                        title: "聊天工具栏显示「群工具箱」按钮",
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
                        title: "右键群消息显示「设为群待办」",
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

                const mediaToolsGroup = group("文件直链 & 语音工具", [
                    row({
                        title: "右键文件消息显示「复制文件直链」",
                        tip: "支持群文件与私聊文件直链，便于外部下载器高速下载",
                        tail: toggle({
                            checked: mt.enabled && mt.contextMenuFileUrl,
                            onChange: contextMenuFileUrl => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled: contextMenuFileUrl || mt.contextMenuVoiceTools,
                                        contextMenuFileUrl,
                                    },
                                });
                            },
                        }),
                    }),
                    row({
                        title: "右键语音消息显示「语音转文字 / 保存语音音频」",
                        tail: toggle({
                            checked: mt.enabled && mt.contextMenuVoiceTools,
                            onChange: contextMenuVoiceTools => {
                                void applyPatch({
                                    mediaTools: {
                                        enabled: mt.contextMenuFileUrl || contextMenuVoiceTools,
                                        contextMenuVoiceTools,
                                    },
                                });
                            },
                        }),
                    }),
                ]);

                const forwardBuilderGroup = group("合并转发增强", [
                    row({
                        title: "聊天工具栏显示「构造合并转发」按钮",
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
                        title: "修复合并转发中的企鹅默认头像",
                        tip: "优先加载消息体 multiTransInfo.fromFaceUrl 携带的真实发送者头像",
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
                        title: "右键消息显示「查看原始信息」",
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

                const keywordAlertGroup = group("免打扰群关键词 & 特别关注提醒", [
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
                        tip: "逗号分隔；支持 /正则/i 语法",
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
                        tip: "逗号分隔，群内发言即触发提醒",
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
                        tip: "留空则监听全部群聊，填写则仅监听指定群",
                        disabled: !ka.enabled,
                        tail: input({
                            value: ka.groupIds.join(", "),
                            placeholder: "留空=全部群，或逗号分隔群号",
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

                const qzoneRecomGroup = group("空友爱看（空间推荐流）", [
                    row({
                        title: "启用「空友爱看」功能",
                        tip: "通过 QzoneV4Service 直接在 PC QQNT 浏览空友爱看动态、查看详情评论、点赞与评论（快捷键 Alt+Q）",
                        tail: toggle({
                            checked: qr.enabled,
                            onChange: enabled => {
                                void applyPatch({ qzoneRecom: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "左侧导航栏显示「空友爱看」入口",
                        tip: "在主窗口左侧导航栏挂载入口按钮，同时兼容原生与 QQ_Telegram 文件夹轨道",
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
                        tip: "自动隐藏推荐流中的商业推广卡片",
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
                        title: "滚动到底部自动加载更多",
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

                const ghTokenInput = input({
                    value: ghTokenDraft,
                    placeholder: "粘贴 GitHub Personal Access Token",
                    disabled: !lc.enabled || ghBusy,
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
                    disabled: !lc.enabled || ghBusy || !(ghTokenDraft.trim().length > 0 && ghTokenDraft.trim() === ghTestedToken),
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
                    const canSave = lc.enabled && !ghBusy && ghTokenDraft.trim().length > 0 && ghTokenDraft.trim() === ghTestedToken;
                    ghSaveTokenBtn.disabled = !canSave;
                    ghSaveTokenBtn.setAttribute("aria-disabled", String(!canSave));
                });

                const ghTokenActions = document.createElement("div");
                ghTokenActions.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 14px";
                ghTokenActions.append(
                    button("测试 Token", {
                        variant: "secondary",
                        disabled: !lc.enabled || ghBusy,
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
                        disabled: !lc.enabled || ghBusy || !ghSettings.hasToken,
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
                    placeholder: "例如 127.0.0.1:7890 或 socks5://127.0.0.1:1080",
                    disabled: !lc.enabled || ghBusy,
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
                        disabled: !lc.enabled || ghBusy,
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
                        disabled: !lc.enabled || ghBusy || !ghSettings.proxyAddress,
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
                    ? "无法读取当前 GitHub 预览配置，请重试"
                    : ghSettings.rateLimitedUntil && ghSettings.rateLimitedUntil > Date.now()
                        ? "GitHub API 暂时限流，普通链接仍可直接打开"
                        : ghSettings.hasToken
                            ? "Token 已通过系统安全存储加密保存在本地（含 Token 时不落盘预览缓存）"
                            : "普通 GitHub HTTPS 链接无需 Token；配置 Token 可提高 API 限额并启用增强识别";

                const linkCardsBody: HTMLElement[] = [
                    row({
                        title: "启用 GitHub 链接预览卡片",
                        tip: "在聊天消息下方自动展示 GitHub 仓库、Issue、PR、Commit、Release 与用户资料预览卡片（多链接支持滚轮与圆点切换）",
                        tail: toggle({
                            checked: lc.enabled,
                            onChange: enabled => {
                                void applyPatch({ linkCards: { enabled } });
                            },
                        }),
                    }),
                    row({
                        title: "隐藏 QQ 原生 GitHub 链接预览",
                        tip: "接管 GitHub 链接后自动隐藏气泡内 QQ 自带的 .link-info 预览块（不影响 B 站等其他网站链接预览）",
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
                        title: ["本地 Token 状态", ghStatusTag],
                        tip: ghStatusTip,
                        wrapTip: true,
                        disabled: !lc.enabled,
                    }),
                    row({
                        title: "GitHub Token",
                        tip: "需先点击「测试 Token」通过后再保存；仅用于 GitHub API 请求",
                        wrapTip: true,
                        disabled: !lc.enabled || ghBusy,
                        tail: ghTokenInput,
                    }),
                    ghTokenActions,
                    row({
                        title: "增强链接识别",
                        tip: "识别裸域名 github.com/...、owner/repo、owner/repo#编号 和 owner/repo@SHA（需先保存有效 Token）",
                        wrapTip: true,
                        disabled: !lc.enabled || ghBusy || !ghSettings.hasToken,
                        tail: toggle({
                            checked: ghSettings.enhanced,
                            disabled: !lc.enabled || ghBusy || !ghSettings.hasToken,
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
                        title: "GitHub 请求代理",
                        tip: "仅代理本插件的 GitHub API 请求，留空则沿用 QQ 默认网络（支持 host:port / HTTP(S) / SOCKS4/5）",
                        wrapTip: true,
                        disabled: !lc.enabled || ghBusy,
                        tail: ghProxyInput,
                    }),
                    ghProxyActions,
                ];
                if (ghNotice) {
                    linkCardsBody.splice(
                        1,
                        0,
                        alert({
                            text: ghNotice.text,
                            tone: ghNotice.tone === "error" ? "error" : undefined,
                            block: true,
                        }),
                    );
                }

                const linkCardsGroup = group("GitHub 链接预览卡片", linkCardsBody, {
                    note: "移植自 clover-link-cards：本地安全存储 Token、独立代理 Session、纯 DOM 安全 Markdown 渲染。若同时启用独立版 clover-link-cards 请禁用其一避免重复卡片。",
                    extra: tag("本地加密", "ok"),
                });

                nodes.push(
                    qzoneRecomGroup,
                    linkCardsGroup,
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

            return () => {
                disposed = true;
                ghTokenDraft = "";
                ghTestedToken = "";
            };
        },
    });
}
