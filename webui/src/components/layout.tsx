import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Button, Dropdown, Input, Label, Modal } from '@heroui/react'
import {
  Blocks,
  Command,
  CornerDownLeft,
  Languages,
  LayoutDashboard,
  LogOut,
  Moon,
  Monitor,
  ScrollText,
  Search,
  Settings,
  Store,
  SunMedium,
  UserRound,
  Wand2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useI18n, type MessageKey } from '../lib/i18n'
import { useTheme, type ThemeMode } from '../lib/theme'
import { useAuth } from '../lib/auth'
import { useConsole, useService } from '../lib/console'
import { client } from '../lib/protocol'
import { processPlugins } from '../lib/plugin'
import type { PackageData } from '../lib/types'
import { cn } from '../lib/utils'
import { notify } from '../lib/notify'
import { readRecentPlugins } from '../lib/recent'
import { PluginIcon } from './plugin-icon'

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="wc-brand-nav" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#wc-brand-nav)" />
      <path
        d="M20 18c0 8-2 12-6 16 4 1 6 4 6 8v4h8v-9c0-3 1-5 4-5s4 2 4 5v9h8v-4c0-4 2-7 6-8-4-4-6-8-6-16H20z"
        fill="#fff"
        opacity=".96"
      />
      <circle cx="24" cy="27" r="2" fill="#1e1b4b" />
      <circle cx="40" cy="27" r="2" fill="#1e1b4b" />
    </svg>
  )
}

interface NavItem {
  to: string
  label: MessageKey
  icon: typeof LayoutDashboard
  match: (pathname: string) => boolean
}

const NAV: NavItem[] = [
  { to: '/', label: 'nav.dashboard', icon: LayoutDashboard, match: (path) => path === '/' },
  { to: '/plugins', label: 'nav.plugins', icon: Blocks, match: (path) => path.startsWith('/plugins') },
  { to: '/market', label: 'nav.market', icon: Store, match: (path) => path.startsWith('/market') },
  { to: '/logs', label: 'nav.logs', icon: ScrollText, match: (path) => path.startsWith('/logs') },
  { to: '/settings', label: 'nav.settings', icon: Settings, match: (path) => path.startsWith('/settings') },
]

function ConnectionPill({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  const state = useConsole()
  const status = state.status
  const connected = status === 'connected'
  const label = connected
    ? t('connection.connected')
    : status === 'reconnecting'
      ? t('connection.reconnecting')
      : status === 'connecting'
        ? t('connection.connecting')
        : t('connection.closed')
  return (
    <div
      title={client.lastError || label}
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
        connected
          ? 'border-emerald-500/25 bg-emerald-500/8 text-emerald-600 dark:text-emerald-400'
          : status === 'closed'
            ? 'border-rose-500/25 bg-rose-500/8 text-rose-500'
            : 'border-amber-500/25 bg-amber-500/8 text-amber-600 dark:text-amber-400',
        compact && 'px-2',
      )}
    >
      {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
      <span className={cn(compact && 'hidden sm:inline')}>{label}</span>
    </div>
  )
}

function ThemeMenu() {
  const { t } = useI18n()
  const { mode, setMode, resolved } = useTheme()
  const Icon = mode === 'system' ? Monitor : resolved === 'dark' ? Moon : SunMedium
  return (
    <Dropdown>
      <Button aria-label={t('settings.theme')} isIconOnly size="sm" variant="ghost" className="rounded-full">
        <Icon size={17} />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu onAction={(key) => setMode(key as ThemeMode)} selectedKeys={[mode]} selectionMode="single">
          <Dropdown.Item id="light" textValue={t('settings.theme.light')}>
            <SunMedium size={15} />
            <Label>{t('settings.theme.light')}</Label>
          </Dropdown.Item>
          <Dropdown.Item id="dark" textValue={t('settings.theme.dark')}>
            <Moon size={15} />
            <Label>{t('settings.theme.dark')}</Label>
          </Dropdown.Item>
          <Dropdown.Item id="system" textValue={t('settings.theme.system')}>
            <Monitor size={15} />
            <Label>{t('settings.theme.system')}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  )
}

function LocaleMenu() {
  const { locale, setLocale, t } = useI18n()
  return (
    <Dropdown>
      <Button aria-label={t('settings.language')} isIconOnly size="sm" variant="ghost" className="rounded-full">
        <Languages size={17} />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu onAction={(key) => setLocale(key as 'zh-CN' | 'en-US')} selectedKeys={[locale]} selectionMode="single">
          <Dropdown.Item id="zh-CN" textValue="简体中文">
            <Label>简体中文</Label>
          </Dropdown.Item>
          <Dropdown.Item id="en-US" textValue="English">
            <Label>English</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  )
}

