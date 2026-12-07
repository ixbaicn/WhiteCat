import { memo, useCallback, useDeferredValue, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Checkbox, Dropdown, Input, Label, Modal, Switch } from '@heroui/react'
import {
  ArrowRight,
  Boxes,
  CheckSquare,
  ChevronDown,
  Copy,
  FolderPlus,
  GripVertical,
  Layers,
  MoreHorizontal,
  PackagePlus,
  Pencil,
  Plug,
  Plus,
  SearchX,
  Settings,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useService } from '../lib/console'
import { manager } from '../lib/manager'
import { getEnvInfo, getFullName, getStatus, hasCoreDeps, processPlugins, type PluginHealth } from '../lib/plugin'
import type { PackageData, PluginTreeNode } from '../lib/types'
import { cn } from '../lib/utils'
import { notify } from '../lib/notify'
import { recordRecentPlugin } from '../lib/recent'
import { PluginIcon, PluginStatusDot } from '../components/plugin-icon'
import { Inspector } from '../components/inspector'
import { PluginInspector } from '../components/plugin-inspector'
import { EmptyState, ErrorState, HealthChip, LoadingState, PageHeader, ToneChip } from '../components/ui'

type Filter = 'all' | 'enabled' | 'disabled' | 'problem'
type SortKey = 'default' | 'name' | 'status'

interface DragInfo {
  path: string
  id: string
  parentPath: string
  name: string
}

interface CardProps {
  node: PluginTreeNode
  pkg?: PackageData
  health: PluginHealth
  services?: Record<string, any>
  selectionMode: boolean
  selected: boolean
  busy: boolean
  dragging: boolean
  onOpen(node: PluginTreeNode): void
  onToggle(enabled: boolean, node: PluginTreeNode): void
  onSelect(node: PluginTreeNode): void
  onDragStart(event: React.DragEvent, node: PluginTreeNode): void
  onDragEnd(): void
  onRename(node: PluginTreeNode): void
  onClone(node: PluginTreeNode): void
  onRemove(node: PluginTreeNode): void
}

