# CloverNTSiTools

基于 [CloverNT (CloverCore)](https://github.com/CloverNT/CloverCore) 的 QQNT 实用工具集插件（TypeScript ESM），定位为与 [CloverUtils](https://github.com/CloverNT/CloverUtils) 零功能重叠的日常效率与群聊工具扩展。

## 功能列表

- **右键头像修改群专属头衔**
  - 在群聊消息列表或右侧群成员列表中**右键点击成员头像**，菜单中新增 **「修改群头衔」**。
  - 原生 QQNT 风格弹窗自动读取当前专属头衔，支持 UTF-8 18 字节限制校验与一键清空。
  - 底层调用 `nt.group.setSpecialTitle`（`OidbSvcTrpcTcp.0x8fc_2`，永久有效 `-1`）。
- **商城表情详情、云端增删与本地下载（支持已下架套图）**
  - 在聊天中按住 **`Ctrl` + 点击商城表情**（可在设置切为「直接单击」，也支持右键菜单 **「表情详情」**），弹出原生风格详情弹窗，展示封面、名称、体积、简介及全套动图。
  - 自动结合 `BQMallSvc.TabOpReq`（`subcmd=2`）判断是否已在云端列表：未拥有可一键 **「添加表情」**（实时提示服务端返回如 `物品已下架 (21001)`），已拥有可 **「移除表情」**（`subcmd=1`）。
  - 常驻 **「本地下载」** 按钮：通过 `getMarketEmoticonEncryptKeys` 与 `BQMallSvc.TabOpReq`（`subcmd=3`）批量拉取加密 `key` 并持久化本地，**已下架套图**也能通过 `seg.marketFace` 发送为真正的动态商城表情。
  - 支持三种可独立开关的发送入口：**嵌入 QQ 原生表情面板底部标签栏**（零闪烁/无感关闭/毛玻璃原生质感）、聊天工具栏独立「本地表情」弹出面板、详情弹窗点击即发。
- **群 AI 语音（AI 角色配音）**
  - 聊天工具栏新增 **「群 AI 语音」** 弹出面板，支持「语音 / 唱歌」双模式切换、音色分类筛选、音频在线试听与文本合成发送。
  - 底层调用 `OidbSvcTrpcTcp.0x929d_0` 与 `OidbSvcTrpcTcp.0x929b_0`，合成完成后由服务端自动下发真实群 AI 语音条。
- **右键头像一键点赞**
  - 在群聊消息、私聊消息及右侧群成员列表右键头像，新增 **「给 TA 点赞」**（可在设置切换 `×10` / `×20`）。
  - Packet 解锁时走 `OidbSvcTrpcTcp.0x7e5_104`（好友与群陌生人均可用），未解锁时自动回退至 `nt.friend.sendLike`。
- **群聊右上角「群打卡」、顶部悬浮「群待办」与精简「群工具箱」**
  - **右上角群打卡**：在群聊顶栏右侧操作图标区新增与 QQNT 原生线框一致的打卡 Logo 按钮（`OidbSvcTrpcTcp.0xeb7_1`），点击一键打卡并显示连续天数与排名。
  - **顶部悬浮群待办**：群聊消息区顶栏正下方毛玻璃悬浮横幅自动展示当前群待办（`0xf8e_1`，无文本摘要时自动通过 `nt.msg.getSingleMessageBySeq` 补齐原消息内容），支持展开全文、标记完成（`0xf90_2`）、移除待办（`0xf90_3`）与持久化暂时收起；右键任意群消息新增 **「设为群待办」**（`0xf90_1`）。
  - **群工具箱**：聊天工具栏弹出面板查看全群**禁言名单**（`nt.group.getShutUpMemberList`，管理员/群主一键解禁）与**群荣誉**（龙王 / 群聊之火 / 群聊炽焰 / 冒尖小春笋 / 快乐源泉，`nt.group.getHonorInfo`）。
- **文件直链提取 & 语音工具**
  - 右键群文件 / 私聊文件消息新增 **「复制文件直链」**（`nt.file.getGroupFileUrl` / `getPrivateFileUrl`），方便外部下载器高速下载。
  - 右键语音消息新增 **「语音转文字」**（`nt.msg.translateVoiceToText`）与 **「保存语音音频」**（`nt.file.getRecordInfo` + 系统保存对话框）。
- **自定义合并转发构造器**
  - 聊天工具栏新增 **「构造合并转发」** 弹窗，自由添加/排序多条「发言人 UIN + 昵称 + 内容」并自定义卡片标题与摘要，调用 `nt.msg.sendForwardNodes` 发送真实合并转发卡片。
- **免打扰群关键词 & 特别关注提醒**
  - 支持配置限定群号、关键词（普通子串或 `/正则/i`）、特别关注 QQ 号与冷却时间，命中时弹出系统桌面通知与窗口内 Toast。
- **查看消息原始信息**
  - 右键任意消息气泡新增 **「查看原始信息」**，0ms 秒开弹窗展示 `msgId` / `msgSeq` / `msgRandom` / 发送者 UIN 与 UID / 图片预览与签名直链及 MD5 / 商城表情 `itemId`、`emojiId`、`key`（支持一键直达「表情详情」），完整兼容商城表情、语音、文件与普通消息，并提供折叠式 `elements JSON` 与完整 `msgRecord JSON` 一键复制。
- **统一设置页**
  - 在 **QQ 设置 → CloverNT → CloverNTSiTools** 中按需配置所有功能开关与参数。

## 前置要求（桌面模式）

部分依赖底层发包协议的功能（修改群头衔、商城表情云端列表与密钥、群 AI 语音、群打卡与待办、文件直链、OIDB 点赞）需先在桌面模式下解锁 `Packet` 接口：

1. 打开 **QQ 设置 → 关于 QQ**，连续点击 5 次 **CloverCore 版本号** 开启开发者模式。
2. 返回 **CloverNT → 开发者选项**，解锁 **Packet** 敏感接口。

> 修改群成员专属头衔需要当前账号为该群**群主**。

## 目录结构

```text
CloverNTSiTools/
├── clover.json                # CloverNT 插件清单
├── src/
│   ├── main.ts                # 主进程入口
│   ├── renderer.ts            # 渲染进程入口
│   ├── shared/                # 共享类型、RPC 常量与配置归一化
│   ├── main/
│   │   ├── config-store.ts    # 插件配置持久化
│   │   ├── proto/             # OIDB & BQMallSvc Protobuf 编解码
│   │   └── features/          # 主进程业务能力模块
│   └── renderer/
│       ├── bridge-client.ts   # 渲染进程 Bridge RPC 客户端
│       ├── features/          # 渲染进程菜单与交互注册
│       └── ui/                # 原生风格弹窗、悬浮条、面板与设置页
├── tsup.config.ts
└── tsconfig.json
```

## 构建与部署

```bash
pnpm install
pnpm run typecheck
pnpm run build
```

构建产物输出至 `dist/CloverNTSiTools/`：

```text
dist/CloverNTSiTools/
├── clover.json
├── main.js
└── renderer.js
```

将 `dist/CloverNTSiTools` 整体复制到 CloverNT 的 `plugins/` 目录，随后在 CloverNT 设置面板中点击「重新扫描」并启用插件即可。

## License

[MIT](./LICENSE)