function UserMenu() {
  const { t } = useI18n()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) {
    return (
      <Button size="sm" variant="secondary" className="rounded-full" onPress={() => navigate('/settings?tab=account')}>
        <UserRound size={15} />
        <span className="hidden sm:inline">{t('login.submit')}</span>
      </Button>
    )
  }
  return (
    <Dropdown>
      <Button isIconOnly aria-label={t('auth.user')} size="sm" variant="ghost" className="rounded-full">
        <Avatar className="size-7">
          <Avatar.Fallback className="text-[11px]">{(user.name || 'W').slice(0, 1).toUpperCase()}</Avatar.Fallback>
        </Avatar>
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu
          onAction={(key) => {
            if (key === 'account') navigate('/settings?tab=account')
            if (key === 'logout') void logout()
          }}
        >
          <Dropdown.Item id="account" textValue={t('auth.profile')}>
            <UserRound size={15} />
            <Label>{user.name || t('auth.user')}</Label>
          </Dropdown.Item>
          <Dropdown.Item id="logout" textValue={t('auth.logout')} variant="danger">
            <LogOut size={15} />
            <Label>{t('auth.logout')}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  )
}

interface PaletteEntry {
  id: string
  section: string
  label: string
  hint?: string
  icon: ReactNode
  run(): void
}

function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const { t, localize } = useI18n()
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages') ?? {}
  const { setMode } = useTheme()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const plugins = useMemo(() => processPlugins(config), [config])

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = []
    const go = (to: string) => {
      onOpenChange(false)
      navigate(to)
    }
    for (const item of NAV) {
      list.push({
        id: `nav:${item.to}`,
        section: t('palette.section.pages'),
        label: t(item.label),
        hint: item.to,
        icon: <item.icon size={15} />,
        run: () => go(item.to),
      })
    }
    list.push(
      {
        id: 'action:add-plugin',
        section: t('palette.section.actions'),
        label: t('plugins.addPlugin'),
        hint: 'plugins?add=1',
        icon: <Blocks size={15} />,
        run: () => go('/plugins?add=1'),
      },
      {
        id: 'action:market-refresh',
        section: t('palette.section.actions'),
        label: t('common.refresh') + ' · ' + t('nav.market'),
        icon: <Store size={15} />,
        run: () => {
          onOpenChange(false)
          client.send('market/refresh').then(() => notify.success(t('common.refresh'))).catch((error) => notify.error(t('common.refresh'), error))
        },
      },
      {
        id: 'action:theme',
        section: t('palette.section.actions'),
        label: t('settings.theme'),
        icon: <SunMedium size={15} />,
        run: () => {
          setMode(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
          onOpenChange(false)
        },
      },
      {
        id: 'action:logs',
        section: t('palette.section.actions'),
        label: t('nav.logs'),
        icon: <ScrollText size={15} />,
        run: () => go('/logs'),
      },
    )
    if (user) {
      list.push({
        id: 'action:logout',
        section: t('palette.section.actions'),
        label: t('auth.logout'),
        icon: <LogOut size={15} />,
        run: () => {
          onOpenChange(false)
          void logout()
        },
      })
    }

    const recents = readRecentPlugins()
    for (const recent of recents.slice(0, 4)) {
      list.push({
        id: `recent:${recent.path}`,
        section: t('palette.section.recent'),
        label: recent.name,
        hint: recent.path,
        icon: <Wand2 size={15} />,
        run: () => go(`/plugins?plugin=${encodeURIComponent(recent.path)}`),
      })
    }

    for (const node of plugins.data) {
      const fullName = Object.keys(packages).find((name) => name.endsWith(`plugin-${node.name}`))
      const pkg = fullName ? packages[fullName] : undefined
      list.push({
        id: `plugin:${node.path}`,
        section: t('palette.section.plugins'),
        label: node.label || node.name,
        hint: localize(pkg?.manifest?.description) || node.path,
        icon: <PluginIcon pkg={pkg} name={node.name} size="sm" />,
        run: () => go(`/plugins?plugin=${encodeURIComponent(node.path)}`),
      })
    }
    return list
  }, [config, packages, localize, onOpenChange, plugins, setMode, t, user, logout, navigate])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return entries
    return entries.filter((entry) => `${entry.label} ${entry.hint ?? ''}`.toLowerCase().includes(keyword))
  }, [entries, query])

  const groups = useMemo(() => {
    const result: Array<{ section: string; items: PaletteEntry[] }> = []
    for (const entry of filtered.slice(0, 40)) {
      let group = result.find((item) => item.section === entry.section)
      if (!group) result.push((group = { section: entry.section, items: [] }))
      group.items.push(entry)
    }
    return result
  }, [filtered])

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
  }, [open])

  useEffect(() => setActive(0), [query])

  useEffect(() => {
    const node = listRef.current?.querySelector('[data-active="true"]')
    node?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  return (
    <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-[640px]">
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search size={16} className="text-muted" />
            <Input
              autoFocus
              fullWidth
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActive((value) => Math.min(value + 1, flat.length - 1))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActive((value) => Math.max(value - 1, 0))
                } else if (event.key === 'Enter') {
                  event.preventDefault()
                  flat[active]?.run()
                }
              }}
              placeholder={t('palette.placeholder')}
              aria-label={t('nav.search')}
              className="border-0 bg-transparent shadow-none"
            />
            <kbd className="hidden shrink-0 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[10px] text-muted sm:flex">
              Esc
            </kbd>
          </div>
          <div ref={listRef} className="wc-scroll max-h-[58vh] overflow-y-auto p-2">
            {flat.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-muted">{t('common.noData')}</div>
            ) : (
              groups.map((group) => (
                <div key={group.section}>
                  <div className="wc-palette-section">{group.section}</div>
                  {group.items.map((entry) => {
                    const index = flat.indexOf(entry)
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        data-active={index === active}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => entry.run()}
                        className={cn(
                          'wc-palette-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                          index !== active && 'hover:bg-foreground/5',
                        )}
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-muted">
                          {entry.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-foreground">{entry.label}</span>
                          {entry.hint ? <span className="block truncate text-[11px] text-muted">{entry.hint}</span> : null}
                        </span>
                        {index === active ? <CornerDownLeft size={14} className="shrink-0 text-accent" /> : null}
                      </button>
                    )
                  })}
                </div>
              ))
            )}
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  )
}

