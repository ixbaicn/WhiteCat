import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Button, Spinner } from '@heroui/react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { AppLayout } from './components/layout'
import { useI18n } from './lib/i18n'
import { useAuth } from './lib/auth'
import { useHasData } from './lib/console'
import { client } from './lib/protocol'
import { cn } from './lib/utils'
import DashboardPage from './pages/dashboard'
import LoginPage from './pages/login'

// Heavy pages are split into their own chunks: the first paint only pays for
// the dashboard, and each page is fetched on first navigation.
const PluginsPage = lazy(() => import('./pages/plugins'))
const MarketPage = lazy(() => import('./pages/market'))
const LogsPage = lazy(() => import('./pages/logs'))
const SettingsPage = lazy(() => import('./pages/settings'))

function PageLoading() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-52 animate-pulse rounded-xl bg-foreground/6" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-40 animate-pulse rounded-2xl border border-border bg-surface/60" />
        ))}
      </div>
    </div>
  )
}

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>
}

function BrandMark({ className }: { className?: string }) {
  return <img src="./logo.png" alt="WhiteCat" className={className} />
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
  const auth = useAuth()
  const hasData = useHasData()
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
        <Route path="plugins" element={<LazyPage><PluginsPage /></LazyPage>} />
        <Route path="plugins/*" element={<LegacyPluginRedirect />} />
        <Route path="market" element={<LazyPage><MarketPage /></LazyPage>} />
        <Route path="logs" element={<LazyPage><LogsPage /></LazyPage>} />
        <Route path="settings" element={<LazyPage><SettingsPage /></LazyPage>} />
        <Route path="login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
