/**
 * Types mirrored from the official Koishi console backend packages.
 *
 * The frontend only consumes the public WebSocket protocol of
 * `@koishijs/plugin-console` and the data payloads published by the official
 * plugins (`@koishijs/plugin-config`, `-market`, `-status`, `-logger`,
 * `@koishijs/plugin-auth`). Keeping the shapes here means the backend packages
 * stay completely untouched.
 */

export namespace Scope {
  export const PENDING = 0
  export const LOADING = 1
  export const ACTIVE = 2
  export const FAILED = 3
  export const DISPOSED = 4
}

export interface ClientConfig {
  devMode?: boolean
  uiPath?: string
  endpoint?: string
  selfUrl?: string
  proxyBase?: string
  static?: boolean
  heartbeat?: {
    interval?: number
    timeout?: number
  }
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed'

export interface StatusPayload {
  memory: [app: number, total: number]
  cpu: [app: number, total: number]
  bots: Record<string, BotData>
}

export interface BotData {
  sid: string
  platform: string
  selfId: string
  status: number
  username?: string
  avatar?: string
  error?: string
  messageSent: number
  messageReceived: number
  paths?: string[]
  [key: string]: any
}

export interface EnvInfoPayload {
  system: Record<string, string>
  binaries: Record<string, string>
  koishi: Record<string, string>
}

export interface IconSvg {
  type: 'svg'
  viewBox: string
  pathData: string
}

export interface ManifestService {
  required?: string[]
  optional?: string[]
  implements?: string[]
}

export interface Manifest {
  icon?: IconSvg
  hidden?: boolean
  preview?: boolean
  insecure?: boolean
  browser?: boolean
  category?: string
  public?: string[]
  exports?: Record<string, string>
  description?: string | Record<string, string>
  service?: ManifestService
  locales?: string[]
}

export interface PackageJson {
  name?: string
  version?: string
  description?: string
  keywords?: string[]
  links?: Record<string, string>
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, { optional?: boolean }>
  dependencies?: Record<string, string>
  [key: string]: any
}

export interface RuntimeData {
  id?: number
  filter?: boolean
  forkable?: boolean
  schema?: any
  usage?: string
  required?: string[]
  optional?: string[]
  failed?: boolean
  forks?: Record<string, { status?: number }>
}

export interface PackageData {
  name?: string
  shortname?: string
  workspace?: boolean
  portable?: boolean
  package: PackageJson
  manifest?: Manifest
  runtime?: RuntimeData
}

export interface PluginConfig {
  [key: string]: any
}

export interface LoaderConfig {
  plugins?: Record<string, any>
  [key: string]: any
}

export interface PluginTreeNode {
  id: string
  name: string
  path: string
  label?: string
  config: any
  parent?: PluginTreeNode
  disabled?: boolean
  children?: PluginTreeNode[]
  group?: boolean
}

export interface ProcessedPlugins {
  root: PluginTreeNode
  /** all nodes except the root, in display order */
  data: PluginTreeNode[]
  /** shortname -> list of node paths */
  forks: Record<string, string[]>
  /** path -> node */
  paths: Record<string, PluginTreeNode>
}

export interface LogRecord {
  name: string
  type: 'success' | 'info' | 'warn' | 'error' | 'debug'
  level: number
  timestamp: number
  content: string
  meta?: Record<string, any>
}

export interface MarketSearchObject {
  shortname: string
  package: PackageJson & {
    links?: Record<string, string>
    author?: { name?: string; email?: string }
    publisher?: { username?: string; email?: string }
    'dist-tags'?: Record<string, string>
    date?: string
  }
  searchScore?: number
  score?: any
  rating?: number
  verified?: boolean
  workspace?: boolean
  category?: string
  portable?: boolean
  insecure?: boolean
  ignored?: boolean
  license?: string
  manifest?: Manifest
  createdAt?: string
  updatedAt?: string
  downloads?: { lastMonth?: number }
  publishSize?: number
  installSize?: number
}

export interface MarketPayload {
  registry?: string
  data: Record<string, MarketSearchObject>
  total: number
  failed: number
  progress: number
  gravatar?: string
}

export interface MarketPatch {
  data: Record<string, MarketSearchObject>
  failed: number
  total: number
  progress: number
}

export interface DependencyInfo {
  request: string
  resolved?: string
  latest?: string
  pending?: boolean
  invalid?: boolean
  optional?: boolean
}

export type DependenciesPayload = Record<string, DependencyInfo>

export interface AuthUser {
  id: number
  name?: string
  authority: number
  token: string
  expiredAt: number
  config?: any
  bindings?: Array<Record<string, any>>
  tokens?: Array<Record<string, any>>
}

export interface ServiceRegistry {
  [key: string]: any
}

export interface ShortNameMap {
  [key: string]: PackageData
}

export interface SchemaMeta {
  default?: any
  description?: string | Record<string, string>
  required?: boolean
  hidden?: boolean
  disabled?: boolean
  role?: string
  comment?: string | Record<string, string>
  extra?: string | Record<string, string>
  min?: number
  max?: number
  step?: number
  pattern?: { source: string; flags?: string }
  selection?: boolean
  collapse?: boolean
  [key: string]: any
}

export interface SchemaJSON {
  type: string
  meta: SchemaMeta
  /** object */
  dict?: Record<string, SchemaJSON>
  /** dict / array / transform */
  inner?: SchemaJSON
  /** union / intersection / tuple */
  list?: SchemaJSON[]
  /** bitset */
  bits?: Record<string, number>
  /** const */
  value?: any
}
