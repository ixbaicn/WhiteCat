import type {
  LoaderConfig,
  PackageData,
  PluginTreeNode,
  ProcessedPlugins,
  Scope as ScopeType,
} from './types'
import { Scope } from './types'
import { resolveFullName } from './utils'

export type PluginHealth = 'active' | 'disabled' | 'loading' | 'pending' | 'failed' | 'disposed' | 'unknown'

const STATUS_MAP: Record<number, PluginHealth> = {
  [Scope.PENDING]: 'pending',
  [Scope.LOADING]: 'loading',
  [Scope.ACTIVE]: 'active',
  [Scope.FAILED]: 'failed',
  [Scope.DISPOSED]: 'disposed',
}

export function processPlugins(config?: LoaderConfig | null): ProcessedPlugins {
  const root: PluginTreeNode = {
    name: '',
    id: '',
    path: '',
    label: '全局设置',
    config: config ?? {},
    children: [],
  }
  root.children = buildTree(root, config?.plugins ?? {})
  const data: PluginTreeNode[] = []
  const forks: Record<string, string[]> = {}
  const paths: Record<string, PluginTreeNode> = { '': root }
  const walk = (node: PluginTreeNode) => {
    forks[node.name] ??= []
    forks[node.name].push(node.path)
    paths[node.path] = node
    data.push(node)
    node.children?.forEach(walk)
  }
  root.children.forEach(walk)
  return { root, data, forks, paths }
}

function buildTree(parent: PluginTreeNode, plugins: Record<string, any>): PluginTreeNode[] {
  const result: PluginTreeNode[] = []
  for (const rawKey of Object.keys(plugins)) {
    if (rawKey.startsWith('$')) continue
    let key = rawKey
    const node = { config: plugins[rawKey], parent } as PluginTreeNode
    if (key.startsWith('~')) {
      node.disabled = true
      key = key.slice(1)
    }
    node.name = key.split(':', 1)[0]
    node.id = key
    // The loader always assigns an identifier suffix after the first colon; be
    // defensive about hand-written configs without one.
    node.path = key.length > node.name.length ? key.slice(node.name.length + 1) : node.name
    node.label = node.config?.$label
    if (node.name === 'group') {
      node.group = true
      node.children = buildTree(node, node.config ?? {})
    }
    result.push(node)
  }
  return result
}

export function getFullName(node: PluginTreeNode, packages: Record<string, PackageData>): string | undefined {
  return resolveFullName(node.name, packages)
}

export function getStatus(node: PluginTreeNode, packages: Record<string, PackageData>): PluginHealth {
  if (node.disabled) return 'disabled'
  const fullname = getFullName(node, packages)
  const runtime = fullname ? packages[fullname]?.runtime : undefined
  const status = runtime?.forks?.[node.path]?.status
  if (status === undefined) {
    if (!runtime) return 'unknown'
    return runtime.failed ? 'failed' : 'unknown'
  }
  return STATUS_MAP[status] ?? 'unknown'
}

export function isInstalled(node: PluginTreeNode, packages: Record<string, PackageData>): boolean {
  const fullname = getFullName(node, packages)
  if (!fullname) return false
  return !packages[fullname]?.runtime?.failed
}

export interface EnvInfo {
  impl: string[]
  using: Record<string, { required: boolean }>
  peer: Record<string, { required: boolean; active: boolean }>
  warning?: boolean
  missing: boolean
}

const CORE_DEPS = [
  '@koishijs/plugin-console',
  '@koishijs/plugin-config',
  '@koishijs/plugin-server',
]

export function hasCoreDeps(node: PluginTreeNode): boolean {
  if (CORE_DEPS.includes('@koishijs/plugin-' + node.name)) return true
  if (node.children) return node.children.some(hasCoreDeps)
  return false
}

export function getEnvInfo(
  node: PluginTreeNode,
  packages: Record<string, PackageData>,
  services: Record<string, any> | undefined,
): EnvInfo {
  const fullname = getFullName(node, packages)
  const local = fullname ? packages[fullname] : undefined
  const result: EnvInfo = { impl: [], using: {}, peer: {}, missing: !local }
  if (!local) return result

  const available = new Set(Object.keys(services ?? {}))
  const provided = new Set<string>()

  for (const name of Object.keys(local.package?.peerDependencies ?? {})) {
    if (!name.includes('@koishijs/plugin-') && !name.includes('koishi-plugin-')) continue
    if (CORE_DEPS.includes(name)) continue
    const required = !local.package?.peerDependenciesMeta?.[name]?.optional
    const active = !!packages[name]?.runtime?.id
    result.peer[name] = { required, active }
    for (const service of packages[name]?.manifest?.service?.implements ?? []) provided.add(service)
  }

  for (const service of local.manifest?.service?.implements ?? []) {
    if (service === 'adapter') continue
    result.impl.push(service)
  }

  for (const service of local.runtime?.required ?? []) {
    if (available.has(service)) continue
    if (service === 'console') continue
    result.using[service] = { required: true }
  }
  for (const service of local.runtime?.optional ?? []) {
    if (available.has(service)) continue
    if (service === 'console') continue
    result.using[service] = { required: false }
  }

  if (local.runtime?.id && !local.runtime?.forkable) result.warning = true
  if (!local.runtime?.schema) result.warning = true
  return result
}

export function packageDescription(pkg: PackageData | undefined): string {
  return ''
}

/** Collect the display order of all nodes including nested groups. */
export function flatten(nodes: PluginTreeNode[]): PluginTreeNode[] {
  const result: PluginTreeNode[] = []
  for (const node of nodes) {
    result.push(node)
    if (node.children) result.push(...flatten(node.children))
  }
  return result
}

export function parentPath(node: PluginTreeNode): string {
  return node.parent?.path ?? ''
}

export function cloneKey(node: PluginTreeNode, id: string): string {
  return `${node.name}:${id}`
}

export const SERVICE_LABELS: Record<string, { zh: string; en: string }> = {
  adapter: { zh: '适配器', en: 'Adapter' },
  database: { zh: '数据库', en: 'Database' },
  http: { zh: 'HTTP', en: 'HTTP' },
  server: { zh: '服务器', en: 'Server' },
  console: { zh: '控制台', en: 'Console' },
  logger: { zh: '日志', en: 'Logger' },
  i18n: { zh: '国际化', en: 'i18n' },
  assets: { zh: '资源存储', en: 'Assets' },
  cache: { zh: '缓存', en: 'Cache' },
  timer: { zh: '定时器', en: 'Timer' },
  registry: { zh: '注册表', en: 'Registry' },
  model: { zh: '数据模型', en: 'Model' },
  monitor: { zh: '监控', en: 'Monitor' },
  'server.proxy': { zh: '代理服务', en: 'Proxy' },
  'server.temp': { zh: '临时文件', en: 'Temp files' },
  puppeteer: { zh: '浏览器', en: 'Puppeteer' },
  canvas: { zh: '画布', en: 'Canvas' },
}

export type { ScopeType }
