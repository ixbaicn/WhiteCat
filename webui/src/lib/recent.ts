export interface RecentPlugin {
  path: string
  name: string
  at: number
}

const KEY = 'wc-recent-plugins'
const MAX = 8

export function readRecentPlugins(): RecentPlugin[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]')
    if (Array.isArray(parsed)) return parsed.filter((item) => typeof item?.path === 'string').slice(0, MAX)
  } catch {}
  return []
}

export function recordRecentPlugin(path: string, name: string) {
  if (!path) return
  try {
    const list = readRecentPlugins().filter((item) => item.path !== path)
    list.unshift({ path, name, at: Date.now() })
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)))
  } catch {}
}
