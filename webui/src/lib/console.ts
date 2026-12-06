import { useEffect, useSyncExternalStore } from 'react'
import { client } from './protocol'
import type { ConsoleSnapshot } from './protocol'

export function useConsole(): ConsoleSnapshot {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot)
}

/** Subscribe to a single console data service (e.g. `config`, `status`, `user`). */
export function useService<T = any>(key: string): T | undefined {
  const state = useConsole()
  return state.data[key]
}

export function useConnected(): boolean {
  const state = useConsole()
  void state
  return client.status === 'connected'
}

export function useConnection() {
  const state = useConsole()
  void state
  return {
    status: client.status,
    lastError: client.lastError,
    connectedAt: client.connectedAt,
    since: client.connectedAt ? Date.now() - client.connectedAt : 0,
  }
}

/** Register a listener for a server-pushed event (e.g. `market/patch`, `logs`). */
export function useServerEvent(type: string, listener: (data: any) => void) {
  useEffect(() => client.on(type, listener), [type, listener])
}

export { client }
