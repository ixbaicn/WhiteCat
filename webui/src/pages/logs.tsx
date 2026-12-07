import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Chip, SearchField, Switch } from '@heroui/react'
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CornerDownRight,
  Play,
  RotateCcw,
  SearchX,
  SlidersHorizontal,
  Terminal,
  Trash2,
} from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  PageHeader,
  Section,
} from '../components/ui'
import { useAuth } from '../lib/auth'
import { useConnection, useHasData, useService } from '../lib/console'
import { useI18n, type MessageKey } from '../lib/i18n'
import { notify } from '../lib/notify'
import type { LogRecord } from '../lib/types'
import { cn, copyText, formatClock, formatNumber, formatTime, stripAnsi } from '../lib/utils'

type LevelKind = LogRecord['type']
type LevelKey = 'all' | LevelKind

/** Newest filtered records that are actually mounted by default. */
const RENDER_LIMIT = 700
/** Extra records mounted per "load earlier" click. */
const LOAD_EARLIER_STEP = 500

const LEVEL_ORDER: LevelKind[] = ['success', 'info', 'warn', 'error', 'debug']

const LEVEL_LABEL: Record<LevelKey, MessageKey> = {
  all: 'logs.level.all',
  success: 'logs.level.success',
  info: 'logs.level.info',
  warn: 'logs.level.warn',
  error: 'logs.level.error',
  debug: 'logs.level.debug',
}

interface LevelStyle {
  dot: string
  text: string
  row: string
}

const LEVEL_STYLE: Record<LevelKind, LevelStyle> = {
  success: {
    dot: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
    row: 'border-l-emerald-500/40 hover:bg-emerald-500/[0.04]',
  },
  info: {
    dot: 'bg-sky-500',
    text: 'text-sky-600 dark:text-sky-400',
    row: 'border-l-sky-500/40 hover:bg-sky-500/[0.04]',
  },
  warn: {
    dot: 'bg-amber-500',
    text: 'text-amber-600 dark:text-amber-400',
    row: 'border-l-amber-500/60 bg-amber-500/[0.05] hover:bg-amber-500/[0.09]',
  },
  error: {
    dot: 'bg-rose-500',
    text: 'text-rose-500',
    row: 'border-l-rose-500/70 bg-rose-500/[0.06] hover:bg-rose-500/[0.1]',
  },
  debug: {
    dot: 'bg-violet-400',
    text: 'text-muted',
    row: 'border-l-violet-500/40 hover:bg-violet-500/[0.04]',
  },
}

const RAIL_ROW = 'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] transition-colors'
const RAIL_ROW_ACTIVE = 'bg-accent/10 font-medium text-accent'
const RAIL_ROW_IDLE = 'text-muted hover:bg-foreground/5 hover:text-foreground'
const RAIL_COUNT = 'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] tabular-nums'
const RAIL_COUNT_ACTIVE = 'bg-accent/15 text-accent'
const RAIL_COUNT_IDLE = 'bg-foreground/5 text-muted'

/** `meta.paths` is either a string or an array of strings in the logger payload. */
function pathsOf(record: LogRecord): string[] {
  const value = record.meta?.paths
  if (typeof value === 'string') return value ? [value] : []
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && !!item)
  return []
}

interface PreparedLog {
  level: LevelKind
  paths: string[]
  /** ANSI-stripped content, the text rendered inside the row. */
  content: string
  /** Lower-cased `name + content + paths`, the haystack for free-text search. */
  searchable: string
  clock: string
  fullTime: string
}

/**
 * Derivation cache keyed by the record object. Patches append the same record
 * instances, so ANSI stripping / locale formatting happen once per record
 * instead of on every patch for the whole (up to 3000 entries) store.
 */
const preparedLogs = new WeakMap<LogRecord, PreparedLog>()

function prepareLog(record: LogRecord): PreparedLog {
  const cached = preparedLogs.get(record)
  if (cached) return cached
  const content = stripAnsi(record.content)
  const paths = pathsOf(record)
  const prepared: PreparedLog = {
    level: LEVEL_STYLE[record.type] ? record.type : 'info',
    paths,
    content,
    searchable: `${record.name}\n${content}\n${paths.join(' ')}`.toLowerCase(),
    clock: formatClock(record.timestamp),
    fullTime: formatTime(record.timestamp),
  }
  preparedLogs.set(record, prepared)
  return prepared
}

