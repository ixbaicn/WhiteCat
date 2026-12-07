import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { client } from './protocol'
import type { ConsoleSnapshot } from './protocol'

/** Global snapshot hook. Prefer `useService` so pages only re-render for the
 * data they actually consume. */
export function useConsole(): ConsoleSnapshot {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot)
}

/** Subscribe to a single console data service (e.g. `config`, `status`, `user`). */
export function useService<T = any>(key: string): T | undefined {
  useSyncExternalStore(
    useCallback((onChange: () => void) => client.subscribeKey(key, onChange), [key]),
    useCallback(() => client.getKeyVersion(key), [key]),
    useCallback(() => 0, []),
  )
  return client.data[key] as T | undefined
}

/** Whether a service key has been received at least once (useful to distinguish
 * an absent service from an explicit `null` response). */
export function useKeyPresence(key: string): boolean {
  useSyncExternalStore(
    useCallback((onChange: () => void) => client.subscribeKey(key, onChange), [key]),
    useCallback(() => client.getKeyVersion(key), [key]),
    useCallback(() => 0, []),
  )
  return key in client.data
}

/**
 * Like `useService`, but coalesces high-frequency streams (e.g. logs) to at
 * most one render per interval. Use it for dashboards/previews; the full log
 * page should use the raw `useService`.
 */
export function useThrottledService<T = any>(key: string, interval = 1000): T | undefined {
  const [value, setValue] = useState<T | undefined>(() => client.data[key])
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const flush = () => {
      timer.current = undefined
      setValue(() => client.data[key])
    }
    const unsubscribe = client.subscribeKey(key, () => {
      if (timer.current) return
      timer.current = setTimeout(flush, interval)
    })
    setValue(() => client.data[key])
    return () => {
      unsubscribe()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [key, interval])
  return value
}

export function useConnected(): boolean {
  useSyncExternalStore(
    useCallback((onChange: () => void) => client.subscribeStatus(onChange), []),
    useCallback(() => client.getStatusVersion(), []),
    useCallback(() => 0, []),
  )
  return client.status === 'connected'
}

export function useConnection() {
  useSyncExternalStore(
    useCallback((onChange: () => void) => client.subscribeStatus(onChange), []),
    useCallback(() => client.getStatusVersion(), []),
    useCallback(() => 0, []),
  )
  return {
    status: client.status,
    lastError: client.lastError,
    connectedAt: client.connectedAt,
    since: client.connectedAt ? Date.now() - client.connectedAt : 0,
  }
}

/** Whether the first console data has arrived (used by the boot gate). */
export function useHasData(): boolean {
  useSyncExternalStore(
    useCallback((onChange: () => void) => client.subscribePresence(onChange), []),
    useCallback(() => client.getPresenceVersion(), []),
    useCallback(() => 0, []),
  )
  return client.hasCredentials()
}

/** Register a listener for a server-pushed event (e.g. `market/patch`). */
export function useServerEvent(type: string, listener: (data: any) => void) {
  useEffect(() => client.on(type, listener), [type, listener])
}

export { client }
