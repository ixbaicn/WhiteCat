import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Button,
  Chip,
  ListBox,
  SearchField,
  Select,
  Switch,
} from '@heroui/react'
import {
  ArrowDownToLine,
  Copy,
  CornerDownRight,
  RotateCcw,
  SearchX,
  Terminal,
  Trash2,
} from 'lucide-react'
import {
  EmptyState,
  LoadingState,
  Notice,
  PageHeader,
  Section,
  ToneChip,
} from '../components/ui'
import { useAuth } from '../lib/auth'
import { useConsole, useService } from '../lib/console'
import { client } from '../lib/protocol'
import { useI18n, type MessageKey } from '../lib/i18n'
import { notify } from '../lib/notify'
import type { LogRecord } from '../lib/types'
import { cn, copyText, stripAnsi, formatClock, formatTime } from '../lib/utils'

type LevelKind = LogRecord['type']
type LevelFilter = 'all' | LevelKind

/** Only the newest N filtered records are mounted; the store itself is untouched. */
const RENDER_LIMIT = 2000

const LEVEL_ORDER: LevelKind[] = ['success', 'info', 'warn', 'error', 'debug']

const LEVEL_LABEL: Record<LevelFilter, MessageKey> = {
  all: 'logs.level.all',
  success: 'logs.level.success',
  info: 'logs.level.info',
  warn: 'logs.level.warn',
  error: 'logs.level.error',
  debug: 'logs.level.debug',
}

interface LevelMeta {
  tag: string
  tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral'
  dot: string
  name: string
  row: string
}

const LEVEL_META: Record<LevelKind, LevelMeta> = {
  success: {
    tag: 'SUCCESS',
    tone: 'success',
    dot: 'bg-emerald-500',
    name: 'text-emerald-600 dark:text-emerald-400',
    row: 'border-l-emerald-500/0',
  },
  info: {
    tag: 'INFO',
    tone: 'info',
    dot: 'bg-sky-500',
    name: 'text-sky-600 dark:text-sky-400',
    row: 'border-l-sky-500/0',
  },
  warn: {
    tag: 'WARN',
    tone: 'warning',
    dot: 'bg-amber-500',
    name: 'text-amber-600 dark:text-amber-400',
    row: 'border-l-amber-500/60 bg-amber-500/[0.045] hover:bg-amber-500/[0.08]',
  },
  error: {
    tag: 'ERROR',
    tone: 'danger',
    dot: 'bg-rose-500',
    name: 'text-rose-500',
    row: 'border-l-rose-500/70 bg-rose-500/[0.055] hover:bg-rose-500/[0.09]',
  },
  debug: {
    tag: 'DEBUG',
    tone: 'neutral',
    dot: 'bg-violet-400',
    name: 'text-muted',
    row: 'border-l-violet-500/0',
  },
}

/** `meta.paths` is either a string or an array of strings in the logger payload. */
function pathsOf(record: LogRecord): string[] {
  const value = record.meta?.paths
  if (typeof value === 'string') return value ? [value] : []
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && !!item)
  return []
}

function searchableOf(record: LogRecord): string {
  return `${record.name}\n${stripAnsi(record.content)}\n${pathsOf(record).join(' ')}`.toLowerCase()
}

interface LogRowProps {
  record: LogRecord
  onCopy: (record: LogRecord) => void
}

