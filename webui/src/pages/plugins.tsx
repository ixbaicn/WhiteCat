import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Button,
  Dropdown,
  Input,
  Label,
  Modal,
  Switch,
} from '@heroui/react'
import {
  ArrowRight,
  Boxes,
  ChevronDown,
  Copy,
  FolderPlus,
  MoreHorizontal,
  PackagePlus,
  Pencil,
  Plug,
  Plus,
  Settings,
  Star,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useService } from '../lib/console'
import { manager } from '../lib/manager'
import {
  getEnvInfo,
  getFullName,
  getStatus,
  hasCoreDeps,
  processPlugins,
  type PluginHealth,
} from '../lib/plugin'
import type { PackageData, PluginTreeNode } from '../lib/types'
import { cn } from '../lib/utils'
import { notify } from '../lib/notify'
import { PluginIcon } from '../components/plugin-icon'
import {
  EmptyState,
  ErrorState,
  HealthChip,
  LoadingState,
  PageHeader,
  ToneChip,
} from '../components/ui'

type Filter = 'all' | 'enabled' | 'disabled' | 'problem'

interface PluginCardProps {
  node: PluginTreeNode
  packages: Record<string, PackageData>
  services?: Record<string, any>
  forks: Record<string, string[]>
  onToggle(node: PluginTreeNode, enabled: boolean): Promise<void>
  onRemove(node: PluginTreeNode): void
  onRename(node: PluginTreeNode): void
  onClone(node: PluginTreeNode): void
  onAddPlugin(node: PluginTreeNode): void
  busy: boolean
}

function PluginCard({
  node,
  packages,
  services,
  forks,
  onToggle,
  onRemove,
  onRename,
  onClone,
  onAddPlugin,
  busy,
}: PluginCardProps) {
  const { t, localize } = useI18n()
  const navigate = useNavigate()
  const packagesMap = packages
  const fullName = getFullName(node, packagesMap)
  const pkg = fullName ? packagesMap[fullName] : undefined
  const health = getStatus(node, packagesMap)
  const description = localize(pkg?.manifest?.description) || localize(pkg?.package?.description) || ''
  const env = getEnvInfo(node, packagesMap, services)
  const multiple = (forks[node.name]?.length ?? 0) > 1
  const failed = health === 'failed' || !!env.missing || !!pkg?.runtime?.failed

  const services2 = env.impl.slice(0, 2)

  return (
    <div
      className={cn(
        'group relative flex flex-col gap-3 rounded-2xl border bg-surface p-4 text-left transition-all duration-200',
        failed ? 'border-rose-500/40' : node.disabled ? 'border-dashed border-border opacity-85' : 'border-border',
        'hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/20',
        busy && 'pointer-events-none opacity-60',
      )}
    >
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => navigate(`/plugins/${node.path}`)} className="shrink-0">
          <PluginIcon pkg={pkg} name={node.name} size="md" />
        </button>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => navigate(`/plugins/${node.path}`)}
            className="flex w-full items-center gap-1.5 text-left"
          >
            <span className="truncate text-sm font-semibold text-foreground">{node.label || node.name}</span>
            {env.impl.includes('adapter') ? (
              <span className="shrink-0 rounded bg-sky-500/10 px-1 py-0.5 text-[9px] font-medium text-sky-500">ADAPTER</span>
            ) : null}
            {multiple ? <ToneChip tone="accent">{t('plugins.forkBadge')}</ToneChip> : null}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <HealthChip health={health} />
            {env.missing ? (
              <ToneChip tone="warning">
                <TriangleAlert size={10} /> {t('plugins.missing')}
              </ToneChip>
            ) : null}
            {pkg?.package?.version ? (
              <span className="wc-mono text-[10px] text-muted">v{pkg.package.version}</span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Switch
            size="sm"
            isSelected={!node.disabled}
            isDisabled={busy || hasCoreDeps(node)}
            onChange={(enabled) => void onToggle(node, enabled)}
            aria-label={node.disabled ? t('plugins.enable') : t('plugins.disable')}
          >
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
          <Dropdown>
            <Button isIconOnly size="sm" variant="ghost" aria-label={t('common.more')}>
              <MoreHorizontal size={16} />
            </Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(key) => {
                  if (key === 'configure') navigate(`/plugins/${node.path}`)
                  if (key === 'rename') onRename(node)
                  if (key === 'clone') onClone(node)
                  if (key === 'remove') onRemove(node)
                  if (key === 'add-plugin') onAddPlugin(node)
                }}
              >
                <Dropdown.Item id="configure" textValue={t('plugins.configure')}>
                  <Settings size={14} />
                  <Label>{t('plugins.configure')}</Label>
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

      {description ? <p className="line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-muted">{description}</p> : null}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {services2.map((service) => (
            <span key={service} className="rounded bg-foreground/5 px-1.5 py-0.5 text-[10px] text-muted">{service}</span>
          ))}
          {env.impl.length > 2 ? <span className="text-[10px] text-muted">+{env.impl.length - 2}</span> : null}
          {node.path ? <span className="wc-mono truncate text-[10px] text-muted/60">#{node.path}</span> : null}
        </div>
        <button
          type="button"
          onClick={() => navigate(`/plugins/${node.path}`)}
          className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-accent transition-opacity hover:opacity-80"
        >
          {t('plugins.configure')}
          <ArrowRight size={12} />
        </button>
      </div>
    </div>
  )
}

