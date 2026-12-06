import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Avatar, Button, Input, Label, Switch, Tabs } from '@heroui/react'
import {
  Check,
  ExternalLink,
  Globe,
  Info,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Save,
  Settings2,
  Shield,
  SunMedium,
  Trash2,
  UserRound,
} from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useTheme, type ThemeMode } from '../lib/theme'
import { useAuth } from '../lib/auth'
import { useService } from '../lib/console'
import { client } from '../lib/protocol'
import { manager } from '../lib/manager'
import { cloneJSON, validate } from '../lib/schema'
import type { PackageData } from '../lib/types'
import { cn, formatTime, relativeTime } from '../lib/utils'
import { notify } from '../lib/notify'
import { SchemaForm } from '../components/schema-form'
import {
  EmptyState,
  ErrorState,
  InfoRow,
  LoadingState,
  Notice,
  PageHeader,
  Section,
  ToneChip,
} from '../components/ui'

type TabKey = 'appearance' | 'global' | 'account' | 'about'
const TABS: TabKey[] = ['appearance', 'global', 'account', 'about']

export default function SettingsPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const initial = searchParams.get('tab') as TabKey | null
  const [tab, setTab] = useState<TabKey>(initial && TABS.includes(initial) ? initial : 'appearance')

  useEffect(() => {
    const next = searchParams.get('tab') as TabKey | null
    if (next && TABS.includes(next) && next !== tab) setTab(next)
  }, [searchParams])

  return (
    <>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <Tabs
        className="w-full"
        selectedKey={tab}
        onSelectionChange={(key) => {
          const next = key as TabKey
          setTab(next)
          setSearchParams(next === 'appearance' ? {} : { tab: next }, { replace: true })
        }}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label={t('settings.title')}>
            <Tabs.Tab id="appearance">
              <Palette size={15} />
              {t('settings.tab.appearance')}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="global">
              <Settings2 size={15} />
              {t('settings.tab.global')}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="account">
              <UserRound size={15} />
              {t('settings.tab.account')}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="about">
              <Info size={15} />
              {t('settings.tab.about')}
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel className="pt-6" id="appearance">
          <AppearancePanel />
        </Tabs.Panel>
        <Tabs.Panel className="pt-6" id="global">
          <GlobalPanel />
        </Tabs.Panel>
        <Tabs.Panel className="pt-6" id="account">
          <AccountPanel />
        </Tabs.Panel>
        <Tabs.Panel className="pt-6" id="about">
          <AboutPanel />
        </Tabs.Panel>
      </Tabs>
    </>
  )
}

function AppearancePanel() {
  const { t, locale, setLocale } = useI18n()
  const { mode, setMode, resolved } = useTheme()
  const [collapsedDefault, setCollapsedDefault] = useState(() => {
    try {
      return localStorage.getItem('wc-sidebar-collapsed') === '1'
    } catch {
      return false
    }
  })

  const themes: Array<{ value: ThemeMode; label: string; icon: typeof SunMedium }> = [
    { value: 'light', label: t('settings.theme.light'), icon: SunMedium },
    { value: 'dark', label: t('settings.theme.dark'), icon: Moon },
    { value: 'system', label: t('settings.theme.system'), icon: Monitor },
  ]

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">
        <Section title={t('settings.theme')} description={t('settings.themeHint')}>
          <div className="grid gap-3 sm:grid-cols-3">
            {themes.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={cn(
                  'flex flex-col items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                  mode === value ? 'border-accent bg-accent/5 shadow-sm' : 'border-border hover:border-accent/30 hover:bg-foreground/3',
                )}
              >
                <div className="flex w-full items-center justify-between">
                  <span className={cn('flex size-9 items-center justify-center rounded-xl', mode === value ? 'bg-accent/12 text-accent' : 'bg-foreground/5 text-muted')}>
                    <Icon size={18} />
                  </span>
                  {mode === value ? <Check size={16} className="text-accent" /> : null}
                </div>
                <div>
                  <div className="text-sm font-medium text-foreground">{label}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {value === 'system' ? (resolved === 'dark' ? t('settings.theme.dark') : t('settings.theme.light')) : value === 'dark' ? 'data-theme="dark"' : 'data-theme="light"'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Section>

        <Section title={t('settings.language')} description={t('settings.languageHint')}>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'zh-CN' as const, label: '简体中文', icon: '中' },
              { value: 'en-US' as const, label: 'English', icon: 'EN' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setLocale(item.value)}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm transition-colors',
                  locale === item.value ? 'border-accent bg-accent/5 text-accent' : 'border-border text-muted hover:bg-foreground/5 hover:text-foreground',
                )}
              >
                <span className="flex size-6 items-center justify-center rounded-md bg-foreground/5 text-[10px] font-semibold">{item.icon}</span>
                {item.label}
                {locale === item.value ? <Check size={14} /> : null}
              </button>
            ))}
          </div>
        </Section>

        <Section title={t('settings.sidebar')} description={t('settings.sidebarHint')}>
          <div className="flex items-center justify-between gap-4">
            <div className="text-xs text-muted">{t('settings.sidebarHint')}</div>
            <Switch
              isSelected={collapsedDefault}
              onChange={(value) => {
                setCollapsedDefault(value)
                try {
                  localStorage.setItem('wc-sidebar-collapsed', value ? '1' : '0')
                } catch {}
              }}
            >
              <Switch.Content>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch.Content>
            </Switch>
          </div>
        </Section>
      </div>

      <Section title={t('settings.appearancePreview')} description={t('settings.appearancePreviewHint')}>
        <div className="space-y-3">
          <div className="rounded-2xl border border-border bg-background p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="size-2 rounded-full bg-accent" />
              <span className="text-xs font-medium text-foreground">WhiteCat</span>
              <span className="ms-auto text-[10px] text-muted">console</span>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 w-3/4 rounded-full bg-foreground/10" />
              <div className="h-2 w-1/2 rounded-full bg-foreground/6" />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="h-12 rounded-lg border border-border bg-surface" />
                <div className="h-12 rounded-lg border border-border bg-surface" />
              </div>
            </div>
          </div>
          <div className="text-[11px] text-muted">
            {t('settings.theme')}: {mode} · {resolved}
          </div>
        </div>
      </Section>
    </div>
  )
}

