import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Button, Card, Chip } from '@heroui/react'
import {
  Activity,
  AlertTriangle,
  Blocks,
  Bot,
  Cpu,
  MemoryStick,
  RefreshCw,
  ScrollText,
  Server,
  Settings,
  Store,
  type LucideIcon,
} from 'lucide-react'
import { useConnection, useService } from '../lib/console'
import { useI18n, type MessageKey } from '../lib/i18n'
import { getStatus, processPlugins } from '../lib/plugin'
import type {
  BotData,
  ConnectionStatus,
  EnvInfoPayload,
  LoaderConfig,
  LogRecord,
  PackageData,
  StatusPayload,
} from '../lib/types'
import { cn, formatClock, formatDuration, formatNumber, formatPercent , stripAnsi } from '../lib/utils'
import {
  EmptyState,
  ErrorState,
  InfoRow,
  LoadingState,
  PageHeader,
  Section,
  SkeletonRows,
  StatCard,
  ToneChip,
} from '../components/ui'

/** Number of live metric samples kept for the dashboard sparkline. */
const HISTORY_LIMIT = 40
/** Sampling grace period before an absent status service is reported as unavailable. */
const STATUS_GRACE_MS = 1500

const CHART_WIDTH = 320
const CHART_HEIGHT = 112
const CHART_PADDING = 8

const EMPTY_PACKAGES: Record<string, PackageData> = {}

const CONNECTION_LABEL: Record<ConnectionStatus, MessageKey> = {
  connecting: 'connection.connecting',
  connected: 'connection.connected',
  reconnecting: 'connection.reconnecting',
  closed: 'connection.closed',
}

const LOG_LEVEL_META: Record<
  LogRecord['type'],
  { color: 'accent' | 'success' | 'warning' | 'danger' | 'default'; label: MessageKey }
> = {
  success: { color: 'success', label: 'logs.level.success' },
  info: { color: 'accent', label: 'logs.level.info' },
  warn: { color: 'warning', label: 'logs.level.warn' },
  error: { color: 'danger', label: 'logs.level.error' },
  debug: { color: 'default', label: 'logs.level.debug' },
}

const QUICK_ACTIONS: Array<{ to: string; label: MessageKey; icon: LucideIcon }> = [
  { to: '/plugins', label: 'nav.plugins', icon: Blocks },
  { to: '/market', label: 'nav.market', icon: Store },
  { to: '/logs', label: 'nav.logs', icon: ScrollText },
  { to: '/settings', label: 'nav.settings', icon: Settings },
]

interface LoadSample {
  timestamp: number
  cpuApp: number
  cpuTotal: number
  memory: number
}

/** The status provider already reports ratios in the 0..1 range. */
function clampRatio(value: number | undefined): number {
  if (value == null || Number.isNaN(value)) return 0
  return Math.min(Math.max(value, 0), 1)
}

function readSample(payload: StatusPayload): LoadSample {
  return {
    timestamp: Date.now(),
    cpuApp: clampRatio(payload.cpu?.[0]),
    cpuTotal: clampRatio(payload.cpu?.[1]),
    memory: clampRatio(payload.memory?.[1]),
  }
}

function usageTone(value: number): 'accent' | 'warning' | 'danger' {
  if (value >= 0.85) return 'danger'
  if (value >= 0.65) return 'warning'
  return 'accent'
}

function connectionTone(status: ConnectionStatus): 'success' | 'warning' | 'danger' {
  if (status === 'connected') return 'success'
  if (status === 'closed') return 'danger'
  return 'warning'
}

function connectionDot(status: ConnectionStatus): string {
  if (status === 'connected') return 'bg-emerald-500'
  if (status === 'closed') return 'bg-rose-500'
  return 'bg-amber-500'
}

