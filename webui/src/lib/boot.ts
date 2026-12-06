import type { ClientConfig } from './types'

declare global {
  // Injected by `@koishijs/plugin-console` before `<title>`.
  // eslint-disable-next-line no-var
  var KOISHI_CONFIG: ClientConfig | undefined
}

const fallback: Required<Pick<ClientConfig, 'endpoint' | 'uiPath'>> & ClientConfig = {
  devMode: false,
  uiPath: '',
  endpoint: '/status',
  static: false,
}

export const config: ClientConfig = {
  ...fallback,
  ...(typeof window !== 'undefined' ? window.KOISHI_CONFIG ?? {} : {}),
}

/** Absolute WebSocket endpoint of the console backend. */
export function websocketUrl(): string {
  const endpoint = config.endpoint || '/status'
  const url = new URL(endpoint, window.location.origin)
  url.protocol = url.protocol.replace(/^http/, 'ws')
  return url.toString()
}

/** Prefix a backend-relative HTTP resource with the configured proxy base. */
export function withProxy(url: string): string {
  return (config.proxyBase || '') + url
}

/** The public path under which the console is served (always ends with `/`). */
export function basePath(): string {
  const raw = config.uiPath || ''
  if (!raw) return '/'
  return raw.endsWith('/') ? raw : raw + '/'
}