function GlobalPanel() {
  const { t } = useI18n()
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages')
  const globalPkg = packages?.['']
  const schema = globalPkg?.runtime?.schema
  const [draft, setDraft] = useState<any>(() => cloneJSON(config))
  const [busy, setBusy] = useState(false)
  const [edited, setEdited] = useState(false)

  useEffect(() => {
    if (!edited) setDraft(cloneJSON(config))
  }, [JSON.stringify(config ?? null)])

  if (config === null) {
    return <ErrorState title={t('settings.globalUnavailable')} description={t('settings.globalUnavailableHint')} />
  }
  if (config === undefined || packages === undefined) return <LoadingState />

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
      await manager.appReload(draft ?? {})
      setEdited(false)
      notify.success(t('plugins.appReloaded'))
    } catch (error) {
      notify.error(t('common.save'), error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Notice title={t('settings.globalHint')} status="default" />
      <Section
        title={t('plugins.globalTitle')}
        actions={
          <>
            <Button size="sm" variant="ghost" isDisabled={busy || !edited} onPress={() => { setEdited(false); setDraft(cloneJSON(config)) }}>
              {t('common.reset')}
            </Button>
            <Button size="sm" isDisabled={busy || !edited} onPress={() => void save()}>
              <Save size={15} /> {t('common.save')}
            </Button>
          </>
        }
      >
        {schema ? (
          <SchemaForm
            schema={schema}
            value={draft}
            initial={config}
            disabled={busy}
            onChange={(value) => {
              setEdited(true)
              setDraft(value)
            }}
          />
        ) : (
          <EmptyState title={t('plugins.noSchema')} icon={Settings2} className="py-8" />
        )}
      </Section>
    </div>
  )
}

