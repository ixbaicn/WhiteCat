import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The production build is a single, self-contained bundle. It is designed to be
// dropped into the `dist` directory of `@koishijs/plugin-console`, whose static
// file server rewrites root-relative URLs with the configured `uiPath`.
// Relative asset URLs + hash routing keep the bundle working under any uiPath.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    assetsDir: 'assets',
    cssCodeSplit: false,
    sourcemap: false,
    rollupOptions: {
      output: {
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
  server: {
    port: 5174,
  },
})
