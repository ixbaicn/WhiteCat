import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Dropdown, Label, Modal, Switch, Tabs, TextArea } from '@heroui/react'
import {
  Braces,
  Check,
  Copy,
  GitBranch,
  Info,
  Layers,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useService } from '../lib/console'
import { manager } from '../lib/manager'
import { getEnvInfo, getFullName, getStatus, hasCoreDeps, processPlugins } from '../lib/plugin'
import type { PackageData } from '../lib/types'
import { cloneJSON, validate } from '../lib/schema'
import { cn, copyText } from '../lib/utils'
import { notify } from '../lib/notify'
import { Inspector, InspectorBlock } from './inspector'
import { PluginIcon } from './plugin-icon'
import { SchemaForm } from './schema-form'
import { Markdown } from './markdown'
import { EmptyState, HealthChip, LoadingState, Notice, ToneChip } from './ui'

type TabKey = 'config' | 'deps' | 'usage' | 'json'

function same(a: any, b: any): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export interface PluginInspectorProps {
  path: string | null
  open: boolean
  onOpenChange(open: boolean): void
  onNavigate(path: string): void
  onRemoved(): void
}

/**
 * Plugin configuration lives in a right-side inspector instead of a dedicated
 * route: the card grid stays visible, the selection is deep-linkable via
 * `?plugin=<path>` and dirty state is handled locally with a sticky save bar.
 */