/** Stable React keys even when the mounted window shifts ("load earlier"). */
const rowKeys = new WeakMap<LogRecord, number>()
let nextRowKey = 0

function rowKey(record: LogRecord): number {
  let key = rowKeys.get(record)
  if (key === undefined) {
    key = ++nextRowKey
    rowKeys.set(record, key)
  }
  return key
}

interface LogRowProps {
  record: LogRecord
  onCopy: (record: LogRecord) => void
  copyLabel: string
  copyTitle: string
}

/**
 * One log line. `memo` keeps every existing row untouched when a patch only
 * appends a record; the heavy string work is cached in `prepareLog`.
 */
const LogRow = memo(function LogRow({ record, onCopy, copyLabel, copyTitle }: LogRowProps) {
  const prepared = prepareLog(record)
  const style = LEVEL_STYLE[prepared.level]
  const handleCopy = useCallback(() => onCopy(record), [onCopy, record])
  return (
    <div
      className={cn(
        'wc-cv-row group flex items-start gap-2 border-b border-l-2 border-border/40 py-1.5 pr-2 pl-2.5 transition-colors last:border-b-0 sm:gap-2.5 sm:pr-3 sm:pl-3',
        style.row,
      )}
    >
      <span className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', style.dot)} aria-hidden />
      <span
        className="wc-mono mt-0.5 w-[58px] shrink-0 text-[10px] tabular-nums text-muted sm:w-[66px] sm:text-[11px]"
        title={prepared.fullTime}
      >
        {prepared.clock}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={cn('wc-mono max-w-[45%] shrink-0 truncate text-[11px] font-semibold', style.text)}
            title={record.name}
          >
            {record.name}
          </span>
          <span className="wc-mono min-w-0 flex-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
            {prepared.content}
          </span>
        </div>
        {prepared.paths.length > 0 ? (
          <div className="mt-1 flex items-start gap-1 text-[11px] text-muted/80">
            <CornerDownRight size={11} className="mt-0.5 shrink-0 opacity-70" aria-hidden />
            <span className="wc-mono break-all" title={prepared.paths.join('\n')}>
              {prepared.paths.join(' › ')}
            </span>
          </div>
        ) : null}
      </div>
      <span className="hidden shrink-0 sm:block" title={copyTitle}>
        <Button
          isIconOnly
          size="sm"
          variant="ghost"
          aria-label={copyLabel}
          className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          onPress={handleCopy}
        >
          <Copy size={13} />
        </Button>
      </span>
    </div>
  )
})

type LevelCounts = Record<LevelKey, number>

function emptyLevelCounts(): LevelCounts {
  return { all: 0, success: 0, info: 0, warn: 0, error: 0, debug: 0 }
}

interface FilterResult {
  counts: LevelCounts
  /** Per-source counts of the search-matched records (before level/source filters). */
  sourceTotals: Map<string, number>
  filtered: LogRecord[]
}

interface RenderWindow {
  scope: string
  limit: number
}

