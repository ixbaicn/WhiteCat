import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Avatar,
  Button,
  Dropdown,
  Input,
  Label,
  Modal,
} from '@heroui/react'
import {
  Blocks,
  ChevronLeft,
  ChevronRight,
  Command,
  LayoutDashboard,
  Languages,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Search,
  Settings,
  Store,
  SunMedium,
  ScrollText,
  UserRound,
  X,
} from 'lucide-react'
import { useI18n, type MessageKey } from '../lib/i18n'
import { useTheme, type ThemeMode } from '../lib/theme'
import { useAuth } from '../lib/auth'
import { useConsole, useService } from '../lib/console'
import { client } from '../lib/protocol'
import { processPlugins } from '../lib/plugin'
import { getStatus } from '../lib/plugin'
import type { PackageData } from '../lib/types'
import { cn } from '../lib/utils'
import { PluginIcon } from './plugin-icon'

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="wc-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#wc-brand)" />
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

const SIDEBAR_KEY = 'wc-sidebar-collapsed'

interface NavItem {
  to: string
  label: MessageKey
  icon: typeof LayoutDashboard
  end?: boolean
  badge?: number
}

function useNavItems(): { section: MessageKey; items: NavItem[] }[] {
  const packages = useService<Record<string, PackageData>>('packages')
  const config = useService('config')
  const plugins = useMemo(() => processPlugins(config), [config])
  void packages
  return [
    {
      section: 'nav.section.overview',
      items: [{ to: '/', label: 'nav.dashboard', icon: LayoutDashboard, end: true }],
    },
    {
      section: 'nav.section.manage',
      items: [
        { to: '/plugins', label: 'nav.plugins', icon: Blocks, badge: plugins.data.length },
        { to: '/market', label: 'nav.market', icon: Store },
        { to: '/logs', label: 'nav.logs', icon: ScrollText },
      ],
    },
    {
      section: 'nav.section.system',
      items: [{ to: '/settings', label: 'nav.settings', icon: Settings }],
    },
  ]
}

function SidebarContent({
  collapsed,
  onToggle,
  onNavigate,
}: {
  collapsed: boolean
  onToggle?: () => void
  onNavigate?: () => void
}) {
  const { t } = useI18n()
  const nav = useNavItems()
  const envinfo = useService<{ koishi?: Record<string, string> }>('envinfo')
  const version = envinfo?.koishi?.Console
  const status = useConsole()

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 shrink-0 items-center gap-3 border-b border-border px-4', collapsed && 'justify-center px-0')}>
        <BrandMark className="size-9 shrink-0" />
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold tracking-tight text-foreground">WhiteCat</div>
            <div className="truncate text-[11px] text-muted">{t('app.subtitle')}</div>
          </div>
        ) : null}
        {!collapsed && onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            title={t('nav.collapse')}
            className="hidden size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-foreground/6 hover:text-foreground md:flex"
          >
            <ChevronLeft size={17} />
          </button>
        ) : null}
      </div>

      <nav className="wc-scroll flex-1 overflow-y-auto px-3 py-4">
        {nav.map(({ section, items }) => (
          <div key={section} className={cn('mb-5', collapsed && 'mb-4')}>
            {!collapsed ? (
              <div className="mb-1.5 px-2 text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">{t(section)}</div>
            ) : (
              <div className="mx-auto mb-2 h-px w-8 bg-border" />
            )}
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-xl py-2 text-sm font-medium transition-colors',
                        collapsed ? 'justify-center px-0' : 'px-3',
                        isActive
                          ? 'bg-accent/10 text-accent'
                          : 'text-muted hover:bg-foreground/5 hover:text-foreground',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon size={18} strokeWidth={isActive ? 2.1 : 1.9} className="shrink-0" />
                        {!collapsed ? <span className="truncate">{t(item.label)}</span> : null}
                        {!collapsed && item.badge ? (
                          <span
                            className={cn(
                              'ms-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                              isActive ? 'bg-accent/15 text-accent' : 'bg-foreground/6 text-muted',
                            )}
                          >
                            {item.badge}
                          </span>
                        ) : null}
                        {collapsed ? (
                          <span className="pointer-events-none absolute inset-y-0 left-full z-50 my-auto ml-3 hidden h-fit w-max items-center rounded-lg border border-border bg-surface px-2 py-1 text-xs text-foreground shadow-lg group-hover:flex">
                            {t(item.label)}
                          </span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn('shrink-0 border-t border-border p-3', collapsed && 'px-2')}>
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-xl border border-border bg-surface-secondary px-3 py-2.5',
            collapsed && 'justify-center px-0 py-2.5',
          )}
        >
          <span
            className={cn('relative flex size-2 shrink-0 rounded-full', {
              'bg-emerald-500': status.status === 'connected',
              'bg-amber-500': status.status === 'connecting' || status.status === 'reconnecting',
              'bg-rose-500': status.status === 'closed',
            })}
          >
            {status.status === 'connected' ? (
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
            ) : null}
          </span>
          {!collapsed ? (
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-medium text-foreground">
                {status.status === 'connected'
                  ? t('connection.connected')
                  : status.status === 'reconnecting'
                    ? t('connection.reconnecting')
                    : status.status === 'connecting'
                      ? t('connection.connecting')
                      : t('connection.closed')}
              </div>
              <div className="truncate text-[10px] text-muted">{version ? `Koishi Console ${version}` : 'React + HeroUI'}</div>
            </div>
          ) : null}
        </div>
        {collapsed && onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            title={t('nav.expand')}
            className="mx-auto mt-2 hidden size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-foreground/6 hover:text-foreground md:flex"
          >
            <ChevronRight size={17} />
          </button>
        ) : null}
        {!collapsed ? (
          <div className="mt-2 px-1 text-center text-[10px] text-muted/70">WhiteCat Console · React + HeroUI</div>
        ) : null}
      </div>
    </div>
  )
}

