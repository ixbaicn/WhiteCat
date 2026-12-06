import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Button, Spinner } from '@heroui/react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { AppLayout } from './components/layout'
import { useI18n } from './lib/i18n'
import { useAuth } from './lib/auth'
import { useConsole } from './lib/console'
import { client } from './lib/protocol'
import { cn } from './lib/utils'
import DashboardPage from './pages/dashboard'
import PluginsPage from './pages/plugins'
import MarketPage from './pages/market'
import LogsPage from './pages/logs'
import SettingsPage from './pages/settings'
import LoginPage from './pages/login'

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="wc-splash" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#wc-splash)" />
      <path d="M20 18c0 8-2 12-6 16 4 1 6 4 6 8v4h8v-9c0-3 1-5 4-5s4 2 4 5v9h8v-4c0-4 2-7 6-8-4-4-6-8-6-16H20z" fill="#fff" opacity=".96" />
      <circle cx="24" cy="27" r="2" fill="#1e1b4b" />
      <circle cx="40" cy="27" r="2" fill="#1e1b4b" />
    </svg>
  )
}

function BootScreen() {
  const { t } = useI18n()
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
      <BrandMark className="size-16 animate-pulse" />
      <div className="text-lg font-semibold tracking-tight text-foreground">WhiteCat</div>
      <div className="flex items-center gap-2 text-sm text-muted">
        <Spinner size="sm" />
        {t('connection.connecting')}
      </div>
    </div>
  )
}

function ConnectionScreen({ status }: { status: 'connecting' | 'reconnecting' | 'closed' }) {
  const { t } = useI18n()
  const [retrying, setRetrying] = useState(false)
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-8 text-center shadow-xl">
        <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
          <WifiOff size={30} strokeWidth={1.7} />
        </div>
        <h1 className="text-lg font-semibold text-foreground">{t('connection.error')}</h1>
        <p className="mt-2 text-sm text-muted">{t('connection.hint')}</p>
        <p className="mt-1 text-xs text-muted/70">
          {status === 'reconnecting' ? t('connection.reconnecting') : t('connection.closed')}
        </p>
        <Button
          className="mt-6"
          isDisabled={retrying}
          onPress={() => {
            setRetrying(true)
            client.connect()
            setTimeout(() => setRetrying(false), 1500)
          }}
        >
          <RefreshCw size={15} className={cn(retrying && 'animate-spin')} />
          {t('connection.retry')}
        </Button>
      </div>
    </div>
  )
}

/** Old `/plugins/:path` deep links now open the inspector instead. */
function LegacyPluginRedirect() {
  const location = useLocation()
  const path = location.pathname.replace(/^\/plugins\//, '')
  return <Navigate to={path ? `/plugins?plugin=${encodeURIComponent(path)}` : '/plugins'} replace />
}

function NotFoundPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="text-6xl font-bold tracking-tight text-foreground/10">404</div>
      <h1 className="mt-3 text-xl font-semibold text-foreground">{t('error.notFound')}</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{t('error.notFoundHint')}</p>
      <Button className="mt-6" size="sm" variant="secondary" onPress={() => (window.location.hash = '#/')}>
        {t('error.home')}
      </Button>
    </div>
  )
}

export default function App() {
  const state = useConsole()
  const auth = useAuth()
  const hasData = Object.keys(state.data).length > 0
  const navigate = useNavigate()

  useEffect(() => {
    client.connect()
  }, [])

  useEffect(() => {
    if (auth.needLogin && window.location.hash !== '#/') {
      navigate('/')
    }
  }, [auth.needLogin, navigate])

  if (auth.booting) return <BootScreen />
  if (auth.needLogin) return <LoginPage />
  if (!hasData && client.status !== 'connected') {
    return <ConnectionScreen status={client.status} />
  }

  return <AppRoutes />
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="plugins" element={<PluginsPage />} />
        <Route path="plugins/*" element={<LegacyPluginRedirect />} />
        <Route path="market" element={<MarketPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
