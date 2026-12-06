#!/usr/bin/env node
/**
 * Drop-in deploy helper for the WhiteCat console frontend.
 *
 * The stock `@koishijs/plugin-console` package serves the compiled Vue client
 * from its own `dist/` directory. This script swaps those static assets with
 * the React + HeroUI build produced by `npm run build`, without touching a
 * single line of backend code.
 *
 * Usage:
 *   node scripts/deploy.mjs                 # auto-detect plugin-console
 *   node scripts/deploy.mjs --target <dir>  # explicit dist directory
 *   node scripts/deploy.mjs --restore       # restore the original frontend
 */
import { cp, mkdir, readdir, rename, rm, stat, access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const source = resolve(root, 'dist')

async function exists(path) {
  try {
    await access(path, constants.F_OK)
    return true
  } catch {
    return false
  }
}

function parseArgs(argv) {
  const args = { target: '', restore: false }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--target') args.target = argv[++i]
    else if (argv[i] === '--restore') args.restore = true
  }
  return args
}

async function findConsoleDist() {
  // 1. explicit environment variable
  if (process.env.KOISHI_CONSOLE_DIST) return resolve(process.env.KOISHI_CONSOLE_DIST)
  // 2. resolve from the current working directory (the bot project)
  const require = createRequire(join(process.cwd(), 'package.json'))
  try {
    const pkg = require.resolve('@koishijs/plugin-console/package.json')
    return resolve(dirname(pkg), 'dist')
  } catch {}
  // 3. resolve relative to this workspace
  try {
    const requireHere = createRequire(join(root, 'package.json'))
    const pkg = requireHere.resolve('@koishijs/plugin-console/package.json')
    return resolve(dirname(pkg), 'dist')
  } catch {}
  return null
}

async function deploy(target) {
  if (!(await exists(source))) {
    console.error(`✖ Build output not found at ${source}\n  Run "npm run build" first.`)
    process.exit(1)
  }
  if (!(await exists(target))) {
    console.error(`✖ Target dist directory not found: ${target}\n  Is @koishijs/plugin-console installed in this project?`)
    process.exit(1)
  }

  const backup = `${target}.original`
  if (await exists(backup)) {
    console.log(`ℹ Existing backup kept at ${backup}`)
  } else {
    await cp(target, backup, { recursive: true })
    console.log(`✔ Backed up original frontend to ${backup}`)
  }

  const entries = await readdir(target)
  for (const entry of entries) {
    await rm(join(target, entry), { recursive: true, force: true })
  }
  await cp(source, target, { recursive: true })
  console.log(`✔ Deployed WhiteCat console to ${target}`)
  console.log('  Restart the bot (or reload the console plugin) and open the web UI.')
  console.log('  Keep the server packages untouched — only static assets were replaced.')
}

async function restore(target) {
  const backup = `${target}.original`
  if (!(await exists(backup))) {
    console.error(`✖ No backup found at ${backup}`)
    process.exit(1)
  }
  for (const entry of await readdir(target)) {
    await rm(join(target, entry), { recursive: true, force: true })
  }
  await cp(backup, target, { recursive: true })
  console.log(`✔ Restored the original frontend from ${backup}`)
}

const args = parseArgs(process.argv.slice(2))
const target = args.target ? resolve(args.target) : await findConsoleDist()

if (!target) {
  console.error('✖ Could not locate @koishijs/plugin-console/dist.')
  console.error('  Run this script from your bot project, or pass --target <dist directory>.')
  process.exit(1)
}

if (args.restore) await restore(target)
else await deploy(target)
