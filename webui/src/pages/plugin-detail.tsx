import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Dropdown, Label, Modal, Switch, TextArea } from '@heroui/react'
import {
  ArrowLeft,
  Braces,
  Check,
  Copy,
  GitBranch,
  Info,
  Link2,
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
import {
  getEnvInfo,
  getFullName,
  getStatus,
  hasCoreDeps,
  processPlugins,
} from '../lib/plugin'
import type { PackageData } from '../lib/types'
import { cloneJSON, validate } from '../lib/schema'
import { cn, copyText } from '../lib/utils'
import { notify } from '../lib/notify'
import { PluginIcon } from '../components/plugin-icon'
import { SchemaForm } from '../components/schema-form'
import { Markdown } from '../components/markdown'
import {
  EmptyState,
  ErrorState,
  HealthChip,
  InfoRow,
  LoadingState,
  Notice,
  PageHeader,
  Section,
  ToneChip,
} from '../components/ui'

function same(a: any, b: any): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export default function PluginDetailPage() {
  const { t, localize } = useI18n()
  const params = useParams()
  const navigate = useNavigate()
  const path = params['*'] ?? ''
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages')
  const services = useService<Record<string, any>>('services')

  const plugins = useMemo(() => processPlugins(config), [config])
  const node = plugins.paths[path]
  const isGlobal = !path
  const packagesMap = packages ?? {}
  const fullName = node ? getFullName(node, packagesMap) : undefined
  const pkg = isGlobal ? packagesMap[''] : fullName ? packagesMap[fullName] : undefined
  const schema = isGlobal ? packagesMap['']?.runtime?.schema : pkg?.runtime?.schema
  const env = node ? getEnvInfo(node, packagesMap, services) : undefined
  const health = node ? getStatus(node, packagesMap) : 'unknown'

  const [draft, setDraft] = useState<any>(() => cloneJSON(node?.config))
  const [jsonOpen, setJsonOpen] = useState(false)
  const [jsonText, setJsonText] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [removeOpen, setRemoveOpen] = useState(false)
  const [waited, setWaited] = useState(false)
  const pathRef = useRef(path)
  const userEdited = useRef(false)
  const lastStoreJSON = useRef<string>('')

  const updateDraft = (value: any) => {
    userEdited.current = true
    setDraft(value)
  }

  // Reset the draft when navigating to another plugin.
  useEffect(() => {
    if (pathRef.current === path) return
    pathRef.current = path
    userEdited.current = false
    lastStoreJSON.current = ''
    setDraft(cloneJSON(node?.config))
  }, [path, node?.config])

  // Keep the draft in sync with the store while the user has no local edits.
  const storeJSON = JSON.stringify(node?.config ?? null)
  useEffect(() => {
    lastStoreJSON.current = storeJSON
    if (userEdited.current) return
    setDraft(cloneJSON(node?.config))
  }, [storeJSON])

  useEffect(() => {
    if (node) return setWaited(true)
    const timer = setTimeout(() => setWaited(true), 2500)
    return () => clearTimeout(timer)
  }, [node])

  const dirty = !same(draft, node?.config)

  useEffect(() => {
    if (!dirty) return
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  })

  if (config === null) {
    return (
      <>
        <PageHeader title={t('plugins.title')} />
        <ErrorState title={t('plugins.noConfigService')} description={t('plugins.noConfigServiceHint')} />
      </>
    )
  }
  if (config === undefined || packages === undefined) {
    return <LoadingState />
  }
  if (!node && !isGlobal) {
    if (!waited) return <LoadingState />
    return (
      <>
        <PageHeader title={t('plugins.title')} actions={<Button size="sm" variant="secondary" onPress={() => navigate('/plugins')}><ArrowLeft size={15} /> {t('common.back')}</Button>} />
        <ErrorState title={t('plugins.missing')} description={t('plugins.missingHint')} onRetry={() => navigate('/plugins')} retryLabel={t('common.back')} />
      </>
    )
  }

  const displayName = isGlobal ? t('plugins.globalTitle') : node?.label || node?.name || ''
  const description = localize(pkg?.manifest?.description) || localize(pkg?.package?.description)
  const packageName = isGlobal ? '' : pkg?.package?.name || fullName || node?.name
  const multipleInstances = node ? (plugins.forks[node.name]?.length ?? 0) > 1 : false
  const canToggle = !isGlobal && !hasCoreDeps(node!) 
  const disabled = !!node?.disabled

  async function save() {
    if (busy) return
    if (schema) {
      const error = validate(schema, draft)
      if (error) {
        notify.error(t('plugins.rawJsonInvalid'), error)
        return
      }
    }
    setBusy(true)
    try {
      if (isGlobal) {
        await manager.appReload(draft ?? {})
        notify.success(t('plugins.appReloaded'))
      } else if (node) {
        if (node.disabled) await manager.enable(node, draft)
        else await manager.reload(node.parent?.path ?? '', node.id, draft)
        notify.success(t('plugins.configSaved'))
      }
      userEdited.current = false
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
      navigate('/plugins')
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
      navigate(`/plugins/${node.name}:${ident}`)
    } catch (error) {
      notify.error(t('common.clone'), error)
    }
  }

  function openJson() {
    setJsonText(JSON.stringify(draft ?? {}, null, 2))
    setJsonError(null)
    setJsonOpen(true)
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onPress={() => navigate('/plugins')}>
          <ArrowLeft size={15} /> {t('common.back')}
        </Button>
        <span className="text-xs text-muted">/</span>
        <button type="button" onClick={() => navigate('/plugins')} className="text-xs text-muted transition-colors hover:text-foreground">
          {t('plugins.title')}
        </button>
        <span className="text-xs text-muted">/</span>
        <span className="truncate text-xs font-medium text-foreground">{displayName}</span>
      </div>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <PluginIcon pkg={pkg} name={isGlobal ? 'global' : node?.name} size="xl" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">{displayName}</h1>
              {!isGlobal ? <HealthChip health={health} /> : null}
              {dirty ? <ToneChip tone="warning">{t('plugins.unsaved')}</ToneChip> : null}
              {multipleInstances ? <ToneChip tone="accent"><GitBranch size={10} /> {t('plugins.instances', { n: plugins.forks[node!.name].length })}</ToneChip> : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              {packageName ? <span className="wc-mono">{packageName}</span> : null}
              {node?.path ? <span className="wc-mono">#{node.path}</span> : null}
              {pkg?.package?.version ? <span className="wc-mono">v{pkg.package.version}</span> : null}
            </div>
            {description ? <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isGlobal ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5">
              <span className="text-xs text-muted">{disabled ? t('common.disabled') : t('common.enabled')}</span>
              <Switch
                size="sm"
                isSelected={!disabled}
                isDisabled={busy || !canToggle}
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
          ) : null}
          <Button size="sm" variant="secondary" isDisabled={busy} onPress={openJson}>
            <Braces size={15} /> {t('plugins.rawJson')}
          </Button>
          <Button size="sm" isDisabled={busy || (!dirty && !isGlobal)} onPress={() => void save()}>
            <Save size={15} /> {isGlobal ? t('common.save') : t('plugins.saveAndReload')}
          </Button>
          {!isGlobal ? (
            <Dropdown>
              <Button isIconOnly size="sm" variant="secondary" aria-label={t('common.more')}>
                <MoreHorizontal size={16} />
              </Button>
              <Dropdown.Popover>
                <Dropdown.Menu
                  onAction={(key) => {
                    if (key === 'rename') {
                      setRenameValue(node?.label || '')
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
                  <Dropdown.Item id="remove" textValue={t('common.remove')} variant="danger" isDisabled={hasCoreDeps(node!)}>
                    <Trash2 size={14} />
                    <Label>{t('common.remove')}</Label>
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {!isGlobal && env?.missing ? (
            <Notice
              title={t('plugins.missing')}
              description={t('plugins.missingHint')}
              status="warning"
              action={<Button size="sm" variant="secondary" onPress={() => navigate('/market')}>{t('plugins.goMarket')}</Button>}
            />
          ) : null}
          {!isGlobal && health === 'failed' ? (
            <Notice title={t('plugins.status.failed')} description={t('plugins.failedHint')} status="danger" />
          ) : null}
          {!isGlobal && disabled ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-surface-secondary/50 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-muted">
                <Info size={15} /> {t('plugins.status.disabled')} — {t('common.enable')}
              </div>
              <Button size="sm" variant="secondary" isDisabled={busy || !canToggle} onPress={() => void toggle(true)}>
                {t('plugins.enable')}
              </Button>
            </div>
          ) : null}
          {!isGlobal && env && (env.peer && Object.keys(env.peer).length > 0 || Object.keys(env.using).length > 0) ? (
            <Section title={t('plugins.dependencies')} description={t('plugins.services')}>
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
              </div>
            </Section>
          ) : null}
          <Section
            title={isGlobal ? t('plugins.globalTitle') : t('plugins.config')}
            description={isGlobal ? t('plugins.globalHint') : pkg?.runtime?.usage ? undefined : undefined}
            actions={dirty ? <ToneChip tone="warning">{t('plugins.unsaved')}</ToneChip> : null}
          >
            {!isGlobal && env?.missing ? null : schema ? (
              <SchemaForm schema={schema} value={draft} initial={node?.config} disabled={busy} onChange={updateDraft} />
            ) : (
              <EmptyState title={t('plugins.noSchema')} description={t('plugins.rawJson')} icon={Settings2} className="py-8" />
            )}
          </Section>
          {!isGlobal && pkg?.runtime?.usage ? (
            <Section title={t('plugins.usage')}>
              <Markdown source={localize(pkg.runtime.usage)} />
            </Section>
          ) : null}
        </div>

        <div className="space-y-5">
          <Section title={t('common.details')}>
            <div>
              <InfoRow label={t('common.status')}>{!isGlobal ? <HealthChip health={health} /> : <ToneChip tone="accent">{t('plugins.globalTitle')}</ToneChip>}</InfoRow>
              {packageName ? <InfoRow label={t('common.version')}><span className="wc-mono">{pkg?.package?.version || '—'}</span></InfoRow> : null}
              {node?.path ? <InfoRow label="path"><span className="wc-mono break-all">{node.path}</span></InfoRow> : null}
              {node?.name ? <InfoRow label="plugin"><span className="wc-mono">{node.name}</span></InfoRow> : null}
              {env && !env.missing && !isGlobal ? (
                <InfoRow label={t('plugins.services')}>
                  <span className="flex flex-wrap justify-end gap-1">
                    {env.impl.length ? env.impl.map((name) => <ToneChip key={name} tone="accent">{name}</ToneChip>) : <span className="text-muted">{t('common.none')}</span>}
                  </span>
                </InfoRow>
              ) : null}
            </div>
          </Section>

          {!isGlobal && multipleInstances ? (
            <Section title={t('plugins.selectFork')}>
              <div className="space-y-1.5">
                {plugins.forks[node!.name].map((forkPath) => {
                  return (
                    <button
                      key={forkPath}
                      type="button"
                      onClick={() => navigate(`/plugins/${forkPath}`)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                        forkPath === node!.path ? 'border-accent/40 bg-accent/5 text-accent' : 'border-border text-muted hover:bg-foreground/5',
                      )}
                    >
                      <span className="wc-mono truncate">{forkPath || 'default'}</span>
                      {forkPath === node!.path ? <Check size={14} /> : null}
                    </button>
                  )
                })}
              </div>
            </Section>
          ) : null}

          {!isGlobal && pkg ? (
            <Section title={t('market.links')}>
              <div className="space-y-1">
                {Object.entries(pkg.package?.links ?? {}).map(([key, url]) => (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
                  >
                    <span className="truncate">{key}</span>
                    <Link2 size={13} className="shrink-0" />
                  </a>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    void copyText(packageName || '')
                    notify.success(t('common.copied'))
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  <span className="truncate">{t('common.copy')} · {packageName}</span>
                  <Copy size={13} className="shrink-0" />
                </button>
              </div>
            </Section>
          ) : null}
        </div>
      </div>

      {/* raw JSON editor */}
      <Modal.Backdrop isOpen={jsonOpen} onOpenChange={setJsonOpen}>
          <Modal.Container>
            <Modal.Dialog className="sm:max-w-[720px]">
              <Modal.Header>
                <Modal.Heading>{t('plugins.rawJson')}</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <TextArea
                  fullWidth
                  rows={16}
                  className="wc-mono text-xs"
                  value={jsonText}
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
              </Modal.Body>
              <Modal.Footer>
                <Button size="sm" variant="ghost" onPress={() => setJsonOpen(false)}>
                  {t('common.cancel')}
                </Button>
                <Button
                  size="sm"
                  isDisabled={!!jsonError}
                  onPress={() => {
                    try {
                      const parsed = JSON.parse(jsonText)
                      updateDraft(parsed ?? {})
                      setJsonOpen(false)
                    } catch {
                      setJsonError(t('plugins.rawJsonInvalid'))
                    }
                  }}
                >
                  {t('common.apply')}
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>

      {/* rename */}
      <Modal.Backdrop isOpen={renameOpen} onOpenChange={setRenameOpen}>
          <Modal.Container>
            <Modal.Dialog className="sm:max-w-[420px]">
              <Modal.Header>
                <Modal.Heading>{t('plugins.renameTitle')}</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <TextArea
                  fullWidth
                  rows={1}
                  value={renameValue}
                  onChange={(event) => setRenameValue(event.target.value)}
                  placeholder={t('plugins.renamePrompt')}
                />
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

      {/* remove */}
      <Modal.Backdrop isOpen={removeOpen} onOpenChange={setRemoveOpen}>
          <Modal.Container>
            <Modal.Dialog className="sm:max-w-[420px]">
              <Modal.Header>
                <Modal.Heading>{t('common.remove')}</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <p className="text-sm text-muted">
                  {t('plugins.removeConfirm', { kind: node?.group ? t('plugins.group') : t('plugins.removePlugin'), name: displayName })}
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
    </>
  )
}
