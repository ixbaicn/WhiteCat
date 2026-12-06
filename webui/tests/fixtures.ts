import { client } from '../src/lib/protocol'

function dispatch(type: string, body: any) {
  ;(client as any).dispatch({ type, body })
}

export const consoleSchema = {
  type: 'object',
  meta: {},
  dict: {
    prefix: { type: 'string', meta: { default: '!', description: '指令前缀' } },
    autoAssign: { type: 'boolean', meta: { default: true, description: '自动分配权限' } },
    plugins: { type: 'object', meta: { hidden: true }, dict: {} },
  },
}

export const statusSchema = {
  uid: 100,
  refs: {
    '1': { type: 'object', meta: { default: {} }, dict: {} },
    '2': { type: 'number', meta: { default: 5000, description: '性能数据推送间隔', role: 'ms' } },
    '4': { type: 'boolean', meta: { default: true, description: '启用状态推送' } },
    '6': { type: 'const', meta: { description: '简单' }, value: 'simple' },
    '7': { type: 'const', meta: { description: '详细' }, value: 'full' },
    '5': { type: 'union', meta: { default: 'simple', description: '统计模式' }, list: [6, 7] },
    '3': { type: 'object', meta: { default: {} }, dict: { tickInterval: 2, enabled: 4, mode: 5 } },
    '100': { type: 'intersect', meta: {}, list: [1, 3] },
  },
}

export const packagesFixture: Record<string, any> = {
  '': {
    name: '',
    package: { name: '' },
    runtime: { schema: consoleSchema },
  },
  '@koishijs/plugin-console': {
    name: 'console',
    shortname: 'console',
    package: { name: '@koishijs/plugin-console', version: '5.30.11', description: 'Console service' },
    manifest: { description: '控制台服务', service: { implements: ['console'] } },
    runtime: { id: 1, forkable: false, schema: consoleSchema, forks: { console: { status: 2 } } },
  },
  '@koishijs/plugin-status': {
    name: 'status',
    shortname: 'status',
    package: { name: '@koishijs/plugin-status', version: '7.4.10', description: 'Status view' },
    manifest: { description: '显示运行状态', service: { implements: [] } },
    runtime: { id: 2, forkable: true, schema: statusSchema, forks: { status: { status: 2 } } },
  },
  '@koishijs/plugin-config': {
    name: 'config',
    shortname: 'config',
    package: { name: '@koishijs/plugin-config', version: '2.8.7', description: 'Config manager' },
    manifest: { description: '管理插件配置', service: { implements: [] }, category: 'console' },
    runtime: { id: 3, forkable: false, schema: consoleSchema, forks: { config: { status: 2 } } },
  },
  '@koishijs/plugin-market': {
    name: 'market',
    shortname: 'market',
    package: { name: '@koishijs/plugin-market', version: '2.11.12', description: 'Market' },
    manifest: { description: '插件市场', service: { implements: [] } },
    runtime: { id: 4, forkable: false, schema: statusSchema, forks: { market: { status: 2 } } },
  },
  'koishi-plugin-echo': {
    name: 'echo',
    shortname: 'echo',
    package: { name: 'koishi-plugin-echo', version: '1.0.0', description: 'Echo plugin' },
    manifest: { description: '复读机', service: { implements: [] } },
    runtime: { id: 5, forkable: false, schema: statusSchema, forks: { echo: { status: 2 } } },
  },
  'koishi-plugin-disabled': {
    name: 'disabled',
    shortname: 'disabled',
    package: { name: 'koishi-plugin-disabled', version: '0.1.0', description: 'Disabled plugin' },
    manifest: { description: '已停用的插件', service: { implements: [] } },
    runtime: { forkable: false, schema: statusSchema },
  },
}

export const configFixture = {
  prefix: '!',
  autoAssign: true,
  plugins: {
    'console:con01': {},
    'status:sta01': { tickInterval: 5000 },
    'config:cfg01': {},
    'market:mkt01': {},
    'echo:ech01': { text: 'hello' },
    'group:grp01': {
      $label: '工具',
      'echo:ech02': { text: 'nested' },
    },
    '~disabled:dis01': {},
  },
}

export const statusFixture = {
  memory: [0.12, 0.47],
  cpu: [0.03, 0.31],
  bots: {
    'onebot:123456': {
      sid: 'onebot:123456',
      platform: 'onebot',
      selfId: '123456',
      status: 1,
      username: '白猫',
      messageSent: 1203,
      messageReceived: 882,
    },
  },
}

export const envinfoFixture = {
  system: { OS: 'Linux 6.8', CPU: 'AMD Ryzen 9' },
  binaries: { Node: '24.22.3', Yarn: '4.12.0' },
  koishi: { Core: '4.18.11', Console: '5.30.11' },
}

export const logsFixture = [
  { name: 'app', type: 'info' as const, level: 2, timestamp: Date.now() - 5000, content: 'app started' },
  { name: 'market', type: 'warn' as const, level: 3, timestamp: Date.now() - 4000, content: 'registry timeout' },
  { name: 'app', type: 'success' as const, level: 1, timestamp: Date.now() - 3000, content: 'bot online' },
  { name: 'app', type: 'error' as const, level: 4, timestamp: Date.now() - 2000, content: 'failed to load plugin' },
]

export const marketFixture = {
  registry: 'https://registry.npmjs.org',
  total: 2,
  failed: 0,
  progress: 2,
  data: {
    'koishi-plugin-echo': {
      shortname: 'echo',
      package: {
        name: 'koishi-plugin-echo',
        version: '1.0.0',
        description: 'Echo plugin',
        links: { npm: 'https://www.npmjs.com/package/koishi-plugin-echo' },
        keywords: ['echo'],
      },
      manifest: { description: '复读机', service: { implements: [] } },
      verified: false,
      category: 'tool',
      downloads: { lastMonth: 1234 },
    },
    'koishi-plugin-weather': {
      shortname: 'weather',
      package: {
        name: 'koishi-plugin-weather',
        version: '2.3.0',
        description: 'Weather plugin',
        links: {},
      },
      manifest: { description: '天气查询', service: { implements: [] } },
      verified: true,
      category: 'tool',
      downloads: { lastMonth: 999 },
    },
  },
}

export const dependenciesFixture = {
  koishi: { request: '^4.18.11', resolved: '4.18.11', latest: '4.18.11', pending: false },
  'koishi-plugin-echo': { request: '^1.0.0', resolved: '1.0.0', latest: '1.2.0', pending: false },
}

export function seedConsole() {
  dispatch('data', { key: 'config', value: structuredClone(configFixture) })
  dispatch('data', { key: 'packages', value: structuredClone(packagesFixture) })
  dispatch('data', { key: 'services', value: { console: 1, status: 2, config: 3, market: 4 } })
  dispatch('data', { key: 'status', value: statusFixture })
  dispatch('data', { key: 'envinfo', value: envinfoFixture })
  dispatch('data', { key: 'logs', value: logsFixture })
  dispatch('data', { key: 'market', value: marketFixture })
  dispatch('data', { key: 'dependencies', value: dependenciesFixture })
  dispatch('data', { key: 'entry', value: {} })
  dispatch('data', { key: 'schema', value: {} })
  dispatch('data', { key: 'permissions', value: ['authority:1'] })
}

export function resetConsole() {
  for (const key of Object.keys(client.data)) delete client.data[key]
}