export function PluginInspector({ path, open, onOpenChange, onNavigate, onRemoved }: PluginInspectorProps) {
  const { t, localize } = useI18n()
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages')
  const services = useService<Record<string, any>>('services')
  const plugins = useMemo(() => processPlugins(config), [config])
  const packagesMap = packages ?? {}
  const node = path ? plugins.paths[path] : undefined
  const fullName = node ? getFullName(node, packagesMap) : undefined
  const pkg = fullName ? packagesMap[fullName] : undefined
  const env = node ? getEnvInfo(node, packagesMap, services) : undefined
  const health = node ? getStatus(node, packagesMap) : 'unknown'
  const schema = pkg?.runtime?.schema

  const [tab, setTab] = useState<TabKey>('config')
  const [draft, setDraft] = useState<any>(() => cloneJSON(node?.config))
  const [busy, setBusy] = useState(false)
  const [jsonText, setJsonText] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [removeOpen, setRemoveOpen] = useState(false)
  const userEdited = useRef(false)
  const lastStoreJSON = useRef('')

  useEffect(() => {
    userEdited.current = false
    lastStoreJSON.current = ''
    setDraft(cloneJSON(node?.config))
    setTab('config')
    setJsonText(JSON.stringify(node?.config ?? {}, null, 2))
    setJsonError(null)
  }, [path])

  const storeJSON = JSON.stringify(node?.config ?? null)
  useEffect(() => {
    lastStoreJSON.current = storeJSON
    if (userEdited.current) return
    setDraft(cloneJSON(node?.config))
    setJsonText(JSON.stringify(node?.config ?? {}, null, 2))
  }, [storeJSON])

  useEffect(() => {
    if (tab !== 'json') return
    setJsonText(JSON.stringify(draft ?? {}, null, 2))
    setJsonError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const dirty = !same(draft, node?.config)
  const disabled = !!node?.disabled
  const multipleInstances = node ? (plugins.forks[node.name]?.length ?? 0) > 1 : false

  async function save() {
    if (!node || busy) return
    if (schema) {
      const error = validate(schema, draft)
      if (error) {
        notify.error(t('plugins.rawJsonInvalid'), error)
        return
      }
    }
    setBusy(true)
    try {
      if (node.disabled) await manager.enable(node, draft)
      else await manager.reload(node.parent?.path ?? '', node.id, draft)
      userEdited.current = false
      notify.success(t('plugins.configSaved'))
    } catch (error) {
      notify.error(t('common.save'), error)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(enabled: boolean) {
    if (!node || busy) return
    setBusy(true)
    try {
      if (enabled) await manager.enable(node, draft)
      else await manager.disable(node, draft)
      notify.success(enabled ? t('plugins.enabledToast') : t('plugins.disabledToast'))
    } catch (error) {
      notify.error(enabled ? t('plugins.enable') : t('plugins.disable'), error)
    } finally {
      setBusy(false)
    }
  }

  async function rename() {
    if (!node) return
    try {
      await manager.meta(node.path, { $label: renameValue.trim() || null })
      setRenameOpen(false)
      notify.success(t('plugins.renamedToast'))
    } catch (error) {
      notify.error(t('common.rename'), error)
    }
  }

  async function remove() {
    if (!node) return
    try {
      await manager.remove(node.parent?.path ?? '', node.id)
      setRemoveOpen(false)
      notify.success(t('plugins.removedToast'))
      onRemoved()
    } catch (error) {
      notify.error(t('common.remove'), error)
    }
  }

  async function clone() {
    if (!node) return
    const siblings = node.parent?.children ?? []
    const index = siblings.findIndex((item) => item.path === node.path)
    try {
      const ident = await manager.clone(node, index)
      notify.success(t('common.clone'))
      onNavigate(`${node.name}:${ident}`)
    } catch (error) {
      notify.error(t('common.clone'), error)
    }
  }

  useEffect(() => {
    if (!open || !dirty) return
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  })

  if (!open) return null

  if (config === undefined || packages === undefined) {
    return (
      <Inspector open={open} onOpenChange={onOpenChange} title={<span className="text-base font-semibold">{t('common.loading')}</span>}>
        <LoadingState />
      </Inspector>
    )
  }

  if (!node) {
    return (
      <Inspector
        open={open}
        onOpenChange={onOpenChange}
        title={
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500">
              <TriangleAlert size={20} />
            </span>
            <div>
              <div className="text-base font-semibold text-foreground">{t('plugins.missing')}</div>
              <div className="text-xs text-muted">{t('plugins.missingHint')}</div>
            </div>
          </div>
        }
      >
        <EmptyState title={t('plugins.missing')} description={t('plugins.missingHint')} icon={Info} />
      </Inspector>
    )
  }

  const displayName = node.label || node.name
  const instances = plugins.forks[node.name] ?? [node.path]
  const tabs = (
    <Tabs selectedKey={tab} onSelectionChange={(key) => setTab(key as TabKey)} className="w-full">
      <Tabs.ListContainer className="w-full overflow-x-auto rounded-lg border border-border/60 bg-background-secondary/50 p-1">
        <Tabs.List aria-label={displayName} className="w-full min-w-[420px]">
          <Tabs.Tab id="config" className="flex-1 justify-center gap-1.5 text-xs">
            <Settings2 size={14} />
            {t('plugins.inspector.config')}
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab id="deps" className="flex-1 justify-center gap-1.5 text-xs">
            <Layers size={14} />
            {t('plugins.inspector.deps')}
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab id="usage" className="flex-1 justify-center gap-1.5 text-xs">
            <Info size={14} />
            {t('plugins.inspector.usage')}
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab id="json" className="flex-1 justify-center gap-1.5 text-xs">
            <Braces size={14} />
            {t('plugins.inspector.json')}
            <Tabs.Indicator />
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  )

  return (
    <Inspector
      open={open}
      onOpenChange={onOpenChange}
      width="sm:max-w-[860px]"
      title={
        <div className="flex min-w-0 items-start gap-3.5">
          <PluginIcon pkg={pkg} name={node.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-foreground">{displayName}</h2>
              <HealthChip health={health} />
              {dirty ? <ToneChip tone="warning">{t('plugins.unsaved')}</ToneChip> : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
              {pkg?.package?.name ? <span className="wc-mono truncate">{pkg.package.name}</span> : null}
              {pkg?.package?.version ? <span className="wc-mono rounded-md bg-foreground/5 px-1.5 py-0.5">v{pkg.package.version}</span> : null}
              <span className="wc-mono rounded-md bg-foreground/5 px-1.5 py-0.5">#{node.path}</span>
              {instances.length > 1 ? (
                <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-accent">
                  {t('plugins.instances', { n: instances.length })}
                </span>
              ) : null}
            </div>
            {localize(pkg?.manifest?.description) || localize(pkg?.package?.description) ? (
              <p className="mt-2 line-clamp-2 max-w-[62ch] text-xs leading-relaxed text-muted">
                {localize(pkg?.manifest?.description) || localize(pkg?.package?.description)}
              </p>
            ) : null}
          </div>
        </div>
      }
      tabs={tabs}
      actions={
        <>
          <div className="flex h-8 items-center gap-2 rounded-lg border border-border bg-surface px-2.5">
            <span className="hidden text-[11px] text-muted sm:inline">{disabled ? t('common.disabled') : t('common.enabled')}</span>
            <Switch
              size="sm"
              isSelected={!disabled}
              isDisabled={busy || hasCoreDeps(node)}
              onChange={(enabled) => void toggle(enabled)}
              aria-label={disabled ? t('plugins.enable') : t('plugins.disable')}
            >
              <Switch.Content>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch.Content>
            </Switch>
          </div>
          {multipleInstances ? (
            <Dropdown>
              <Button size="sm" variant="secondary">
                <GitBranch size={14} />
                {t('plugins.inspector.instance')}
              </Button>
              <Dropdown.Popover>
                <Dropdown.Menu onAction={(key) => onNavigate(String(key))} selectedKeys={[node.path]} selectionMode="single">
                  {instances.map((instance) => (
                    <Dropdown.Item key={instance} id={instance} textValue={instance || 'default'}>
                      <Label>
                        <span className="wc-mono">{instance || 'default'}</span>
                      </Label>
                    </Dropdown.Item>
                  ))}
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
          ) : null}
          <Dropdown>
            <Button isIconOnly size="sm" variant="secondary" aria-label={t('common.more')}>
              <MoreHorizontal size={16} />
            </Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                onAction={(key) => {
                  if (key === 'rename') {
                    setRenameValue(node.label || '')
                    setRenameOpen(true)
                  }
                  if (key === 'clone') void clone()
                  if (key === 'reload') void save()
                  if (key === 'remove') setRemoveOpen(true)
                }}
              >
                <Dropdown.Item id="reload" textValue={t('common.refresh')}>
                  <RotateCcw size={14} />
                  <Label>{t('common.refresh')}</Label>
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
        </>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-muted">
            {dirty ? (
              <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                <span className="size-1.5 rounded-full bg-amber-500" />
                {t('plugins.unsaved')}
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Check size={13} className="text-emerald-500" />
                {node.disabled ? t('plugins.status.disabled') : t('plugins.status.active')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" isDisabled={busy || !dirty} onPress={() => setDraft(cloneJSON(node.config))}>
              {t('common.reset')}
            </Button>
            <Button size="sm" isDisabled={busy || !dirty} onPress={() => void save()}>
              <Save size={15} />
              {t('plugins.saveAndReload')}
              <kbd className="hidden rounded border border-white/20 px-1 text-[9px] opacity-70 md:inline">Ctrl S</kbd>
            </Button>
          </div>
        </div>
      }
    >
      {tab === 'config' ? (
        <div className="space-y-3 p-5">
          {env?.missing ? (
            <Notice title={t('plugins.missing')} description={t('plugins.missingHint')} status="warning" />
          ) : null}
          {health === 'failed' ? <Notice title={t('plugins.status.failed')} description={t('plugins.failedHint')} status="danger" /> : null}
          {disabled ? (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-surface-secondary/60 px-4 py-3 text-xs text-muted">
              <Info size={14} /> {t('plugins.status.disabled')}
            </div>
          ) : null}
          {schema ? (
            <div className="rounded-xl border border-border bg-surface px-4">
              <SchemaForm schema={schema} value={draft} initial={node.config} disabled={busy} onChange={(value) => {
                userEdited.current = true
                setDraft(value)
              }} />
            </div>
          ) : (
            <EmptyState title={t('plugins.noSchema')} icon={Settings2} className="py-8" />
          )}
        </div>
      ) : null}

      {tab === 'deps' ? (
        <div className="pb-4">
          {env ? (
            <>
              <InspectorBlock title={t('plugins.services')}>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(env.peer ?? {}).map(([name, info]) => (
                    <div key={name} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-foreground">{name}</div>
                        <div className="text-[10px] text-muted">{info.required ? t('common.required') : t('common.optional')}</div>
                      </div>
                      <ToneChip tone={info.active ? 'success' : info.required ? 'warning' : 'neutral'}>
                        {info.active ? t('plugins.status.active') : t('common.disabled')}
                      </ToneChip>
                    </div>
                  ))}
                  {Object.entries(env.using ?? {}).map(([name, info]) => {
                    const active = services && name in services
                    return (
                      <div key={name} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-foreground">{name}</div>
                          <div className="text-[10px] text-muted">service · {info.required ? t('common.required') : t('common.optional')}</div>
                        </div>
                        <ToneChip tone={active ? 'success' : info.required ? 'warning' : 'neutral'}>
                          {active ? t('plugins.status.active') : t('common.disabled')}
                        </ToneChip>
                      </div>
                    )
                  })}
                  {env.impl.map((name) => (
                    <div key={name} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-foreground">{name}</div>
                        <div className="text-[10px] text-muted">implements</div>
                      </div>
                      <ToneChip tone="accent">{t('plugins.services')}</ToneChip>
                    </div>
                  ))}
                  {!Object.keys(env.peer ?? {}).length && !Object.keys(env.using ?? {}).length && !env.impl.length ? (
                    <div className="text-xs text-muted">{t('common.none')}</div>
                  ) : null}
                </div>
              </InspectorBlock>
              <InspectorBlock title={t('plugins.instances', { n: plugins.forks[node.name]?.length ?? 1 })}>
                <div className="space-y-1.5">
                  {instances.map((instance) => (
                    <button
                      key={instance}
                      type="button"
                      onClick={() => onNavigate(instance)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                        instance === node.path ? 'border-accent/40 bg-accent/5 text-accent' : 'border-border text-muted hover:bg-foreground/5',
                      )}
                    >
                      <span className="wc-mono truncate">{instance || 'default'}</span>
                      {instance === node.path ? <Check size={14} /> : null}
                    </button>
                  ))}
                </div>
              </InspectorBlock>
            </>
          ) : (
            <EmptyState title={t('common.noData')} icon={Layers} />
          )}
        </div>
      ) : null}

      {tab === 'usage' ? (
        <div className="p-5">
          {pkg?.runtime?.usage ? (
            <Markdown source={localize(pkg.runtime.usage)} />
          ) : (
            <EmptyState title={t('common.noData')} icon={Info} />
          )}
        </div>
      ) : null}

      {tab === 'json' ? (
        <div className="p-5">
          <p className="mb-2 text-xs text-muted">{t('plugins.rawJson')}</p>
          <TextArea
            fullWidth
            rows={18}
            className="wc-mono text-xs"
            value={jsonText || JSON.stringify(draft ?? {}, null, 2)}
            onChange={(event) => {
              setJsonText(event.target.value)
              try {
                JSON.parse(event.target.value)
                setJsonError(null)
              } catch {
                setJsonError(t('plugins.rawJsonInvalid'))
              }
            }}
          />
          {jsonError ? (
            <div className="mt-2 flex items-center gap-1 text-xs text-rose-500">
              <TriangleAlert size={13} /> {jsonError}
            </div>
          ) : null}
          <div className="mt-3 flex items-center justify-between">
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                void copyText(jsonText || JSON.stringify(draft ?? {}, null, 2))
                notify.success(t('common.copied'))
              }}
            >
              <Copy size={14} /> {t('common.copy')}
            </Button>
            <Button
              size="sm"
              isDisabled={!!jsonError}
              onPress={() => {
                try {
                  const parsed = JSON.parse(jsonText)
                  userEdited.current = true
                  setDraft(parsed ?? {})
                  setTab('config')
                } catch {
                  setJsonError(t('plugins.rawJsonInvalid'))
                }
              }}
            >
              {t('common.apply')}
            </Button>
          </div>
        </div>
      ) : null}

      <Modal.Backdrop isOpen={renameOpen} onOpenChange={setRenameOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.Header>
              <Modal.Heading>{t('plugins.renameTitle')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <TextArea fullWidth rows={1} value={renameValue} onChange={(event) => setRenameValue(event.target.value)} placeholder={t('plugins.renamePrompt')} />
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={() => setRenameOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" onPress={() => void rename()}>
                {t('common.save')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={removeOpen} onOpenChange={setRemoveOpen}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[420px]">
            <Modal.Header>
              <Modal.Heading>{t('common.remove')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                {t('plugins.removeConfirm', { kind: t('plugins.removePlugin'), name: displayName })}
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={() => setRemoveOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" variant="danger" onPress={() => void remove()}>
                {t('common.remove')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Inspector>
  )
}