const PluginCard = memo(function PluginCard({
  node,
  pkg,
  health,
  services,
  selectionMode,
  selected,
  busy,
  dragging,
  onOpen,
  onToggle,
  onSelect,
  onDragStart,
  onDragEnd,
  onRename,
  onClone,
  onRemove,
}: CardProps) {
  const { t, localize } = useI18n()
  const description = localize(pkg?.manifest?.description) || localize(pkg?.package?.description)
  const envInfo = useMemo(
    () => getEnvInfo(node, pkg?.package?.name ? { [pkg.package.name]: pkg } : {}, services),
    [node, pkg, services],
  )

  return (
    <article
      draggable={!busy}
      onDragStart={(event) => onDragStart(event, node)}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(node)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen(node)
        }
      }}
      role="button"
      tabIndex={0}
      className={cn(
        'wc-cv group relative flex cursor-pointer flex-col gap-3 rounded-2xl border bg-surface p-4 text-left shadow-sm transition-all duration-200',
        'hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/25',
        node.disabled ? 'border-dashed border-border opacity-90' : 'border-border',
        health === 'failed' && 'border-rose-500/40',
        selected && 'border-accent/60 ring-2 ring-accent/25',
        dragging && 'wc-drag-source',
        busy && 'pointer-events-none opacity-60',
      )}
    >
      <div className="flex items-start gap-3">
        {selectionMode ? (
          <span
            className="absolute start-3 top-3 z-10"
            onClick={(event) => {
              event.stopPropagation()
              onSelect(node)
            }}
          >
            <Checkbox isSelected={selected} aria-label={node.label || node.name}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
              </Checkbox.Content>
            </Checkbox>
          </span>
        ) : null}
        <span className={cn('shrink-0', selectionMode && 'ms-7')}>
          <PluginIcon pkg={pkg} name={node.name} size="md" />
        </span>
        <div className={cn('min-w-0 flex-1', selectionMode && 'ms-0')}>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onOpen(node)
              }}
              className="truncate text-sm font-semibold text-foreground hover:text-accent"
            >
              {node.label || node.name}
            </button>
            {pkg?.runtime?.forkable ? <ToneChip tone="accent">{t('plugins.forkBadge')}</ToneChip> : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
              <PluginStatusDot health={health} />
              {t(`plugins.status.${health === 'disposed' ? 'disposed' : health}` as any)}
            </span>
            {pkg?.package?.version ? <span className="wc-mono text-[10px] text-muted">v{pkg.package.version}</span> : null}
            {health === 'failed' ? (
              <ToneChip tone="danger">
                <TriangleAlert size={9} /> {t('plugins.status.failed')}
              </ToneChip>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5" onClick={(event) => event.stopPropagation()}>
          <Switch
            size="md"
            isSelected={!node.disabled}
            isDisabled={busy || hasCoreDeps(node)}
            onChange={(enabled) => void onToggle(enabled, node)}
            aria-label={node.disabled ? t('plugins.enable') : t('plugins.disable')}
          >
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
          <Dropdown>
            <Button isIconOnly size="sm" variant="ghost" aria-label={t('common.more')} className="rounded-xl">
              <MoreHorizontal size={15} />
            </Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(key) => {
                  if (key === 'open') onOpen(node)
                  if (key === 'rename') onRename(node)
                  if (key === 'clone') onClone(node)
                  if (key === 'remove') onRemove(node)
                }}
              >
                <Dropdown.Item id="open" textValue={t('plugins.openInspector')}>
                  <Settings size={14} />
                  <Label>{t('plugins.openInspector')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="rename" textValue={t('common.rename')}>
                  <Pencil size={14} />
                  <Label>{t('common.rename')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="clone" textValue={t('common.clone')}>
                  <Copy size={14} />
                  <Label>{t('common.clone')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="remove" textValue={t('common.remove')} variant="danger" isDisabled={hasCoreDeps(node)}>
                  <Trash2 size={14} />
                  <Label>{t('common.remove')}</Label>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </div>
      </div>

      <p className="line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed text-muted">
        {description || <span className="text-muted/50">—</span>}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[10px] text-muted">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="wc-mono truncate">#{node.path}</span>
          {envInfo.impl.slice(0, 1).map((service) => (
            <span key={service} className="rounded bg-foreground/5 px-1.5 py-0.5">
              {service}
            </span>
          ))}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-accent opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {t('plugins.openInspector')} <ArrowRight size={11} />
        </span>
      </div>

      {!selectionMode ? (
        <span className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 text-muted/0 transition-colors group-hover:text-muted/40">
          <GripVertical size={14} />
        </span>
      ) : null}
    </article>
  )
})

interface GroupLaneProps {
  node: PluginTreeNode
  packages: Record<string, PackageData>
  services?: Record<string, any>
  dropActive: boolean
  dragging: boolean
  children: React.ReactNode
  onDrop(): void
  onDragOver(): void
  onDragLeave(): void
  onToggle(enabled: boolean): void
  onAdd(): void
  onRename(): void
  onRemove(): void
  busy: boolean
}

function GroupLane({
  node,
  packages,
  dropActive,
  dragging,
  children,
  onDrop,
  onDragOver,
  onDragLeave,
  onToggle,
  onAdd,
  onRename,
  onRemove,
  busy,
}: GroupLaneProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(true)
  const health = getStatus(node, packages)
  const childCount = node.children?.length ?? 0

  return (
    <section
      onDragOver={(event) => {
        event.preventDefault()
        onDragOver()
      }}
      onDragLeave={onDragLeave}
      onDrop={(event) => {
        event.preventDefault()
        onDrop()
      }}
      className={cn(
        'rounded-2xl border border-border bg-surface-secondary/40 transition-colors',
        dropActive && 'wc-drop-zone',
        node.disabled && 'opacity-85',
      )}
    >
      <header className="flex flex-wrap items-center gap-2 px-4 py-3">
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex min-w-0 items-center gap-2 text-left">
          <ChevronDown size={15} className={cn('text-muted transition-transform', !open && '-rotate-90')} />
          <span className="flex size-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
            <Boxes size={15} />
          </span>
          <span className="truncate text-sm font-semibold text-foreground">{node.label || t('plugins.group')}</span>
          <span className="wc-mono hidden text-[10px] text-muted sm:inline">#{node.path}</span>
          <ToneChip tone="neutral">{childCount}</ToneChip>
          <HealthChip health={health} />
        </button>
        <div className="ms-auto flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
          <Switch
            size="md"
            isSelected={!node.disabled}
            isDisabled={busy}
            onChange={(enabled) => void onToggle(enabled)}
            aria-label={node.disabled ? t('plugins.enable') : t('plugins.disable')}
          >
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
          <Button size="sm" variant="ghost" onPress={onAdd}>
            <Plus size={13} /> {t('plugins.addPlugin')}
          </Button>
          <Dropdown>
            <Button isIconOnly size="sm" variant="ghost" aria-label={t('common.more')}>
              <MoreHorizontal size={15} />
            </Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(key) => {
                  if (key === 'add') onAdd()
                  if (key === 'rename') onRename()
                  if (key === 'remove') onRemove()
                }}
              >
                <Dropdown.Item id="add" textValue={t('plugins.addPlugin')}>
                  <Plus size={14} />
                  <Label>{t('plugins.addPlugin')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="rename" textValue={t('common.rename')}>
                  <Pencil size={14} />
                  <Label>{t('common.rename')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="remove" textValue={t('plugins.removeGroup')} variant="danger">
                  <Trash2 size={14} />
                  <Label>{t('plugins.removeGroup')}</Label>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </div>
      </header>
      {open ? (
        <div className="px-3 pb-3">
          {childCount ? (
            <div className="wc-card-grid">{children}</div>
          ) : (
            <button
              type="button"
              onClick={onAdd}
              className={cn(
                'flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-border px-4 py-7 text-xs text-muted transition-colors hover:border-accent/40 hover:text-foreground',
                dropActive && 'border-accent/60',
              )}
            >
              <Layers size={18} />
              {dropActive ? t('plugins.dropHere') : t('plugins.groupDropHint')}
              <span className="text-[10px] text-muted/70">{dragging ? t('plugins.groupDropHint') : t('plugins.groupEmptyHint')}</span>
            </button>
          )}
          {children}
        </div>
      ) : null}
      {!open && dragging ? (
        <div className="px-4 pb-3 text-[11px] text-muted">{t('plugins.groupDropHint')}</div>
      ) : null}
    </section>
  )
}

function AddPluginSheet({
  open,
  onOpenChange,
  packages,
  target,
  onAdded,
}: {
  open: boolean
  onOpenChange(open: boolean): void
  packages: Record<string, PackageData>
  target?: string
  onAdded(path: string): void
}) {
  const { t, localize } = useI18n()
  const [keyword, setKeyword] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const list = useMemo(() => {
    const lower = keyword.trim().toLowerCase()
    return Object.values(packages)
      .filter((pkg) => pkg.package?.name && pkg.name !== '')
      .filter((pkg) => !lower || `${pkg.package.name} ${pkg.shortname ?? ''} ${localize(pkg.manifest?.description)}`.toLowerCase().includes(lower))
      .sort((a, b) => (a.package.name ?? '').localeCompare(b.package.name ?? ''))
      .slice(0, 100)
  }, [packages, keyword, localize])

  async function add(pkg: PackageData) {
    if (!pkg.package.name) return
    setAdding(pkg.package.name)
    try {
      const short = pkg.shortname || pkg.package.name.replace(/(koishi-|^@koishijs\/)plugin-/, '')
      const ident = await manager.addPlugin(target ?? '', short, {})
      setKeyword('')
      onAdded(`${short}:${ident}`)
    } catch (error) {
      notify.error(t('common.add'), error)
    } finally {
      setAdding(null)
    }
  }

  return (
    <Inspector
      open={open}
      onOpenChange={onOpenChange}
      width="sm:max-w-[560px]"
      title={
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <PackagePlus size={20} />
          </span>
          <div>
            <div className="text-base font-semibold text-foreground">{t('plugins.addSheetTitle')}</div>
            <div className="text-xs text-muted">{t('plugins.addSheetHint')}</div>
          </div>
        </div>
      }
    >
      <div className="px-4 py-4">
        <Input
          fullWidth
          autoFocus
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t('plugins.addSearch')}
          aria-label={t('common.search')}
        />
        <div className="wc-scroll mt-3 max-h-[62vh] space-y-1 overflow-y-auto">
          {list.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-xs text-muted">
              <SearchX size={22} className="mb-2" />
              {t('plugins.emptySearch')}
            </div>
          ) : (
            list.map((pkg) => {
              const running = !!pkg.runtime?.id
              return (
                <div key={pkg.package.name} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/5">
                  <PluginIcon pkg={pkg} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">{pkg.shortname || pkg.package.name}</span>
                      {running ? <ToneChip tone="success">{t('plugins.status.active')}</ToneChip> : null}
                    </div>
                    <div className="truncate text-[11px] text-muted">{localize(pkg.manifest?.description) || pkg.package.name}</div>
                  </div>
                  <Button size="sm" variant="secondary" isDisabled={adding !== null} onPress={() => void add(pkg)}>
                    {adding === pkg.package.name ? t('common.loading') : t('plugins.addAction')}
                  </Button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </Inspector>
  )
}

export default function PluginsPage() {
  const { t, localize } = useI18n()
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages')
  const services = useService<Record<string, any>>('services')
  const [searchParams, setSearchParams] = useSearchParams()

  const [keyword, setKeyword] = useState('')
  const deferredKeyword = useDeferredValue(keyword)
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<SortKey>('default')
  const [selectionMode, setSelectionMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [dragging, setDragging] = useState<DragInfo | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [renameTarget, setRenameTarget] = useState<PluginTreeNode | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [groupOpen, setGroupOpen] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [removeTarget, setRemoveTarget] = useState<PluginTreeNode | null>(null)
  const [bulkRemoveOpen, setBulkRemoveOpen] = useState(false)
  const dropTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const inspectorPath = searchParams.get('plugin')
  const addOpen = searchParams.get('add') === '1'
  const addTarget = searchParams.get('group') ?? ''

  const plugins = useMemo(() => processPlugins(config), [config])
  const packagesMap = packages ?? {}

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(searchParams)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setSearchParams(next, { replace: true })
  }

  function openInspector(path: string) {
    const node = plugins.paths[path]
    recordRecentPlugin(path, node?.label || node?.name || path)
    const next = new URLSearchParams(searchParams)
    next.set('plugin', path)
    next.delete('add')
    next.delete('group')
    setSearchParams(next, { replace: true })
  }

  function closeInspector() {
    setParam('plugin', null)
  }

  function openAdd(group = '') {
    const next = new URLSearchParams(searchParams)
    next.set('add', '1')
    if (group) next.set('group', group)
    else next.delete('group')
    next.delete('plugin')
    setSearchParams(next, { replace: true })
  }

  function closeAdd() {
    const next = new URLSearchParams(searchParams)
    next.delete('add')
    next.delete('group')
    setSearchParams(next, { replace: true })
  }

  const counts = useMemo(() => {
    let active = 0
    let disabled = 0
    let failing = 0
    for (const node of plugins.data) {
      if (node.group) continue
      if (node.disabled) disabled += 1
      else active += 1
      if (getStatus(node, packagesMap) === 'failed') failing += 1
    }
    return { total: plugins.data.filter((node) => !node.group).length, active, disabled, failing }
  }, [plugins, packagesMap])

  const filterNode = useCallback((node: PluginTreeNode): boolean => {
    const health = getStatus(node, packagesMap)
    if (filter === 'enabled' && node.disabled) return false
    if (filter === 'disabled' && !node.disabled) return false
    if (filter === 'problem' && health !== 'failed' && !packagesMap[getFullName(node, packagesMap) ?? '']?.runtime?.failed) return false
    if (!deferredKeyword.trim()) return true
    const fullName = getFullName(node, packagesMap)
    const pkg = fullName ? packagesMap[fullName] : undefined
    const haystack = [node.name, node.label, node.path, fullName, localize(pkg?.manifest?.description), localize(pkg?.package?.description)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(deferredKeyword.trim().toLowerCase())
  }, [deferredKeyword, filter, localize, packagesMap])

  const sortNodes = (nodes: PluginTreeNode[]): PluginTreeNode[] => {
    if (sort === 'default') return nodes
    return [...nodes].sort((a, b) => {
      if (sort === 'name') return (a.label || a.name).localeCompare(b.label || b.name)
      const order: Record<PluginHealth, number> = { failed: 0, unknown: 1, loading: 2, pending: 3, active: 4, disabled: 5, disposed: 6 }
      return order[getStatus(a, packagesMap)] - order[getStatus(b, packagesMap)]
    })
  }

  const live = useRef<Record<string, any>>({})
  live.current = { openInspector, toggleSelected, toggle, startDrag, endDrag, askRename, clone, askRemove, selectionMode }

  const cardHandlers = useMemo(
    () => ({
      open: (node: PluginTreeNode) => {
        const current = live.current
        if (current.selectionMode) current.toggleSelected(node.path)
        else current.openInspector(node.path)
      },
      toggle: (enabled: boolean, node: PluginTreeNode) => void live.current.toggle(node, enabled),
      select: (node: PluginTreeNode) => live.current.toggleSelected(node.path),
      dragStart: (event: React.DragEvent, node: PluginTreeNode) => live.current.startDrag(event, node),
      dragEnd: () => live.current.endDrag(),
      rename: (node: PluginTreeNode) => live.current.askRename(node),
      clone: (node: PluginTreeNode) => void live.current.clone(node),
      remove: (node: PluginTreeNode) => live.current.askRemove(node),
    }),
    [],
  )

  async function toggle(node: PluginTreeNode, enabled: boolean) {
    setBusy(node.path)
    try {
      if (enabled) await manager.enable(node, node.config)
      else await manager.disable(node, node.config)
      notify.success(enabled ? t('plugins.enabledToast') : t('plugins.disabledToast'))
    } catch (error) {
      notify.error(enabled ? t('plugins.enable') : t('plugins.disable'), error)
    } finally {
      setBusy(null)
    }
  }

  async function confirmRename() {
    if (!renameTarget) return
    const target = renameTarget
    const label = renameValue.trim()
    setRenameTarget(null)
    try {
      await manager.meta(target.path, { $label: label || null })
      notify.success(t('plugins.renamedToast'))
    } catch (error) {
      notify.error(t('common.rename'), error)
    }
  }

  async function createGroup() {
    const label = groupName.trim()
    if (!label) return
    try {
      await manager.addGroup('', label)
      setGroupOpen(false)
      setGroupName('')
      notify.success(t('plugins.groupCreated'))
    } catch (error) {
      notify.error(t('plugins.addGroup'), error)
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return
    const target = removeTarget
    setRemoveTarget(null)
    setBusy(target.path)
    try {
      await manager.remove(target.parent?.path ?? '', target.id)
      notify.success(t('plugins.removedToast'))
    } catch (error) {
      notify.error(t('common.remove'), error)
    } finally {
      setBusy(null)
    }
  }

  function askRename(node: PluginTreeNode) {
    setRenameValue(node.label || '')
    setRenameTarget(node)
  }

  function askRemove(node: PluginTreeNode) {
    setRemoveTarget(node)
  }

  async function clone(node: PluginTreeNode) {
    const siblings = node.parent?.children ?? []
    const index = siblings.findIndex((item) => item.path === node.path)
    try {
      const ident = await manager.clone(node, index)
      notify.success(t('common.clone'))
      openInspector(`${node.name}:${ident}`)
    } catch (error) {
      notify.error(t('common.clone'), error)
    }
  }

  async function moveToGroup(group: PluginTreeNode) {
    if (!dragging) return
    const moved = dragging
    setDragging(null)
    setDropTarget(null)
    if (moved.parentPath === group.path) return
    setBusy(moved.path)
    try {
      await manager.teleport(moved.parentPath, moved.id, group.path, group.children?.length ?? 0)
      notify.success(t('plugins.movedToast', { name: group.label || group.name }))
    } catch (error) {
      notify.error(t('common.edit'), error)
    } finally {
      setBusy(null)
    }
  }

  async function moveToRoot() {
    if (!dragging || !dragging.parentPath) return
    const moved = dragging
    setDragging(null)
    setDropTarget(null)
    setBusy(moved.path)
    try {
      await manager.teleport(moved.parentPath, moved.id, '', plugins.root.children?.length ?? 0)
      notify.success(t('plugins.movedFrom'))
    } catch (error) {
      notify.error(t('common.edit'), error)
    } finally {
      setBusy(null)
    }
  }

  function startDrag(event: React.DragEvent, node: PluginTreeNode) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', node.path)
    setDragging({ path: node.path, id: node.id, parentPath: node.parent?.path ?? '', name: node.label || node.name })
  }

  function endDrag() {
    clearTimeout(dropTimer.current)
    setDragging(null)
    setDropTarget(null)
  }

  async function runBulk(action: 'enable' | 'disable' | 'remove') {
    const nodes = [...selected].map((path) => plugins.paths[path]).filter(Boolean)
    if (!nodes.length) return
    setBusy('bulk')
    let ok = 0
    try {
      for (const node of nodes) {
        if (action === 'enable' && !node.disabled) continue
        if (action === 'disable' && node.disabled) continue
        if (action === 'remove' && hasCoreDeps(node)) continue
        try {
          if (action === 'remove') await manager.remove(node.parent?.path ?? '', node.id)
          else if (action === 'enable') await manager.enable(node, node.config)
          else await manager.disable(node, node.config)
          ok += 1
        } catch {
          /* continue with the remaining plugins */
        }
      }
      notify.success(action === 'remove' ? t('plugins.removedToast') : action === 'enable' ? t('plugins.enabledToast') : t('plugins.disabledToast'), `${ok}/${nodes.length}`)
      setSelected(new Set())
      if (action === 'remove') setBulkRemoveOpen(false)
    } finally {
      setBusy(null)
    }
  }

  function renderCard(node: PluginTreeNode) {
    if (!filterNode(node)) return null
    const fullName = getFullName(node, packagesMap)
    const pkg = fullName ? packagesMap[fullName] : undefined
    return (
      <PluginCard
        key={node.path}
        node={node}
        pkg={pkg}
        health={getStatus(node, packagesMap)}
        services={services}
        selectionMode={selectionMode}
        selected={selected.has(node.path)}
        busy={busy === node.path || busy === 'bulk'}
        dragging={dragging?.path === node.path}
        onOpen={cardHandlers.open}
        onToggle={cardHandlers.toggle}
        onSelect={cardHandlers.select}
        onDragStart={cardHandlers.dragStart}
        onDragEnd={cardHandlers.dragEnd}
        onRename={cardHandlers.rename}
        onClone={cardHandlers.clone}
        onRemove={cardHandlers.remove}
      />
    )
  }

  function toggleSelected(path: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  if (config === null) {
    return (
      <>
        <PageHeader title={t('plugins.title')} subtitle={t('plugins.subtitle')} />
        <ErrorState title={t('plugins.noConfigService')} description={t('plugins.noConfigServiceHint')} />
      </>
    )
  }
  if (config === undefined || packages === undefined) {
    return (
      <>
        <PageHeader title={t('plugins.title')} subtitle={t('plugins.subtitle')} />
        <LoadingState />
      </>
    )
  }

  const rootNodes = sortNodes(plugins.root.children ?? [])
  const ungrouped = rootNodes.filter((node) => !node.group)
  const groups = rootNodes.filter((node) => node.group)
  const renderedUngrouped = ungrouped.map((node) => renderCard(node)).filter(Boolean)
  const renderedGroups = groups
    .map((group) => {
      const children = sortNodes(group.children ?? []).map((node) => renderCard(node)).filter(Boolean)
      if (keyword.trim() && !children.length && !filterNode(group)) return null
      return (
        <GroupLane
          key={group.path}
          node={group}
          packages={packagesMap}
          services={services}
          dragging={!!dragging}
          dropActive={dropTarget === group.path}
          onDragOver={() => {
            clearTimeout(dropTimer.current)
            setDropTarget(group.path)
          }}
          onDragLeave={() => {
            dropTimer.current = setTimeout(() => setDropTarget((current) => (current === group.path ? null : current)), 80)
          }}
          onDrop={() => void moveToGroup(group)}
          onToggle={(enabled) => void toggle(group, enabled)}
          onAdd={() => openAdd(group.path)}
          onRename={() => askRename(group)}
          onRemove={() => askRemove(group)}
          busy={busy === group.path || busy === 'bulk'}
        >
          {children}
        </GroupLane>
      )
    })
    .filter(Boolean)

  const nothingVisible = !renderedUngrouped.length && !renderedGroups.length

  return (
    <>
      <PageHeader
        title={t('plugins.title')}
        subtitle={t('plugins.subtitle')}
        actions={
          <>
            <Button
              size="sm"
              variant={selectionMode ? 'primary' : 'secondary'}
              onPress={() => {
                setSelectionMode((value) => !value)
                setSelected(new Set())
              }}
            >
              <CheckSquare size={15} />
              {selectionMode ? t('plugins.selectExit') : t('plugins.select')}
            </Button>
            <Button size="sm" variant="secondary" onPress={() => setGroupOpen(true)}>
              <FolderPlus size={15} />
              {t('plugins.addGroup')}
            </Button>
            <Button size="sm" onPress={() => openAdd()}>
              <PackagePlus size={15} />
              {t('plugins.addPlugin')}
            </Button>
          </>
        }
      />

      <div className="mb-5 rounded-2xl border border-border bg-surface/80 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-sm">
            <Input
              fullWidth
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={t('plugins.searchPlaceholder')}
              aria-label={t('common.search')}
              className="ps-8"
            />
            <Plug size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'enabled', 'disabled', 'problem'] as Filter[]).map((item) => {
              const label = t(`plugins.filter.${item}` as any)
              const count = item === 'all' ? counts.total : item === 'enabled' ? counts.active : item === 'disabled' ? counts.disabled : counts.failing
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors',
                    filter === item ? 'bg-accent text-white' : 'bg-foreground/5 text-muted hover:bg-foreground/10 hover:text-foreground',
                  )}
                >
                  {label}
                  <span className={cn('rounded-md px-1 text-[10px]', filter === item ? 'bg-white/20' : 'bg-foreground/10')}>{count}</span>
                </button>
              )
            })}
          </div>
          <div className="ms-auto flex items-center gap-2">
            {selectionMode ? (
              <Button
                size="sm"
                variant="ghost"
                onPress={() => {
                  if (selected.size === plugins.data.filter((node) => !node.group).length) setSelected(new Set())
                  else setSelected(new Set(plugins.data.filter((node) => !node.group).map((node) => node.path)))
                }}
              >
                {selected.size ? <X size={14} /> : <CheckSquare size={14} />}
                {selected.size ? t('plugins.clearSelection') : t('plugins.selectAll')}
              </Button>
            ) : null}
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="h-9 rounded-xl border border-border bg-field px-2 text-xs text-foreground outline-none"
            >
              <option value="default">{t('plugins.sort.default')}</option>
              <option value="name">{t('plugins.sort.name')}</option>
              <option value="status">{t('plugins.sort.status')}</option>
            </select>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted/70">
          <GripVertical size={12} />
          {t('plugins.dragHint')}
        </div>
      </div>

      {nothingVisible ? (
        <div className="rounded-2xl border border-border bg-surface">
          <EmptyState
            title={t('plugins.emptySearch')}
            description={t('plugins.emptyHint')}
            icon={Plug}
            action={
              <Button size="sm" variant="secondary" onPress={() => openAdd()}>
                {t('plugins.addPlugin')}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {dragging && dragging.parentPath ? (
            <div
              onDragOver={(event) => {
                event.preventDefault()
                setDropTarget('root')
              }}
              onDragLeave={() => setDropTarget((current) => (current === 'root' ? null : current))}
              onDrop={(event) => {
                event.preventDefault()
                void moveToRoot()
              }}
              className={cn(
                'rounded-2xl border border-dashed border-border bg-surface/60 px-4 py-3 text-center text-xs text-muted transition-colors',
                dropTarget === 'root' && 'wc-drop-zone border-accent/60 text-accent',
              )}
            >
              {t('plugins.rootDropHint')}
            </div>
          ) : null}

          {renderedUngrouped.length ? (
            <section>
              {groups.length ? (
                <div className="mb-2 flex items-center gap-2 px-1 text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
                  <Layers size={12} />
                  {t('plugins.ungrouped')}
                </div>
              ) : null}
              <div className="wc-card-grid">{renderedUngrouped}</div>
            </section>
          ) : null}

          {renderedGroups}
        </div>
      )}

      {/* selection action bar */}
      {selectionMode && selected.size > 0 ? (
        <div className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 md:bottom-6">
          <div className="wc-rise flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface/95 p-2 ps-4 shadow-2xl backdrop-blur-xl">
            <span className="text-xs font-medium text-foreground">{t('plugins.selectedCount', { n: selected.size })}</span>
            <div className="mx-1 h-5 w-px bg-border" />
            <Button size="sm" variant="secondary" isDisabled={busy === 'bulk'} onPress={() => void runBulk('enable')}>
              {t('plugins.bulkEnable')}
            </Button>
            <Button size="sm" variant="secondary" isDisabled={busy === 'bulk'} onPress={() => void runBulk('disable')}>
              {t('plugins.bulkDisable')}
            </Button>
            <Button size="sm" variant="danger-soft" isDisabled={busy === 'bulk'} onPress={() => setBulkRemoveOpen(true)}>
              {t('plugins.bulkRemove')}
            </Button>
            <Button isIconOnly size="sm" variant="ghost" aria-label={t('plugins.clearSelection')} onPress={() => setSelected(new Set())}>
              <X size={15} />
            </Button>
          </div>
        </div>
      ) : null}

      <PluginInspector
        path={inspectorPath}
        open={!!inspectorPath}
        onOpenChange={(open) => (!open ? closeInspector() : undefined)}
        onNavigate={(path) => openInspector(path)}
        onRemoved={closeInspector}
      />

      <AddPluginSheet
        open={addOpen}
        onOpenChange={(open) => (!open ? closeAdd() : undefined)}
        packages={packagesMap}
        target={addTarget}
        onAdded={(path) => {
          closeAdd()
          notify.success(t('plugins.addedOpenToast'))
          openInspector(path)
        }}
      />

      <Modal.Backdrop isOpen={groupOpen} onOpenChange={setGroupOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.Header>
              <Modal.Heading>{t('plugins.addGroupTitle')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="mb-3 text-xs text-muted">{t('plugins.addGroupHint')}</p>
              <Input fullWidth autoFocus value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t('plugins.groupName')} aria-label={t('plugins.groupName')} />
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={() => setGroupOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" isDisabled={!groupName.trim()} onPress={() => void createGroup()}>
                {t('common.create')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.Header>
              <Modal.Heading>{t('plugins.renameTitle')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="mb-3 text-xs text-muted">{t('plugins.renamePrompt')}</p>
              <Input fullWidth autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} aria-label={t('common.rename')} />
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={() => setRenameTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" onPress={() => void confirmRename()}>
                {t('common.save')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.Header>
              <Modal.Heading>{t('common.remove')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                {t('plugins.removeConfirm', {
                  kind: removeTarget?.group ? t('plugins.group') : t('plugins.removePlugin'),
                  name: removeTarget?.label || removeTarget?.name || '',
                })}
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={() => setRemoveTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" variant="danger" onPress={() => void confirmRemove()}>
                {t('common.remove')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={bulkRemoveOpen} onOpenChange={setBulkRemoveOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.Header>
              <Modal.Heading>{t('plugins.bulkRemove')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">{t('plugins.removeConfirm', { kind: t('plugins.removePlugin'), name: t('plugins.selectedCount', { n: selected.size }) })}</p>
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={() => setBulkRemoveOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" variant="danger" onPress={() => void runBulk('remove')}>
                {t('common.remove')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  )
}