export default function LogsPage() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const { needLogin } = useAuth()
  // A single status subscription: `connected` is derived from `status`.
  const { status } = useConnection()
  const connected = status === 'connected'
  // Targeted subscription: the page only re-renders when the `logs` key changes.
  const logs = useService<LogRecord[] | null>('logs')
  const hasData = useHasData()
  // Once other services have landed, a missing `logs` key means the logger plugin is not installed.
  const serviceMissing = hasData && logs === undefined
  const unavailable = logs === null || serviceMissing

  const zh = locale === 'zh-CN'

  const [query, setQuery] = useState('')
  // Typing and source filtering run against deferred values so the input stays
  // responsive while the expensive scan catches up.
  const deferredQuery = useDeferredValue(query)
  const [levels, setLevels] = useState<Set<LevelKind>>(() => new Set())
  const [sources, setSources] = useState<Set<string>>(() => new Set())
  const [sourceQuery, setSourceQuery] = useState('')
  const deferredSourceQuery = useDeferredValue(sourceQuery)
  /** Frozen record list while live-follow is paused; `null` means following. */
  const [pausedRecords, setPausedRecords] = useState<LogRecord[] | null>(null)
  const [autoScroll, setAutoScroll] = useState(true)
  const [atBottom, setAtBottom] = useState(true)
  /** Local, non-destructive "clear view": drop everything logged before the cutoff. */
  const [hiddenBefore, setHiddenBefore] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  /** Mounted tail size; grows through "load earlier" and resets when filters change. */
  const [renderWindow, setRenderWindow] = useState<RenderWindow>({ scope: '', limit: RENDER_LIMIT })

  const scrollRef = useRef<HTMLDivElement>(null)
  const wasPaused = useRef(false)
  const paused = pausedRecords !== null

  const records = useMemo<LogRecord[]>(() => (Array.isArray(logs) ? logs : []), [logs])
  // While paused the frozen array identity is stable, so patches above it cost nothing here.
  const sourceRecords = pausedRecords ?? records
  const newSincePause = pausedRecords ? Math.max(0, records.length - pausedRecords.length) : 0

  const keyword = deferredQuery.trim().toLowerCase()

  // One pass over the (already filtered) record list produces the level counts,
  // the source counts and the visible list at once instead of scanning the
  // whole store several times per patch.
  const { counts, sourceTotals, filtered } = useMemo<FilterResult>(() => {
    const counts = emptyLevelCounts()
    const sourceTotals = new Map<string, number>()
    const filtered: LogRecord[] = []
    const levelFilter = levels.size > 0
    const sourceFilter = sources.size > 0
    for (const record of sourceRecords) {
      if (hiddenBefore && record.timestamp <= hiddenBefore) continue
      const prepared = prepareLog(record)
      if (keyword && !prepared.searchable.includes(keyword)) continue
      counts.all += 1
      counts[prepared.level] += 1
      sourceTotals.set(record.name, (sourceTotals.get(record.name) ?? 0) + 1)
      if (levelFilter && !levels.has(prepared.level)) continue
      if (sourceFilter && !sources.has(record.name)) continue
      filtered.push(record)
    }
    return { counts, sourceTotals, filtered }
  }, [sourceRecords, hiddenBefore, keyword, levels, sources])

  const sourceOptions = useMemo(() => {
    const list: { name: string; count: number }[] = []
    for (const [name, count] of sourceTotals) list.push({ name, count })
    // Keep selected sources visible even when the current search no longer produces them.
    for (const name of sources) if (!sourceTotals.has(name)) list.push({ name, count: 0 })
    list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    const needle = deferredSourceQuery.trim().toLowerCase()
    if (!needle) return list
    return list.filter((item) => sources.has(item.name) || item.name.toLowerCase().includes(needle))
  }, [sourceTotals, sources, deferredSourceQuery])

  /** Any filter change restarts from the compact window so typing stays cheap. */
  const scope = useMemo(
    () =>
      `${keyword}\u0000${hiddenBefore}\u0000${paused ? 'p' : 'f'}\u0000${[...levels]
        .sort()
        .join(',')}\u0000${[...sources].sort().join('\u0001')}`,
    [keyword, hiddenBefore, paused, levels, sources],
  )
  const renderLimit = renderWindow.scope === scope ? renderWindow.limit : RENDER_LIMIT
  const start = Math.max(0, filtered.length - renderLimit)
  const rendered = useMemo(() => filtered.slice(start), [filtered, start])
  const earlierCount = filtered.length - rendered.length

  const loadEarlier = useCallback(() => {
    setRenderWindow({ scope, limit: renderLimit + LOAD_EARLIER_STEP })
  }, [scope, renderLimit])

  const scrollToBottom = useCallback(() => {
    const element = scrollRef.current
    if (!element) return
    element.scrollTop = element.scrollHeight
  }, [])

  // Follow the tail while following, unscrolled, and manually at the bottom.
  useEffect(() => {
    if (paused || !autoScroll || !atBottom) return
    scrollToBottom()
  }, [paused, autoScroll, atBottom, filtered.length, scrollToBottom])

  // Jumping back to live (resume / jump-to-latest) always lands on the newest record.
  useEffect(() => {
    if (wasPaused.current && !paused) scrollToBottom()
    wasPaused.current = paused
  }, [paused, scrollToBottom])

  const handleScroll = useCallback(() => {
    const element = scrollRef.current
    if (!element) return
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    setAtBottom(distance < 64)
  }, [])

  const pause = useCallback(() => {
    setPausedRecords((current) => current ?? records)
  }, [records])

  const resume = useCallback(() => {
    setPausedRecords(null)
    setAutoScroll(true)
    setAtBottom(true)
  }, [])

  const togglePause = useCallback(() => {
    if (paused) resume()
    else pause()
  }, [paused, pause, resume])

  const changeAutoScroll = useCallback(
    (selected: boolean) => {
      setAutoScroll(selected)
      if (selected) {
        setAtBottom(true)
        scrollToBottom()
      }
    },
    [scrollToBottom],
  )

  const jumpToLatest = useCallback(() => {
    setPausedRecords(null)
    setAutoScroll(true)
    setAtBottom(true)
    scrollToBottom()
  }, [scrollToBottom])

  const toggleLevel = useCallback((level: LevelKind) => {
    setLevels((current) => {
      const next = new Set(current)
      if (next.has(level)) next.delete(level)
      else next.add(level)
      return next
    })
  }, [])

  const toggleSource = useCallback((name: string) => {
    setSources((current) => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }, [])

  const resetFilters = useCallback(() => {
    setQuery('')
    setLevels(new Set())
    setSources(new Set())
    setSourceQuery('')
  }, [])

  const clearView = useCallback(() => {
    setHiddenBefore(Date.now())
  }, [])

  const copyRecord = useCallback(
    (record: LogRecord) => {
      copyText(prepareLog(record).content)
        .then(() => notify.success(t('common.copied')))
        .catch((error: unknown) => notify.error(zh ? '复制失败' : 'Copy failed', error))
    },
    [t, zh],
  )

  const copyVisibleLabel = zh ? '复制可见' : 'Copy visible'

  const copyVisible = useCallback(() => {
    if (!rendered.length) return
    const text = rendered
      .map((record) => {
        const prepared = prepareLog(record)
        const suffix = prepared.paths.length ? ` (${prepared.paths.join(', ')})` : ''
        return `${prepared.fullTime} [${prepared.level.toUpperCase()}] ${record.name}: ${prepared.content}${suffix}`
      })
      .join('\n')
    copyText(text)
      .then(() =>
        notify.success(
          t('common.copied'),
          zh ? `已复制 ${rendered.length} 条日志` : `Copied ${rendered.length} records`,
        ),
      )
      .catch((error: unknown) => notify.error(zh ? '复制失败' : 'Copy failed', error))
  }, [rendered, t, zh])

  const activeFilterCount = (query.trim() ? 1 : 0) + (levels.size > 0 ? 1 : 0) + (sources.size > 0 ? 1 : 0)
  const hasFilters = activeFilterCount > 0

  const connectionNotice = !connected ? (
    <div className="mb-4">
      <Notice
        title={
          status === 'reconnecting'
            ? t('connection.reconnecting')
            : status === 'connecting'
              ? t('connection.connecting')
              : t('connection.closed')
        }
        description={t('connection.hint')}
      />
    </div>
  ) : null

  const pageActions = (
    <Chip size="sm" variant="secondary" className="tabular-nums">
      {t('logs.count', { n: filtered.length })}
    </Chip>
  )

  const livePill = (
    <button
      type="button"
      onClick={togglePause}
      aria-pressed={paused}
      aria-label={paused ? t('logs.resume') : t('logs.pause')}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors',
        paused
          ? 'bg-amber-500/12 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400'
          : 'bg-emerald-500/12 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400',
      )}
    >
      <span className={cn('size-1.5 rounded-full', paused ? 'bg-amber-500' : 'animate-pulse bg-emerald-500')} />
      {paused ? t('logs.paused') : t('logs.following')}
    </button>
  )

  const copyLabel = t('common.copy')
  const copyTitle = t('logs.clickToCopy')

  return (
    <div>
      <PageHeader title={t('logs.title')} subtitle={t('logs.subtitle')} actions={pageActions} />
      {connectionNotice}

      {unavailable ? (
        <Section>
          {needLogin ? (
            <Notice
              title={zh ? '需要登录' : 'Sign in required'}
              description={zh ? '登录控制台后才能查看机器人运行日志。' : 'Sign in to the console to view runtime logs.'}
              action={
                <Button size="sm" variant="secondary" onPress={() => navigate('/login')}>
                  {t('login.submit')}
                </Button>
              }
            />
          ) : (
            <ErrorState title={t('logs.unavailable')} description={t('logs.unavailableHint')} />
          )}
        </Section>
      ) : logs === undefined ? (
        <Section>
          <LoadingState />
        </Section>
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-5">
          {/* ---------------------------------------------------------------- */}
          {/* Filter rail (sticky sidebar on lg, disclosure card on mobile)     */}
          {/* ---------------------------------------------------------------- */}
          <aside
            aria-label={t('logs.filters')}
            className="wc-scroll overflow-hidden rounded-2xl border border-border bg-surface/85 shadow-sm backdrop-blur-sm lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
          >
            <div className="flex items-center gap-2 px-3.5 py-3">
              <SlidersHorizontal size={14} className="shrink-0 text-muted" aria-hidden />
              <span className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                {t('logs.filters')}
              </span>
              {activeFilterCount > 0 ? (
                <span className="rounded-md bg-accent/12 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-accent">
                  {activeFilterCount}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setFiltersOpen((value) => !value)}
                aria-expanded={filtersOpen}
                aria-controls="logs-filter-body"
                className="ms-auto inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] text-muted transition-colors hover:text-foreground lg:hidden"
              >
                {filtersOpen ? <ChevronUp size={13} aria-hidden /> : <ChevronDown size={13} aria-hidden />}
                {filtersOpen ? (zh ? '收起' : 'Hide') : zh ? '展开' : 'Show'}
              </button>
            </div>

            <div
              id="logs-filter-body"
              className={cn(
                'space-y-4 border-t border-border px-3 pt-3 pb-3.5',
                !filtersOpen && 'hidden lg:block',
              )}
            >
              {/* Levels */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                    {t('logs.levels')}
                  </span>
                  {levels.size > 0 ? (
                    <button
                      type="button"
                      onClick={() => setLevels(new Set())}
                      className="text-[10px] font-medium text-accent hover:underline"
                    >
                      {zh ? '重置' : 'Reset'}
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    aria-pressed={levels.size === 0}
                    onClick={() => setLevels(new Set())}
                    className={cn(RAIL_ROW, levels.size === 0 ? RAIL_ROW_ACTIVE : RAIL_ROW_IDLE)}
                  >
                    <span className="size-1.5 shrink-0 rounded-full bg-foreground/40" aria-hidden />
                    <span className="flex-1 truncate text-left">{t(LEVEL_LABEL.all)}</span>
                    <span className={cn(RAIL_COUNT, levels.size === 0 ? RAIL_COUNT_ACTIVE : RAIL_COUNT_IDLE)}>
                      {counts.all}
                    </span>
                  </button>
                  {LEVEL_ORDER.map((level) => {
                    const active = levels.has(level)
                    return (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleLevel(level)}
                        className={cn(RAIL_ROW, active ? RAIL_ROW_ACTIVE : RAIL_ROW_IDLE)}
                      >
                        <span className={cn('size-1.5 shrink-0 rounded-full', LEVEL_STYLE[level].dot)} aria-hidden />
                        <span className="flex-1 truncate text-left">{t(LEVEL_LABEL[level])}</span>
                        <span className={cn(RAIL_COUNT, active ? RAIL_COUNT_ACTIVE : RAIL_COUNT_IDLE)}>
                          {counts[level]}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Sources */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                    {t('logs.sources')}
                  </span>
                  {sources.size > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSources(new Set())}
                      className="text-[10px] font-medium text-accent hover:underline"
                    >
                      {zh ? '重置' : 'Reset'}
                    </button>
                  ) : null}
                </div>
                <input
                  value={sourceQuery}
                  onChange={(event) => setSourceQuery(event.target.value)}
                  placeholder={zh ? '筛选来源…' : 'Filter sources…'}
                  aria-label={zh ? '筛选来源' : 'Filter sources'}
                  className="mb-2 h-8 w-full rounded-lg border border-border bg-surface-secondary/60 px-2.5 text-xs text-foreground placeholder:text-muted focus:border-accent/50 focus:outline-none"
                />
                <div className="wc-scroll -mx-1 max-h-44 space-y-0.5 overflow-y-auto px-1">
                  <button
                    type="button"
                    aria-pressed={sources.size === 0}
                    onClick={() => setSources(new Set())}
                    className={cn(RAIL_ROW, sources.size === 0 ? RAIL_ROW_ACTIVE : RAIL_ROW_IDLE)}
                  >
                    <span
                      className={cn(
                        'flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                        sources.size === 0 ? 'border-accent bg-accent text-white' : 'border-border',
                      )}
                      aria-hidden
                    >
                      {sources.size === 0 ? <Check size={9} strokeWidth={3.5} /> : null}
                    </span>
                    <span className="flex-1 truncate text-left">{t('logs.allSources')}</span>
                    <span className={cn(RAIL_COUNT, sources.size === 0 ? RAIL_COUNT_ACTIVE : RAIL_COUNT_IDLE)}>
                      {counts.all}
                    </span>
                  </button>
                  {sourceOptions.length === 0 ? (
                    <div className="px-2 py-2 text-[11px] text-muted">
                      {zh ? '没有匹配的来源' : 'No matching sources'}
                    </div>
                  ) : (
                    sourceOptions.map((item) => {
                      const active = sources.has(item.name)
                      return (
                        <button
                          key={item.name}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSource(item.name)}
                          className={cn(RAIL_ROW, active ? RAIL_ROW_ACTIVE : RAIL_ROW_IDLE)}
                        >
                          <span
                            className={cn(
                              'flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                              active ? 'border-accent bg-accent text-white' : 'border-border',
                            )}
                            aria-hidden
                          >
                            {active ? <Check size={9} strokeWidth={3.5} /> : null}
                          </span>
                          <span
                            className={cn('wc-mono flex-1 truncate text-left text-[11px]', !active && 'text-foreground/80')}
                            title={item.name}
                          >
                            {item.name}
                          </span>
                          <span className={cn(RAIL_COUNT, active ? RAIL_COUNT_ACTIVE : RAIL_COUNT_IDLE)}>
                            {item.count}
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>

              {/* Controls */}
              <div className="space-y-2.5 border-t border-border pt-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs text-muted">{paused ? t('logs.paused') : t('logs.following')}</span>
                  <Switch
                    size="sm"
                    isSelected={!paused}
                    onChange={(selected) => (selected ? resume() : pause())}
                    aria-label={paused ? t('logs.resume') : t('logs.pause')}
                  >
                    <Switch.Content>
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                    </Switch.Content>
                  </Switch>
                </div>

                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs text-muted">{t('logs.autoscroll')}</span>
                  <Switch
                    size="sm"
                    isSelected={autoScroll}
                    onChange={changeAutoScroll}
                    aria-label={t('logs.autoscroll')}
                  >
                    <Switch.Content>
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                    </Switch.Content>
                  </Switch>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full justify-center"
                  isDisabled={records.length === 0}
                  onPress={clearView}
                >
                  <Trash2 size={14} aria-hidden />
                  {t('logs.clear')}
                </Button>

                <div className="flex items-center justify-between rounded-lg bg-surface-secondary/70 px-2.5 py-1.5 text-[11px] text-muted">
                  <span>{zh ? '记录数' : 'Records'}</span>
                  <span className="wc-mono tabular-nums text-foreground">{formatNumber(filtered.length)}</span>
                </div>
              </div>
            </div>
          </aside>

          {/* ---------------------------------------------------------------- */}
          {/* Live terminal panel                                               */}
          {/* ---------------------------------------------------------------- */}
          <section className="relative flex min-h-[62vh] flex-col overflow-hidden rounded-2xl border border-border bg-surface/85 shadow-sm backdrop-blur-sm lg:h-[calc(100dvh-16rem)] lg:min-h-[520px]">
            <div className="flex flex-col gap-2.5 border-b border-border bg-surface/60 p-3 sm:flex-row sm:items-center">
              <SearchField
                fullWidth
                className="w-full sm:max-w-[320px]"
                value={query}
                onChange={setQuery}
                aria-label={t('logs.searchPlaceholder')}
                variant="secondary"
              >
                <SearchField.Group className="w-full">
                  <SearchField.SearchIcon />
                  <SearchField.Input className="w-full" placeholder={t('logs.searchPlaceholder')} />
                  <SearchField.ClearButton />
                </SearchField.Group>
              </SearchField>

              <div className="flex flex-wrap items-center gap-1.5 sm:ms-auto sm:justify-end">
                {livePill}
                {paused && newSincePause > 0 ? (
                  <span className="inline-flex items-center rounded-md bg-accent/10 px-2 py-1 text-[11px] font-medium tabular-nums text-accent">
                    {t('logs.newSincePause', { n: newSincePause })}
                  </span>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={t('logs.jumpLatest')}
                  onPress={jumpToLatest}
                >
                  <ArrowDownToLine size={14} aria-hidden />
                  <span className="hidden md:inline">{t('logs.jumpLatest')}</span>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={rendered.length === 0}
                  aria-label={copyVisibleLabel}
                  onPress={copyVisible}
                >
                  <Copy size={14} aria-hidden />
                  <span className="hidden md:inline">{copyVisibleLabel}</span>
                </Button>
              </div>
            </div>

            <div
              ref={scrollRef}
              onScroll={handleScroll}
              tabIndex={0}
              role="log"
              aria-label={t('logs.title')}
              className={cn(
                'wc-scroll relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-secondary/25 focus-visible:outline-none',
                paused && 'pb-12',
              )}
            >
              {earlierCount > 0 ? (
                <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-600 backdrop-blur-sm sm:px-4 dark:text-amber-400">
                  <span className="min-w-0 flex-1">
                    {zh
                      ? `仅挂载最近 ${rendered.length} 条，共 ${filtered.length} 条`
                      : `Mounted the latest ${rendered.length} of ${filtered.length} records`}
                  </span>
                  <button
                    type="button"
                    onClick={loadEarlier}
                    className="shrink-0 rounded-md border border-amber-500/30 px-2 py-0.5 font-medium transition-colors hover:border-amber-500/60 hover:bg-amber-500/10"
                  >
                    {zh
                      ? `加载更早 ${Math.min(LOAD_EARLIER_STEP, earlierCount)} 条`
                      : `Load ${Math.min(LOAD_EARLIER_STEP, earlierCount)} earlier`}
                  </button>
                </div>
              ) : null}

              {filtered.length === 0 ? (
                hasFilters ? (
                  <EmptyState
                    icon={SearchX}
                    title={zh ? '没有匹配的日志' : 'No matching logs'}
                    description={
                      zh
                        ? '试试更换关键词，或调整级别与来源筛选。'
                        : 'Try a different keyword, or adjust the level and source filters.'
                    }
                    action={
                      <Button size="sm" variant="secondary" onPress={resetFilters}>
                        <RotateCcw size={14} aria-hidden />
                        {zh ? '重置筛选' : 'Reset filters'}
                      </Button>
                    }
                  />
                ) : hiddenBefore > 0 ? (
                  <EmptyState
                    icon={Terminal}
                    title={zh ? '视图已清空' : 'View cleared'}
                    description={
                      zh
                        ? '新产生的日志会继续出现在这里。'
                        : 'New log records will keep streaming in here.'
                    }
                    action={
                      <Button size="sm" variant="secondary" onPress={() => setHiddenBefore(0)}>
                        <RotateCcw size={14} aria-hidden />
                        {zh ? '显示全部日志' : 'Show all logs'}
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState icon={Terminal} title={t('logs.empty')} description={t('logs.emptyHint')} />
                )
              ) : (
                rendered.map((record) => (
                  <LogRow
                    key={rowKey(record)}
                    record={record}
                    onCopy={copyRecord}
                    copyLabel={copyLabel}
                    copyTitle={copyTitle}
                  />
                ))
              )}
            </div>

            {paused ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
                <button
                  type="button"
                  onClick={resume}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-surface/95 px-3 py-1.5 text-[11px] font-medium text-amber-600 shadow-lg backdrop-blur transition-colors hover:border-amber-500/60 dark:text-amber-400"
                >
                  <Play size={12} aria-hidden />
                  {newSincePause > 0 ? t('logs.newSincePause', { n: newSincePause }) : t('logs.paused')}
                  <span className="text-muted">·</span>
                  <span>{t('logs.resume')}</span>
                </button>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  )
}