const LogRow = memo(function LogRow({ record, onCopy }: LogRowProps) {
  const { t } = useI18n()
  const meta = LEVEL_META[record.type] ?? LEVEL_META.info
  const paths = pathsOf(record)
  return (
    <div
      className={cn(
        'group flex items-start gap-2.5 border-b border-l-2 border-border/40 px-3 py-2 transition-colors last:border-b-0 sm:gap-3 sm:px-4',
        meta.row,
      )}
    >
      <ToneChip tone={meta.tone} className="mt-0.5 w-[64px] shrink-0 justify-center text-[10px] tracking-wide">
        {meta.tag}
      </ToneChip>
      <span
        className="wc-mono mt-0.5 w-[58px] shrink-0 text-[10px] tabular-nums text-muted sm:w-[68px] sm:text-[11px]"
        title={formatTime(record.timestamp)}
      >
        {formatClock(record.timestamp)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={cn('wc-mono max-w-[200px] shrink-0 truncate text-[11px] font-semibold', meta.name)}
            title={record.name}
          >
            {record.name}
          </span>
          <span className="wc-mono min-w-0 flex-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
            {stripAnsi(record.content)}
          </span>
        </div>
        {paths.length > 0 ? (
          <div className="mt-1 flex items-start gap-1 text-[11px] text-muted/80">
            <CornerDownRight size={11} className="mt-0.5 shrink-0 opacity-70" />
            <span className="wc-mono break-all" title={paths.join('\n')}>
              {paths.join(' › ')}
            </span>
          </div>
        ) : null}
      </div>
      <Button
        isIconOnly
        size="sm"
        variant="ghost"
        aria-label={t('common.copy')}
        className="hidden shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:inline-flex"
        onPress={() => onCopy(record)}
      >
        <Copy size={13} />
      </Button>
    </div>
  )
})

export default function LogsPage() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const { needLogin } = useAuth()
  const snapshot = useConsole()
  const status = client.status
  const connected = status === 'connected'
  const logs = useService<LogRecord[] | null>('logs')
  // Once other services have landed, a missing `logs` key means the logger plugin is not installed.
  const serviceMissing = connected && Object.keys(snapshot.data).length > 0 && !('logs' in snapshot.data)
  const unavailable = logs === null || serviceMissing

  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<LevelFilter>('all')
  const [source, setSource] = useState('all')
  const [autoScroll, setAutoScroll] = useState(true)
  const [hiddenBefore, setHiddenBefore] = useState(0)

  const scrollRef = useRef<HTMLDivElement>(null)

  const records = useMemo<LogRecord[]>(() => (Array.isArray(logs) ? logs : []), [logs])

  /** Local, non-destructive "clear view": drop everything logged before the cutoff. */
  const base = useMemo(() => {
    if (!hiddenBefore) return records
    return records.filter((record) => record.timestamp > hiddenBefore)
  }, [records, hiddenBefore])

  const names = useMemo(() => {
    const unique = new Set<string>()
    for (const record of base) unique.add(record.name)
    return [...unique].sort((a, b) => a.localeCompare(b))
  }, [base])

  const preLevel = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return base.filter((record) => {
      if (source !== 'all' && record.name !== source) return false
      if (!keyword) return true
      return searchableOf(record).includes(keyword)
    })
  }, [base, source, query])

  const counts = useMemo<Record<LevelFilter, number>>(() => {
    const result: Record<LevelFilter, number> = {
      all: preLevel.length,
      success: 0,
      info: 0,
      warn: 0,
      error: 0,
      debug: 0,
    }
    for (const record of preLevel) result[record.type] += 1
    return result
  }, [preLevel])

  const filtered = useMemo(
    () => (level === 'all' ? preLevel : preLevel.filter((record) => record.type === level)),
    [preLevel, level],
  )

  const rendered = useMemo(() => filtered.slice(-RENDER_LIMIT), [filtered])

  // Follow the tail whenever auto-scroll is on (and when it is switched back on).
  useEffect(() => {
    if (!autoScroll) return
    const element = scrollRef.current
    if (!element) return
    element.scrollTop = element.scrollHeight
  }, [autoScroll, filtered.length])

  const copyRecord = useCallback(
    (record: LogRecord) => {
      copyText(stripAnsi(record.content))
        .then(() => notify.success(t('common.copied')))
        .catch((error: unknown) => notify.error(locale === 'zh-CN' ? '复制失败' : 'Copy failed', error))
    },
    [t, locale],
  )

  const resetFilters = useCallback(() => {
    setQuery('')
    setLevel('all')
    setSource('all')
  }, [])

  const clearView = useCallback(() => {
    setHiddenBefore(Date.now())
  }, [])

  const jumpToLatest = useCallback(() => {
    setAutoScroll(true)
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [])

  const hasFilters = query.trim().length > 0 || level !== 'all' || source !== 'all'
  const filteredOut = filtered.length === 0
  const truncated = filtered.length > RENDER_LIMIT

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
    <>
      <Chip size="sm" variant="secondary" className="tabular-nums">
        {t('logs.count', { n: filtered.length })}
      </Chip>
      <Switch size="sm" isSelected={autoScroll} onChange={setAutoScroll}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <span className="text-xs text-muted">{t('logs.autoscroll')}</span>
        </Switch.Content>
      </Switch>
      <Button size="sm" variant="secondary" isDisabled={base.length === 0} onPress={clearView}>
        <Trash2 size={15} />
        {t('logs.clear')}
      </Button>
    </>
  )

  return (
    <div>
      <PageHeader title={t('logs.title')} subtitle={t('logs.subtitle')} actions={pageActions} />
      {connectionNotice}

      {unavailable ? (
        <Section>
          <Notice
            title={needLogin ? (locale === 'zh-CN' ? '需要登录' : 'Sign in required') : t('logs.unavailable')}
            description={
              needLogin
                ? locale === 'zh-CN'
                  ? '登录控制台后才能查看机器人运行日志。'
                  : 'Sign in to the console to view runtime logs.'
                : t('logs.unavailableHint')
            }
            action={
              needLogin ? (
                <Button size="sm" variant="secondary" onPress={() => navigate('/login')}>
                  {t('login.submit')}
                </Button>
              ) : null
            }
          />
        </Section>
      ) : logs === undefined ? (
        <Section>
          <LoadingState />
        </Section>
      ) : (
        <Section padded={false} className="overflow-hidden p-0" bodyClassName="p-0">
          <div className="flex flex-col gap-3 border-b border-border p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-1 flex-col gap-2.5 lg:flex-row lg:items-center">
              <SearchField
                fullWidth
                className="max-w-full lg:max-w-[320px]"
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

              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', ...LEVEL_ORDER] as LevelFilter[]).map((item) => {
                  const active = level === item
                  const dotClass = item === 'all' ? 'bg-foreground/40' : LEVEL_META[item].dot
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLevel(item)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                        active
                          ? 'border-accent/40 bg-accent/10 text-accent'
                          : 'border-border bg-surface text-muted hover:border-border-secondary hover:text-foreground',
                      )}
                    >
                      <span className={cn('size-1.5 rounded-full', dotClass)} />
                      {t(LEVEL_LABEL[item])}
                      <span
                        className={cn(
                          'rounded-full px-1 text-[10px] tabular-nums',
                          active ? 'bg-accent/15 text-accent' : 'bg-foreground/6 text-muted',
                        )}
                      >
                        {counts[item]}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                className="w-full sm:w-[200px]"
                variant="secondary"
                placeholder={locale === 'zh-CN' ? '全部来源' : 'All sources'}
                selectedKey={source}
                onSelectionChange={(key) => setSource(key == null ? 'all' : String(key))}
                aria-label={locale === 'zh-CN' ? '日志来源' : 'Log source'}
              >
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    <ListBox.Item id="all" textValue={t('common.all')}>
                      {t('common.all')}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                    {names.map((name) => (
                      <ListBox.Item key={name} id={name} textValue={name}>
                        {name}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>
              <Button
                isIconOnly
                size="sm"
                variant="secondary"
                aria-label={locale === 'zh-CN' ? '滚动到最新日志' : 'Scroll to latest'}
                onPress={jumpToLatest}
              >
                <ArrowDownToLine size={15} />
              </Button>
            </div>
          </div>

          <div
            ref={scrollRef}
            tabIndex={0}
            role="log"
            aria-label={t('logs.title')}
            className="wc-scroll h-[60vh] min-h-[360px] overflow-y-auto overscroll-contain bg-surface-secondary/30 focus-visible:outline-none"
          >
            {truncated ? (
              <div className="sticky top-0 z-10 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-600 backdrop-blur-sm sm:px-4 dark:text-amber-400">
                {locale === 'zh-CN'
                  ? `仅显示最近 ${RENDER_LIMIT} 条，共 ${filtered.length} 条`
                  : `Showing the latest ${RENDER_LIMIT} of ${filtered.length} records`}
              </div>
            ) : null}

            {filteredOut ? (
              hasFilters ? (
                <EmptyState
                  icon={SearchX}
                  title={locale === 'zh-CN' ? '没有匹配的日志' : 'No matching logs'}
                  description={
                    locale === 'zh-CN'
                      ? '试试更换关键词，或调整级别与来源筛选。'
                      : 'Try a different keyword, or adjust the level and source filters.'
                  }
                  action={
                    <Button size="sm" variant="secondary" onPress={resetFilters}>
                      <RotateCcw size={14} />
                      {locale === 'zh-CN' ? '重置筛选' : 'Reset filters'}
                    </Button>
                  }
                />
              ) : hiddenBefore > 0 ? (
                <EmptyState
                  icon={Terminal}
                  title={locale === 'zh-CN' ? '视图已清空' : 'View cleared'}
                  description={
                    locale === 'zh-CN'
                      ? '新产生的日志会继续出现在这里。'
                      : 'New log records will keep streaming in here.'
                  }
                  action={
                    <Button size="sm" variant="secondary" onPress={() => setHiddenBefore(0)}>
                      <RotateCcw size={14} />
                      {locale === 'zh-CN' ? '显示全部日志' : 'Show all logs'}
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon={Terminal} title={t('logs.empty')} description={t('logs.emptyHint')} />
              )
            ) : (
              rendered.map((record, index) => (
                <LogRow key={`${record.timestamp}-${index}`} record={record} onCopy={copyRecord} />
              ))
            )}
          </div>
        </Section>
      )}
    </div>
  )
}
