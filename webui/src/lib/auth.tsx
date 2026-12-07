import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { client } from './protocol'
import { useConnected, useKeyPresence, useService } from './console'
import type { AuthUser } from './types'

interface StoredAuth {
  id: number
  token: string
  expiredAt: number
  name?: string
  sync?: boolean
}

interface AuthState {
  user: AuthUser | null
  /** auth plugin present on the backend */
  available: boolean
  /** auth plugin present, but the visitor is not signed in yet */
  needLogin: boolean
  booting: boolean
  loginPassword(name: string, password: string): Promise<void>
  loginToken(id: number, token: string): Promise<void>
  logout(): Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)
const STORAGE_KEY = 'wc-auth'

function readStored(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (typeof value?.id === 'number' && typeof value?.token === 'string') return value
  } catch {}
  return null
}

function writeStored(value: StoredAuth | null) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {}
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Targeted subscriptions keep the whole app tree from re-rendering whenever
  // the logger streams a patch.
  const rawUser = useService<AuthUser | null>('user')
  const user = rawUser ?? null
  const userPresent = useKeyPresence('user')
  const packages = useService('packages')
  const config = useService('config')
  const market = useService('market')
  const dependencies = useService('dependencies')
  const entry = useService('entry')
  const connected = useConnected()

  // Authority-protected services are answered with `null` when the console is
  // protected and the visitor is not authenticated. This is how the official
  // client discovers the login requirement as well.
  const protectedData =
    packages === null || config === null || market === null || dependencies === null || entry === null

  const available = userPresent || protectedData
  const needLogin = available && !user
  const [booting, setBooting] = useState(false)
  const attempted = useRef(false)

  const loginPassword = useCallback(async (name: string, password: string) => {
    await client.send('login/password', name, password)
  }, [])

  const loginToken = useCallback(async (id: number, token: string) => {
    await client.send('login/token', id, token)
  }, [])

  const logout = useCallback(async () => {
    try {
      await client.send('user/logout')
    } finally {
      writeStored(null)
    }
  }, [])

  // Restore a stored token once per page load.
  useEffect(() => {
    if (!connected || attempted.current) return
    attempted.current = true
    const stored = readStored()
    if (!stored) return
    if (stored.expiredAt && stored.expiredAt <= Date.now()) {
      writeStored(null)
      return
    }
    setBooting(true)
    loginToken(stored.id, stored.token)
      .catch(() => {
        writeStored(null)
      })
      .finally(() => setBooting(false))
  }, [connected, loginToken])

  // Persist the token handed out by the backend after a successful login.
  useEffect(() => {
    if (!user?.token) return
    writeStored({ id: user.id, token: user.token, expiredAt: user.expiredAt, name: user.name })
  }, [user?.token, user?.id, user?.expiredAt, user?.name])

  const value = useMemo<AuthState>(
    () => ({ user, available, needLogin, booting, loginPassword, loginToken, logout }),
    [user, available, needLogin, booting, loginPassword, loginToken, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider')
  return value
}
