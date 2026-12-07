import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Button,
  Card,
  Dropdown,
  Label,
  ListBox,
  Modal,
  SearchField,
  Select,
  Tabs,
  Tooltip,
} from '@heroui/react'
import {
  ArrowUpRight,
  BadgeCheck,
  Boxes,
  Check,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Info,
  Layers,
  LoaderCircle,
  Package,
  PackagePlus,
  RefreshCw,
  Settings,
  Star,
  Store,
  Trash2,
} from 'lucide-react'
import { useI18n, type Locale } from '../lib/i18n'
import { useConnected, useService, useServerEvent } from '../lib/console'
import { market as marketApi } from '../lib/manager'
import { getFullName, processPlugins } from '../lib/plugin'
import type {
  DependenciesPayload,
  DependencyInfo,
  LoaderConfig,
  MarketPatch,
  MarketPayload,
  MarketSearchObject,
  PackageData,
} from '../lib/types'
import {
  cn,
  formatBytes,
  formatNumber,
  formatTime,
  relativeTime,
  shortName,
} from '../lib/utils'
import { notify } from '../lib/notify'
import { PluginIcon } from '../components/plugin-icon'
import { Markdown } from '../components/markdown'
import { Inspector, InspectorBlock } from '../components/inspector'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MiniProgress,
  Notice,
  PageHeader,
  Section,
  ToneChip,
} from '../components/ui'

/* -------------------------------------------------------------------------- */
/* Types & constants                                                          */
/* -------------------------------------------------------------------------- */

type TabKey = 'discover' | 'installed' | 'deps'
type SortKey = 'default' | 'name' | 'updated' | 'downloads'
type InstallMode = 'install' | 'update' | 'uninstall'
type VersionChoice = 'latest' | 'request'
type Tone = 'accent' | 'success' | 'warning' | 'danger' | 'neutral' | 'info'

interface InstallTarget {
  name: string
  mode: InstallMode
  latest?: string
  current?: string
  request?: string
}

interface MarketEntry {
  name: string
  shortname: string
  object: MarketSearchObject
  description: string
  category: string
  latest?: string
  current?: string
  request?: string
  installed: boolean
  outdated: boolean
  searchText: string
}

interface ExternalLinkItem {
  label: string
  href: string
}

interface MetaItem {
  label: string
  value: ReactNode
}

interface LiveProgress {
  total?: number
  progress?: number
  failed?: number
}

/** Number of cards revealed at a time; the market can contain hundreds. */
const PAGE_SIZE = 60

const EMPTY_PACKAGES: Record<string, PackageData> = {}
const EMPTY_DEPENDENCIES: DependenciesPayload = {}

const CATEGORY_ORDER = [
  'adapter',
  'general',
  'extension',
  'webui',
  'manage',
  'preset',
  'image',
  'media',
  'tool',
  'life',
  'ai',
  'meme',
  'game',
  'gametool',
  'other',
]

const CATEGORY_LABELS: Record<string, { zh: string; en: string }> = {
  adapter: { zh: '适配器', en: 'Adapter' },
  general: { zh: '通用', en: 'General' },
  extension: { zh: '扩展', en: 'Extension' },
  webui: { zh: '控制台', en: 'WebUI' },
  manage: { zh: '管理', en: 'Management' },
  preset: { zh: '预设', en: 'Preset' },
  image: { zh: '图像', en: 'Image' },
  media: { zh: '媒体', en: 'Media' },
  tool: { zh: '工具', en: 'Tool' },
  life: { zh: '生活', en: 'Life' },
  ai: { zh: 'AI', en: 'AI' },
  meme: { zh: '表情包', en: 'Meme' },
  game: { zh: '游戏', en: 'Game' },
  gametool: { zh: '游戏工具', en: 'Game tool' },
  other: { zh: '其他', en: 'Other' },
}

const LINK_LABELS: Record<string, { zh: string; en: string }> = {
  npm: { zh: 'npm', en: 'npm' },
  homepage: { zh: '主页', en: 'Homepage' },
  repository: { zh: '仓库', en: 'Repository' },
  bugs: { zh: '问题反馈', en: 'Issues' },
}

/* -------------------------------------------------------------------------- */
/* Pure helpers                                                               */
/* -------------------------------------------------------------------------- */

function categoryLabel(category: string, locale: Locale): string {
  const meta = CATEGORY_LABELS[category]
  if (meta) return locale === 'zh-CN' ? meta.zh : meta.en
  return category
}

function linkLabel(key: string, locale: Locale): string {
  const meta = LINK_LABELS[key.toLowerCase()]
  if (meta) return locale === 'zh-CN' ? meta.zh : meta.en
  return key.charAt(0).toUpperCase() + key.slice(1)
}

function splitVersion(version: string): { parts: number[]; prerelease: string } {
  const cleaned = version.trim().replace(/^[~^<>=v\s]+/, '')
  const [core, prerelease = ''] = cleaned.split('-', 2)
  const parts = core.split('.').map((part) => {
    const value = Number.parseInt(part, 10)
    return Number.isFinite(value) ? value : 0
  })
  return { parts, prerelease }
}

/** Tiny semver-ish comparison; enough to detect upgrades without a dependency. */
function compareVersions(a: string, b: string): number {
  const left = splitVersion(a)
  const right = splitVersion(b)
  for (let index = 0; index < 3; index += 1) {
    const diff = (left.parts[index] ?? 0) - (right.parts[index] ?? 0)
    if (diff !== 0) return diff
  }
  if (!left.prerelease && right.prerelease) return 1
  if (left.prerelease && !right.prerelease) return -1
  return left.prerelease.localeCompare(right.prerelease)
}

function hasUpgrade(current?: string, latest?: string): boolean {
  if (!current || !latest) return false
  return compareVersions(latest, current) > 0
}

function latestVersionOf(object: MarketSearchObject): string | undefined {
  return object.package?.['dist-tags']?.latest ?? object.package?.version
}

function collectLinks(object: MarketSearchObject, locale: Locale): ExternalLinkItem[] {
  const result: ExternalLinkItem[] = []
  const seen = new Set<string>()
  const push = (key: string, value: unknown) => {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return
    if (seen.has(value)) return
    seen.add(value)
    result.push({ label: linkLabel(key, locale), href: value })
  }

  for (const [key, value] of Object.entries(object.package.links ?? {})) {
    push(key, value)
  }

  const record = object.package as Record<string, unknown>
  push('homepage', record.homepage)
  const repository = record.repository
  if (typeof repository === 'string') {
    push('repository', repository)
  } else if (repository && typeof repository === 'object' && 'url' in repository) {
    push('repository', (repository as { url?: unknown }).url)
  }
  if (object.package.name && !result.some((item) => item.label === linkLabel('npm', locale))) {
    push('npm', `https://www.npmjs.com/package/${object.package.name}`)
  }
  return result
}

function useDebouncedValue<T>(value: T, delay = 150): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function sortLabels(locale: Locale): Record<SortKey, string> {
  return locale === 'zh-CN'
    ? { default: '默认排序', name: '名称', updated: '最近更新', downloads: '下载量' }
    : { default: 'Default', name: 'Name', updated: 'Recently updated', downloads: 'Downloads' }
}

/* -------------------------------------------------------------------------- */
/* Market card                                                                */
/* -------------------------------------------------------------------------- */

interface MarketCardProps {
  entry: MarketEntry
  index: number
  busy: boolean
  actionsDisabled: boolean
  onDetails(entry: MarketEntry): void
  onInstall(entry: MarketEntry): void
  onRemove(entry: MarketEntry): void
}