interface GroupCardProps {
  node: PluginTreeNode
  packages: Record<string, PackageData>
  services?: Record<string, any>
  forks: Record<string, string[]>
  children: React.ReactNode
  onToggle(node: PluginTreeNode, enabled: boolean): Promise<void>
  onRemove(node: PluginTreeNode): void
  onRename(node: PluginTreeNode): void
  onAddPlugin(node: PluginTreeNode): void
  busy: boolean
}

function GroupCard({ node, packages, forks, children, onToggle, onRemove, onRename, onAddPlugin, busy }: GroupCardProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(true)
  const health = getStatus(node, packages)
  return (
    <section className={cn('rounded-2xl border border-border bg-surface-secondary/40', node.disabled && 'opacity-80')}>
      <header className="flex flex-wrap items-center gap-2 px-4 py-3">
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex min-w-0 items-center gap-2 text-left">
          <ChevronDown size={15} className={cn('text-muted transition-transform', !open && '-rotate-90')} />
          <span className="flex size-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
            <Boxes size={15} />
          </span>
          <span className="truncate text-sm font-semibold text-foreground">
            {node.label || t('plugins.group')} <span className="font-normal text-muted">{node.name === 'group' ? `#${node.path}` : ''}</span>
          </span>
          <ToneChip tone="neutral">{t('plugins.groupChildren', { n: node.children?.length ?? 0 })}</ToneChip>
          <HealthChip health={health} />
        </button>
        <div className="ms-auto flex items-center gap-1">
          <Switch
            size="sm"
            isSelected={!node.disabled}
            isDisabled={busy}
            onChange={(enabled) => void onToggle(node, enabled)}
            aria-label={node.disabled ? t('plugins.enable') : t('plugins.disable')}
          >
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
          <Button size="sm" variant="ghost" onPress={() => onAddPlugin(node)}>
            <Plus size={13} /> {t('plugins.addPlugin')}
          </Button>
          <Dropdown>
            <Button isIconOnly size="sm" variant="ghost" aria-label={t('common.more')}>
              <MoreHorizontal size={16} />
            </Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(key) => {
                  if (key === 'rename') onRename(node)
                  if (key === 'remove') onRemove(node)
                  if (key === 'add') onAddPlugin(node)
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
                <Dropdown.Item id="remove" textValue={t('common.remove')} variant="danger">
                  <Trash2 size={14} />
                  <Label>{t('plugins.removeGroup')}</Label>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </div>
      </header>
      {open ? (
        <div className="px-4 pb-4">
          {node.children?.length ? (
            <div className="wc-card-grid">{children}</div>
          ) : (
            <EmptyState title={t('plugins.groupEmpty')} description={t('plugins.groupEmptyHint')} icon={Boxes} className="py-8" />
          )}
        </div>
      ) : null}
    </section>
  )
}

export default function PluginsPage() {
  const { t, localize } = useI18n()
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages')
  const services = useService<Record<string, any>>('services')
  const [filter, setFilter] = useState<Filter>('all')
  const [keyword, setKeyword] = useState('')
  const [sort, setSort] = useState<'default' | 'name' | 'status'>('default')
  const [busy, setBusy] = useState<string | null>(null)
  const [addTarget, setAddTarget] = useState<PluginTreeNode | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [groupOpen, setGroupOpen] = useState(false)
  const [groupTarget, setGroupTarget] = useState<string>('')
  const [groupName, setGroupName] = useState('')
  const [renameTarget, setRenameTarget] = useState<PluginTreeNode | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [removeTarget, setRemoveTarget] = useState<PluginTreeNode | null>(null)
  const navigate = useNavigate()

  const plugins = useMemo(() => processPlugins(config), [config])
  const packagesMap = packages ?? {}

  const filterNode = (node: PluginTreeNode): boolean => {
    const health = getStatus(node, packagesMap)
    if (filter === 'enabled' && node.disabled) return false
    if (filter === 'disabled' && !node.disabled) return false
    if (filter === 'problem' && health !== 'failed' && !packagesMap[getFullName(node, packagesMap) ?? '']?.runtime?.failed) return false
    if (!keyword.trim()) return true
    const fullName = getFullName(node, packagesMap)
    const pkg = fullName ? packagesMap[fullName] : undefined
    const haystack = [node.name, node.label, node.path, fullName, localize(pkg?.manifest?.description), localize(pkg?.package?.description)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(keyword.trim().toLowerCase())
  }

  const sortNodes = (nodes: PluginTreeNode[]): PluginTreeNode[] => {
    if (sort === 'default') return nodes
    return [...nodes].sort((a, b) => {
      if (sort === 'name') return (a.label || a.name).localeCompare(b.label || b.name)
      const order: Record<PluginHealth, number> = { failed: 0, unknown: 1, loading: 2, pending: 3, active: 4, disabled: 5, disposed: 6 }
      return order[getStatus(a, packagesMap)] - order[getStatus(b, packagesMap)]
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
  if (config === undefined) {
    return (
      <>
        <PageHeader title={t('plugins.title')} subtitle={t('plugins.subtitle')} />
        <LoadingState />
      </>
    )
  }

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

  function askRemove(node: PluginTreeNode) {
    setRemoveTarget(node)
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

  async function clone(node: PluginTreeNode) {
    const siblings = node.parent?.children ?? plugins.root.children ?? []
    const index = siblings.findIndex((item) => item.path === node.path)
    try {
      const ident = await manager.clone(node, index)
      notify.success(t('common.clone'))
      navigate(`/plugins/${node.name}:${ident}`)
    } catch (error) {
      notify.error(t('common.clone'), error)
    }
  }

  async function createGroup() {
    const parent = groupTarget
    const label = groupName.trim()
    if (!label) return
    try {
      const ident = await manager.addGroup(parent, label)
      notify.success(t('plugins.groupCreated'))
      setGroupOpen(false)
      setGroupName('')
      navigate(`/plugins/${ident}`)
    } catch (error) {
      notify.error(t('plugins.addGroup'), error)
    }
  }

  function renderNode(node: PluginTreeNode, keyPrefix = ''): React.ReactNode {
    if (!filterNode(node)) return null
    if (node.group) {
      const children = sortNodes(node.children ?? []).map((child) => renderNode(child, `${keyPrefix}${node.path}/`))
      if (keyword.trim() && !children.some(Boolean)) return null
      return (
        <GroupCard
          key={`${keyPrefix}${node.path}`}
          node={node}
          packages={packagesMap}
          services={services}
          forks={plugins.forks}
          onToggle={toggle}
          onRemove={askRemove}
          onRename={(target) => {
            setRenameTarget(target)
            setRenameValue(target.label || '')
          }}
          onAddPlugin={(target) => {
            setAddTarget(target)
            setAddOpen(true)
          }}
          busy={busy === node.path}
        >
          {children}
        </GroupCard>
      )
    }
    return (
      <PluginCard
        key={`${keyPrefix}${node.path}`}
        node={node}
        packages={packagesMap}
        services={services}
        forks={plugins.forks}
        onToggle={toggle}
        onRemove={askRemove}
        onRename={(target) => {
          setRenameTarget(target)
          setRenameValue(target.label || '')
        }}
        onClone={clone}
        onAddPlugin={(target) => {
          setAddTarget(target)
          setAddOpen(true)
        }}
        busy={busy === node.path}
      />
    )
  }

  const topLevel = sortNodes(plugins.root.children ?? [])
  const nodes = topLevel.map((node) => renderNode(node))
  const hasVisible = nodes.some(Boolean)

  return (
    <>
      <PageHeader
        title={t('plugins.title')}
        subtitle={t('plugins.subtitle')}
        actions={
          <>
            <Button size="sm" variant="ghost" onPress={() => navigate('/settings?tab=global')}>
              <Settings size={15} /> {t('plugins.globalSettings')}
            </Button>
            <Button size="sm" variant="secondary" onPress={() => { setGroupTarget(''); setGroupOpen(true) }}>
              <FolderPlus size={15} /> {t('plugins.addGroup')}
            </Button>
            <Button size="sm" onPress={() => { setAddTarget(null); setAddOpen(true) }}>
              <PackagePlus size={15} /> {t('plugins.addPlugin')}
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3 md:flex-row md:items-center">
        <Input
          fullWidth
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t('plugins.searchPlaceholder')}
          aria-label={t('common.search')}
          className="md:max-w-md"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'enabled', 'disabled', 'problem'] as Filter[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                filter === item ? 'bg-accent text-white' : 'bg-foreground/5 text-muted hover:bg-foreground/10 hover:text-foreground',
              )}
            >
              {t(`plugins.filter.${item}` as any)}
            </button>
          ))}
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Star size={14} className="text-muted" />
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
            className="h-9 rounded-xl border border-border bg-field px-2 text-xs text-foreground outline-none"
          >
            <option value="default">{t('plugins.sort.default')}</option>
            <option value="name">{t('plugins.sort.name')}</option>
            <option value="status">{t('plugins.sort.status')}</option>
          </select>
        </div>
      </div>

      {!hasVisible ? (
        <div className="rounded-2xl border border-border bg-surface">
          <EmptyState
            title={t('plugins.emptySearch')}
            description={t('plugins.emptyHint')}
            icon={Plug}
            action={
              <Button size="sm" variant="secondary" onPress={() => navigate('/market')}>
                {t('plugins.goMarket')}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-4">{nodes}</div>
      )}

      {/* Add plugin modal */}
      <AddPluginModal
        open={addOpen}
        onOpenChange={setAddOpen}
        packages={packagesMap}
        target={addTarget}
        onAdded={(path) => {
          setAddOpen(false)
          notify.success(t('plugins.addedToast'))
          navigate(`/plugins/${path}`)
        }}
      />

      {/* Create group modal */}
      <Modal.Backdrop isOpen={groupOpen} onOpenChange={setGroupOpen}>
          <Modal.Container>
            <Modal.Dialog className="sm:max-w-[420px]">
              <Modal.Header>
                <Modal.Heading>{t('plugins.addGroupTitle')}</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <p className="mb-3 text-xs text-muted">{t('plugins.addGroupHint')}</p>
                <Input
                  fullWidth
                  autoFocus
                  value={groupName}
                  onChange={(event) => setGroupName(event.target.value)}
                  placeholder={t('plugins.groupName')}
                  aria-label={t('plugins.groupName')}
                />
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

      {/* Rename modal */}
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

      {/* Remove confirm */}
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
    </>
  )
}

function AddPluginModal({
  open,
  onOpenChange,
  packages,
  target,
  onAdded,
}: {
  open: boolean
  onOpenChange(open: boolean): void
  packages: Record<string, PackageData>
  target: PluginTreeNode | null
  onAdded(path: string): void
}) {
  const { t, localize } = useI18n()
  const [keyword, setKeyword] = useState('')
  const [adding, setAdding] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setKeyword('')
      setAdding(null)
    }
  }, [open])

  const list = useMemo(() => {
    const keywordLower = keyword.trim().toLowerCase()
    return Object.values(packages)
      .filter((pkg) => pkg.package?.name && pkg.name !== '')
      .filter((pkg) => {
        if (!keywordLower) return true
        return `${pkg.package.name} ${pkg.shortname ?? ''} ${localize(pkg.manifest?.description)}`.toLowerCase().includes(keywordLower)
      })
      .sort((a, b) => (a.package.name ?? '').localeCompare(b.package.name ?? ''))
      .slice(0, 80)
  }, [packages, keyword, localize])

  async function add(pkg: PackageData) {
    if (!pkg.package.name) return
    setAdding(pkg.package.name)
    try {
      const short = pkg.shortname || pkg.package.name.replace(/(koishi-|^@koishijs\/)plugin-/, '')
      const ident = await manager.addPlugin(target?.path ?? '', short, {})
      onAdded(`${short}:${ident}`)
    } catch (error) {
      notify.error(t('common.add'), error)
    } finally {
      setAdding(null)
    }
  }

  return (
    <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[620px]">
            <Modal.Header>
              <Modal.Heading>{t('plugins.addTitle')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="pt-0">
              <p className="mb-3 text-xs text-muted">{target?.group ? `${t('plugins.group')}: ${target.label || target.path}` : t('plugins.addHint')}</p>
              <Input fullWidth autoFocus value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={t('plugins.addSearch')} aria-label={t('common.search')} />
              <div className="wc-scroll mt-3 max-h-[52vh] space-y-1 overflow-y-auto pe-1">
                {list.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted">{t('plugins.emptySearch')}</div>
                ) : (
                  list.map((pkg) => {
                    const name = pkg.package.name!
                    const running = !!pkg.runtime?.id
                    return (
                      <div key={name} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/5">
                        <PluginIcon pkg={pkg} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-foreground">{pkg.shortname || name}</span>
                            {running ? <ToneChip tone="success">{t('plugins.status.active')}</ToneChip> : null}
                            {pkg.runtime?.forkable ? <ToneChip tone="accent">{t('plugins.forkBadge')}</ToneChip> : null}
                          </div>
                          <div className="truncate text-[11px] text-muted">{localize(pkg.manifest?.description) || name}</div>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          isDisabled={adding !== null}
                          onPress={() => void add(pkg)}
                        >
                          {adding === name ? t('common.loading') : t('plugins.addAction')}
                        </Button>
                      </div>
                    )
                  })
                )}
              </div>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
  )
}
