<div align="center">
  <img width="120" src="./webui/public/logo.svg" alt="WhiteCat logo">
  <h1>WhiteCat</h1>
  <p>基于 Koishi 的跨平台聊天机器人框架 · 搭载全新 <strong>WhiteCat Console</strong> 控制台</p>

  [![main](https://img.shields.io/badge/branch-main-8b5cf6?style=flat-square)](https://github.com/ixbaicn/WhiteCat/tree/main)
  [![framework](https://img.shields.io/badge/framework-MIT-06b6d4?style=flat-square)](./LICENSE)
  [![webui](https://img.shields.io/badge/webui-AGPL--3.0-f59e0b?style=flat-square)](./webui/README.md)
  ![node](https://img.shields.io/badge/Node.js-22%2B-3c873a?style=flat-square)
</div>

**WhiteCat** 是一个独立维护的 [Koishi](https://koishi.chat) 分支：保留 Koishi 4.18.11 的核心框架、插件生态与官方控制台后端协议，并用 **React 19 + HeroUI v3** 从零重写了整套 Web 控制台前端（[`webui/`](./webui/README.md)）。

> 控制台不是官方 Vue 界面的翻译版本：导航模型、详情下钻方式与批量/拖拽交互均已重新设计。后端保持 100% 官方实现，前端为纯静态产物，可直接替换 `@koishijs/plugin-console` 的静态资源上线。

---

## 特性

### 全新的 WhiteCat Console（v2）

- **顶部命令栏 + ⌘K 命令面板**：取代常驻侧边栏，页面、插件、最近访问与快捷动作统一检索；移动端使用底部导航。
- **就地 Inspector**：插件配置、插件信息、市场包详情在右侧抽屉中展开，卡片网格始终可见；选择状态通过 `?plugin=` / `?pkg=` 深链，刷新与分享都不丢状态。
- **卡片化插件管理**：每个插件一张卡片，内联启停；支持多选 + 悬浮批量操作条（批量启停/移除）；**拖拽卡片到分组泳道或根区域**即可完成分组迁移（官方 `manager/teleport`）。
- **Bento 仪表盘**：系统健康度圆环、CPU/内存可切换实时曲线、机器人卡片一键直达对应适配器 Inspector、异常插件列表、可暂停的实时日志流。
- **插件市场三视图**：发现 / 已安装 / 依赖，包详情在 Inspector 中就地展示与操作。
- **日志工作区**：左侧级别/来源过滤栏（实时计数）+ 右侧实时终端，支持跟随/暂停、暂停期间新增计数、跳到最新。
- **设置页内纵向导航**：外观、全局配置、账户与关于，路由参数可直达。
- **纯静态交付**：构建产物为单个 JS/CSS 包，由官方后端自动注入 `KOISHI_CONFIG`，无前端服务器、无额外后端服务。

### 后端零改动兼容

| 官方包 | 用途 |
| --- | --- |
| `@koishijs/plugin-console` / `@koishijs/console` | 静态资源服务、WebSocket 协议、数据服务 |
| `@koishijs/plugin-config` | `config` / `packages` / `services` 与 `manager/*` 监听器 |
| `@koishijs/plugin-market` | 市场扫描、安装与依赖管理 |
| `@koishijs/plugin-status` / `plugin-logger` | 运行状态与日志流 |
| `@koishijs/plugin-auth` | 密码 / 令牌登录与权限拦截 |

- 协议完全一致：`data` / `patch` / `response` 帧、心跳、`authority` 权限拦截、登录令牌。
- 支持 schemastery ≥ 3.18 的 `{ uid, refs }` 引用式 Schema 序列化，配置表单自动生成。
- 官方与社区 Koishi 插件仍可安装、启用与配置。

---

## 目录结构

```
WhiteCat/
├── packages/            # 框架核心：core / koishi / loader / utils / i18n-utils
├── plugins/             # 内置插件：common / hmr / http / mock / proxy-agent / server
├── webui/               # WhiteCat Console（React 19 + HeroUI v3 + Vite）
│   ├── src/pages/       # 仪表盘 / 插件 / 市场 / 日志 / 设置 / 登录
│   ├── src/components/  # Inspector、卡片、Schema 表单、命令栏等
│   ├── tests/           # 协议、Schema、页面渲染、真实后端快照测试
│   └── scripts/         # deploy.mjs 静态产物部署脚本
├── .github/workflows/   # CI（含 webui 的 typecheck / test / build）
└── package.json         # Koishi 工作区（yarn 4）
```

---

## 快速开始

### 1. 构建并部署控制台前端

```bash
cd webui
npm ci
npm run build          # 输出单文件静态产物到 webui/dist
```

在你的机器人项目目录中（已安装 `@koishijs/plugin-console`）：

```bash
node /path/to/WhiteCat/webui/scripts/deploy.mjs
# 自动定位 node_modules/@koishijs/plugin-console/dist，备份为 dist.original 并替换
# 可选：--target <dist 目录> / --restore 回滚
```

重启机器人后打开控制台即可。**后端无需任何修改**；升级 `plugin-console` 后重新执行部署脚本即可。

### 2. 前端开发与测试

```bash
cd webui
npm run dev            # 仅本地开发使用，不参与部署
npm run typecheck      # strict TypeScript
npm test               # 27 个测试：协议 / Schema / 页面 / 交互 / 真实后端数据
npm run build
```

### 3. 框架开发

```bash
yarn install
yarn build             # yakumo esbuild + tsc
yarn test
```

---

## 控制台交互速查

| 操作 | 方式 |
| --- | --- |
| 全局搜索 / 跳转 | `Ctrl/⌘ + K` 命令面板（页面、插件、最近访问、动作） |
| 配置插件 | 点击插件卡片，在右侧 Inspector 中编辑并保存（`⌘S` 保存） |
| 批量操作 | 插件页开启「多选」，勾选卡片后使用底部批量操作条 |
| 移动分组 | 拖动插件卡片到分组泳道（或根区域移出分组） |
| 查看市场包 | 卡片「详情」或访问 `#/market?pkg=<包名>` |
| 直达某插件配置 | `#/plugins?plugin=<插件路径>` |
| 暂停日志 | 日志页「暂停」/ 仪表盘实时日志的暂停按钮 |

---

## 兼容性与边界

- **第三方插件的 Vue 客户端入口不会被加载**：本前端用原生页面实现核心功能；服务端监听器、数据服务与配置 Schema 完全兼容，插件功能不受影响。
- 启用 `@koishijs/plugin-auth` 时，受权限保护的服务返回 `null`，界面自动切换登录页（密码 / 令牌），令牌保存在 `localStorage`。
- 插件说明与描述通过安全的轻量 Markdown 渲染，不注入原始 HTML；日志会去除终端颜色转义序列。
- `webui/dist` 中的静态产物已随仓库提交，可直接部署；修改源码后请重新构建。

---

## 与上游的关系

- 基于 [koishijs/koishi](https://github.com/koishijs/koishi) `4.18.11`（上游提交 `97d5c3957`）独立维护，默认分支为 `main`。
- 框架核心与官方保持兼容；控制台前端为 WhiteCat 独立实现，可脱离上游持续演进。
- 感谢 Koishi 作者 Shigma 及社区的开源工作；上游文档与插件生态仍然适用。

## 许可证

- 框架与内置插件：沿用上游 **MIT** 协议（见 [`LICENSE`](./LICENSE)）。
- 控制台前端 `webui/`：当前声明 **AGPL-3.0**（与官方 webui 保持一致），详见 [`webui/README.md`](./webui/README.md)。

---

<div align="center">
  <sub>WhiteCat Console · React + HeroUI · 后端 100% stock Koishi</sub>
</div>
