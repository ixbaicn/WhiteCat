import { clsx, type ClassValue } from 'clsx'

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs)
}

/** Pick the best localized string from a Koishi i18n value. */
export function localize(value: any, locale = document.documentElement.lang || 'zh-CN'): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value !== 'object') return String(value)
  const candidates = [
    locale,
    locale.replace('_', '-'),
    'zh-CN',
    'zh',
    'en-US',
    'en',
    '',
  ]
  for (const key of candidates) {
    if (typeof value[key] === 'string' && value[key]) return value[key]
  }
  const first = Object.values(value).find((item) => typeof item === 'string')
  return (first as string) || ''
}

export function formatNumber(value: number | undefined | null, digits = 0): string {
  if (value == null || Number.isNaN(value)) return '—'
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatBytes(bytes: number | undefined | null): string {
  if (bytes == null || Number.isNaN(bytes)) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KiB', 'MiB', 'GiB', 'TiB']
  let value = bytes / 1024
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[index]}`
}

export function formatPercent(value: number | undefined | null, digits = 1): string {
  if (value == null || Number.isNaN(value)) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function formatDuration(ms: number | undefined | null): string {
  if (ms == null || Number.isNaN(ms) || ms < 0) return '—'
  const seconds = Math.floor(ms / 1000)
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  if (days) return `${days} 天 ${hours} 小时`
  if (hours) return `${hours} 小时 ${minutes} 分`
  if (minutes) return `${minutes} 分 ${rest} 秒`
  return `${rest} 秒`
}

export function formatTime(timestamp?: number | string | Date | null): string {
  if (timestamp == null) return '—'
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function formatClock(timestamp: number): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function relativeTime(timestamp?: number | string | null): string {
  if (timestamp == null) return '—'
  const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '—'
  const diff = Date.now() - date.getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 30 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`
  return date.toLocaleDateString('zh-CN')
}

export function randomId(length = 6): string {
  return Math.random().toString(36).slice(2, 2 + length)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function shortName(name?: string): string {
  if (!name) return ''
  return name.replace(/(koishi-|^@koishijs\/)plugin-/, '')
}

const FULLNAME_PREFIXES = ['@koishijs/plugin-', 'koishi-plugin-']

/** Resolve a short name (e.g. `status`) to a full package name if possible. */
export function resolveFullName(short: string, packages: Record<string, any>): string | undefined {
  if (!short) return undefined
  if (short.includes('/')) {
    const [left, right] = short.split('/')
    const candidate = `${left}/koishi-plugin-${right}`
    if (candidate in packages) return candidate
  }
  for (const prefix of FULLNAME_PREFIXES) {
    const candidate = prefix + short
    if (candidate in packages) return candidate
  }
  return undefined
}

/** Remove terminal color escape sequences from backend log records. */
export function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return String(text ?? '').replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '')
}

export function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const textarea = document.createElement('textarea')
  textarea.value = text
  document.body.append(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()
  return Promise.resolve()
}
