import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
import { useConnection, useService } from '../lib/console'
import { getFullName, getStatus, processPlugins } from '../lib/plugin'
import type { BotData, EnvInfoPayload, LogRecord, PackageData, StatusPayload } from '../lib/types'
import { cn, formatClock, formatNumber, formatPercent, stripAnsi } from '../lib/utils'
import { PluginIcon } from '../components/plugin-icon'
import { EmptyState, ErrorState, LoadingState, ToneChip } from '../components/ui'

interface Sample {
  at: number
  cpuApp: number
  cpuTotal: number
  memApp: number
  memTotal: number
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
        'relative flex flex-col overflow-hidden rounded-3xl border border-border bg-surface/85 shadow-sm backdrop-blur-sm',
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

function HealthRing({ score, size = 128 }: { score: number; size?: number }) {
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
}

function LoadChart({ history }: { history: Sample[] }) {
  const { t } = useI18n()
  const [metric, setMetric] = useState<'cpu' | 'memory'>('cpu')
  const width = 620
  const height = 168
  const padding = 6

  const series = useMemo(() => {
    const values = history.map((sample) => (metric === 'cpu' ? sample.cpuTotal : sample.memTotal))
    if (!values.length) values.push(0)
    const max = Math.max(0.15, ...values)
    return values.map((value, index) => {
      const x = padding + (index / Math.max(values.length - 1, 1)) * (width - padding * 2)
      const y = height - padding - (Math.min(value, max) / max) * (height - padding * 2)
      return [x, y] as const
    })
  }, [history, metric])

  const path = series.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${path} L${width - padding},${height - padding} L${padding},${height - padding} Z`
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
        <div className="flex rounded-full border border-border bg-background-secondary/60 p-0.5 text-[11px]">
          {(['cpu', 'memory'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMetric(item)}
              className={cn(
                'rounded-full px-3 py-1 font-medium transition-colors',
                metric === item ? 'bg-accent text-white' : 'text-muted hover:text-foreground',
              )}
            >
              {item === 'cpu' ? t('dashboard.metricCpu') : t('dashboard.metricMemory')}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" preserveAspectRatio="none">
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
                x1={padding}
                x2={width - padding}
                y1={padding + ratio * (height - padding * 2)}
                y2={padding + ratio * (height - padding * 2)}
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
}

function QuickActions({ onNavigate }: { onNavigate(to: string): void }) {
  const { t } = useI18n()
  const actions = [
    { key: 'add', label: t('dashboard.quickAdd'), icon: PackagePlus, to: '/plugins?add=1', tone: 'bg-accent/10 text-accent' },
    { key: 'market', label: t('dashboard.quickMarket'), icon: Store, to: '/market', tone: 'bg-sky-500/10 text-sky-500' },
    { key: 'logs', label: t('dashboard.quickLogs'), icon: ScrollText, to: '/logs', tone: 'bg-emerald-500/10 text-emerald-500' },
    { key: 'settings', label: t('dashboard.quickSettings'), icon: Settings, to: '/settings', tone: 'bg-amber-500/10 text-amber-500' },
  ]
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
}

function BotTile({ bot, onOpenPlugin }: { bot: BotData; onOpenPlugin?(path: string): void }) {
  const { t } = useI18n()
  const online = bot.status === 1
  const name = bot.username || bot.user?.name || bot.selfId
  const path = bot.paths?.[0]
  return (
    <button
      type="button"
      disabled={!path}
      onClick={() => path && onOpenPlugin?.(path)}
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
}

function LogFeed({ logs, paused, onTogglePause }: { logs: LogRecord[]; paused: boolean; onTogglePause(): void }) {
  const { t } = useI18n()
  const visible = logs.slice(-7)
  const colors: Record<string, string> = {
    success: 'bg-emerald-500',
    info: 'bg-sky-500',
    warn: 'bg-amber-500',
    error: 'bg-rose-500',
    debug: 'bg-zinc-400',
  }
  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePause}
          className="flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] text-muted transition-colors hover:text-foreground"
        >
          {paused ? <Play size={10} /> : <Pause size={10} />}
          {paused ? t('dashboard.resumeFeed') : t('dashboard.pauseFeed')}
        </button>
        {paused ? <ToneChip tone="warning">{t('logs.paused')}</ToneChip> : <ToneChip tone="success">{t('logs.following')}</ToneChip>}
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-hidden">
        {visible.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">{t('logs.empty')}</div>
        ) : (
          visible.map((record, index) => (
            <div key={`${record.timestamp}-${index}`} className="flex items-start gap-2 text-[11px]">
              <span className="mt-1 flex items-center gap-1.5">
                <span className={cn('size-1.5 rounded-full', colors[record.type] ?? 'bg-zinc-400')} />
                <span className="wc-mono text-muted">{formatClock(record.timestamp)}</span>
              </span>
              <span className="wc-mono w-14 shrink-0 truncate text-muted">{record.name}</span>
              <span className="line-clamp-1 min-w-0 flex-1 text-foreground/90">{stripAnsi(record.content)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const status = useService<StatusPayload>('status')
  const envinfo = useService<EnvInfoPayload>('envinfo')
  const logs = useService<LogRecord[]>('logs') ?? []
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages')
  const services = useService<Record<string, any>>('services')
  const connection = useConnection()
  const packagesMap = packages ?? {}
  const plugins = useMemo(() => processPlugins(config), [config])
  const [history, setHistory] = useState<Sample[]>([])
  const [feedPaused, setFeedPaused] = useState(false)
  const [feedLogs, setFeedLogs] = useState<LogRecord[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const lastStatus = useRef<string>('')

  useEffect(() => {
    if (!status) return
    const json = JSON.stringify(status.cpu) + JSON.stringify(status.memory)
    if (json === lastStatus.current) return
    lastStatus.current = json
    setHistory((current) => [
      ...current.slice(-39),
      {
        at: Date.now(),
        cpuApp: status.cpu?.[0] ?? 0,
        cpuTotal: status.cpu?.[1] ?? 0,
        memApp: status.memory?.[0] ?? 0,
        memTotal: status.memory?.[1] ?? 0,
      },
    ])
  }, [status])

  useEffect(() => {
    if (feedPaused) return
    setFeedLogs(logs.slice(-7))
  }, [logs, feedPaused])

  const stats = useMemo(() => {
    const pluginNodes = plugins.data.filter((node) => !node.group)
    let active = 0
    let disabled = 0
    const failing: Array<{ node: (typeof pluginNodes)[number]; name: string; pkg?: PackageData }> = []
    for (const node of pluginNodes) {
      const health = getStatus(node, packagesMap)
      if (node.disabled) disabled += 1
      else active += 1
      if (health === 'failed' || packagesMap[getFullName(node, packagesMap) ?? '']?.runtime?.failed) {
        const fullName = getFullName(node, packagesMap)
        failing.push({ node, name: node.label || node.name, pkg: fullName ? packagesMap[fullName] : undefined })
      }
    }
    const bots = Object.values(status?.bots ?? {})
    const online = bots.filter((bot) => bot.status === 1).length
    const cpu = status?.cpu?.[1] ?? 0
    const mem = status?.memory?.[1] ?? 0
    const score = Math.round(
      Math.max(
        0,
        Math.min(
          100,
          100 - cpu * 22 - mem * 22 - (pluginNodes.length ? (failing.length / pluginNodes.length) * 40 : 0) - (bots.length && !online ? 8 : 0),
        ),
      ),
    )
    const servicesTop = services ? Object.keys(services).filter((name) => !name.includes('.')).slice(0, 6) : []
    return {
      active,
      disabled,
      total: pluginNodes.length,
      failing,
      bots,
      online,
      score,
      servicesTop,
      sent: bots.reduce((sum, bot) => sum + (bot.messageSent ?? 0), 0),
      received: bots.reduce((sum, bot) => sum + (bot.messageReceived ?? 0), 0),
    }
  }, [plugins, packagesMap, status, services])

  function refresh() {
    setRefreshing(true)
    // The console pushes services on its own cadence; re-sample the live chart.
    setHistory((current) => [...current])
    setTimeout(() => setRefreshing(false), 500)
  }

  if (status === undefined && connection.status === 'connected') {
    return <LoadingState label={t('dashboard.loadingStatus')} />
  }
  if (status === null) {
    return <ErrorState title={t('dashboard.statusUnavailable')} description={t('dashboard.statusUnavailableHint')} />
  }

  return (
    <div className="space-y-4">
      {/* hero + quick actions */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Bento className="relative overflow-hidden" eyebrow={t('dashboard.eyebrow')} title={t('dashboard.title')} icon={<Activity size={16} />}
          actions={
            <Button size="sm" variant="ghost" isDisabled={refreshing} onPress={refresh}>
              {refreshing ? <Spinner size="sm" /> : <RefreshCw size={14} className={cn(refreshing && 'animate-spin')} />}
            </Button>
          }
        >
          <div className="flex flex-wrap items-center gap-6">
            <HealthRing score={stats.score} />
            <div className="min-w-[200px] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">{t('dashboard.health')}</h1>
                <ToneChip tone={stats.score >= 80 ? 'success' : stats.score >= 55 ? 'warning' : 'danger'}>
                  {t('dashboard.score', { score: stats.score })}
                </ToneChip>
              </div>
              <p className="mt-1 text-xs text-muted">{t('dashboard.healthHint')}</p>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: t('dashboard.cpu'), value: formatPercent(status?.cpu?.[1] ?? 0) },
                  { label: t('dashboard.memory'), value: formatPercent(status?.memory?.[1] ?? 0) },
                  { label: t('dashboard.pluginsActive'), value: `${stats.active} / ${stats.total}` },
                  { label: t('dashboard.botsOnline'), value: `${stats.online} / ${stats.bots.length}` },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-background-secondary/50 px-3 py-2">
                    <div className="text-[10px] text-muted">{item.label}</div>
                    <div className="mt-0.5 text-sm font-semibold text-foreground">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Bento>

        <Bento title={t('dashboard.quickActions')} icon={<Zap size={16} />} actions={<ToneChip tone="accent">{stats.servicesTop.length} {t('dashboard.services')}</ToneChip>}>
          <QuickActions onNavigate={navigate} />
          <div className="mt-3 rounded-xl bg-background-secondary/40 px-3 py-2 text-[10px] text-muted">
            {t('connection.connected')} · {formatNumber(Math.max(0, Math.round((Date.now() - (connection.connectedAt ?? Date.now())) / 1000)))}s
          </div>
        </Bento>
      </div>

      {/* load + bots */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Bento title={t('dashboard.load')} icon={<Activity size={16} />} actions={<ToneChip tone="neutral">{history.length} samples</ToneChip>}>
          <div className="h-[220px]">
            <LoadChart history={history} />
          </div>
        </Bento>

        <Bento
          title={t('dashboard.bots')}
          icon={<Bot size={16} />}
          actions={<ToneChip tone={stats.online ? 'success' : 'neutral'}>{t('dashboard.botsOnlineOf', { online: stats.online, total: stats.bots.length })}</ToneChip>}
        >
          {stats.bots.length ? (
            <div className="space-y-2">
              {stats.bots.slice(0, 4).map((bot) => (
                <BotTile key={bot.sid} bot={bot} onOpenPlugin={(path) => navigate(`/plugins?plugin=${encodeURIComponent(path)}`)} />
              ))}
              <div className="flex items-center justify-between px-1 pt-1 text-[10px] text-muted">
                <span>
                  {t('dashboard.sent')} {formatNumber(stats.sent)}
                </span>
                <span>
                  {t('dashboard.received')} {formatNumber(stats.received)}
                </span>
              </div>
            </div>
          ) : (
            <EmptyState title={t('dashboard.noBots')} description={t('dashboard.noBotsHint')} icon={Bot} className="py-6" />
          )}
        </Bento>
      </div>

      {/* plugins + logs + env */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_300px]">
        <Bento
          title={t('dashboard.failing')}
          icon={<Blocks size={16} />}
          actions={
            <Button size="sm" variant="ghost" onPress={() => navigate('/plugins')}>
              {t('dashboard.viewPlugins')} <ArrowUpRight size={12} />
            </Button>
          }
        >
          {stats.failing.length ? (
            <div className="space-y-2">
              {stats.failing.slice(0, 4).map((item) => (
                <button
                  key={item.node.path}
                  type="button"
                  onClick={() => navigate(`/plugins?plugin=${encodeURIComponent(item.node.path)}`)}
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
            {[
              { label: t('dashboard.activePlugins'), value: stats.active },
              { label: t('dashboard.disabledPlugins'), value: stats.disabled },
              { label: t('plugins.filter.problem'), value: stats.failing.length },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-background-secondary/50 px-2 py-1.5 text-center">
                <div className="text-sm font-semibold text-foreground">{item.value}</div>
                <div className="text-[10px] text-muted">{item.label}</div>
              </div>
            ))}
          </div>
        </Bento>

        <Bento
          title={t('dashboard.liveFeed')}
          icon={<ScrollText size={16} />}
          actions={
            <Button size="sm" variant="ghost" onPress={() => navigate('/logs')}>
              {t('dashboard.viewAll')} <ArrowUpRight size={12} />
            </Button>
          }
        >
          <LogFeed logs={feedLogs} paused={feedPaused} onTogglePause={() => setFeedPaused((value) => !value)} />
        </Bento>

        <Bento title={t('dashboard.environment')} icon={<Cpu size={16} />}>
          {envinfo ? (
            <div className="space-y-3 text-xs">
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">{t('dashboard.system')}</div>
                {Object.entries(envinfo.system ?? {}).slice(0, 3).map(([key, value]) => (
                  <div key={key} className="flex items-start justify-between gap-2 border-b border-border/50 py-1 last:border-0">
                    <span className="shrink-0 text-muted">{key}</span>
                    <span className="truncate text-right text-foreground" title={value}>{value}</span>
                  </div>
                ))}
              </div>
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">{t('dashboard.versions')}</div>
                {Object.entries(envinfo.koishi ?? {}).map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between gap-2 border-b border-border/50 py-1 last:border-0">
                    <span className="text-muted">{key}</span>
                    <span className="wc-mono text-foreground">{value}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                {stats.servicesTop.slice(0, 4).map((service) => (
                  <span key={service} className="rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] text-muted">
                    {service}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-muted">{t('common.noData')}</div>
          )}
        </Bento>
      </div>
    </div>
  )
}