function buildChartPath(values: number[], close: boolean): string {
  if (values.length === 0) return ''
  const innerHeight = CHART_HEIGHT - CHART_PADDING * 2
  const points = values.map((value, index) => {
    const x = values.length === 1 ? CHART_WIDTH : (index / (values.length - 1)) * CHART_WIDTH
    const y = CHART_PADDING + (1 - clampRatio(value)) * innerHeight
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`
  })
  const line = points.join(' ')
  if (!close) return line
  return `${line} L${CHART_WIDTH},${CHART_HEIGHT - CHART_PADDING} L0,${CHART_HEIGHT - CHART_PADDING} Z`
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const listener = (event: MediaQueryListEvent) => setReduced(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  return reduced
}

function SectionTitle({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <Icon size={15} strokeWidth={1.9} className="text-muted" aria-hidden />
      {label}
    </span>
  )
}

function SystemLoadChart({ samples }: { samples: LoadSample[] }) {
  const { t, locale } = useI18n()
  const latest = samples.length > 0 ? samples[samples.length - 1] : undefined
  const hasSeries = samples.length >= 2

  const cpuAppValues = samples.map((sample) => sample.cpuApp)
  const cpuTotalValues = samples.map((sample) => sample.cpuTotal)
  const memoryValues = samples.map((sample) => sample.memory)

  const legend = [
    {
      key: 'cpuApp',
      dot: 'bg-accent',
      label: locale === 'zh-CN' ? 'CPU · 本进程' : 'CPU · process',
      value: latest?.cpuApp,
    },
    {
      key: 'cpuTotal',
      dot: 'bg-sky-500',
      label: locale === 'zh-CN' ? 'CPU · 系统' : 'CPU · system',
      value: latest?.cpuTotal,
    },
    {
      key: 'memory',
      dot: 'bg-emerald-500',
      label: t('dashboard.memory'),
      value: latest?.memory,
    },
  ] as const

  const gridValues = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {legend.map((item) => (
          <div key={item.key} className="flex items-center gap-2 text-xs">
            <span className={cn('size-2 rounded-full', item.dot)} aria-hidden />
            <span className="text-muted">{item.label}</span>
            <span className="font-mono text-[11px] font-medium text-foreground tabular-nums">
              {item.value == null ? '—' : formatPercent(item.value)}
            </span>
          </div>
        ))}
        <span className="ms-auto hidden text-[11px] text-muted tabular-nums sm:block">
          {latest ? formatClock(latest.timestamp) : '—'}
        </span>
      </div>

      <div className="relative h-36 w-full overflow-hidden rounded-xl bg-surface-secondary/40">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={locale === 'zh-CN' ? 'CPU 与内存使用率趋势' : 'CPU and memory usage trend'}
        >
          <g className="text-foreground/10">
            {gridValues.map((value) => {
              const y = CHART_PADDING + (1 - value) * (CHART_HEIGHT - CHART_PADDING * 2)
              return (
                <line
                  key={value}
                  x1={0}
                  x2={CHART_WIDTH}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              )
            })}
          </g>

          {hasSeries ? (
            <>
              <g className="text-sky-500">
                <path
                  d={buildChartPath(cpuTotalValues, false)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
              <g className="text-accent">
                <path d={buildChartPath(cpuAppValues, true)} fill="currentColor" fillOpacity={0.14} stroke="none" />
                <path
                  d={buildChartPath(cpuAppValues, false)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
              <g className="text-emerald-500">
                <path d={buildChartPath(memoryValues, true)} fill="currentColor" fillOpacity={0.1} stroke="none" />
                <path
                  d={buildChartPath(memoryValues, false)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            </>
          ) : null}
        </svg>

        {!hasSeries ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted">
            {locale === 'zh-CN' ? '正在采集采样点…' : 'Collecting samples…'}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** `bot.toJSON()` returns a Satori `Login` whose user object carries name/avatar. */
interface BotUserLike {
  name?: string
  username?: string
  avatar?: string
}

function botUser(bot: BotData): BotUserLike | undefined {
  const user = bot.user
  return user && typeof user === 'object' ? (user as BotUserLike) : undefined
}

function botDisplayName(bot: BotData): string {
  const user = botUser(bot)
  return bot.username || user?.name || user?.username || bot.selfId
}

function botAvatarUrl(bot: BotData): string | undefined {
  const user = botUser(bot)
  return bot.avatar || user?.avatar
}

function BotAvatar({ bot }: { bot: BotData }) {
  const avatar = botAvatarUrl(bot)
  if (avatar) {
    return (
      <Avatar className="size-10 shrink-0 rounded-xl">
        <Avatar.Image alt={botDisplayName(bot)} src={avatar} />
        <Avatar.Fallback>
          <Bot size={18} strokeWidth={1.9} aria-hidden />
        </Avatar.Fallback>
      </Avatar>
    )
  }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
      <Bot size={20} strokeWidth={1.9} aria-hidden />
    </span>
  )
}

function BotCard({ bot }: { bot: BotData }) {
  const { t } = useI18n()
  const online = bot.status === 1
  const name = botDisplayName(bot)
  const paths = Array.isArray(bot.paths) ? bot.paths.filter(Boolean) : []

  return (
    <Card className="gap-3 rounded-2xl border border-border bg-surface-secondary/50 p-4 shadow-none">
      <Card.Header>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BotAvatar bot={bot} />
            <div className="min-w-0">
              <Card.Title className="truncate" title={name}>
                {name}
              </Card.Title>
              <Card.Description className="truncate font-mono text-[11px]">
                {bot.platform} · {bot.selfId}
              </Card.Description>
            </div>
          </div>
          <ToneChip tone={online ? 'success' : 'neutral'} className="shrink-0">
            <span
              className={cn('size-1.5 rounded-full', online ? 'bg-emerald-500' : 'bg-foreground/35')}
              aria-hidden
            />
            {t(online ? 'common.online' : 'common.offline')}
          </ToneChip>
        </div>
      </Card.Header>

      <Card.Content className="mt-1">
        {bot.error ? (
          <div className="flex items-start gap-1.5 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] leading-4 text-rose-500">
            <AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden />
            <span className="line-clamp-2 break-all" title={bot.error}>
              {bot.error}
            </span>
          </div>
        ) : null}

        <div>
          <div className="mb-1 text-[10px] font-medium tracking-wide text-muted uppercase">
            {t('dashboard.messagesPerMin')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-surface px-2.5 py-1.5">
              <div className="text-[10px] text-muted">{t('dashboard.sent')}</div>
              <div className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                {formatNumber(bot.messageSent)}
              </div>
            </div>
            <div className="rounded-lg bg-surface px-2.5 py-1.5">
              <div className="text-[10px] text-muted">{t('dashboard.received')}</div>
              <div className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                {formatNumber(bot.messageReceived)}
              </div>
            </div>
          </div>
        </div>

        {paths.length > 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {paths.slice(0, 3).map((path) => (
              <span
                key={path}
                className="max-w-full truncate rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted"
                title={path}
              >
                {path}
              </span>
            ))}
            {paths.length > 3 ? <span className="text-[10px] text-muted">+{paths.length - 3}</span> : null}
          </div>
        ) : null}
      </Card.Content>
    </Card>
  )
}

function LogRow({ record }: { record: LogRecord }) {
  const { t } = useI18n()
  const meta = LOG_LEVEL_META[record.type] ?? LOG_LEVEL_META.info
  return (
    <li className="flex flex-col gap-1 px-0.5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="w-14 font-mono text-[11px] text-muted tabular-nums">{formatClock(record.timestamp)}</span>
        <Chip color={meta.color} size="sm" variant="soft" className="min-w-16 justify-center">
          {t(meta.label)}
        </Chip>
        <span className="hidden max-w-[140px] truncate font-mono text-[11px] text-muted sm:block sm:w-28">
          {record.name}
        </span>
      </div>
      <span className="min-w-0 flex-1 truncate text-xs text-foreground" title={stripAnsi(record.content)}>
        {stripAnsi(record.content)}
      </span>
    </li>
  )
}

function EnvironmentGroups({ envinfo, loading }: { envinfo?: EnvInfoPayload; loading: boolean }) {
  const { t } = useI18n()

  if (!envinfo) {
    if (loading) return <SkeletonRows rows={4} />
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-surface-secondary/40 px-4 py-8 text-center">
        <Server size={18} strokeWidth={1.8} className="text-muted" aria-hidden />
        <div className="text-xs text-muted">{t('common.noData')}</div>
      </div>
    )
  }

  const groups = [
    { key: 'system', title: t('dashboard.system'), values: envinfo.system, mono: false },
    { key: 'binaries', title: t('dashboard.binaries'), values: envinfo.binaries, mono: true },
    { key: 'koishi', title: t('dashboard.versions'), values: envinfo.koishi, mono: true },
  ]

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const entries = Object.entries(group.values ?? {})
        return (
          <div key={group.key}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">{group.title}</span>
              <span className="text-[10px] text-muted/70 tabular-nums">{entries.length}</span>
            </div>
            {entries.length === 0 ? (
              <div className="py-1.5 text-xs text-muted">{t('common.noData')}</div>
            ) : (
              entries.map(([name, value]) => (
                <InfoRow key={name} label={name}>
                  <span className={cn(group.mono && 'font-mono')}>{value || '—'}</span>
                </InfoRow>
              ))
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function DashboardPage() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const connection = useConnection()
  const reducedMotion = usePrefersReducedMotion()

  const status = useService<StatusPayload>('status')
  const envinfo = useService<EnvInfoPayload>('envinfo')
  const logs = useService<LogRecord[]>('logs')
  const config = useService<LoaderConfig>('config')
  const packages = useService<Record<string, PackageData>>('packages')

  const isConnected = connection.status === 'connected'
  const connectionLabel = t(CONNECTION_LABEL[connection.status])

  const [history, setHistory] = useState<LoadSample[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Give the backend a moment to push the status service after connecting, so a
  // missing plugin is reported as an error instead of a one-frame flash.
  const [graceElapsed, setGraceElapsed] = useState(false)
  useEffect(() => {
    setGraceElapsed(false)
    if (!isConnected) return
    const timer = setTimeout(() => setGraceElapsed(true), STATUS_GRACE_MS)
    return () => clearTimeout(timer)
  }, [isConnected, connection.connectedAt])

  // The status provider pushes a fresh payload every few seconds: append one
  // sample per payload and keep the sparkline bounded.
  useEffect(() => {
    if (!status) return
    setHistory((previous) => [...previous, readSample(status)].slice(-HISTORY_LIMIT))
  }, [status])

  const handleRefresh = useCallback(() => {
    if (status) {
      setHistory((previous) => [...previous, readSample(status)].slice(-HISTORY_LIMIT))
    }
    setRefreshing(true)
    if (refreshTimer.current) clearTimeout(refreshTimer.current)
    refreshTimer.current = setTimeout(() => setRefreshing(false), 700)
  }, [status])

  useEffect(() => {
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current)
    }
  }, [])

  const botList = useMemo(() => (status ? Object.values(status.bots ?? {}) : []), [status])
  const onlineBots = botList.filter((bot) => bot.status === 1).length
  const botPlatforms = useMemo(
    () => Array.from(new Set(botList.map((bot) => bot.platform).filter(Boolean))),
    [botList],
  )

  const pluginStats = useMemo(() => {
    const processed = processPlugins(config)
    const packageMap = packages ?? EMPTY_PACKAGES
    let active = 0
    let failed = 0
    let total = 0
    for (const node of processed.data) {
      if (node.group) continue
      total += 1
      const health = getStatus(node, packageMap)
      if (health === 'active') active += 1
      else if (health === 'failed') failed += 1
    }
    return { active, failed, total }
  }, [config, packages])

  const recentLogs = useMemo(() => (logs ? logs.slice(-8).reverse() : []), [logs])

  const loadTitle = locale === 'zh-CN' ? '系统负载' : 'System load'
  const loadDescription =
    locale === 'zh-CN'
      ? `CPU 与内存使用率 · 最近 ${HISTORY_LIMIT} 个采样点`
      : `CPU and memory usage · last ${HISTORY_LIMIT} samples`

  const statusUnavailable = !status && isConnected && graceElapsed

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle')}
        actions={
          <>
            <Button size="sm" variant="secondary" onPress={handleRefresh}>
              <RefreshCw size={15} className={cn(!reducedMotion && refreshing && 'animate-spin')} />
              {t('common.refresh')}
            </Button>
            <Button size="sm" onPress={() => navigate('/plugins')}>
              <Blocks size={15} />
              {t('dashboard.gotoPlugins')}
            </Button>
          </>
        }
      />

      {status ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label={t('dashboard.cpu')}
            value={formatPercent(status.cpu[0])}
            hint={`${t('dashboard.totalUsage')} ${formatPercent(status.cpu[1])}`}
            icon={Cpu}
            progress={status.cpu[1]}
            tone={usageTone(status.cpu[1])}
          />
          <StatCard
            label={t('dashboard.memory')}
            value={formatPercent(status.memory[1])}
            hint={`${t('dashboard.appUsage')} ${formatPercent(status.memory[0])}`}
            icon={MemoryStick}
            progress={status.memory[1]}
            tone={usageTone(status.memory[1])}
          />
          <StatCard
            label={t('dashboard.bots')}
            value={`${formatNumber(onlineBots)} / ${formatNumber(botList.length)}`}
            hint={botPlatforms.length > 0 ? botPlatforms.slice(0, 3).join(' · ') : t('dashboard.botsOnline')}
            icon={Bot}
            tone={onlineBots > 0 ? 'success' : 'neutral'}
          />
          <StatCard
            label={t('dashboard.plugins')}
            value={`${formatNumber(pluginStats.active)} / ${formatNumber(pluginStats.total)}`}
            hint={
              pluginStats.failed > 0
                ? `${t('dashboard.failedPlugins')} ${formatNumber(pluginStats.failed)}`
                : t('dashboard.allPlugins', { n: pluginStats.total })
            }
            icon={Blocks}
            tone={pluginStats.failed > 0 ? 'danger' : 'accent'}
          />
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {status ? (
          <Section
            className="lg:col-span-2"
            title={<SectionTitle icon={Activity} label={loadTitle} />}
            description={loadDescription}
            actions={
              <span className="text-[11px] text-muted tabular-nums">
                {locale === 'zh-CN'
                  ? `${history.length}/${HISTORY_LIMIT} 个采样点`
                  : `${history.length}/${HISTORY_LIMIT} samples`}
              </span>
            }
          >
            <SystemLoadChart samples={history} />
          </Section>
        ) : (
          <Section className="lg:col-span-2" padded={false} bodyClassName="flex flex-1 items-center justify-center">
            {statusUnavailable ? (
              <ErrorState
                title={t('dashboard.statusUnavailable')}
                description={t('dashboard.statusUnavailableHint')}
              />
            ) : (
              <LoadingState label={t('dashboard.loadingStatus')} />
            )}
          </Section>
        )}

        <Section title={t('dashboard.quickActions')}>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_ACTIONS.map(({ to, label, icon: Icon }) => (
              <Button key={to} fullWidth size="sm" variant="secondary" onPress={() => navigate(to)}>
                <Icon size={15} />
                {t(label)}
              </Button>
            ))}
          </div>
          <div className="mt-4 space-y-2 rounded-xl border border-border bg-surface-secondary/40 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted">{t('common.status')}</span>
              <ToneChip tone={connectionTone(connection.status)}>
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    connectionDot(connection.status),
                    isConnected && !reducedMotion && 'animate-pulse',
                  )}
                  aria-hidden
                />
                {connectionLabel}
              </ToneChip>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted">{t('dashboard.uptime')}</span>
              <span className="font-mono text-[11px] font-medium text-foreground tabular-nums">
                {isConnected ? formatDuration(connection.since) : '—'}
              </span>
            </div>
          </div>
        </Section>
      </div>

      {status ? (
        <Section
          title={<SectionTitle icon={Bot} label={t('dashboard.bots')} />}
          description={
            botList.length > 0
              ? `${t('dashboard.botsOnline')} ${formatNumber(onlineBots)} / ${formatNumber(botList.length)}`
              : undefined
          }
        >
          {botList.length === 0 ? (
            <EmptyState
              icon={Bot}
              title={t('dashboard.noBots')}
              description={t('dashboard.noBotsHint')}
              action={
                <Button size="sm" variant="secondary" onPress={() => navigate('/plugins')}>
                  <Blocks size={15} />
                  {t('dashboard.gotoPlugins')}
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {botList.map((bot) => (
                <BotCard key={bot.sid || bot.selfId} bot={bot} />
              ))}
            </div>
          )}
        </Section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Section
          className="lg:col-span-2"
          title={<SectionTitle icon={ScrollText} label={t('dashboard.recentLogs')} />}
          actions={
            <Button size="sm" variant="ghost" onPress={() => navigate('/logs')}>
              {t('common.all')}
            </Button>
          }
        >
          {recentLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-surface-secondary text-muted">
                <ScrollText size={20} strokeWidth={1.7} aria-hidden />
              </span>
              <div className="text-sm font-medium text-foreground">
                {logs ? t('logs.empty') : t('logs.unavailable')}
              </div>
              <div className="max-w-sm text-xs text-muted">
                {logs ? t('logs.emptyHint') : t('logs.unavailableHint')}
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {recentLogs.map((record, index) => (
                <LogRow key={`${record.timestamp}-${record.name}-${index}`} record={record} />
              ))}
            </ul>
          )}
        </Section>

        <Section title={<SectionTitle icon={Server} label={t('dashboard.environment')} />}>
          <EnvironmentGroups envinfo={envinfo} loading={Boolean(status) && isConnected} />
        </Section>
      </div>
    </div>
  )
}
