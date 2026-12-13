# CloverNTSiTools

[![Build Plugin](https://github.com/sisi0318/CloverNTSiTools/actions/workflows/build.yml/badge.svg)](https://github.com/sisi0318/CloverNTSiTools/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

基于 [CloverNT (CloverCore)](https://github.com/CloverNT/CloverCore) 的纯 TypeScript（ESM）QQNT 实用工具集插件，无 Native 编译依赖，跨平台开箱即用，与 [CloverUtils](https://github.com/CloverNT/CloverUtils) 功能互补无重叠。

## 功能一览

| 功能 | 入口位置 | 需要解锁 Packet |
| --- | --- | :---: |
| **商城表情详情 / 云端增删 / 本地下载** | `Ctrl` + 点击表情 / 右键表情 / 原生表情面板 / 工具栏 | 云端列表与密钥需要 |
| **群 AI 语音（语音 / 唱歌）** | 聊天工具栏 | 是 |
| **群聊右上角「群打卡」** | 群聊顶栏右侧操作区 | 是 |
| **顶部悬浮「群待办」** | 群聊消息区顶部悬浮横幅 / 右键消息「设为群待办」 | 是 |
| **群工具箱（禁言名单 / 群荣誉）** | 聊天工具栏 | 否 |
| **右键头像修改群专属头衔** | 消息 / 群成员列表右键头像（需群主权限） | 是 |
| **右键头像一键点赞（×10 / ×20）** | 群聊 / 私聊 / 群成员列表右键头像 | 可选（未解锁自动回退） |
| **文件直链提取 & 语音工具** | 右键文件消息 / 右键语音消息 | 文件直链需要 |
| **合并转发构造器 & 头像修复** | 聊天工具栏 / 合并转发聊天记录窗口 | 否 |
| **免打扰群关键词 & 特别关注提醒** | 插件设置页配置 | 否 |
| **查看消息原始信息** | 右键任意消息气泡 | 否 |

## 功能说明

### 商城表情增强
- **表情详情与云端管理**：在聊天中按住 `Ctrl` + 点击商城表情（可在设置改为单击，亦支持右键「表情详情」）弹出原生风格详情页，查看封面、简介、体积与整套动图；自动比对 QQ 云端已添加列表，支持一键添加/移除，并实时提示下架等服务端返回状态。
- **本地下载（支持已下架套图）**：批量拉取整套加密 `key` 并持久化至本地，已下架商城表情同样可以真正的动态商城表情形式发送。
- **多种发送入口**：支持直接**嵌入 QQ 原生表情面板底部标签栏**（毛玻璃原生风格、零闪烁切换、发送即关）、聊天工具栏独立弹出面板以及详情页点击即发，各项开关独立可控。

### 群聊与互动工具
- **群打卡**：在群聊窗口右上角操作图标栏嵌入原生线框风格打卡图标，一键完成今日群打卡并展示连续天数与群排名。
- **群待办悬浮横幅**：自动在群聊顶栏正下方以半透毛玻璃横幅展示当前群待办（无摘要时自动补全原消息文本），支持点击展开长文本、标记完成、移除待办与持久化收起；右键任意群消息即可「设为群待办」。
- **群工具箱**：工具栏弹出面板查看当前群禁言名单（管理员/群主可一键解禁）与群荣誉榜单（当前龙王、群聊之火、群聊炽焰、冒尖小春笋、快乐源泉、历史龙王）。
- **群 AI 语音**：工具栏弹窗支持「语音 / 唱歌」双模式、角色分类浏览、在线试听与文本合成发送真实 QQ 群 AI 语音条。
- **修改群专属头衔**：群聊消息或群成员列表右键头像快速修改专属头衔，自动读取现有头衔并校验 UTF-8 18 字节上限，支持一键清空。
- **一键点赞**：群聊、私聊与群成员列表右键头像直接点赞（设置可选 10 次 / 20 次），Packet 解锁时支持对非好友群成员点赞。

### 消息与效率工具
- **文件直链 & 语音工具**：右键群文件/私聊文件一键复制直链（便于 IDM / aria2 下载）；右键语音消息支持「语音转文字」与「保存语音音频」。
- **合并转发增强（构造器 & 企鹅头像修复）**：工具栏自由编辑多条「发言人 QQ + 昵称 + 文本」并自定义卡片标题与摘要发送真实合并转发；查看合并转发聊天记录时自动加载 `multiTransInfo.fromFaceUrl` 携带的真实发送者头像，修复 QQNT PC 端显示企鹅默认头像的问题。
- **免打扰群关键词 & 特别关注提醒**：按群号、关键词（支持子串或 `/正则/i`）、关注 QQ 号与冷却时间监控群消息，命中时推送系统通知与窗口内 Toast。
- **查看消息原始信息**：右键任意消息 0ms 秒开弹窗，完整解析普通消息、图片（附预览与签名直链/MD5）、商城表情（`itemId` / `emojiId` / `key` 与直达详情）、语音、文件等要素，支持折叠查看与一键复制 `elements JSON` 与 `msgRecord JSON`。

## 安装

1. 从 [GitHub Actions](../../actions) 下载最新构建的 `CloverNTSiTools.zip`（或按下方步骤自行构建）。
2. 解压后将 `CloverNTSiTools` 目录放入 CloverNT 的 `plugins/` 目录：

```text
plugins/
└── CloverNTSiTools/
    ├── clover.json
    ├── main.js
    └── renderer.js
```

3. 启动客户端（或在 CloverNT 插件管理中点击「重新扫描」），启用插件后即可在 **QQ 设置 → CloverNT → CloverNTSiTools** 中按需调整配置。

### 解锁 Packet 接口（桌面模式）

部分依赖底层协议的功能需要解锁 CloverNT 的 `Packet` 接口：

1. 打开 **QQ 设置 → 关于 QQ**，连续点击 5 次 **CloverCore 版本号** 开启开发者模式。
2. 返回 **CloverNT → 开发者选项**，解锁 **Packet** 敏感接口。

## 开发与构建

环境要求：Node.js 22+、pnpm 10+。

```bash
pnpm install
pnpm run typecheck
pnpm run build
```

构建产物输出至 `dist/CloverNTSiTools/`；开发调试可使用 `pnpm run dev` 监听变更自动重编译。

### 目录结构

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
│   │   └── features/          # 主进程业务模块
│   └── renderer/
│       ├── bridge-client.ts   # 渲染进程 Bridge RPC 客户端
│       ├── features/          # 右键菜单与功能生命周期管理
│       └── ui/                # 原生风格弹窗、悬浮条、面板与设置页
├── tsup.config.ts
└── tsconfig.json
```

## License

[MIT](./LICENSE)
