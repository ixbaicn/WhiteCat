import { websocketUrl, config } from './boot'
import type { ConnectionStatus } from './types'

type Listener = (data: any) => void

interface Pending {
  resolve: (value: any) => void
  reject: (reason: any) => void
  timer: ReturnType<typeof setTimeout>
}

export interface ConsoleSnapshot {
  data: Record<string, any>
  status: ConnectionStatus
  version: number
}

const DEFAULT_TIMEOUT = 60_000
const RECONNECT_BASE = 1_000
const RECONNECT_MAX = 15_000

function normalizeError(error: any): Error {
  if (!error) return new Error('unknown error')
  if (error instanceof Error) return error
  if (typeof error === 'string') return new Error(error)
  const result = new Error(error.message || 'unknown error')
  if (error.name) result.name = error.name
  return result
}

/**
 * Thin React-friendly port of the official `@koishijs/client` data layer.
 *
 * The wire protocol is unchanged:
 *   - client -> server: `{ id, type, args }`
 *   - server -> client: `{ type: 'data' | 'patch' | 'response', body }`
 * The backend therefore remains 100% stock Koishi.
 */
export class ConsoleClient {
  readonly data: Record<string, any> = {}
  status: ConnectionStatus = 'connecting'
  lastError?: string
  connectedAt?: number

  private snapshot: ConsoleSnapshot = { data: this.data, status: this.status, version: 0 }
  private listeners = new Map<string, Set<Listener>>()
  private hooks = new Map<string, Pending>()
  private socket?: WebSocket
  private retry = 0
  private disposed = false
  private pingTimer?: ReturnType<typeof setTimeout>
  private closeTimer?: ReturnType<typeof setTimeout>

  subscribe = (onChange: () => void) => {
    this.changeListeners.add(onChange)
    return () => this.changeListeners.delete(onChange)
  }

  private changeListeners = new Set<() => void>()

  getSnapshot = (): ConsoleSnapshot => this.snapshot

  private notify() {
    this.snapshot = { data: this.data, status: this.status, version: this.snapshot.version + 1 }
    for (const listener of this.changeListeners) listener()
  }

  /** Register a listener for a server-pushed event type. */
  on(type: string, listener: Listener): () => void {
    let set = this.listeners.get(type)
    if (!set) this.listeners.set(type, (set = new Set()))
    set.add(listener)
    return () => set!.delete(listener)
  }

  /** Send an RPC request to the console backend. */
  send<T = any>(type: string, ...args: any[]): Promise<T> {
    return this.request<T>(type, args, DEFAULT_TIMEOUT)
  }

  request<T = any>(type: string, args: any[], timeout = DEFAULT_TIMEOUT): Promise<T> {
    const socket = this.socket
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('尚未连接到服务端，请稍后重试。'))
    }
    const id = Math.random().toString(36).slice(2, 11)
    socket.send(JSON.stringify({ id, type, args }))
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.hooks.delete(id)
        reject(new Error(`请求超时：${type}`))
      }, timeout)
      this.hooks.set(id, {
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (reason) => {
          clearTimeout(timer)
          reject(reason)
        },
        timer,
      })
    })
  }

  private setStatus(status: ConnectionStatus, error?: string) {
    this.status = status
    if (error !== undefined) this.lastError = error
    this.notify()
  }

  connect() {
    if (this.disposed) return
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) return
    this.setStatus(this.retry ? 'reconnecting' : 'connecting')
    let socket: WebSocket
    try {
      socket = new WebSocket(websocketUrl())
    } catch (error) {
      this.lastError = normalizeError(error).message
      this.scheduleReconnect()
      return
    }
    this.socket = socket

    socket.addEventListener('open', () => {
      this.retry = 0
      this.connectedAt = Date.now()
      this.setStatus('connected')
      this.lastError = undefined
      this.ping()
    })

    socket.addEventListener('message', (event) => {
      this.refreshHeartbeat()
      let payload: any
      try {
        payload = JSON.parse(event.data)
      } catch {
        return
      }
      this.dispatch(payload)
    })

    socket.addEventListener('error', () => {
      // Browsers do not expose error details; the close handler does the retry.
      this.lastError = '连接出错'
    })

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return
      this.socket = undefined
      this.clearTimers()
      this.rejectAllPending()
      if (this.disposed) return
      this.scheduleReconnect()
    })
  }

  private rejectAllPending() {
    for (const [, pending] of this.hooks) pending.reject(new Error('连接已断开'))
    this.hooks.clear()
  }

  private scheduleReconnect() {
    this.setStatus('reconnecting')
    const delay = Math.min(RECONNECT_BASE * 2 ** this.retry, RECONNECT_MAX)
    this.retry += 1
    setTimeout(() => this.connect(), delay)
  }

  private dispatch(payload: { type: string; body: any }) {
    const { type, body } = payload
    if (type === 'data') {
      this.data[body.key] = body.value
      this.notify()
    } else if (type === 'patch') {
      this.applyPatch(body.key, body.value)
      this.notify()
    } else if (type === 'response') {
      const pending = this.hooks.get(body.id)
      if (!pending) return
      this.hooks.delete(body.id)
      if (body.error) pending.reject(normalizeError(body.error))
      else pending.resolve(body.value)
    }
    const set = this.listeners.get(type)
    if (set) {
      for (const listener of set) {
        try {
          listener(body)
        } catch (error) {
          console.error('[whitecat] event listener failed', error)
        }
      }
    }
  }

  private applyPatch(key: string, value: any) {
    const current = this.data[key]
    if (Array.isArray(current) && Array.isArray(value)) {
      this.data[key] = current.concat(value)
    } else if (Array.isArray(value)) {
      this.data[key] = value
    } else if (current && typeof current === 'object' && value && typeof value === 'object') {
      this.data[key] = { ...current, ...value }
    } else {
      this.data[key] = value
    }
  }

  private ping() {
    clearTimeout(this.pingTimer)
    const interval = config.heartbeat?.interval ?? 30_000
    this.pingTimer = setTimeout(() => {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ id: Math.random().toString(36).slice(2, 9), type: 'ping', args: [] }))
        this.ping()
      }
    }, interval)
  }

  private refreshHeartbeat() {
    if (!config.heartbeat) return
    clearTimeout(this.closeTimer)
    const timeout = config.heartbeat.timeout ?? 60_000
    this.closeTimer = setTimeout(() => {
      this.socket?.close()
    }, timeout)
  }

  private clearTimers() {
    clearTimeout(this.pingTimer)
    clearTimeout(this.closeTimer)
  }

  dispose() {
    this.disposed = true
    this.clearTimers()
    this.socket?.close()
    this.socket = undefined
  }
}

export const client = new ConsoleClient()

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (client.status !== 'connected') client.connect()
  })
}
