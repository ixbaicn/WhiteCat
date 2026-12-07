import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Spinner } from '@heroui/react'
import {
  Activity,
  ArrowUpRight,
  Bot,
  Blocks,
  Cpu,
  PackagePlus,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Settings,
  Store,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useConnected, useConnection, useService, useThrottledService } from '../lib/console'
import { getFullName, getStatus, processPlugins } from '../lib/plugin'
import type {
  BotData,
  EnvInfoPayload,
  LoaderConfig,
  LogRecord,
  PackageData,
  PluginTreeNode,
  StatusPayload,
} from '../lib/types'
import { cn, formatClock, formatNumber, formatPercent, stripAnsi } from '../lib/utils'
import { PluginIcon } from '../components/plugin-icon'
import { EmptyState, ErrorState, LoadingState, ToneChip } from '../components/ui'

/* ---------------------------------------------------------------------------
 * Isolation rules for this page
 *
 * The dashboard is split into small panels and *every panel subscribes to its
 * own console services*. The page itself subscribes to nothing, and the log
 * stream is only read through `useThrottledService('logs', 1000)`, so a log
 * patch never re-renders the charts, bot list or health ring. Panels that do
 * not read a service simply never re-render for it.
 * ------------------------------------------------------------------------- */

/** Samples kept for the live load chart (bounded memory / SVG path cost). */
const SAMPLE_LIMIT = 60
/** Log lines rendered in the dashboard preview; the rest stay in the store. */
const LOG_PREVIEW_LIMIT = 7
/** Chart canvas geometry (module scope keeps `useMemo` deps primitive). */
const CHART_WIDTH = 620
const CHART_HEIGHT = 168
const CHART_PADDING = 6

const EMPTY_LOGS: LogRecord[] = []
const EMPTY_BOTS: BotData[] = []
const EMPTY_PACKAGES: Record<string, PackageData> = {}

/**
 * Manual refresh lives in the hero card but only re-samples the load chart.
 * A tiny module-level bus keeps that cooperation without lifting state (and
 * therefore re-renders) into the page component.
 */
const chartRefreshListeners = new Set<() => void>()

function requestChartRefresh() {
  for (const listener of chartRefreshListeners) listener()
}

function subscribeChartRefresh(listener: () => void) {
  chartRefreshListeners.add(listener)
  return () => {
    chartRefreshListeners.delete(listener)
  }
}

interface Sample {
  at: number
  cpuApp: number
  cpuTotal: number
  memApp: number
  memTotal: number
}

interface FailingPlugin {
  node: PluginTreeNode
  name: string
  pkg?: PackageData
}

interface PluginOverview {
  active: number
  disabled: number
  total: number
  failing: FailingPlugin[]
}

/**
 * Plugin health is derived from `config` + `packages` only. Panels that render
 * plugin information call this hook themselves so a `status` tick does not
 * recompute it (and vice versa).
 */
function usePluginOverview(): PluginOverview {
  const config = useService<LoaderConfig>('config')
  const packages = useService<Record<string, PackageData>>('packages')
  return useMemo(() => {
    const packagesMap = packages ?? EMPTY_PACKAGES
    const nodes = processPlugins(config).data.filter((node) => !node.group)
    let active = 0
    let disabled = 0
    const failing: FailingPlugin[] = []
    for (const node of nodes) {
      const health = getStatus(node, packagesMap)
      if (node.disabled) disabled += 1
      else active += 1
      const fullName = getFullName(node, packagesMap)
      const pkg = fullName ? packagesMap[fullName] : undefined
      if (health === 'failed' || pkg?.runtime?.failed) {
        failing.push({ node, name: node.label || node.name, pkg })
      }
    }
    return { active, disabled, total: nodes.length, failing }
  }, [config, packages])
}

