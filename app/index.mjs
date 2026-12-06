/**
 * WhiteCat integrated application entry.
 *
 *   yarn dev    -> development: Koishi backend + built-in console + Vite HMR
 *   yarn start  -> production: Koishi backend + built-in console serving webui/dist
 *
 * There is no separate frontend package, no second server and no plugin asset
 * replacement: `server/console.mjs` is part of this application.
 */
import { copyFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyConsole } from '../server/console.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DEV = process.env.NODE_ENV !== 'production'
const CONFIG_FILE = resolve(ROOT, 'koishi.dev.yml')
const TEMPLATE_FILE = resolve(ROOT, 'app/koishi.template.yml')

// The app runs as a plain process (not the CLI worker); give the loader a no-op
// IPC channel so plugin installs / app reloads cannot crash it.
process.send ||= () => {}

if (!existsSync(CONFIG_FILE)) {
  copyFileSync(TEMPLATE_FILE, CONFIG_FILE)
  console.log(`[app] created ${CONFIG_FILE} from app/koishi.template.yml`)
}

const require = createRequire(import.meta.url)
const LoaderModule = require('@koishijs/loader')
const Loader = LoaderModule.default ?? LoaderModule

const loader = new Loader()
loader.baseDir = ROOT
await loader.init('koishi.dev.yml')
const config = await loader.readConfig(true)

const app = await loader.createApp()

// A restart cannot be performed in-process; ask the operator to restart instead
// of exiting the dev session with a half-written config.
loader.fullReload = () => {
  app.logger('app').warn('a restart is required to apply this change — restart `npm run dev` (or `yarn dev`).')
}

applyConsole(app, { devMode: DEV })
await app.start()

const server = app.get('server')
const host = server && ['0.0.0.0', '::'].includes(server.host) ? '127.0.0.1' : server?.host ?? '127.0.0.1'
const port = server?.port ?? 5140
console.log('')
console.log(`  WhiteCat Console  ${`http://${host}:${port}/`}`)
console.log(`  mode              ${DEV ? 'development (Vite HMR)' : 'production'}`)
console.log(`  config            ${CONFIG_FILE}`)
if (!DEV) console.log('  frontend          webui/dist (run `npm run build` after changing the UI)')
console.log('')

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    try {
      await app.stop()
    } catch {}
    process.exit(0)
  })
}