function AccountPanel() {
  const { t } = useI18n()
  const auth = useAuth()
  const [name, setName] = useState(auth.user?.name ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setName(auth.user?.name ?? '')
  }, [auth.user?.name])

  if (!auth.available) {
    return (
      <div className="space-y-5">
        <Notice title={t('settings.accountUnavailable')} description={t('settings.accountUnavailableHint')} status="default" />
      </div>
    )
  }
  if (!auth.user) {
    return <ErrorState title={t('settings.account.unauthorized')} onRetry={() => void auth.loginToken(0, '')} retryLabel={t('login.submit')} />
  }
  const user = auth.user
  const tokens = user.tokens ?? []

  async function updateSelf() {
    setBusy(true)
    try {
      const data: Record<string, any> = {}
      if (name !== user.name) data.name = name
      if (password) data.password = password
      if (!Object.keys(data).length) return
      await client.send('user/update', data)
      setPassword('')
      notify.success(t('common.save'))
    } catch (error) {
      notify.error(t('common.save'), error)
    } finally {
      setBusy(false)
    }
  }

  async function deleteToken(inc: number) {
    try {
      await client.send('user/delete-token', inc)
      notify.success(t('common.delete'))
    } catch (error) {
      notify.error(t('common.delete'), error)
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">
        <Section title={t('auth.profile')}>
          <div className="mb-4 flex items-center gap-3">
            <Avatar className="size-14">
              <Avatar.Fallback>{(user.name || 'W').slice(0, 1).toUpperCase()}</Avatar.Fallback>
            </Avatar>
            <div>
              <div className="text-base font-semibold text-foreground">{user.name || t('auth.user')}</div>
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <Shield size={12} />
                {t('settings.account.authority')} {user.authority}
                {user.authority >= 4 ? <ToneChip tone="accent">{t('auth.admin')}</ToneChip> : null}
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="mb-1 block text-xs text-muted">{t('settings.account.name')}</Label>
              <Input fullWidth value={name} onChange={(event) => setName(event.target.value)} aria-label={t('settings.account.name')} />
            </div>
            <div>
              <Label className="mb-1 block text-xs text-muted">{t('login.password')}</Label>
              <Input fullWidth type="password" value={password} placeholder="••••••••" onChange={(event) => setPassword(event.target.value)} aria-label={t('login.password')} />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button size="sm" isDisabled={busy} onPress={() => void updateSelf()}>
              <Save size={15} /> {t('common.save')}
            </Button>
          </div>
        </Section>

        <Section title={t('settings.account.tokens')} description={t('settings.account.tokensHint')}>
          {tokens.length ? (
            <div className="space-y-2">
              {tokens.map((item: any) => (
                <div key={item.inc} className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3 py-2.5">
                  <KeyRound size={15} className="text-muted" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-foreground">
                      <ToneChip tone="neutral">{item.type || 'token'}</ToneChip>
                      <span className="wc-mono text-[10px] text-muted">#{item.inc}</span>
                      {item.expiredAt && item.expiredAt <= Date.now() ? <ToneChip tone="danger">expired</ToneChip> : null}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted">
                      {item.userAgent || '—'} · {item.address || '—'}
                    </div>
                  </div>
                  <div className="text-[10px] text-muted">
                    {item.lastUsedAt ? relativeTime(item.lastUsedAt) : formatTime(item.expiredAt)}
                  </div>
                  <Button size="sm" variant="danger-soft" isIconOnly aria-label={t('common.delete')} onPress={() => void deleteToken(item.inc)}>
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title={t('common.noData')} icon={KeyRound} className="py-8" />
          )}
        </Section>
      </div>

      <div className="space-y-5">
        <Section title={t('settings.account.logout')}>
          <p className="mb-4 text-xs text-muted">{t('settings.account.logoutHint')}</p>
          <Button size="sm" variant="danger-soft" fullWidth onPress={() => void auth.logout()}>
            <LogOut size={15} /> {t('settings.account.logout')}
          </Button>
        </Section>
        <Section title={t('common.details')}>
          <InfoRow label={t('settings.account.name')}>{user.name || '—'}</InfoRow>
          <InfoRow label="ID"><span className="wc-mono">{user.id}</span></InfoRow>
          <InfoRow label={t('settings.account.authority')}>{user.authority}</InfoRow>
        </Section>
      </div>
    </div>
  )
}

function AboutPanel() {
  const { t } = useI18n()
  const envinfo = useService<{ koishi?: Record<string, string>; binaries?: Record<string, string>; system?: Record<string, string> }>('envinfo')

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Section title={t('settings.about')} description={t('settings.aboutDesc')}>
        <div className="flex items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <Globe size={26} />
          </div>
          <div>
            <div className="text-base font-semibold text-foreground">WhiteCat Console</div>
            <div className="text-xs text-muted">React 19 · HeroUI 3 · Vite</div>
          </div>
        </div>
        <div className="mt-5">
          <InfoRow label={t('settings.frontend')}><span className="wc-mono">{__APP_VERSION__}</span></InfoRow>
          <InfoRow label={t('settings.build')}><span className="wc-mono">{__BUILD_TIME__.slice(0, 19).replace('T', ' ')}</span></InfoRow>
          <InfoRow label={t('settings.protocol')}>{t('settings.protocolValue')}</InfoRow>
          <InfoRow label={t('settings.license')}>AGPL-3.0</InfoRow>
        </div>
      </Section>

      <div className="space-y-5">
        <Section title={t('settings.backend')}>
          {envinfo?.koishi ? (
            Object.entries(envinfo.koishi).map(([key, value]) => (
              <InfoRow key={key} label={key}><span className="wc-mono">{value}</span></InfoRow>
            ))
          ) : (
            <div className="py-4 text-center text-xs text-muted">{t('common.noData')}</div>
          )}
        </Section>
        <Section title={t('dashboard.binaries')}>
          {envinfo?.binaries ? (
            Object.entries(envinfo.binaries).map(([key, value]) => (
              <InfoRow key={key} label={key}><span className="wc-mono">{value}</span></InfoRow>
            ))
          ) : (
            <div className="py-4 text-center text-xs text-muted">{t('common.noData')}</div>
          )}
        </Section>
        <Section title={t('settings.links')}>
          <a href="https://koishi.chat" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-foreground/5 hover:text-foreground">
            Koishi <ExternalLink size={13} />
          </a>
          <a href="https://github.com/koishijs/koishi" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-foreground/5 hover:text-foreground">
            GitHub <ExternalLink size={13} />
          </a>
          <a href="https://www.heroui.com" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-foreground/5 hover:text-foreground">
            HeroUI <ExternalLink size={13} />
          </a>
        </Section>
      </div>
    </div>
  )
}