function Bento({
  title,
  icon,
  actions,
  children,
  className,
  eyebrow,
}: {
  title?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  eyebrow?: ReactNode
}) {
  return (
    <section
      className={cn(
        // Offscreen dashboard cards skip layout/paint until needed.
        'wc-cv relative flex flex-col overflow-hidden rounded-3xl border border-border bg-surface/85 shadow-sm backdrop-blur-sm',
        className,
      )}
    >
      {title ? (
        <header className="flex items-center gap-2 px-5 pt-4">
          {icon ? <span className="text-muted">{icon}</span> : null}
          <div className="min-w-0 flex-1">
            {eyebrow ? <div className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">{eyebrow}</div> : null}
            <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
        </header>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col p-5 pt-3">{children}</div>
    </section>
  )
}

const HealthRing = memo(function HealthRing({ score, size = 128 }: { score: number; size?: number }) {
  const radius = size / 2 - 9
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - Math.max(0, Math.min(score, 100)) / 100)
  const tone = score >= 80 ? 'text-emerald-500' : score >= 55 ? 'text-amber-500' : 'text-rose-500'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={9} className="stroke-foreground/8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn('transition-[stroke-dashoffset] duration-700', tone)}
          stroke="currentColor"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tracking-tight text-foreground">{Math.round(score)}</span>
        <span className="text-[10px] text-muted">/ 100</span>
      </div>
    </div>
  )
})

/** Hero refresh: local spinner + one-shot signal to the load chart. */
const RefreshButton = memo(function RefreshButton() {
  const [refreshing, setRefreshing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const onPress = useCallback(() => {
    setRefreshing(true)
    requestChartRefresh()
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setRefreshing(false), 500)
  }, [])

  return (
    <Button size="sm" variant="ghost" isDisabled={refreshing} onPress={onPress}>
      {refreshing ? <Spinner size="sm" /> : <RefreshCw size={14} className={cn(refreshing && 'animate-spin')} />}
    </Button>
  )
})

/** Health ring + CPU/memory/plugin/bot counters: `status` + `config`/`packages`. */
const HealthCard = memo(function HealthCard() {
  const { t } = useI18n()
  const status = useService<StatusPayload | null>('status')
  const { active, total, failing } = usePluginOverview()

  const bots = useMemo(() => (status?.bots ? Object.values(status.bots) : EMPTY_BOTS), [status])
  const online = useMemo(() => bots.filter((bot) => bot.status === 1).length, [bots])

  const score = useMemo(() => {
    const cpu = status?.cpu?.[1] ?? 0
    const memory = status?.memory?.[1] ?? 0
    const failedRatio = total ? (failing.length / total) * 40 : 0
    const offlinePenalty = bots.length && !online ? 8 : 0
    return Math.round(Math.max(0, Math.min(100, 100 - cpu * 22 - memory * 22 - failedRatio - offlinePenalty)))
  }, [status, total, failing, bots.length, online])

  const statItems = useMemo(
    () => [
      { label: t('dashboard.cpu'), value: formatPercent(status?.cpu?.[1] ?? 0) },
      { label: t('dashboard.memory'), value: formatPercent(status?.memory?.[1] ?? 0) },
      { label: t('dashboard.pluginsActive'), value: `${active} / ${total}` },
      { label: t('dashboard.botsOnline'), value: `${online} / ${bots.length}` },
    ],
    [t, status, active, total, online, bots.length],
  )

  return (
    <Bento
      className="relative overflow-hidden"
      eyebrow={t('dashboard.eyebrow')}
      title={t('dashboard.title')}
      icon={<Activity size={16} />}
      actions={<RefreshButton />}
    >
      <div className="flex flex-wrap items-center gap-6">
        <HealthRing score={score} />
        <div className="min-w-[200px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">{t('dashboard.health')}</h1>
            <ToneChip tone={score >= 80 ? 'success' : score >= 55 ? 'warning' : 'danger'}>
              {t('dashboard.score', { score })}
            </ToneChip>
          </div>
          <p className="mt-1 text-xs text-muted">{t('dashboard.healthHint')}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {statItems.map((item) => (
              <div key={item.label} className="rounded-xl bg-background-secondary/50 px-3 py-2">
                <div className="text-[10px] text-muted">{item.label}</div>
                <div className="mt-0.5 text-sm font-semibold text-foreground">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Bento>
  )
})

const QuickActions = memo(function QuickActions({ onNavigate }: { onNavigate(to: string): void }) {
  const { t } = useI18n()
  const actions = useMemo(
    () => [
      { key: 'add', label: t('dashboard.quickAdd'), icon: PackagePlus, to: '/plugins?add=1', tone: 'bg-accent/10 text-accent' },
      { key: 'market', label: t('dashboard.quickMarket'), icon: Store, to: '/market', tone: 'bg-sky-500/10 text-sky-500' },
      { key: 'logs', label: t('dashboard.quickLogs'), icon: ScrollText, to: '/logs', tone: 'bg-emerald-500/10 text-emerald-500' },
      { key: 'settings', label: t('dashboard.quickSettings'), icon: Settings, to: '/settings', tone: 'bg-amber-500/10 text-amber-500' },
    ],
    [t],
  )
  return (
    <div className="grid grid-cols-2 gap-2">
      {actions.map((action) => {
        const Icon = action.icon
        return (
          <button
            key={action.key}
            type="button"
            onClick={() => onNavigate(action.to)}
            className="group flex flex-col items-start gap-2 rounded-2xl border border-border bg-background-secondary/40 p-3 text-left transition-colors hover:border-accent/40 hover:bg-background-secondary/70"
          >
            <span className={cn('flex size-8 items-center justify-center rounded-xl', action.tone)}>
              <Icon size={16} />
            </span>
            <span className="text-xs font-medium text-foreground">{action.label}</span>
          </button>
        )
      })}
    </div>
  )
})

/** Quick actions + top-level service count: `services` + connection state. */
const QuickActionsCard = memo(function QuickActionsCard() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const services = useService<Record<string, any>>('services')
  const { connectedAt } = useConnection()

  const topServices = useMemo(
    () => (services ? Object.keys(services).filter((name) => !name.includes('.')).slice(0, 6) : []),
    [services],
  )
  const onNavigate = useCallback((to: string) => navigate(to), [navigate])
  const connectedSeconds = Math.max(0, Math.round((Date.now() - (connectedAt ?? Date.now())) / 1000))

  return (
    <Bento
      title={t('dashboard.quickActions')}
      icon={<Zap size={16} />}
      actions={
        <ToneChip tone="accent">
          {topServices.length} {t('dashboard.services')}
        </ToneChip>
      }
    >
      <QuickActions onNavigate={onNavigate} />
      <div className="mt-3 rounded-xl bg-background-secondary/40 px-3 py-2 text-[10px] text-muted">
        {t('connection.connected')} · {formatNumber(connectedSeconds)}s
      </div>
    </Bento>
  )
})

const LoadChart = memo(function LoadChart({ history }: { history: Sample[] }) {
  const { t } = useI18n()
  const [metric, setMetric] = useState<'cpu' | 'memory'>('cpu')

  const { path, area } = useMemo(() => {
    const values = history.map((sample) => (metric === 'cpu' ? sample.cpuTotal : sample.memTotal))
    if (!values.length) values.push(0)
    const max = Math.max(0.15, ...values)
    const line = values
      .map((value, index) => {
        const x = CHART_PADDING + (index / Math.max(values.length - 1, 1)) * (CHART_WIDTH - CHART_PADDING * 2)
        const y = CHART_HEIGHT - CHART_PADDING - (Math.min(value, max) / max) * (CHART_HEIGHT - CHART_PADDING * 2)
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
    const bottom = CHART_HEIGHT - CHART_PADDING
    return {
      path: line,
      area: `${line} L${CHART_WIDTH - CHART_PADDING},${bottom} L${CHART_PADDING},${bottom} Z`,
    }
  }, [history, metric])

  const latest = history[history.length - 1]
  const value = latest ? (metric === 'cpu' ? latest.cpuTotal : latest.memTotal) : 0
  const appValue = latest ? (metric === 'cpu' ? latest.cpuApp : latest.memApp) : 0
  const gradientId = `wc-load-${metric}`

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-2xl font-semibold tracking-tight text-foreground">{formatPercent(value)}</div>
          <div className="text-[11px] text-muted">
            {t('dashboard.appUsage')} {formatPercent(appValue)}
          </div>
        </div>
        <div className="flex rounded-xl border border-border bg-background-secondary/60 p-0.5 text-[11px]">
          {(['cpu', 'memory'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMetric(item)}
              className={cn(
                'rounded-lg px-3 py-1 font-medium transition-colors',
                metric === item ? 'bg-accent text-white' : 'text-muted hover:text-foreground',
              )}
            >
              {item === 'cpu' ? t('dashboard.metricCpu') : t('dashboard.metricMemory')}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="h-full w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.28" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g className="text-accent">
            {[0.25, 0.5, 0.75].map((ratio) => (
              <line
                key={ratio}
                x1={CHART_PADDING}
                x2={CHART_WIDTH - CHART_PADDING}
                y1={CHART_PADDING + ratio * (CHART_HEIGHT - CHART_PADDING * 2)}
                y2={CHART_PADDING + ratio * (CHART_HEIGHT - CHART_PADDING * 2)}
                className="stroke-foreground/8"
                strokeDasharray="3 6"
              />
            ))}
            <path d={area} fill={`url(#${gradientId})`} />
            <path d={path} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
          </g>
        </svg>
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
        <span>{t('dashboard.load')}</span>
        <span>{history.length} samples</span>
      </div>
    </div>
  )
})

/** Live load chart: subscribes to `status` only, keeps at most 60 samples. */
const LoadCard = memo(function LoadCard() {
  const { t } = useI18n()
  const status = useService<StatusPayload | null>('status')
  const [history, setHistory] = useState<Sample[]>([])
  const lastSample = useRef('')

  useEffect(() => {
    const cpu = status?.cpu
    const memory = status?.memory
    if (!cpu || !memory) return
    const signature = `${cpu[0]}:${cpu[1]}:${memory[0]}:${memory[1]}`
    if (signature === lastSample.current) return
    lastSample.current = signature
    setHistory((current) => {
      const next = [
        ...current,
        {
          at: Date.now(),
          cpuApp: cpu[0] ?? 0,
          cpuTotal: cpu[1] ?? 0,
          memApp: memory[0] ?? 0,
          memTotal: memory[1] ?? 0,
        },
      ]
      // Never let the sample history grow without bound.
      return next.length > SAMPLE_LIMIT ? next.slice(next.length - SAMPLE_LIMIT) : next
    })
  }, [status])

  useEffect(() => subscribeChartRefresh(() => setHistory((current) => [...current])), [])

  return (
    <Bento
      title={t('dashboard.load')}
      icon={<Activity size={16} />}
      actions={<ToneChip tone="neutral">{history.length} samples</ToneChip>}
    >
      <div className="h-[220px]">
        <LoadChart history={history} />
      </div>
    </Bento>
  )
})

const BotTile = memo(function BotTile({ bot, onOpenPlugin }: { bot: BotData; onOpenPlugin?(path: string): void }) {
  const { t } = useI18n()
  const online = bot.status === 1
  const name = bot.username || bot.user?.name || bot.selfId
  const path = bot.paths?.[0]
  const handleOpen = useCallback(() => {
    if (path) onOpenPlugin?.(path)
  }, [path, onOpenPlugin])

  return (
    <button
      type="button"
      disabled={!path}
      onClick={handleOpen}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl border border-border bg-background-secondary/40 p-3 text-left transition-colors',
        path && 'hover:border-accent/40 hover:bg-background-secondary/70',
        !path && 'cursor-default',
      )}
    >
      <span className="relative">
        <span className="flex size-9 items-center justify-center rounded-xl bg-sky-500/10 text-sky-500">
          <Bot size={18} />
        </span>
        <span
          className={cn(
            'absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-surface',
            online ? 'bg-emerald-500' : 'bg-zinc-400',
          )}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-foreground">{name}</span>
        <span className="block truncate text-[10px] text-muted">
          {bot.platform} · {online ? t('common.online') : t('common.offline')}
        </span>
      </span>
      <span className="shrink-0 text-right text-[10px] text-muted">
        <span className="block text-foreground">{formatNumber(bot.messageReceived)}</span>
        {t('dashboard.received')}
      </span>
      {path ? <ArrowUpRight size={13} className="shrink-0 text-muted" /> : null}
    </button>
  )
})

/** Bots panel: subscribes to `status` only. */
const BotsCard = memo(function BotsCard() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const status = useService<StatusPayload | null>('status')
  const bots = useMemo(() => (status?.bots ? Object.values(status.bots) : EMPTY_BOTS), [status])
  const online = useMemo(() => bots.filter((bot) => bot.status === 1).length, [bots])
  const totals = useMemo(
    () =>
      bots.reduce(
        (acc, bot) => ({
          sent: acc.sent + (bot.messageSent ?? 0),
          received: acc.received + (bot.messageReceived ?? 0),
        }),
        { sent: 0, received: 0 },
      ),
    [bots],
  )
  const visibleBots = useMemo(() => bots.slice(0, 4), [bots])
  const onOpenPlugin = useCallback(
    (path: string) => navigate(`/plugins?plugin=${encodeURIComponent(path)}`),
    [navigate],
  )

  return (
    <Bento
      title={t('dashboard.bots')}
      icon={<Bot size={16} />}
      actions={
        <ToneChip tone={online ? 'success' : 'neutral'}>
          {t('dashboard.botsOnlineOf', { online, total: bots.length })}
        </ToneChip>
      }
    >
      {bots.length ? (
        <div className="space-y-2">
          {visibleBots.map((bot) => (
            <BotTile key={bot.sid} bot={bot} onOpenPlugin={onOpenPlugin} />
          ))}
          <div className="flex items-center justify-between px-1 pt-1 text-[10px] text-muted">
            <span>
              {t('dashboard.sent')} {formatNumber(totals.sent)}
            </span>
            <span>
              {t('dashboard.received')} {formatNumber(totals.received)}
            </span>
          </div>
        </div>
      ) : (
        <EmptyState title={t('dashboard.noBots')} description={t('dashboard.noBotsHint')} icon={Bot} className="py-6" />
      )}
    </Bento>
  )
})

/** Failing plugins panel: subscribes to `config` + `packages` only. */
const FailingPluginsCard = memo(function FailingPluginsCard() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { active, disabled, failing } = usePluginOverview()
  const visibleFailing = useMemo(() => failing.slice(0, 4), [failing])
  const onOpenPlugin = useCallback(
    (path: string) => navigate(`/plugins?plugin=${encodeURIComponent(path)}`),
    [navigate],
  )
  const footerStats = useMemo(
    () => [
      { label: t('dashboard.activePlugins'), value: active },
      { label: t('dashboard.disabledPlugins'), value: disabled },
      { label: t('plugins.filter.problem'), value: failing.length },
    ],
    [t, active, disabled, failing.length],
  )

  return (
    <Bento
      title={t('dashboard.failing')}
      icon={<Blocks size={16} />}
      actions={
        <Button size="sm" variant="ghost" onPress={() => navigate('/plugins')}>
          {t('dashboard.viewPlugins')} <ArrowUpRight size={12} />
        </Button>
      }
    >
      {failing.length ? (
        <div className="space-y-2">
          {visibleFailing.map((item) => (
            <button
              key={item.node.path}
              type="button"
              onClick={() => onOpenPlugin(item.node.path)}
              className="flex w-full items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-left transition-colors hover:bg-rose-500/10"
            >
              <TriangleAlert size={14} className="shrink-0 text-rose-500" />
              <PluginIcon pkg={item.pkg} name={item.node.name} size="sm" />
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{item.name}</span>
              <ArrowUpRight size={12} className="shrink-0 text-muted" />
            </button>
          ))}
        </div>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 py-6 text-center">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
            <Blocks size={18} />
          </span>
          <div className="text-xs text-muted">{t('dashboard.noFailing')}</div>
        </div>
      )}
      <div className="mt-auto grid grid-cols-3 gap-2 pt-3">
        {footerStats.map((item) => (
          <div key={item.label} className="rounded-xl bg-background-secondary/50 px-2 py-1.5 text-center">
            <div className="text-sm font-semibold text-foreground">{item.value}</div>
            <div className="text-[10px] text-muted">{item.label}</div>
          </div>
        ))}
      </div>
    </Bento>
  )
})

const LOG_COLORS: Record<string, string> = {
  success: 'bg-emerald-500',
  info: 'bg-sky-500',
  warn: 'bg-amber-500',
  error: 'bg-rose-500',
  debug: 'bg-zinc-400',
}

const LogRow = memo(function LogRow({ record }: { record: LogRecord }) {
  return (
    <div className="wc-cv-row flex items-start gap-2 text-[11px]">
      <span className="mt-1 flex items-center gap-1.5">
        <span className={cn('size-1.5 rounded-full', LOG_COLORS[record.type] ?? 'bg-zinc-400')} />
        <span className="wc-mono text-muted">{formatClock(record.timestamp)}</span>
      </span>
      <span className="wc-mono w-14 shrink-0 truncate text-muted">{record.name}</span>
      <span className="line-clamp-1 min-w-0 flex-1 text-foreground/90">{stripAnsi(record.content)}</span>
    </div>
  )
})

const LogFeed = memo(function LogFeed({
  records,
  paused,
  onTogglePause,
}: {
  records: LogRecord[]
  paused: boolean
  onTogglePause(): void
}) {
  const { t } = useI18n()
  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePause}
          className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[10px] text-muted transition-colors hover:text-foreground"
        >
          {paused ? <Play size={10} /> : <Pause size={10} />}
          {paused ? t('dashboard.resumeFeed') : t('dashboard.pauseFeed')}
        </button>
        {paused ? <ToneChip tone="warning">{t('logs.paused')}</ToneChip> : <ToneChip tone="success">{t('logs.following')}</ToneChip>}
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-hidden">
        {records.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">{t('logs.empty')}</div>
        ) : (
          records.map((record, index) => <LogRow key={`${record.timestamp}-${index}`} record={record} />)
        )}
      </div>
    </div>
  )
})