const PAGE_TITLES: Array<{ match: (path: string) => boolean; key: MessageKey }> = [
  { match: (path) => path === '/', key: 'nav.dashboard' },
  { match: (path) => path.startsWith('/plugins'), key: 'nav.plugins' },
  { match: (path) => path.startsWith('/market'), key: 'nav.market' },
  { match: (path) => path.startsWith('/logs'), key: 'nav.logs' },
  { match: (path) => path.startsWith('/settings'), key: 'nav.settings' },
]

function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, localize } = useI18n()
  const config = useService('config')
  const packages = useService<Record<string, PackageData>>('packages') ?? {}
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const plugins = useMemo(() => processPlugins(config), [config])

  const items = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return plugins.data
      .filter((node) => !keyword || `${node.name} ${node.label ?? ''}`.toLowerCase().includes(keyword))
      .slice(0, 40)
      .map((node) => {
        const fullName = Object.keys(packages).find((name) => name.endsWith(`plugin-${node.name}`))
        const pkg = fullName ? packages[fullName] : undefined
        return {
          node,
          pkg,
          description: localize(pkg?.manifest?.description),
          health: getStatus(node, packages),
        }
      })
  }, [plugins, packages, query, localize])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  return (
    <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange}>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[560px]">
            <Modal.Header>
              <Modal.Heading>{t('nav.search')}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="pt-0">
              <Input
                autoFocus
                fullWidth
                placeholder={t('plugins.searchPlaceholder')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('nav.search')}
              />
              <div className="wc-scroll mt-3 max-h-[46vh] space-y-1 overflow-y-auto">
                {items.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted">{t('plugins.emptySearch')}</div>
                ) : (
                  items.map(({ node, pkg, description, health }) => (
                    <button
                      key={node.path}
                      type="button"
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-foreground/5"
                      onClick={() => {
                        onOpenChange(false)
                        navigate(`/plugins/${node.path}`)
                      }}
                    >
                      <PluginIcon pkg={pkg} name={node.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {node.label || node.name}
                        </span>
                        <span className="block truncate text-xs text-muted">{description || node.name}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-muted">{health === 'active' ? t('plugins.status.active') : t('plugins.status.disabled')}</span>
                    </button>
                  ))
                )}
              </div>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
  )
}