function MobileBottomNav() {
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <nav className="wc-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-xl lg:hidden">
      <div className="flex items-stretch justify-around px-2 py-1.5">
        {NAV.map((item) => {
          const Icon = item.icon
          const active = item.match(location.pathname)
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className={cn(
                'flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition-colors',
                active ? 'text-accent' : 'text-muted',
              )}
            >
              <span className={cn('flex size-8 items-center justify-center rounded-full', active && 'bg-accent/10')}>
                <Icon size={18} strokeWidth={active ? 2.1 : 1.9} />
              </span>
              {t(item.label)}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

function ShortcutFooter() {
  return (
    <div className="hidden items-center gap-3 text-[10px] text-muted/70 lg:flex">
      <span className="flex items-center gap-1">
        <kbd className="rounded border border-border px-1 py-0.5">⌘</kbd>K 搜索
      </span>
      <span className="flex items-center gap-1">
        <kbd className="rounded border border-border px-1 py-0.5">Esc</kbd> 关闭
      </span>
    </div>
  )
}

export function AppLayout() {
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  useEffect(() => {
    setPaletteOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

  const activeItem = NAV.find((item) => item.match(location.pathname)) ?? NAV[0]

  return (
    <div className="wc-canvas min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border bg-background/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1480px] items-center gap-3 px-4 md:px-6">
          <button type="button" onClick={() => (window.location.hash = '#/')} className="flex shrink-0 items-center gap-2.5">
            <BrandMark className="size-8" />
            <span className="hidden text-sm font-semibold tracking-tight text-foreground sm:block">
              WhiteCat
              <span className="ml-1.5 text-[10px] font-medium text-muted">CONSOLE</span>
            </span>
          </button>

          <nav className="mx-auto hidden items-center gap-1 rounded-full border border-border bg-surface/70 p-1 shadow-sm lg:flex">
            {NAV.map((item) => {
              const Icon = item.icon
              const active = item.match(location.pathname)
              return (
                <button
                  key={item.to}
                  type="button"
                  data-active={active}
                  onClick={() => navigate(item.to)}
                  className="wc-nav-item"
                >
                  <Icon size={15} strokeWidth={active ? 2.1 : 1.9} />
                  {t(item.label)}
                </button>
              )
            })}
          </nav>

          <div className="ms-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-9 items-center gap-2 rounded-full border border-border bg-surface/70 px-3 text-xs text-muted transition-colors hover:border-accent/40 hover:text-foreground"
            >
              <Search size={14} />
              <span className="hidden sm:inline">{t('nav.search')}</span>
              <kbd className="hidden items-center gap-0.5 rounded-md border border-border bg-background-secondary px-1.5 py-0.5 text-[10px] md:flex">
                <Command size={9} />K
              </kbd>
            </button>
            <ConnectionPill compact />
            <div className="hidden items-center gap-1.5 sm:flex">
              <ThemeMenu />
              <LocaleMenu />
            </div>
            <UserMenu />
          </div>
        </div>
        <div className="mx-auto hidden w-full max-w-[1480px] items-center justify-between px-6 pb-2 lg:flex">
          <div className="text-[11px] text-muted">
            {t('app.subtitle')} · {t(activeItem.label)}
          </div>
          <ShortcutFooter />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-[1480px] px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-7">
        <div key={location.pathname} className="wc-rise">
          <Outlet />
        </div>
      </main>

      <MobileBottomNav />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}