/**
 * Log preview: the only subscriber to `logs`, and it reads a throttled stream
 * (at most once per second) sliced to the visible tail. Charts/bots/health do
 * not re-render when log patches arrive.
 */
const LiveFeedCard = memo(function LiveFeedCard() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const logs = useThrottledService<LogRecord[]>('logs', 1000)
  const [paused, setPaused] = useState(false)
  const [frozen, setFrozen] = useState<LogRecord[]>(EMPTY_LOGS)
  const records = logs ?? EMPTY_LOGS

  const visible = useMemo(
    () => (paused ? frozen : records.slice(-LOG_PREVIEW_LIMIT)),
    [paused, frozen, records],
  )

  const onTogglePause = useCallback(() => {
    if (paused) {
      setPaused(false)
      return
    }
    // Freeze the current tail so later patches cannot change the paused view.
    setFrozen(records.slice(-LOG_PREVIEW_LIMIT))
    setPaused(true)
  }, [paused, records])

  const onViewAll = useCallback(() => navigate('/logs'), [navigate])

  return (
    <Bento
      title={t('dashboard.liveFeed')}
      icon={<ScrollText size={16} />}
      actions={
        <Button size="sm" variant="ghost" onPress={onViewAll}>
          {t('dashboard.viewAll')} <ArrowUpRight size={12} />
        </Button>
      }
    >
      <LogFeed records={visible} paused={paused} onTogglePause={onTogglePause} />
    </Bento>
  )
})