function ThemeMenu() {
  const { t } = useI18n()
  const { mode, setMode, resolved } = useTheme()
  const Icon = mode === 'system' ? Monitor : resolved === 'dark' ? Moon : SunMedium
  return (
    <Dropdown>
      <Button aria-label={t('settings.theme')} isIconOnly size="sm" variant="ghost">
        <Icon size={18} />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu
          onAction={(key) => setMode(key as ThemeMode)}
          selectedKeys={[mode]}
          selectionMode="single"
        >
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
      <Button aria-label={t('settings.language')} isIconOnly size="sm" variant="ghost">
        <Languages size={18} />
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
      <Button size="sm" variant="secondary" onPress={() => navigate('/login')}>
        <UserRound size={16} />
        {t('login.submit')}
      </Button>
    )
  }
  const initial = (user.name || 'W').slice(0, 1).toUpperCase()
  return (
    <Dropdown>
      <Button isIconOnly aria-label={t('auth.user')} size="sm" variant="ghost" className="rounded-full">
        <Avatar className="size-8">
          <Avatar.Fallback>{initial}</Avatar.Fallback>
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

export function AppLayout() {
  const { t } = useI18n()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const status = useConsole()
  const titleKey = PAGE_TITLES.find((entry) => entry.match(location.pathname))?.key ?? 'nav.dashboard'

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0')
    } catch {}
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!paletteOpen) return
    // nothing to do, palette owns its query
  }, [paletteOpen])

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  return (
    <div className="min-h-screen bg-background">
      {/* desktop sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-surface transition-[width] duration-200 md:block',
          collapsed ? 'w-[76px]' : 'w-[264px]',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} />
      </aside>

      {/* mobile sidebar */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] border-r border-border bg-surface shadow-2xl">
            <div className="absolute right-3 top-3 z-10">
              <Button isIconOnly size="sm" variant="ghost" aria-label={t('common.close')} onPress={() => setMobileOpen(false)}>
                <X size={18} />
              </Button>
            </div>
            <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200', collapsed ? 'md:pl-[76px]' : 'md:pl-[264px]')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-xl md:px-8">
          <Button isIconOnly size="sm" variant="ghost" className="md:hidden" aria-label={t('nav.expand')} onPress={() => setMobileOpen(true)}>
            <Menu size={20} />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">{t(titleKey)}</div>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-9 w-64 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-xs text-muted transition-colors hover:border-accent/40 hover:text-foreground lg:flex"
          >
            <Search size={15} />
            <span className="flex-1 text-left">{t('nav.search')}</span>
            <kbd className="flex items-center gap-0.5 rounded-md border border-border bg-background-secondary px-1.5 py-0.5 text-[10px]">
              <Command size={10} /> K
            </kbd>
          </button>

          <Button isIconOnly size="sm" variant="ghost" className="lg:hidden" aria-label={t('nav.search')} onPress={() => setPaletteOpen(true)}>
            <Search size={18} />
          </Button>

          <div
            title={client.lastError || (status.status === 'connected' ? t('connection.connected') : t('connection.hint'))}
            className={cn('hidden items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] sm:flex', {
                'text-emerald-600 dark:text-emerald-400': status.status === 'connected',
                'text-amber-600 dark:text-amber-400': status.status === 'connecting' || status.status === 'reconnecting',
                'text-rose-500': status.status === 'closed',
              })}
            >
              <span
                className={cn('size-1.5 rounded-full', {
                  'bg-emerald-500': status.status === 'connected',
                  'bg-amber-500': status.status === 'connecting' || status.status === 'reconnecting',
                  'bg-rose-500': status.status === 'closed',
                })}
              />
              {status.status === 'connected'
                ? t('connection.connected')
                : status.status === 'reconnecting'
                  ? t('connection.reconnecting')
                  : status.status === 'connecting'
                    ? t('connection.connecting')
                    : t('connection.closed')}
          </div>

          <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
          <ThemeMenu />
          <LocaleMenu />
          <UserMenu />
        </header>

        <main className="wc-scroll mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>

        <footer className="mx-auto w-full max-w-[1600px] px-4 pb-6 text-[11px] text-muted/70 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <span>WhiteCat Console · React + HeroUI</span>
            <span className="wc-mono">{location.pathname}</span>
          </div>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}
