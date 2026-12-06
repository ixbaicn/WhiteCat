# WhiteCat Console (webui)

A **pure static frontend** for [Koishi](https://koishi.chat) — the console UI rewritten from scratch with **React 19 + HeroUI v3 + Tailwind CSS v4**, speaking the *unchanged* official console WebSocket protocol.

- The backend stays 100% stock Koishi: `@koishijs/plugin-console`, `@koishijs/plugin-config`,
  `@koishijs/plugin-market`, `@koishijs/plugin-status`, `@koishijs/plugin-logger`,
  `@koishijs/plugin-auth` are used as published. No backend patch, no extra service, no dev server.
- Plugin management is rendered as **cards** — one card per plugin, status/enable switch/actions inline,
  groups as nested sections.
- Drop-in deployment: the production bundle replaces the static assets of `@koishijs/plugin-console`.

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 19, HeroUI v3 (`@heroui/react`, `@heroui/styles`), Tailwind CSS v4 |
| Build | Vite (single file bundle, relative asset paths) |
| Routing | `react-router-dom` with hash routing (works under any `uiPath`) |
| Icons | `lucide-react` |
| Protocol | Native WebSocket client mirroring `@koishijs/client` (`data` / `patch` / `response` / heartbeat) |


## Interface & interaction model

This is **not** the official Vue console re-implemented in React. The navigation model and the
drill-down interactions are redesigned around a command-driven, in-place workspace:

- **Top command bar instead of a persistent sidebar.** Primary sections are horizontal pills;
  `⌘K` / `Ctrl+K` opens a command palette with pages, plugins, recently visited plugins and
  quick actions. On mobile the navigation becomes a bottom tab bar.
- **Details open in place.** Plugin configuration, plugin metadata and market packages are shown
  in a right-side *inspector* (HeroUI Drawer) while the grid stays visible. The selection is
  deep-linkable via `?plugin=<path>` / `?pkg=<name>` query parameters, so nothing is lost by
  removing full-page drill-downs.
- **Card-based plugin management with real batch interactions.** Each plugin is a card.
  Selection mode adds multi-select with a floating bulk action bar (enable / disable / remove).
  Cards are draggable: drop them onto a group lane to regroup, or onto the root drop zone to
  ungroup (backed by the official `manager/teleport` listener). Groups are lanes/sections, not a
  tree widget.
- **Bento dashboard.** Asymmetric grid with a system-health ring, live load chart with a
  CPU/memory metric switch, bot tiles that deep-link into the matching adapter's inspector, a
  failing-plugin list with one-click access, and a pausable live log feed.
- **Market views.** Discover / Installed / Dependencies, with package details in the inspector.
- **Logs workspace.** Filter rail (levels and sources with live counts) plus a live terminal with
  follow/pause, buffered "new rows while paused" counter and jump-to-latest.
- **Settings.** In-page vertical navigation and panels instead of a horizontal tab strip.

All of this still runs as a **pure static frontend** that consumes the unchanged Koishi console
WebSocket protocol — no backend changes, no extra service, no React dev server at runtime.

## Pages

| Page | Backend services / events |
| --- | --- |
| Dashboard | `status`, `envinfo`, `logs`, `services`, `config`, `packages` |
| Plugins (cards) | `config`, `packages`, `services`, `schema`; `manager/*`, `config/request-runtime` |
| Plugin inspector (overlay) | `packages.runtime.schema` (schema-driven form), `manager/*`; batch/drag actions use `manager/teleport` |
| Market (Discover / Installed / Dependencies) | `market`, `dependencies`, `packages`; `market/install`, `market/refresh`, `market/patch` |
| Logs (filter rail + live terminal) | `logs` (live patch stream) |
| Settings | appearance, global config (`manager/app-reload`), account (`user/*`), about |
| Login | `user`, `login/password`, `login/token`, `login/platform` |

## Development

```bash
npm install
npm run dev       # local Vite dev server on :5174 (dev only, not part of deployment)
npm run build     # type-check + single-file production build in dist/
npm test          # protocol / schema unit tests
```

`KOISHI_CONFIG` is injected by the backend in production. During local development you can stub it in
the browser console before loading the app:

```js
window.KOISHI_CONFIG = { endpoint: 'http://127.0.0.1:5140/status', uiPath: '/' }
```

## Deployment

```bash
# in this directory
npm ci
npm run build

# from your bot project
node /path/to/whitecat/webui/scripts/deploy.mjs
```

The script locates `node_modules/@koishijs/plugin-console/dist`, backs it up to `dist.original`,
and copies the React build over it. Use `--target <dir>` for custom layouts or `--restore` to roll back.

> Only static assets are swapped. If `@koishijs/plugin-console` is upgraded, re-run the deploy script.

## Compatibility notes

- Plugin **client entries** (`ctx.console.addEntry` / Vue components shipped by third-party plugins)
  are intentionally **not** loaded; this frontend ships its own native pages instead. Server-side
  listeners and data services remain fully compatible, so backend plugins keep working.
- Auth: when `@koishijs/plugin-auth` is enabled, protected services return `null` and the UI switches
  to the login screen (password or token). Tokens are stored in `localStorage` under `wc-auth`.
- The UI never injects raw HTML from the backend (plugin descriptions/usage are rendered by a safe
  minimal Markdown renderer).

## 中文简介

WhiteCat Console 是 Koishi 控制台的**纯静态前端**，使用 **React 19 + HeroUI v3 + Tailwind CSS v4**
从零重写，完全复用官方控制台的 WebSocket 协议（`data` / `patch` / `response` / 心跳）。

- **后端零改动**：`@koishijs/plugin-console`、`plugin-config`、`plugin-market`、`plugin-status`、
  `plugin-logger`、`plugin-auth` 均按官方发布版本使用，不修改任何后端代码，也不新增后端服务。
- **交互模型重做**：顶部命令栏 + `⌘K` 命令面板取代常驻侧边栏；插件配置/市场详情在右侧
  Inspector 中就地展开（URL 可深链），不再跳转独立页面；插件卡片支持多选批量启停/移除，
  并可拖拽到分组泳道完成分组迁移。
- **插件管理卡片化**：每个插件一张卡片，展示状态、版本、服务、启停开关与常用操作；
  插件分组以嵌套区块呈现；详情页提供由 Schema 自动生成的配置表单。
- **纯前端交付**：`npm run build` 产出单个 JS/CSS 资源包，通过 `scripts/deploy.mjs` 覆盖
  `@koishijs/plugin-console/dist` 即可上线；由官方后端自动注入 `KOISHI_CONFIG`，无需前端服务器。
- **兼容细节**：支持 schemastery 3.18 的 `{ uid, refs }` 引用式 Schema 序列化（旧版嵌套 JSON 同样支持）；
  安全渲染插件说明（不注入原始 HTML）；日志自动去除终端颜色转义序列；支持暗色模式与中英文切换。

```bash
cd webui
npm ci && npm run build      # 构建纯静态产物
node scripts/deploy.mjs      # 在机器人项目目录下部署（自动定位 plugin-console）
```

## License

MIT — see the repository root [LICENSE](../LICENSE). The console is an independent implementation (not a port of the AGPL-licensed official Vue client), so it is distributed under the same MIT terms as the WhiteCat framework.
