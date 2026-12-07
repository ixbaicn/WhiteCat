/**
 * Built-in WhiteCat console backend.
 *
 * This is part of the application (not an installable plugin, not an asset
 * replacement): it registers the `console` service, the WebSocket data channel
 * and serves the bundled React UI.
 *
 *   - production: serves `webui/dist` directly from the same Koishi server
 *   - development: mounts Vite middleware on the same HTTP server, so `yarn dev`
 *     gives HMR + source maps without a second dev server or a proxy
 *
 * The service/protocol implementation is compatible with the official
 * `@koishijs/console` contract, so regular Koishi content plugins
 * (config/status/market/...) keep working unchanged.
 */
import { createReadStream } from 'node:fs'
import { promises as fs } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
// Use the CommonJS builds explicitly: the repository's ESM build of
// @koishijs/loader has a broken default-import interop, while the CJS build is
// what the Koishi CLI itself uses.
const { Logger } = require('koishi')
const { Console, DataService } = require('@koishijs/console')

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST_ROOT = resolve(REPO_ROOT, 'webui/dist')
const VITE_CONFIG = resolve(REPO_ROOT, 'webui/vite.config.ts')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function normalizePath(value) {
  if (!value || value === '/') return ''
  const trimmed = value.replace(/\/+$/, '')
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

function injectConfig(template, config) {
  const global = {
    devMode: config.devMode,
    uiPath: config.uiPath,
    endpoint: config.apiPath,
    heartbeat: config.heartbeat,
    static: false,
  }
  // The official backend injects a global assignment before <title>; the React
  // client reads it through window.KOISHI_CONFIG.
  return template.replace('<title>', `<script>KOISHI_CONFIG = ${JSON.stringify(global)}</script><title>`)
}

/** In-memory log service consumed by the built-in logs page. */
class ConsoleLogProvider extends DataService {
  constructor(ctx) {
    super(ctx, 'logs', { authority: 4 })
    this.records = []
    this.buffer = []
    this.target = {
      colors: 3,
      record: (record) => this.push(record),
    }
    for (const record of ctx.get('loader')?.prolog ?? []) this.push(record)
    Logger.targets.push(this.target)
    const timer = ctx.setInterval(() => this.flush(), 150)
    ctx.on('dispose', () => {
      timer()
      const index = Logger.targets.indexOf(this.target)
      if (index >= 0) Logger.targets.splice(index, 1)
    })
  }

  push(record) {
    this.records.push(record)
    if (this.records.length > 5000) this.records.splice(0, this.records.length - 5000)
    this.buffer.push(record)
  }

  flush() {
    if (!this.buffer.length) return
    const batch = this.buffer
    this.buffer = []
    this.patch(batch)
  }

  async get() {
    return this.records.slice(-5000)
  }
}

export class WhiteCatConsole extends Console {
  static inject = { required: ['server'], optional: ['console'] }

  constructor(ctx, config = {}) {
    super(ctx)
    this.config = {
      devMode: process.env.NODE_ENV !== 'production',
      uiPath: '/',
      apiPath: '/status',
      heartbeat: { interval: 30_000, timeout: 60_000 },
      ...config,
    }
    this.config.uiPath = normalizePath(this.config.uiPath)
    this.config.apiPath = this.config.apiPath || '/status'
    this.layer = ctx.server.ws(this.config.apiPath, (socket, request) => this.accept(socket, request))
    this.vite = null
    ctx.on('dispose', () => {
      this.layer?.close()
      void this.vite?.close()
    })
  }

  /** CLI/UI entries are not used: the frontend implements its own pages. */
  resolveEntry() {
    return []
  }

  async start() {
    if (this.config.devMode) await this.startDevServer()
    else this.serveStatic()
    this.ctx.on('server/ready', () => {
      const port = this.ctx.server.port
      const host = ['0.0.0.0', '::'].includes(this.ctx.server.host) ? '127.0.0.1' : this.ctx.server.host
      const ui = `${this.config.uiPath}/`.replace(/^\/\//, '/')
      this.ctx.logger('console').info('webui is available at %c', `http://${host}:${port}${ui}`)
      if (this.config.devMode) this.ctx.logger('console').info('development mode: Vite HMR + source maps enabled (HMR ws port %c)', String(process.env.WHITECAT_HMR_PORT || 24678))
    })
  }

  async startDevServer() {
    const { createServer } = await import('vite')
    // Do NOT share the Koishi HTTP server with Vite's HMR websocket: the
    // Koishi server installs its own 'upgrade' handler (for /status), and two
    // websocket servers on one HTTP server corrupt each other's frames
    // (RangeError: invalid status code). Give Vite a standalone HMR port.
    const hmrPort = Number(process.env.WHITECAT_HMR_PORT) || 24678
    this.vite = await createServer({
      configFile: VITE_CONFIG,
      appType: 'spa',
      server: {
        middlewareMode: true,
        ws: { port: hmrPort },
      },
    })
    const prefix = this.config.uiPath
    this.ctx.server.all(`${prefix}(.*)`, async (ctx, next) => {
      if (ctx.path === this.config.apiPath) return next()
      await new Promise((resolveMiddleware) => this.vite.middlewares(ctx.req, ctx.res, resolveMiddleware))
      ctx.respond = false
    })
  }

  serveStatic() {
    const prefix = this.config.uiPath
    this.ctx.server.get(`${prefix}(.*)`, async (ctx) => {
      let relative = ctx.path.slice(prefix.length) || '/'
      try {
        relative = decodeURIComponent(relative)
      } catch {
        ctx.status = 400
        return
      }
      if (relative.startsWith('/')) relative = relative.slice(1)
      const filename = resolve(DIST_ROOT, relative)
      if (!filename.startsWith(DIST_ROOT + sep) && filename !== DIST_ROOT) {
        ctx.status = 403
        return
      }
      if (relative && extname(relative)) {
        try {
          const stat = await fs.stat(filename)
          if (stat.isFile()) {
            ctx.set('Cache-Control', 'public, max-age=31536000, immutable')
            ctx.type = MIME[extname(filename)] ?? 'application/octet-stream'
            ctx.body = createReadStream(filename)
            return
          }
        } catch {}
      }
      await this.serveIndex(ctx)
    })
  }

  async serveIndex(ctx) {
    const indexFile = resolve(DIST_ROOT, 'index.html')
    let template
    try {
      template = await fs.readFile(indexFile, 'utf8')
    } catch {
      ctx.status = 503
      ctx.type = 'text/html; charset=utf-8'
      ctx.body = `<!doctype html><meta charset="utf-8"><title>WhiteCat Console</title>
        <h1>Frontend is not built</h1>
        <p>Run <code>yarn build:web</code> (or <code>yarn build</code>) first, then restart the app.</p>`
      return
    }
    ctx.set('Cache-Control', 'no-cache')
    ctx.type = 'text/html; charset=utf-8'
    ctx.body = injectConfig(template, { ...this.config, uiPath: this.config.uiPath || '/' })
  }
}

/** Attach the built-in console to an existing Koishi application. */
export function applyConsole(ctx, config = {}) {
  ctx.plugin(WhiteCatConsole, config)
  ctx.plugin(ConsoleLogProvider)
}