/** Service chips: read `services` on their own so the env card only needs `envinfo`. */
const ServiceChips = memo(function ServiceChips() {
  const services = useService<Record<string, any>>('services')
  const topServices = useMemo(
    () => (services ? Object.keys(services).filter((name) => !name.includes('.')).slice(0, 4) : []),
    [services],
  )
  if (!topServices.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {topServices.map((service) => (
        <span key={service} className="rounded-md bg-foreground/5 px-2 py-0.5 text-[10px] text-muted">
          {service}
        </span>
      ))}
    </div>
  )
})

/** Environment panel: subscribes to `envinfo` only. */
const EnvironmentCard = memo(function EnvironmentCard() {
  const { t } = useI18n()
  const envinfo = useService<EnvInfoPayload>('envinfo')
  const systemEntries = useMemo(() => Object.entries(envinfo?.system ?? {}).slice(0, 3), [envinfo])
  const versionEntries = useMemo(() => Object.entries(envinfo?.koishi ?? {}), [envinfo])

  return (
    <Bento title={t('dashboard.environment')} icon={<Cpu size={16} />}>
      {envinfo ? (
        <div className="space-y-3 text-xs">
          <div>
            <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">{t('dashboard.system')}</div>
            {systemEntries.map(([key, value]) => (
              <div key={key} className="flex items-start justify-between gap-2 border-b border-border/50 py-1 last:border-0">
                <span className="shrink-0 text-muted">{key}</span>
                <span className="truncate text-right text-foreground" title={value}>
                  {value}
                </span>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">{t('dashboard.versions')}</div>
            {versionEntries.map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-2 border-b border-border/50 py-1 last:border-0">
                <span className="text-muted">{key}</span>
                <span className="wc-mono text-foreground">{value}</span>
              </div>
            ))}
          </div>
          <ServiceChips />
        </div>
      ) : (
        <div className="py-6 text-center text-xs text-muted">{t('common.noData')}</div>
      )}
    </Bento>
  )
})

/**
 * Boot gate. It re-renders on `status` ticks, but its children element is
 * created once by the (subscription-free) page, so React can bail out of the
 * whole dashboard subtree here instead of re-rendering every panel.
 */
function DashboardStatusGate({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const status = useService<StatusPayload | null>('status')
  const connected = useConnected()

  if (status === undefined && connected) {
    return <LoadingState label={t('dashboard.loadingStatus')} />
  }
  if (status === null) {
    return <ErrorState title={t('dashboard.statusUnavailable')} description={t('dashboard.statusUnavailableHint')} />
  }
  return <>{children}</>
}

/**
 * Dashboard page shell. Deliberately subscribes to **no** console service:
 * every panel below owns the subscriptions it needs, so a high-frequency
 * `logs` patch never re-renders the page or the other panels.
 */
export default function DashboardPage() {
  return (
    <DashboardStatusGate>
      <div className="space-y-4">
        {/* hero + quick actions */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <HealthCard />
          <QuickActionsCard />
        </div>

        {/* load + bots */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <LoadCard />
          <BotsCard />
        </div>

        {/* plugins + logs + env */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_300px]">
          <FailingPluginsCard />
          <LiveFeedCard />
          <EnvironmentCard />
        </div>
      </div>
    </DashboardStatusGate>
  )
}
