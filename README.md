<div align="center">
  <img width="120" src="./webui/public/logo.png" alt="WhiteCat logo">
  <h1>WhiteCat</h1>
  <p>基于 Koishi 的跨平台聊天机器人框架 · 前端与后端一体化 · 内置 WhiteCat Console</p>

  [![main](https://img.shields.io/badge/branch-main-8b5cf6?style=flat-square)](https://github.com/ixbaicn/WhiteCat/tree/main)
  [![license](https://img.shields.io/badge/license-MIT-06b6d4?style=flat-square)](./LICENSE)
  ![node](https://img.shields.io/badge/Node.js-22%2B-3c873a?style=flat-square)
</div>

**WhiteCat** 是一个独立维护的 [Koishi](https://koishi.chat) 分支，并把控制台**直接合并进工程**：

- 仓库只有一个 `package.json`，前端不再作为独立 npm 包发布；
- 控制台服务（HTTP + WebSocket + UI 托管）内置在 [`server/console.mjs`](./server/console.mjs)，不再依赖 `@koishijs/plugin-console`，也不再需要“替换插件静态资源”的部署脚本；
- `yarn dev` 一条命令同时启动后端与带 HMR 的前端调试环境（同端口、无代理、无第二个 dev server）；
- `yarn build && yarn start` 产出并运行一体化应用。

> 控制台交互：左侧可折叠菜单（移动端为抽屉）、⌘K 命令面板、右侧 Inspector 就地配置、插件卡片多选/拖拽分组、Bento 仪表盘、日志工作区等。

---

## 为什么是“一个工程”

以前前端是独立包，需要在机器人项目里安装 `@koishijs/plugin-console` 再替换它的 `dist`，导致两份 manifest、无法直接调试。现在：

```
        ┌────────────────────────────────────────────┐
yarn dev│  app/index.mjs                             │
  ─────▶│   ├─ @koishijs/loader 读取 koishi.dev.yml   │
        │   ├─ 官方 Koishi 插件（server/http/config/status）│
        │   ├─ server/console.mjs（内置控制台后端）    │
        │   │    ├─ /status  WebSocket 数据通道       │
        │   │    └─ /        Vite middleware（开发）  │
        │   └─ app.start() → http://127.0.0.1:5140/  │
        └────────────────────────────────────────────┘
```

- **`app/index.mjs`**：唯一应用入口，创建并启动整个应用。
- **`server/console.mjs`**：内置控制台后端，注册 `console` 服务、WebSocket 协议、日志数据服务和 UI 托管；开发模式挂载 Vite 中间件（HMR/源码映射），生产模式直接托管构建产物。
- **`webui/`**：纯前端源码（React 19 + HeroUI v3 + Tailwind v4），**没有自己的 `package.json`**，依赖与脚本都在根目录统一管理。
- **`app/koishi.template.yml`**：应用模板；首次运行会在仓库根目录生成被忽略的 `koishi.dev.yml`，控制台里的插件增删改直接写入该文件，不会污染仓库。

控制台**不是**以插件形式分发：应用启动时由 `app/index.mjs` 直接调用 `applyConsole(app)` 挂载；只有 `server/http/config/status` 这类**数据提供插件**仍按 Koishi 常规方式写在应用配置里。

---

## 快速开始

需要 **Node.js >= 22**。Windows / macOS / Linux 可直接使用自带的 npm：

```bash
npm install

# 开发模式：后端 + 前端 HMR，一条命令
npm run dev
# → http://127.0.0.1:5140/
```

也可以使用 Yarn 4（Corepack）：

```bash
corepack enable
yarn install
yarn dev
```

开发模式下：

- 修改 `webui/src/**`：浏览器热更新（Vite HMR + React Refresh；HMR WebSocket 使用独立端口 **24678**，如系统弹出防火墙提示请允许）；
- 修改 `server/console.mjs` / `app/index.mjs`：重启 `npm run dev`；
- 修改框架源码（`packages/`、`plugins/`）：`npm run dev` 启动前会自动执行 `yakumo esbuild`；改动后重新运行即可；
- 在控制台里修改插件配置 / 启用停用 / 增删插件：写入 `koishi.dev.yml`，可自行查看调试。

```bash
# 生产构建：后端类型构建 + 前端静态产物
npm run build

# 生产运行：同一端口托管 UI 与 WebSocket
npm start
# → http://127.0.0.1:5140/
```

### 常用命令（npm；Yarn 4 将 `npm run x` 换成 `yarn x`）

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 构建后端运行时并启动开发环境（Vite HMR） |
| `npm start` | 生产模式运行已构建应用 |
| `npm run build` | `build:backend` + `build:web` |
| `npm run build:backend` | `yakumo esbuild` + `yakumo tsc` |
| `npm run build:web` | 构建 `webui/dist` |
| `npm test` | 前端单元/渲染测试（默认） |
| `npm run test:all` | 后端 mocha 测试 + 前端测试 |
| `npm run test:backend` | 后端 mocha 测试（需要 Node 20；Node 24 的 ESM require 兼容问题见上游） |
| `npm run typecheck:web` | 前端 strict TypeScript 检查 |

> **Windows 用户**：仓库已去掉 `workspace:` 协议，`npm install` 会正确链接 `packages/` 下的本地工作区，不需要 Corepack/Yarn 4。
> 如果之前用失败的 install 留下残留，先删除 `node_modules`（以及 npm 生成的 `package-lock.json`，如需）再重新 `npm install`。
> Linux 若 `/tmp` 为 noexec 挂载，Yarn 4 可先 `export TMPDIR=<可执行目录>`。

---

## WhiteCat Console（内置）

- **左侧菜单栏（可折叠 / 移动端抽屉）**：桌面 248px 侧栏可收成 76px 图标栏；分类使用手风琴折叠（自动展开当前页面所在分类，状态记忆在本地），窄屏切换为顶部菜单按钮 + 左侧抽屉。
- **⌘K 命令面板**：页面、插件、最近访问、快捷动作统一检索。
- **就地 Inspector**：插件配置/依赖/说明/JSON 在右侧抽屉展开，`?plugin=` 深链；旧 `/plugins/:path` 链接自动重定向。
- **卡片化插件管理**：多选 + 悬浮批量操作条；拖拽卡片到分组泳道/根区域完成分组迁移（`manager/teleport`）。
- **Bento 仪表盘**：健康度圆环、CPU/内存切换曲线、机器人直达适配器、异常插件、可暂停实时日志。
- **日志工作区**：级别/来源过滤栏（实时计数）+ 实时终端，跟随/暂停/新增计数。
- **设置页**：纵向导航（外观/全局配置/账户/关于）。
- **协议兼容**：`data` / `patch` / `response`、心跳、权限拦截、登录令牌，以及 schemastery `{ uid, refs }` Schema 图。
- **统一 R 角**：所有 HeroUI 面板/控件默认继承主题圆角（`--radius`），开关保留 Miuix 胶囊、状态圆点保留圆形。
- **性能**：按服务精准订阅（日志 patch 不会重渲染无关页面）、路由级代码分割、日志内存上限 3000 条、离屏卡片 `content-visibility`、长列表渲染上限与 `useDeferredValue` 搜索，移动端关闭大范围毛玻璃。

> 默认应用包含 `config`、`status` 数据插件；`market` 因上游 `plugin-market` 与新版 `plugin-http` 的兼容问题暂未默认启用，市场页会显示不可用提示。可在 `app/koishi.template.yml` 中自行加回并安装对应包。

前端细节见 [`webui/README.md`](./webui/README.md)。

---

## 目录结构

```
WhiteCat/
├── app/
│   ├── index.mjs              # 一体化应用入口（后端 + 控制台）
│   └── koishi.template.yml    # 应用模板（首次运行生成 koishi.dev.yml）
├── server/
│   └── console.mjs            # 内置控制台后端（WS 协议 / UI 托管 / 日志服务）
├── webui/                     # 前端源码（无独立 package.json）
│   ├── src/                   # 页面、Inspector、Schema 表单、命令栏等
│   ├── public/                # logo / favicon
│   ├── tests/                 # 协议、Schema、页面渲染、真实后端快照测试
│   ├── vite.config.ts         # 开发 HMR / 生产单文件构建
│   └── tsconfig.json
├── packages/                  # 框架核心（core / koishi / loader / utils ...）
├── plugins/                   # 内置插件（server / http / common ...）
├── package.json               # 唯一 manifest
└── yarn.lock                  # 唯一 lockfile
```

---

## 控制台交互速查

| 操作 | 方式 |
| --- | --- |
| 全局搜索 / 跳转 | `Ctrl/⌘ + K` 命令面板 |
| 折叠侧栏 | 侧栏顶部/底部的折叠按钮（移动端为抽屉） |
| 配置插件 | 点击插件卡片 → 右侧 Inspector；`⌘S` 保存 |
| 批量操作 | 插件页「多选」→ 底部批量操作条 |
| 移动分组 | 拖拽插件卡片到分组泳道 / 根区域 |
| 直达插件配置 | `#/plugins?plugin=<插件路径>` |
| 日志暂停/跟随 | 日志页左侧过滤栏 / 终端工具栏 |

---

## 兼容性与边界

- 控制台前端用原生页面实现，不加载第三方插件的 Vue 客户端入口；服务端监听器、数据服务和配置 Schema 完全兼容。
- 启用 `@koishijs/plugin-auth` 时，受保护服务返回 `null`，界面自动切换登录页（密码/令牌）。
- 插件说明/描述使用安全的轻量 Markdown 渲染，不注入原始 HTML；日志去除 ANSI 转义。
- `yarn build` 生成的 `webui/dist`、框架 `lib`、`koishi.dev.yml` 均为构建/运行产物，不提交仓库。

## 与上游的关系

- 基于 [koishijs/koishi](https://github.com/koishijs/koishi) `4.18.11`（上游提交 `97d5c3957`）独立维护，默认分支 `main`。
- 框架内核与官方保持兼容；控制台为 WhiteCat 内置实现。
- 感谢 Koishi 作者 Shigma 及社区的开源工作。

## 许可证

**MIT** —— 详见 [LICENSE](./LICENSE)。控制台前端为独立重写实现（非官方 AGPL Vue 客户端的移植），同样以 MIT 发布。
