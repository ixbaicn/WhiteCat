import { client } from './protocol'
import { randomId } from './utils'
import type { LoaderConfig, PluginTreeNode } from './types'

/** Long-running package operations (npm install) get a generous timeout. */
const INSTALL_TIMEOUT = 15 * 60 * 1000

export const manager = {
  reload(parent: string, key: string, config: any) {
    return client.send('manager/reload', parent, key, config)
  },
  unload(parent: string, key: string, config: any, index?: number) {
    return client.send('manager/unload', parent, key, config, index)
  },
  remove(parent: string, key: string) {
    return client.send('manager/remove', parent, key)
  },
  teleport(source: string, key: string, target: string, index: number) {
    return client.send('manager/teleport', source, key, target, index)
  },
  meta(ident: string, config: any) {
    return client.send('manager/meta', ident, config)
  },
  appReload(config: LoaderConfig) {
    return client.send('manager/app-reload', config)
  },
  requestRuntime(name: string) {
    return client.send('config/request-runtime', name)
  },
  /** Enable a disabled plugin (config key is currently prefixed with `~`). */
  enable(node: PluginTreeNode, config: any) {
    return this.reload(node.parent?.path ?? '', node.id, config)
  },
  /** Disable a running plugin (config key gets a `~` prefix). */
  disable(node: PluginTreeNode, config: any) {
    return this.unload(node.parent?.path ?? '', node.id, config)
  },
  async addPlugin(parentPath: string, shortname: string, config: any = {}) {
    const ident = randomId()
    const key = `${shortname}:${ident}`
    await this.reload(parentPath, key, config)
    return ident
  },
  async addGroup(parentPath: string, label: string) {
    const ident = randomId()
    await this.reload(parentPath, `group:${ident}`, { $label: label })
    return ident
  },
  async clone(node: PluginTreeNode, index: number) {
    const ident = randomId()
    await this.unload(node.parent?.path ?? '', `${node.name}:${ident}`, node.config, index + 1)
    return ident
  },
}

export const market = {
  install(deps: Record<string, string | null>, forced = false) {
    return client.request<number>('market/install', [deps, forced], INSTALL_TIMEOUT)
  },
  registry(names: string[]) {
    return client.send<Record<string, any>>('market/registry', names)
  },
  refresh() {
    return client.send('market/refresh')
  },
}
