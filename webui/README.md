# WhiteCat Console（前端源码）

内置控制台的 **纯前端部分**，已合并进 WhiteCat 主工程：这里**没有** `package.json`、lockfile 或部署脚本，依赖与命令统一在仓库根目录管理。

后端（WebSocket 数据通道、UI 托管、日志服务）位于 [`../server/console.mjs`](../server/console.mjs)，应用入口位于 [`../app/index.mjs`](../app/index.mjs)。

## 开发

```bash
# 仓库根目录（npm 即可；也可用 Yarn 4/Corepack）
npm install
npm run dev         # 后端 + 前端 HMR，同一个端口 http://127.0.0.1:5140/
```

`yarn dev` 时控制台后端会在同一个 HTTP 服务上挂载 Vite middleware：

- 修改 `webui/src/**` → React Fast Refresh / HMR（Vite HMR WebSocket 独立使用端口 24678，避免与 /status 的 WebSocket 冲突）；
- 修改 `server/**`、`app/**` → 重启 `yarn dev`；
- 生产构建：`npm run build`（同时构建后端与 `webui/dist`）；
- 生产运行：`npm start`。

## 测试

```bash
npm run typecheck:web   # strict TypeScript
npm run test:web        # 协议 / Schema 图 / 页面渲染 / 真实后端快照
npm run build:web       # 仅构建前端静态产物
```

## 技术栈

| 层 | 选择 |
| --- | --- |
| UI | React 19、HeroUI v3、Tailwind CSS v4 |
| 构建 | Vite（开发中间件 / 生产单文件产物） |
| 路由 | `react-router-dom` HashRouter |
| 图标 | `lucide-react` |
| 协议 | 原生 WebSocket（`data` / `patch` / `response` / 心跳） |

## 交互模型（v2）

- 左侧可折叠菜单栏（分类采用手风琴折叠、自动展开当前页面所在分类、记忆折叠状态；移动端为顶部菜单按钮 + 左侧抽屉）+ `⌘K` 命令面板；
- 插件配置、市场包详情使用右侧 Inspector 就地展开（`?plugin=` / `?pkg=` 深链）；
- 插件卡片支持多选批量启停/移除，拖拽到分组泳道完成分组迁移；
- Bento 仪表盘、日志过滤栏 + 实时终端、设置纵向导航；内容区在手机端单列自适应。
- 统一 R 角：HeroUI 面板与控件通过一个全局默认规则继承 `--radius`，不再逐个组件打补丁。

- 性能策略：按 service 精准订阅、路由懒加载/代码分割、日志内存上限、长列表 `content-visibility` 与 deferred 搜索。

## 页面与依赖的服务

| 页面 | 数据来源 |
| --- | --- |
| Dashboard | `status`、`envinfo`、`logs`、`services`、`config`、`packages` |
| Plugins (cards) | `config`、`packages`、`services`；`manager/*`、`config/request-runtime` |
| Plugin Inspector | `packages.runtime.schema` + `manager/*`；拖拽/批量使用 `manager/teleport` |
| Market | `market` / `dependencies` / `packages`（需启用可选插件） |
| Logs | `logs`（内置服务，实时 patch） |
| Settings | 外观、全局配置（`manager/app-reload`）、账户（`user/*`）、关于 |

## License

MIT —— 见仓库根目录 [LICENSE](../LICENSE)。
