import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const webuiRoot = fileURLToPath(new URL('.', import.meta.url))
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

/**
 * In development the UI is served by the built-in console server through Vite
 * middleware on the same HTTP port as the backend. The backend cannot inject
 * KOISHI_CONFIG into a Vite-transformed document, so do it here (dev only).
 */
function koishiDevConfig(): Plugin {
  return {
    name: 'whitecat-koishi-dev-config',
    apply: 'serve',
    transformIndexHtml(html) {
      const config = {
        devMode: true,
        uiPath: '/',
        endpoint: '/status',
        heartbeat: { interval: 30000, timeout: 60000 },
        static: false,
      }
      return html.replace('<title>', `<script>window.KOISHI_CONFIG = ${JSON.stringify(config)}</script><title>`)
    },
  }
}

export default defineConfig(({ command }) => ({
  root: webuiRoot,
  base: command === 'build' ? './' : '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [react(), tailwindcss(), koishiDevConfig()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    cssCodeSplit: false,
    sourcemap: false,
    rollupOptions: {
      output: {
        // A single self-contained bundle keeps relative asset URLs valid when
        // the console is served from a non-root uiPath.
        inlineDynamicImports: true,
        entryFileNames: 'index.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: (info) => {
          const name = info.names?.[0] ?? ''
          if (name.endsWith('.css')) return 'style.css'
          return 'assets/[name].[ext]'
        },
      },
    },
  },
}))