const MarketCard = memo(function MarketCard({ entry, index, busy, actionsDisabled, onDetails, onInstall, onRemove }: MarketCardProps) {
  const { t, locale } = useI18n()
  const object = entry.object
  const iconPackage: PackageData = {
    package: object.package,
    manifest: object.manifest,
    shortname: entry.shortname,
  }
  const downloads = object.downloads?.lastMonth
  const rating = typeof object.rating === 'number' && object.rating > 0 ? object.rating : 0
  const actionTone: Tone | null = entry.installed ? (entry.outdated ? 'warning' : 'success') : null

  return (
    <Card
      onClick={() => onDetails(entry)}
      className={cn(
        'wc-cv wc-rise group h-full cursor-pointer gap-0 overflow-hidden rounded-2xl border border-border bg-surface p-0 shadow-none transition-all duration-200',
        'hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/30',
        busy && 'pointer-events-none opacity-60',
      )}
      style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
    >
      <Card.Header className="gap-3 p-4 pb-3">
        <div className="flex items-start gap-3">
          <PluginIcon pkg={iconPackage} name={entry.shortname} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Card.Title className="truncate text-sm font-semibold text-foreground">
                  {entry.shortname || entry.name}
                </Card.Title>
                <div className="wc-mono mt-0.5 truncate text-[11px] text-muted">{entry.name}</div>
              </div>
              {actionTone ? (
                <ToneChip tone={actionTone} className="shrink-0">
                  {entry.outdated ? t('market.update') : t('market.installed')}
                </ToneChip>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {entry.latest ? <ToneChip tone="neutral">{entry.latest}</ToneChip> : null}
              {object.verified ? (
                <ToneChip tone="success">
                  <BadgeCheck size={10} />
                  {t('market.verified')}
                </ToneChip>
              ) : null}
              {entry.category ? <ToneChip tone="accent">{categoryLabel(entry.category, locale)}</ToneChip> : null}
              {object.insecure ? (
                <ToneChip tone="warning">{locale === 'zh-CN' ? '不安全' : 'Insecure'}</ToneChip>
              ) : null}
            </div>
          </div>
        </div>
      </Card.Header>

      <Card.Content className="px-4 pb-3 pt-0">
        <p
          className={cn(
            'line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed',
            entry.description ? 'text-muted' : 'text-muted/60 italic',
          )}
        >
          {entry.description || (locale === 'zh-CN' ? '暂无插件描述。' : 'No description provided.')}
        </p>
      </Card.Content>

      <Card.Footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3 text-[11px] text-muted">
          {downloads !== undefined ? (
            <span className="flex items-center gap-1" title={t('market.downloads', { n: formatNumber(downloads) })}>
              <Download size={12} />
              {formatNumber(downloads)}
            </span>
          ) : null}
          {rating > 0 ? (
            <span className="flex items-center gap-1">
              <Star size={12} />
              {rating.toFixed(1)}
            </span>
          ) : null}
          {object.updatedAt ? (
            <span className="flex min-w-0 items-center gap-1">
              <Clock size={12} className="shrink-0" />
              <span className="truncate">{relativeTime(object.updatedAt)}</span>
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
          <Button size="sm" variant="ghost" onPress={() => onDetails(entry)} aria-label={t('common.details')}>
            <ArrowUpRight size={13} />
            {t('common.details')}
          </Button>
          {entry.installed ? (
            entry.outdated ? (
              <Button size="sm" onPress={() => onInstall(entry)} isDisabled={busy || actionsDisabled}>
                <Download size={13} />
                {t('market.update')}
              </Button>
            ) : (
              <Button size="sm" variant="secondary" isDisabled>
                <Check size={13} />
                {t('market.installed')}
              </Button>
            )
          ) : (
            <Button size="sm" onPress={() => onInstall(entry)} isDisabled={busy || actionsDisabled}>
              <PackagePlus size={13} />
              {t('market.install')}
            </Button>
          )}
          {entry.installed ? (
            <Tooltip>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label={t('market.remove')}
                isDisabled={busy || actionsDisabled}
                onPress={() => onRemove(entry)}
              >
                <Trash2 size={14} />
              </Button>
              <Tooltip.Content>{t('market.remove')}</Tooltip.Content>
            </Tooltip>
          ) : null}
        </div>
      </Card.Footer>
    </Card>
  )
})

/* -------------------------------------------------------------------------- */
/* Market toolbar                                                             */
/* -------------------------------------------------------------------------- */

interface MarketToolbarProps {
  searchValue: string
  onSearchChange(value: string): void
  category: string
  categories: string[]
  onCategoryChange(value: string): void
  installedOnly: boolean
  onToggleInstalled(): void
  sort: SortKey
  onSortChange(sort: SortKey): void
  shown: number
  total: number
}

function MarketToolbar({
  searchValue,
  onSearchChange,
  category,
  categories,
  onCategoryChange,
  installedOnly,
  onToggleInstalled,
  sort,
  onSortChange,
  shown,
  total,
}: MarketToolbarProps) {
  const { t, locale } = useI18n()
  const labels = sortLabels(locale)
  const filtered = shown !== total

  return (
    <div className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-border bg-surface/80 p-3 shadow-sm backdrop-blur lg:flex-row lg:items-center">
      <SearchField value={searchValue} onChange={onSearchChange} aria-label={t('common.search')} className="w-full lg:w-72">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={t('market.searchPlaceholder')} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>

      <Select selectedKey={category} onSelectionChange={(key) => onCategoryChange(String(key ?? 'all'))} className="w-full lg:w-44" variant="secondary">
        <Label className="sr-only">{t('market.category')}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox aria-label={t('market.category')}>
            {categories.map((item) => (
              <ListBox.Item key={item} id={item} textValue={categoryLabel(item, locale)}>
                {categoryLabel(item, locale)}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

      <Button
        size="sm"
        variant={installedOnly ? 'primary' : 'secondary'}
        aria-pressed={installedOnly}
        onPress={onToggleInstalled}
        className="shrink-0"
      >
        {installedOnly ? <Check size={14} /> : <Boxes size={14} />}
        {t('market.filterInstalled')}
      </Button>

      <div className="ms-auto flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          {t('market.total', { n: formatNumber(shown) })}
          {filtered ? <span className="text-muted/60"> / {formatNumber(total)}</span> : null}
        </span>
        <Dropdown>
          <Button size="sm" variant="secondary">
            <ChevronDown size={14} />
            {labels[sort]}
          </Button>
          <Dropdown.Popover>
            <Dropdown.Menu onAction={(key) => onSortChange(String(key) as SortKey)}>
              {(Object.keys(labels) as SortKey[]).map((key) => (
                <Dropdown.Item key={key} id={key} textValue={labels[key]}>
                  {sort === key ? <Check size={14} /> : <span className="inline-block size-[14px]" />}
                  <Label>{labels[key]}</Label>
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Package inspector                                                          */
/* -------------------------------------------------------------------------- */

interface PackageInspectorProps {
  open: boolean
  name: string | null
  entry: MarketEntry | null
  registry?: string
  busy: boolean
  connected: boolean
  onClose(): void
  onInstall(mode: 'install' | 'update'): void
  onRemove(): void
  onOpenConfig?: () => void
}

/**
 * Package details live in the shared right-side inspector, deep-linked through
 * `?pkg=<packageName>`. The market grid stays visible behind the drawer and the
 * sticky footer keeps the primary install/update/remove action within reach.
 */
function PackageInspector({
  open,
  name,
  entry,
  registry,
  busy,
  connected,
  onClose,
  onInstall,
  onRemove,
  onOpenConfig,
}: PackageInspectorProps) {
  const { t, localize, locale } = useI18n()
  const links = useMemo(() => (entry ? collectLinks(entry.object, locale) : []), [entry, locale])

  if (!entry) {
    const fallbackHeading = name ? shortName(name) || name : t('market.detail')
    return (
      <Inspector
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose()
        }}
        title={<span className="text-base font-semibold text-foreground">{fallbackHeading}</span>}
      >
        <EmptyState title={t('market.detail')} description={t('common.noData')} icon={Info} />
      </Inspector>
    )
  }

  const services = entry.object.manifest?.service
  const provided = services?.implements ?? []
  const requiredServices = services?.required ?? []
  const optionalServices = services?.optional ?? []
  const keywords = (entry.object.package.keywords ?? []).filter(
    (keyword): keyword is string => typeof keyword === 'string' && !!keyword.trim(),
  )
  const iconPackage: PackageData = {
    package: entry.object.package,
    manifest: entry.object.manifest,
    shortname: entry.shortname,
  }
  const disabled = busy || !connected
  const description =
    localize(entry.object.manifest?.description) || localize(entry.object.package.description) || undefined

  const meta: MetaItem[] = [
    { label: t('market.depsResolved'), value: entry.current || '—' },
    { label: locale === 'zh-CN' ? '最新版本' : 'Latest version', value: entry.latest || '—' },
  ]
  const downloads = entry.object.downloads?.lastMonth
  if (downloads !== undefined) {
    meta.push({ label: locale === 'zh-CN' ? '月下载' : 'Downloads / month', value: formatNumber(downloads) })
  }
  if (entry.object.rating) {
    meta.push({ label: locale === 'zh-CN' ? '评分' : 'Rating', value: entry.object.rating.toFixed(1) })
  }
  if (entry.object.createdAt) {
    meta.push({ label: locale === 'zh-CN' ? '发布时间' : 'Published', value: formatTime(entry.object.createdAt) })
  }
  if (entry.object.updatedAt) {
    meta.push({ label: locale === 'zh-CN' ? '更新时间' : 'Updated', value: formatTime(entry.object.updatedAt) })
  }
  if (entry.object.installSize) {
    meta.push({ label: locale === 'zh-CN' ? '安装体积' : 'Install size', value: formatBytes(entry.object.installSize) })
  }
  if (entry.object.license) {
    meta.push({ label: locale === 'zh-CN' ? '许可证' : 'License', value: entry.object.license })
  }
  if (registry) {
    meta.push({
      label: t('market.source'),
      value: (
        <span className="wc-mono" title={registry}>
          {registry}
        </span>
      ),
    })
  }

  const installAction = entry.installed ? (
    entry.outdated ? (
      <Button size="sm" isDisabled={disabled} onPress={() => onInstall('update')}>
        <Download size={14} />
        {t('market.update')}
      </Button>
    ) : (
      <Button size="sm" variant="secondary" isDisabled>
        <Check size={14} />
        {t('market.installed')}
      </Button>
    )
  ) : (
    <Button size="sm" isDisabled={disabled} onPress={() => onInstall('install')}>
      <PackagePlus size={14} />
      {t('market.install')}
    </Button>
  )

  const removeAction = entry.installed ? (
    <Button size="sm" variant="danger-soft" isDisabled={disabled} onPress={onRemove}>
      <Trash2 size={14} />
      {t('market.remove')}
    </Button>
  ) : null

  return (
    <Inspector
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      width="sm:max-w-[760px]"
      title={
        <div className="flex min-w-0 items-start gap-3">
          <PluginIcon pkg={iconPackage} name={entry.shortname} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="truncate text-lg font-semibold text-foreground">{entry.shortname || entry.name}</h2>
              {entry.latest ? <ToneChip tone="neutral">v{entry.latest}</ToneChip> : null}
              {entry.outdated && entry.current ? (
                <ToneChip tone="warning">
                  {entry.current} → {entry.latest}
                </ToneChip>
              ) : null}
              {entry.object.verified ? (
                <ToneChip tone="success">
                  <BadgeCheck size={10} />
                  {t('market.verified')}
                </ToneChip>
              ) : null}
              {entry.category ? <ToneChip tone="accent">{categoryLabel(entry.category, locale)}</ToneChip> : null}
              {entry.installed ? (
                <ToneChip tone={entry.outdated ? 'warning' : 'success'}>
                  {entry.outdated ? t('market.depsOutdated') : t('market.installed')}
                </ToneChip>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span className="wc-mono truncate">{entry.name}</span>
            </div>
          </div>
        </div>
      }
      description={description}
      actions={
        <>
          {removeAction}
          {installAction}
          {onOpenConfig ? (
            <Button size="sm" variant="secondary" onPress={onOpenConfig}>
              <Settings size={14} />
              {locale === 'zh-CN' ? '打开配置' : 'Open config'}
            </Button>
          ) : null}
        </>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {removeAction}
            {installAction}
          </div>
          <Button size="sm" variant="ghost" onPress={onClose}>
            {t('common.close')}
          </Button>
        </div>
      }
    >
      <InspectorBlock title={t('common.description')}>
        {entry.description ? (
          <Markdown source={entry.description} />
        ) : (
          <p className="text-sm italic text-muted">
            {locale === 'zh-CN' ? '暂无插件描述。' : 'No description provided.'}
          </p>
        )}
      </InspectorBlock>

      <InspectorBlock title={locale === 'zh-CN' ? '元数据' : 'Metadata'}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {meta.map((item) => (
            <div key={item.label} className="min-w-0 rounded-xl border border-border bg-surface-secondary/50 px-3 py-2">
              <div className="text-[10px] tracking-wide text-muted uppercase">{item.label}</div>
              <div className="mt-0.5 truncate text-xs font-medium text-foreground">{item.value}</div>
            </div>
          ))}
        </div>
      </InspectorBlock>

      {provided.length + requiredServices.length + optionalServices.length > 0 ? (
        <InspectorBlock title={t('plugins.services')}>
          <div className="space-y-2">
            {provided.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted">{locale === 'zh-CN' ? '提供' : 'Provides'}</span>
                {provided.map((service) => (
                  <ToneChip key={`p-${service}`} tone="success">
                    {service}
                  </ToneChip>
                ))}
              </div>
            ) : null}
            {requiredServices.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted">{t('plugins.requiredServices')}</span>
                {requiredServices.map((service) => (
                  <ToneChip key={`r-${service}`} tone="warning">
                    {service}
                  </ToneChip>
                ))}
              </div>
            ) : null}
            {optionalServices.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted">{t('plugins.optionalServices')}</span>
                {optionalServices.map((service) => (
                  <ToneChip key={`o-${service}`} tone="neutral">
                    {service}
                  </ToneChip>
                ))}
              </div>
            ) : null}
          </div>
        </InspectorBlock>
      ) : null}

      {keywords.length ? (
        <InspectorBlock title={locale === 'zh-CN' ? '关键词' : 'Keywords'}>
          <div className="flex flex-wrap items-center gap-1.5">
            {keywords.slice(0, 24).map((keyword) => (
              <ToneChip key={keyword} tone="neutral">
                #{keyword}
              </ToneChip>
            ))}
          </div>
        </InspectorBlock>
      ) : null}

      {links.length ? (
        <InspectorBlock title={t('market.links')}>
          <div className="flex flex-wrap items-center gap-2">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-secondary px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-accent/40 hover:text-accent"
              >
                <ExternalLink size={12} />
                {link.label}
              </a>
            ))}
          </div>
        </InspectorBlock>
      ) : null}
    </Inspector>
  )
}

/* -------------------------------------------------------------------------- */
/* Installed packages helpers                                                 */
/* -------------------------------------------------------------------------- */

interface InstalledEntry {
  name: string
  pkg: PackageData
  shortname: string
  description: string
  version?: string
  status: 'active' | 'disabled' | 'failed'
  configPath?: string
  entry: MarketEntry
}

/**
 * Build a minimal market entry from a locally installed package that is missing
 * from the registry payload (private packages, local workspace packages, …) so
 * the same inspector can still render it.
 */
function entryFromPackage(
  name: string,
  pkg: PackageData,
  localize: (value: any) => string,
  locale: Locale,
  dependency?: DependencyInfo,
): MarketEntry {
  const short = pkg.shortname || shortName(name) || name
  const version = pkg.package?.version ?? dependency?.resolved
  const description = localize(pkg.manifest?.description) || localize(pkg.package?.description) || ''
  const category = pkg.manifest?.category || 'other'
  const license = typeof pkg.package.license === 'string' ? pkg.package.license : undefined
  const object: MarketSearchObject = {
    shortname: short,
    package: pkg.package,
    manifest: pkg.manifest,
    category: pkg.manifest?.category,
    license,
    verified: false,
  }
  return {
    name,
    shortname: short,
    object,
    description,
    category,
    latest: version,
    current: dependency?.resolved ?? version,
    request: dependency?.request,
    installed: true,
    outdated: false,
    searchText: [name, short, description, category, categoryLabel(category, locale)].join(' ').toLowerCase(),
  }
}

/* -------------------------------------------------------------------------- */
/* Install / remove modal                                                     */
/* -------------------------------------------------------------------------- */

interface InstallModalProps {
  target: InstallTarget | null
  versionChoice: VersionChoice
  connected: boolean
  pending: boolean
  onVersionChoice(choice: VersionChoice): void
  onClose(): void
  onConfirm(): void
}

function InstallModal({
  target,
  versionChoice,
  connected,
  pending,
  onVersionChoice,
  onClose,
  onConfirm,
}: InstallModalProps) {
  const { t, locale } = useI18n()
  const options: Array<{ id: VersionChoice; label: string; value: string }> = []
  if (target) {
    if (target.latest) {
      options.push({
        id: 'latest',
        label: t('market.latestVersion', { version: target.latest }),
        value: target.latest,
      })
    }
    if (target.request && target.request !== target.latest) {
      options.push({ id: 'request', label: t('market.depsRequest'), value: target.request })
    }
  }
  const effectiveVersion =
    (versionChoice === 'request' ? target?.request : target?.latest) ?? target?.latest ?? target?.request
  const uninstall = target?.mode === 'uninstall'
  const heading = uninstall ? t('market.remove') : target?.mode === 'update' ? t('market.update') : t('market.installTitle')
  const description = uninstall
    ? t('market.uninstallConfirm', { name: target?.name ?? '' })
    : t('market.installDesc', { name: target?.name ?? '' })

  return (
    <Modal.Backdrop isOpen={!!target} onOpenChange={(open) => !open && !pending && onClose()}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-[440px]">
          <Modal.CloseTrigger />
          {target ? (
            <>
              <Modal.Header>
                <Modal.Icon
                  className={cn(
                    'flex items-center justify-center rounded-xl',
                    uninstall ? 'bg-rose-500/10 text-rose-500' : 'bg-accent/10 text-accent',
                  )}
                >
                  {uninstall ? <Trash2 size={20} /> : <PackagePlus size={20} />}
                </Modal.Icon>
                <Modal.Heading>{heading}</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <p className="text-sm text-muted">{description}</p>
                {!uninstall && options.length ? (
                  <div className="mt-4 space-y-2">
                    <div className="text-xs font-medium text-muted">{t('market.version')}</div>
                    {options.map((option) => {
                      const active = versionChoice === option.id
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => onVersionChoice(option.id)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors',
                            active ? 'border-accent bg-accent/5' : 'border-border hover:bg-foreground/5',
                          )}
                        >
                          <span className="text-sm text-foreground">{option.label}</span>
                          <span className="flex items-center gap-2">
                            <span className="wc-mono text-xs text-muted">{option.value}</span>
                            {active ? <Check size={15} className="text-accent" /> : null}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : null}
                {!uninstall && target.current ? (
                  <p className="mt-3 text-[11px] text-muted">{t('market.installedVersion', { version: target.current })}</p>
                ) : null}
                {pending ? (
                  <p className="mt-3 text-[11px] text-accent">
                    {locale === 'zh-CN' ? '操作进行中，请稍候…' : 'Working, please wait…'}
                  </p>
                ) : null}
              </Modal.Body>
              <Modal.Footer>
                <Button size="sm" variant="ghost" isDisabled={pending} onPress={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button
                  size="sm"
                  variant={uninstall ? 'danger' : 'primary'}
                  isDisabled={!connected || (!uninstall && !effectiveVersion)}
                  isPending={pending}
                  onPress={onConfirm}
                >
                  {uninstall
                    ? t('market.remove')
                    : target?.mode === 'update'
                      ? t('market.update')
                      : t('market.install')}
                </Button>
              </Modal.Footer>
            </>
          ) : null}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  )
}

/* -------------------------------------------------------------------------- */
/* Dependencies panel                                                         */
/* -------------------------------------------------------------------------- */

interface DependenciesPanelProps {
  dependencies: DependenciesPayload | null | undefined
  connected: boolean
  pending: string[] | null
  onAskInstall(name: string): void
  onAskRemove(name: string): void
  onAskUpdateAll(updates: Record<string, string>): void
}

function DependenciesPanel({
  dependencies,
  connected,
  pending,
  onAskInstall,
  onAskRemove,
  onAskUpdateAll,
}: DependenciesPanelProps) {
  const { t, locale } = useI18n()
  const [keyword, setKeyword] = useState('')
  const deps = dependencies ?? EMPTY_DEPENDENCIES
  const busy = pending !== null
  const isRowPending = (name: string) => pending?.includes(name) ?? false

  const updates = useMemo(() => {
    const result: Record<string, string> = {}
    for (const [name, info] of Object.entries(deps)) {
      if (info.latest && info.resolved && hasUpgrade(info.resolved, info.latest)) {
        result[name] = info.latest
      }
    }
    return result
  }, [deps])

  const rows = useMemo(() => {
    const query = keyword.trim().toLowerCase()
    return Object.entries(deps)
      .filter(([name]) => !query || name.toLowerCase().includes(query))
      .sort(([left], [right]) => left.localeCompare(right))
  }, [deps, keyword])

  function statusOf(name: string, info: DependencyInfo): { label: string; tone: Tone } {
    if (info.pending || isRowPending(name)) return { label: t('market.depsPending'), tone: 'info' }
    if (info.invalid) return { label: t('market.depsInvalid'), tone: 'danger' }
    if (!info.resolved) return { label: t('market.depsMissing'), tone: 'neutral' }
    if (hasUpgrade(info.resolved, info.latest)) return { label: t('market.depsOutdated'), tone: 'warning' }
    return { label: t('market.depsUpToDate'), tone: 'success' }
  }

  if (dependencies === null) {
    return (
      <Section title={t('market.deps')} description={t('market.depsHint')}>
        <Notice title={t('market.depsUnavailable')} description={t('market.depsUnavailableHint')} />
      </Section>
    )
  }
  if (dependencies === undefined) {
    return (
      <Section title={t('market.deps')} description={t('market.depsHint')}>
        <LoadingState label={t('market.loading')} />
      </Section>
    )
  }

  const updateCount = Object.keys(updates).length

  return (
    <Section
      title={t('market.deps')}
      description={t('market.depsHint')}
      actions={
        <Button
          size="sm"
          variant="secondary"
          isDisabled={!connected || busy || updateCount === 0}
          onPress={() => onAskUpdateAll(updates)}
        >
          <RefreshCw size={14} />
          {t('market.updateAll')}
          {updateCount > 0 ? <span className="text-muted">({updateCount})</span> : null}
        </Button>
      }
      padded={false}
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <SearchField
          value={keyword}
          onChange={setKeyword}
          aria-label={t('common.search')}
          className="w-full sm:w-64"
          variant="secondary"
        >
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={locale === 'zh-CN' ? '搜索依赖…' : 'Search dependencies…'} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <span className="text-xs text-muted">
          {locale === 'zh-CN' ? `${formatNumber(rows.length)} 个依赖` : `${formatNumber(rows.length)} dependencies`}
        </span>
        {busy ? (
          <span className="flex items-center gap-1.5 text-xs text-accent">
            <LoaderCircle size={13} className="animate-spin" />
            {t('market.processing')}
          </span>
        ) : null}
      </div>

      <div className="hidden items-center gap-3 border-b border-border/60 px-4 py-2 text-[11px] font-medium tracking-wide text-muted uppercase md:grid md:grid-cols-[minmax(0,2.2fr)_repeat(3,minmax(0,1fr))_auto_auto]">
        <span>{t('market.depsName')}</span>
        <span>{t('market.depsRequest')}</span>
        <span>{t('market.depsResolved')}</span>
        <span>{t('market.depsLatest')}</span>
        <span>{t('market.depsStatus')}</span>
        <span className="text-right">{t('common.actions')}</span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={Object.keys(deps).length ? (locale === 'zh-CN' ? '没有匹配的依赖' : 'No matching dependencies') : t('market.noDeps')}
          description={Object.keys(deps).length ? t('market.depsHint') : undefined}
          icon={Package}
          className="py-10"
        />
      ) : (
        <div className="divide-y divide-border/60">
          {rows.map(([name, info]) => {
            const status = statusOf(name, info)
            const rowBusy = isRowPending(name)
            const canUpdate = hasUpgrade(info.resolved, info.latest)
            const canInstall = !info.resolved && !!info.latest
            const actionLabel = canUpdate ? t('market.update') : t('market.install')
            return (
              <div
                key={name}
                className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-foreground/[0.02] md:grid md:grid-cols-[minmax(0,2.2fr)_repeat(3,minmax(0,1fr))_auto_auto] md:items-center md:gap-3"
              >
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <Package size={14} className="shrink-0 text-muted" />
                    <span className="wc-mono truncate text-sm font-medium text-foreground">{name}</span>
                    {info.optional ? <ToneChip tone="neutral">{t('common.optional')}</ToneChip> : null}
                    {info.pending || rowBusy ? (
                      <ToneChip tone="info">
                        <LoaderCircle size={10} className="animate-spin" />
                        {t('market.pending')}
                      </ToneChip>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted md:hidden">
                    <span>
                      {t('market.depsRequest')} <span className="wc-mono">{info.request || '—'}</span>
                    </span>
                    <span>
                      {t('market.depsResolved')} <span className="wc-mono">{info.resolved || '—'}</span>
                    </span>
                    <span>
                      {t('market.depsLatest')} <span className="wc-mono">{info.latest || '—'}</span>
                    </span>
                    <ToneChip tone={status.tone}>{status.label}</ToneChip>
                  </div>
                </div>

                <div className="wc-mono hidden truncate text-xs text-muted md:block">{info.request || '—'}</div>
                <div className="wc-mono hidden truncate text-xs text-foreground/80 md:block">
                  {info.resolved || <span className="text-muted">{t('market.depsMissing')}</span>}
                </div>
                <div className="wc-mono hidden truncate text-xs text-muted md:block">{info.latest || '—'}</div>
                <div className="hidden md:block">
                  <ToneChip tone={status.tone}>{status.label}</ToneChip>
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  {canUpdate || canInstall ? (
                    <Button
                      size="sm"
                      variant={canUpdate ? 'primary' : 'secondary'}
                      isDisabled={!connected || busy}
                      isPending={rowBusy}
                      onPress={() => onAskInstall(name)}
                    >
                      {canUpdate ? <Download size={13} /> : <PackagePlus size={13} />}
                      {actionLabel}
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" isDisabled>
                      {t('market.depsUpToDate')}
                    </Button>
                  )}
                  <Tooltip>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      aria-label={t('market.remove')}
                      isDisabled={!connected || busy}
                      onPress={() => onAskRemove(name)}
                    >
                      <Trash2 size={14} />
                    </Button>
                    <Tooltip.Content>{t('market.remove')}</Tooltip.Content>
                  </Tooltip>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Section>
  )
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function MarketPage() {
  const { t, localize, locale } = useI18n()
  const connected = useConnected()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const marketPayload = useService<MarketPayload | null>('market')
  const packagesService = useService<Record<string, PackageData> | null>('packages')
  const dependencies = useService<DependenciesPayload | null>('dependencies')
  const config = useService<LoaderConfig | null>('config')

  const [patched, setPatched] = useState<Record<string, MarketSearchObject>>({})
  const [live, setLive] = useState<LiveProgress | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [installedQuery, setInstalledQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [installedOnly, setInstalledOnly] = useState(false)
  const [sort, setSort] = useState<SortKey>('default')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [refreshing, setRefreshing] = useState(false)
  const [pending, setPending] = useState<string[] | null>(null)
  const [installTarget, setInstallTarget] = useState<InstallTarget | null>(null)
  const [versionChoice, setVersionChoice] = useState<VersionChoice>('latest')
  const [bulkUpdates, setBulkUpdates] = useState<Record<string, string> | null>(null)

  const query = useDebouncedValue(searchInput, 150)
  const packagesMap = packagesService ?? EMPTY_PACKAGES
  const dependenciesMap = dependencies ?? EMPTY_DEPENDENCIES
  const busy = pending !== null

  /* ------------------------------ deep links ------------------------------- */

  const tabParam = searchParams.get('tab')
  const tab: TabKey = tabParam === 'installed' || tabParam === 'deps' ? tabParam : 'discover'
  const pkgName = searchParams.get('pkg')

  const updateParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          mutate(next)
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const setTab = useCallback(
    (key: TabKey) => {
      updateParams((next) => {
        if (key === 'discover') next.delete('tab')
        else next.set('tab', key)
        next.delete('pkg')
      })
    },
    [updateParams],
  )

  const openDetails = useCallback(
    (name: string) => {
      updateParams((next) => next.set('pkg', name))
    },
    [updateParams],
  )

  const closeDetails = useCallback(() => {
    updateParams((next) => next.delete('pkg'))
  }, [updateParams])

  /* ---------------------------- live patch stream --------------------------- */

  const handleMarketPatch = useCallback((patch: MarketPatch) => {
    if (!patch || typeof patch !== 'object') return
    if (patch.data && typeof patch.data === 'object') {
      setPatched((previous) => ({ ...previous, ...patch.data }))
    }
    setLive({ total: patch.total, progress: patch.progress, failed: patch.failed })
  }, [])

  const handleStorePatch = useCallback((body: { key?: string; value?: unknown } | null) => {
    if (!body || body.key !== 'market' || !body.value || typeof body.value !== 'object') return
    const value = body.value as Partial<MarketPatch>
    if (value.data && typeof value.data === 'object') {
      setPatched((previous) => ({ ...previous, ...value.data }))
    }
    setLive((previous) => ({
      total: typeof value.total === 'number' ? value.total : previous?.total,
      progress: typeof value.progress === 'number' ? value.progress : previous?.progress,
      failed: typeof value.failed === 'number' ? value.failed : previous?.failed,
    }))
  }, [])

  useServerEvent('market/patch', handleMarketPatch)
  useServerEvent('patch', handleStorePatch)

  /* ------------------------------- derived data ----------------------------- */

  const dataMap = useMemo<Record<string, MarketSearchObject>>(() => {
    const base = marketPayload?.data ?? {}
    if (!Object.keys(patched).length) return base
    return { ...base, ...patched }
  }, [marketPayload?.data, patched])

  const allEntries = useMemo<MarketEntry[]>(() => {
    const result: MarketEntry[] = []
    for (const [name, object] of Object.entries(dataMap)) {
      if (!object || !object.package) continue
      const installedPackage = packagesMap[name]
      const dependency = dependenciesMap[name]
      const current = installedPackage?.package?.version ?? dependency?.resolved
      const latest = latestVersionOf(object) ?? dependency?.latest
      const categoryValue = object.category || object.manifest?.category || 'other'
      const description = localize(object.manifest?.description) || localize(object.package.description) || ''
      const keywords = (object.package.keywords ?? []).filter(
        (keyword): keyword is string => typeof keyword === 'string',
      )
      const short = object.shortname || shortName(name)
      result.push({
        name,
        shortname: short,
        object,
        description,
        category: categoryValue,
        latest,
        current,
        request: dependency?.request,
        installed: !!installedPackage || !!dependency,
        outdated: hasUpgrade(current, latest),
        searchText: [name, short, description, categoryValue, categoryLabel(categoryValue, locale), ...keywords]
          .join(' ')
          .toLowerCase(),
      })
    }
    return result
  }, [dataMap, packagesMap, dependenciesMap, localize, locale])

  const total = live?.total ?? marketPayload?.total ?? 0
  const progress = live?.progress ?? marketPayload?.progress ?? 0
  const failed = live?.failed ?? marketPayload?.failed ?? 0
  const scanning = total > 0 && progress > 0 && progress < total
  const scanRatio = total > 0 ? progress / total : 0

  // A completed full payload supersedes the incremental progress stream.
  useEffect(() => {
    if (!marketPayload) return
    if (marketPayload.total > 0 && marketPayload.progress >= marketPayload.total) setLive(null)
  }, [marketPayload])

  const categories = useMemo(() => {
    const discovered = new Set<string>()
    for (const entry of allEntries) discovered.add(entry.category)
    const ordered = CATEGORY_ORDER.filter((item) => discovered.has(item))
    const extra = Array.from(discovered)
      .filter((item) => !CATEGORY_ORDER.includes(item))
      .sort((left, right) => left.localeCompare(right))
    return ['all', ...ordered, ...extra]
  }, [allEntries])

  useEffect(() => {
    if (category !== 'all' && !categories.includes(category)) setCategory('all')
  }, [categories, category])

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const result = allEntries.filter((entry) => {
      if (installedOnly && !entry.installed) return false
      if (category !== 'all' && entry.category !== category) return false
      if (tokens.length && !tokens.every((token) => entry.searchText.includes(token))) return false
      return true
    })
    result.sort((left, right) => {
      if (sort === 'name') return (left.shortname || left.name).localeCompare(right.shortname || right.name)
      if (sort === 'downloads') {
        return (right.object.downloads?.lastMonth ?? 0) - (left.object.downloads?.lastMonth ?? 0)
      }
      if (sort === 'updated') {
        return (right.object.updatedAt ?? '').localeCompare(left.object.updatedAt ?? '')
      }
      return (
        (right.object.searchScore ?? 0) - (left.object.searchScore ?? 0) ||
        (right.object.downloads?.lastMonth ?? 0) - (left.object.downloads?.lastMonth ?? 0) ||
        (left.shortname || left.name).localeCompare(right.shortname || right.name)
      )
    })
    return result
  }, [allEntries, installedOnly, category, query, sort])

  const visibleEntries = useMemo(() => filtered.slice(0, visible), [filtered, visible])

  useEffect(() => {
    setVisible(PAGE_SIZE)
  }, [query, category, installedOnly, sort])

  /* --------------------------- installed packages -------------------------- */

  const plugins = useMemo(() => processPlugins(config), [config])

  /** Resolve a package name / shortname to the first config node path. */
  const configPaths = useMemo(() => {
    const map: Record<string, string> = {}
    for (const node of plugins.data) {
      if (node.group) continue
      if (node.name && !(node.name in map)) map[node.name] = node.path
      const fullname = getFullName(node, packagesMap)
      if (fullname && !(fullname in map)) map[fullname] = node.path
    }
    return map
  }, [plugins, packagesMap])

  const installedEntries = useMemo<InstalledEntry[]>(() => {
    const result: InstalledEntry[] = []
    for (const [name, pkg] of Object.entries(packagesMap)) {
      // Ignore the pseudo root entry and anything without a package manifest.
      if (!name || !pkg || pkg.name === '' || !pkg.package) continue
      const short = pkg.shortname || shortName(name) || name
      const description = localize(pkg.manifest?.description) || localize(pkg.package?.description) || ''
      const statusValue: InstalledEntry['status'] = pkg.runtime?.failed
        ? 'failed'
        : pkg.runtime?.id
          ? 'active'
          : 'disabled'
      const existing = allEntries.find((entry) => entry.name === name)
      result.push({
        name,
        pkg,
        shortname: short,
        description,
        version: pkg.package?.version,
        status: statusValue,
        configPath: configPaths[name] ?? configPaths[short],
        entry: existing ?? entryFromPackage(name, pkg, localize, locale, dependenciesMap[name]),
      })
    }
    result.sort((left, right) => (left.shortname || left.name).localeCompare(right.shortname || right.name))
    return result
  }, [packagesMap, allEntries, configPaths, dependenciesMap, localize, locale])

  const installedFiltered = useMemo(() => {
    const keyword = installedQuery.trim().toLowerCase()
    if (!keyword) return installedEntries
    return installedEntries.filter((item) =>
      [item.name, item.shortname, item.description].join(' ').toLowerCase().includes(keyword),
    )
  }, [installedEntries, installedQuery])

  const detailEntry = useMemo<MarketEntry | null>(() => {
    if (!pkgName) return null
    const existing = allEntries.find((entry) => entry.name === pkgName)
    if (existing) return existing
    const pkg = packagesMap[pkgName]
    if (!pkg) return null
    return entryFromPackage(pkgName, pkg, localize, locale, dependenciesMap[pkgName])
  }, [pkgName, allEntries, packagesMap, dependenciesMap, localize, locale])

  const detailConfigPath = detailEntry
    ? configPaths[detailEntry.name] ?? configPaths[detailEntry.shortname] ?? undefined
    : undefined

  /* --------------------------------- actions -------------------------------- */

  const runInstall = useCallback(
    async (deps: Record<string, string | null>): Promise<boolean> => {
      const names = Object.keys(deps)
      if (!names.length) return false
      setPending(names)
      try {
        const code = await marketApi.install(deps)
        if (code === 0) {
          notify.success(t('market.installSuccess'))
          return true
        }
        notify.error(
          t('market.installFailed'),
          new Error(locale === 'zh-CN' ? `安装进程退出码 ${code}` : `Installer exited with code ${code}`),
        )
        return false
      } catch (error) {
        notify.error(t('market.installFailed'), error)
        return false
      } finally {
        setPending(null)
      }
    },
    [t, locale],
  )

  function askInstall(entry: MarketEntry, mode?: 'install' | 'update') {
    closeDetails()
    setInstallTarget({
      name: entry.name,
      mode: mode ?? (entry.installed ? 'update' : 'install'),
      latest: entry.latest,
      current: entry.current,
      request: entry.request,
    })
    setVersionChoice(entry.latest ? 'latest' : 'request')
  }

  function askRemove(name: string, current?: string, latest?: string) {
    closeDetails()
    setInstallTarget({ name, mode: 'uninstall', current, latest })
    setVersionChoice('latest')
  }

  function askDependency(name: string) {
    const dependency = dependenciesMap[name]
    setInstallTarget({
      name,
      mode: dependency?.resolved ? 'update' : 'install',
      latest: dependency?.latest,
      current: dependency?.resolved,
      request: dependency?.request,
    })
    setVersionChoice(dependency?.latest ? 'latest' : 'request')
  }

  async function confirmInstall() {
    if (!installTarget) return
    const target = installTarget
    let version: string | null = null
    if (target.mode !== 'uninstall') {
      const chosen =
        (versionChoice === 'request' ? target.request : target.latest) ?? target.latest ?? target.request
      if (!chosen) return
      version = chosen
    }
    const ok = await runInstall({ [target.name]: version })
    if (ok) setInstallTarget(null)
  }

  async function confirmBulkUpdate() {
    if (!bulkUpdates) return
    const ok = await runInstall(bulkUpdates)
    if (ok) setBulkUpdates(null)
  }

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await marketApi.refresh()
      setPatched({})
      setLive(null)
      notify.info(locale === 'zh-CN' ? '已开始重新扫描插件市场' : 'Rescanning the plugin market…')
    } catch (error) {
      notify.error(t('market.failed'), error)
    } finally {
      setRefreshing(false)
    }
  }

  function resetFilters() {
    setSearchInput('')
    setCategory('all')
    setInstalledOnly(false)
    setSort('default')
  }

  /** Open the plugin configuration inspector, falling back to the plugin list. */
  function openConfig(path?: string) {
    navigate(path ? `/plugins?plugin=${encodeURIComponent(path)}` : '/plugins')
  }

  /* --------------------------------- render --------------------------------- */

  const liveHandlers = useRef<Record<string, any>>({})
  liveHandlers.current = { openDetails, askInstall, askRemove }
  const cardHandlers = useMemo(
    () => ({
      details: (entry: MarketEntry) => liveHandlers.current.openDetails(entry.name),
      install: (entry: MarketEntry) => liveHandlers.current.askInstall(entry),
      remove: (entry: MarketEntry) => liveHandlers.current.askRemove(entry.name, entry.current, entry.latest),
    }),
    [],
  )

  const filtersActive = !!query.trim() || category !== 'all' || installedOnly
  const loadMoreLabel =
    locale === 'zh-CN'
      ? `加载更多（剩余 ${formatNumber(filtered.length - visible)}）`
      : `Load more (${formatNumber(filtered.length - visible)} remaining)`

  function renderAuthNotice() {
    return (
      <div className="rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
        <Notice
          title={locale === 'zh-CN' ? '需要登录才能访问插件市场' : 'Sign in to access the market'}
          description={
            locale === 'zh-CN'
              ? '插件市场数据受权限保护，请使用管理员账户登录后重试。'
              : 'Market data is protected. Sign in with an administrator account and try again.'
          }
        />
      </div>
    )
  }

  function renderMarketResults() {
    if (marketPayload === null && !allEntries.length) {
      return renderAuthNotice()
    }

    if (!allEntries.length) {
      if (marketPayload === undefined) {
        return (
          <div className="rounded-2xl border border-border bg-surface/80 px-6 py-10 shadow-sm backdrop-blur">
            <LoadingState label={t('market.loading')} className="py-6" />
            <p className="text-center text-xs text-muted">{t('market.loadingHint')}</p>
            {scanning ? (
              <div className="mx-auto mt-5 max-w-md">
                <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                  <span>{t('market.progress', { done: formatNumber(progress), total: formatNumber(total) })}</span>
                  {failed > 0 ? (
                    <span className="text-amber-600 dark:text-amber-400">
                      {locale === 'zh-CN' ? `失败 ${formatNumber(failed)}` : `${formatNumber(failed)} failed`}
                    </span>
                  ) : null}
                </div>
                <MiniProgress value={scanRatio} />
              </div>
            ) : null}
          </div>
        )
      }
      if (failed > 0 || total === 0) {
        return (
          <div className="rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
            <ErrorState
              title={t('market.failed')}
              description={t('market.failedHint')}
              onRetry={() => void handleRefresh()}
            />
          </div>
        )
      }
      if (scanning) {
        return (
          <div className="rounded-2xl border border-border bg-surface/80 px-6 py-10 shadow-sm backdrop-blur">
            <LoadingState label={t('market.loading')} className="py-6" />
            <div className="mx-auto mt-2 max-w-md">
              <MiniProgress value={scanRatio} />
            </div>
          </div>
        )
      }
      return (
        <div className="rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
          <EmptyState
            title={t('market.empty')}
            description={t('market.emptyHint')}
            icon={Boxes}
            action={
              <Button size="sm" variant="secondary" onPress={() => void handleRefresh()}>
                <RefreshCw size={14} />
                {t('common.refresh')}
              </Button>
            }
          />
        </div>
      )
    }

    return (
      <>
        {failed > 0 && !scanning ? (
          <div className="mb-4">
            <Notice
              title={t('market.failed')}
              description={`${t('market.failedHint')} · ${locale === 'zh-CN' ? `${formatNumber(failed)}/${formatNumber(total)} 个包扫描失败` : `${formatNumber(failed)}/${formatNumber(total)} packages failed`}`}
              action={
                <Button size="sm" variant="secondary" isDisabled={!connected || refreshing} onPress={() => void handleRefresh()}>
                  <RefreshCw size={14} />
                  {t('common.retry')}
                </Button>
              }
            />
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
            <EmptyState
              title={t('market.empty')}
              description={t('market.emptyHint')}
              icon={Boxes}
              action={
                filtersActive ? (
                  <Button size="sm" variant="secondary" onPress={resetFilters}>
                    {t('common.reset')}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleEntries.map((entry, index) => (
                <MarketCard
                  key={entry.name}
                  entry={entry}
                  index={index}
                  busy={busy}
                  actionsDisabled={!connected}
                  onDetails={cardHandlers.details}
                  onInstall={cardHandlers.install}
                  onRemove={cardHandlers.remove}
                />
              ))}
            </div>
            {filtered.length > visible ? (
              <div className="mt-6 flex flex-col items-center gap-2">
                <Button size="sm" variant="secondary" onPress={() => setVisible((value) => value + PAGE_SIZE)}>
                  <ChevronDown size={15} />
                  {loadMoreLabel}
                </Button>
                <span className="text-[11px] text-muted">
                  {formatNumber(Math.min(visible, filtered.length))} / {formatNumber(filtered.length)}
                </span>
              </div>
            ) : (
              <div className="mt-6 text-center text-[11px] text-muted">
                {locale === 'zh-CN' ? `已显示全部 ${formatNumber(filtered.length)} 个插件` : `All ${formatNumber(filtered.length)} plugins shown`}
              </div>
            )}
          </>
        )}
      </>
    )
  }

  function renderInstalled() {
    if (packagesService === undefined) {
      return (
        <div className="rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
          <LoadingState label={t('market.loading')} />
        </div>
      )
    }
    if (packagesService === null) {
      return renderAuthNotice()
    }
    if (!installedEntries.length) {
      return (
        <div className="rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
          <EmptyState title={t('market.installedEmpty')} description={t('market.installedHint')} icon={Package} />
        </div>
      )
    }

    return (
      <div className="overflow-hidden rounded-2xl border border-border bg-surface/80 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <SearchField
            value={installedQuery}
            onChange={setInstalledQuery}
            aria-label={t('common.search')}
            className="w-full sm:w-64"
            variant="secondary"
          >
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input placeholder={locale === 'zh-CN' ? '搜索已安装插件…' : 'Search installed plugins…'} />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
          <span className="text-xs text-muted">
            {locale === 'zh-CN'
              ? `${formatNumber(installedFiltered.length)} 个已安装插件`
              : `${formatNumber(installedFiltered.length)} installed packages`}
          </span>
          <span className="ms-auto hidden text-[11px] text-muted lg:inline">{t('market.installedHint')}</span>
        </div>

        {installedFiltered.length === 0 ? (
          <EmptyState title={t('market.empty')} description={t('market.emptyHint')} icon={Package} className="py-10" />
        ) : (
          <div className="divide-y divide-border/60">
            {installedFiltered.map((item) => {
              const tone = item.status === 'active' ? 'success' : item.status === 'failed' ? 'danger' : 'neutral'
              const statusLabel =
                item.status === 'active'
                  ? t('plugins.status.active')
                  : item.status === 'failed'
                    ? t('plugins.status.failed')
                    : t('plugins.status.disabled')
              return (
                <div
                  key={item.name}
                  className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-foreground/[0.02] sm:flex-row sm:items-center"
                >
                  <PluginIcon pkg={item.pkg} name={item.shortname} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-foreground">{item.shortname || item.name}</span>
                      {item.version ? <ToneChip tone="neutral">v{item.version}</ToneChip> : null}
                      <ToneChip tone={tone}>{statusLabel}</ToneChip>
                    </div>
                    <div className="wc-mono mt-0.5 truncate text-[11px] text-muted">{item.name}</div>
                    <p className="mt-1 line-clamp-1 text-xs text-muted">
                      {item.description || (
                        <span className="italic text-muted/60">
                          {locale === 'zh-CN' ? '暂无插件描述。' : 'No description provided.'}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <Button size="sm" variant="ghost" onPress={() => openDetails(item.name)}>
                      <ArrowUpRight size={13} />
                      {t('market.viewDetails')}
                    </Button>
                    <Button size="sm" variant="secondary" onPress={() => openConfig(item.configPath)}>
                      <Settings size={13} />
                      {locale === 'zh-CN' ? '打开配置' : 'Open config'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-soft"
                      isDisabled={busy || !connected}
                      onPress={() => askRemove(item.name, item.version, item.entry.latest)}
                    >
                      <Trash2 size={13} />
                      {t('common.uninstall')}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title={t('market.title')}
        subtitle={t('market.subtitle')}
        actions={
          <>
            {total > 0 ? (
              <ToneChip tone={scanning ? 'info' : 'neutral'}>
                {scanning
                  ? t('market.progress', { done: formatNumber(progress), total: formatNumber(total) })
                  : t('market.total', { n: formatNumber(total) })}
              </ToneChip>
            ) : null}
            {failed > 0 ? (
              <ToneChip tone="warning">
                {locale === 'zh-CN' ? `失败 ${formatNumber(failed)}` : `${formatNumber(failed)} failed`}
              </ToneChip>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              isDisabled={!connected}
              isPending={refreshing}
              onPress={() => void handleRefresh()}
            >
              <RefreshCw size={15} />
              {t('common.refresh')}
            </Button>
          </>
        }
      />

      <Tabs selectedKey={tab} onSelectionChange={(key) => setTab(String(key) as TabKey)} className="w-full">
        <Tabs.ListContainer>
          <Tabs.List aria-label={t('market.title')}>
            <Tabs.Tab id="discover">
              <Store size={14} />
              {t('market.tab.discover')}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="installed">
              <Package size={14} />
              {t('market.tab.installed')}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="deps">
              <Layers size={14} />
              {t('market.deps')}
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="discover" className="pt-4">
          {marketPayload === null && !allEntries.length ? (
            renderMarketResults()
          ) : (
            <>
              <MarketToolbar
                searchValue={searchInput}
                onSearchChange={setSearchInput}
                category={category}
                categories={categories}
                onCategoryChange={setCategory}
                installedOnly={installedOnly}
                onToggleInstalled={() => setInstalledOnly((value) => !value)}
                sort={sort}
                onSortChange={setSort}
                shown={filtered.length}
                total={allEntries.length}
              />
              {scanning ? (
                <div className="mb-4 rounded-2xl border border-border bg-surface/80 p-3 shadow-sm backdrop-blur">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                    <span>{t('market.progress', { done: formatNumber(progress), total: formatNumber(total) })}</span>
                    {failed > 0 ? (
                      <span className="text-amber-600 dark:text-amber-400">
                        {locale === 'zh-CN' ? `失败 ${formatNumber(failed)}` : `${formatNumber(failed)} failed`}
                      </span>
                    ) : null}
                  </div>
                  <MiniProgress value={scanRatio} />
                </div>
              ) : null}
              {renderMarketResults()}
            </>
          )}
        </Tabs.Panel>

        <Tabs.Panel id="installed" className="pt-4">
          {renderInstalled()}
        </Tabs.Panel>

        <Tabs.Panel id="deps" className="pt-4">
          <DependenciesPanel
            dependencies={dependencies}
            connected={connected}
            pending={pending}
            onAskInstall={askDependency}
            onAskRemove={(name) => askRemove(name, dependenciesMap[name]?.resolved, dependenciesMap[name]?.latest)}
            onAskUpdateAll={(updates) => setBulkUpdates(updates)}
          />
        </Tabs.Panel>
      </Tabs>

      <PackageInspector
        open={!!pkgName}
        name={pkgName}
        entry={detailEntry}
        registry={marketPayload?.registry}
        busy={busy}
        connected={connected}
        onClose={closeDetails}
        onInstall={(mode) => {
          if (detailEntry) askInstall(detailEntry, mode)
        }}
        onRemove={() => {
          if (detailEntry) askRemove(detailEntry.name, detailEntry.current, detailEntry.latest)
        }}
        onOpenConfig={detailEntry?.installed ? () => openConfig(detailConfigPath) : undefined}
      />

      <InstallModal
        target={installTarget}
        versionChoice={versionChoice}
        connected={connected}
        pending={busy}
        onVersionChoice={setVersionChoice}
        onClose={() => setInstallTarget(null)}
        onConfirm={() => void confirmInstall()}
      />

      <Modal.Backdrop isOpen={!!bulkUpdates} onOpenChange={(open) => !open && !busy && setBulkUpdates(null)}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[440px]">
            <Modal.CloseTrigger />
            {bulkUpdates ? (
              <>
                <Modal.Header>
                  <Modal.Icon className="flex items-center justify-center rounded-xl bg-accent/10 text-accent">
                    <Download size={20} />
                  </Modal.Icon>
                  <Modal.Heading>{t('market.updateAll')}</Modal.Heading>
                </Modal.Header>
                <Modal.Body>
                  <p className="text-sm text-muted">
                    {locale === 'zh-CN'
                      ? `以下 ${formatNumber(Object.keys(bulkUpdates).length)} 个依赖将被更新到最新版本：`
                      : `${formatNumber(Object.keys(bulkUpdates).length)} dependencies will be updated to their latest versions:`}
                  </p>
                  <div className="mt-3 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                    {Object.entries(bulkUpdates).map(([name, version]) => (
                      <span
                        key={name}
                        className="wc-mono inline-flex items-center gap-1 rounded-md bg-foreground/5 px-2 py-0.5 text-[11px] text-muted"
                      >
                        {name}
                        <span className="text-accent">{version}</span>
                      </span>
                    ))}
                  </div>
                </Modal.Body>
                <Modal.Footer>
                  <Button size="sm" variant="ghost" isDisabled={busy} onPress={() => setBulkUpdates(null)}>
                    {t('common.cancel')}
                  </Button>
                  <Button size="sm" isDisabled={!connected} isPending={busy} onPress={() => void confirmBulkUpdate()}>
                    {t('market.update')}
                  </Button>
                </Modal.Footer>
              </>
            ) : null}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  )
}
