import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Button, Dropdown, Input, Label, Modal } from '@heroui/react'
import {
  Blocks,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  CornerDownLeft,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Monitor,
  ScrollText,
  Search,
  Settings,
  Store,
  SunMedium,
  UserRound,
  Wand2,
  X,
} from 'lucide-react'
import { useI18n, type MessageKey } from '../lib/i18n'
import { useTheme, type ThemeMode } from '../lib/theme'
import { useAuth } from '../lib/auth'
import { useConnection, useService } from '../lib/console'
import { client } from '../lib/protocol'
import { processPlugins } from '../lib/plugin'
import type { PackageData } from '../lib/types'
import { cn } from '../lib/utils'
import { notify } from '../lib/notify'
import { readRecentPlugins } from '../lib/recent'
import { PluginIcon } from './plugin-icon'

function BrandMark({ className }: { className?: string }) {
  return <img src="./logo.png" alt="WhiteCat" className={className} />
}

interface NavItem {
  to: string
  label: MessageKey
  icon: typeof LayoutDashboard
  end?: boolean
  badge?: number
}

const NAV_SECTIONS: Array<{ key: MessageKey; items: NavItem[] }> = [
  {
    key: 'nav.section.overview',
    items: [{ to: '/', label: 'nav.dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    key: 'nav.section.manage',
    items: [
      { to: '/plugins', label: 'nav.plugins', icon: Blocks },
      { to: '/market', label: 'nav.market', icon: Store },
      { to: '/logs', label: 'nav.logs', icon: ScrollText },
    ],
  },
  {
    key: 'nav.section.system',
    items: [{ to: '/settings', label: 'nav.settings', icon: Settings }],
  },
]

function usePageTitle(): MessageKey {
  const location = useLocation()
  if (location.pathname === '/') return 'nav.dashboard'
  if (location.pathname.startsWith('/plugins')) return 'nav.plugins'
  if (location.pathname.startsWith('/market')) return 'nav.market'
  if (location.pathname.startsWith('/logs')) return 'nav.logs'
  if (location.pathname.startsWith('/settings')) return 'nav.settings'
  return 'nav.dashboard'
}

function ConnectionDot({ withLabel = false }: { withLabel?: boolean }) {
  const { t } = useI18n()
  const connection = useConnection()
  const connected = connection.status === 'connected'
  return (
    <div
      title={connection.lastError || t(connected ? 'connection.connected' : 'connection.closed')}
      className={cn(
        'flex items-center gap-1.5 text-[11px] font-medium',
        connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500',
      )}
    >
      <span className="relative flex size-2">
        <span className={cn('inline-flex size-2 rounded-full', connected ? 'bg-emerald-500' : 'bg-rose-500')} />
        {connected ? <span className="absolute inline-flex size-2 animate-ping rounded-full bg-emerald-500 opacity-50" /> : null}
      </span>
      {withLabel ? (
        <span className="truncate">{connected ? t('connection.connected') : t('connection.reconnecting')}</span>
      ) : null}
    </div>
  )
}

function ThemeMenu() {
  const { t } = useI18n()
  const { mode, setMode, resolved } = useTheme()
  const Icon = mode === 'system' ? Monitor : resolved === 'dark' ? Moon : SunMedium
  return (
    <Dropdown>
      <Button aria-label={t('settings.theme')} isIconOnly size="sm" variant="ghost" className="rounded-xl">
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
      <Button aria-label={t('settings.language')} isIconOnly size="sm" variant="ghost" className="rounded-xl">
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
      <Button size="sm" variant="secondary" className="rounded-xl" onPress={() => navigate('/settings?tab=account')}>
        <UserRound size={15} />
        <span className="hidden sm:inline">{t('login.submit')}</span>
      </Button>
    )
  }
  return (
    <Dropdown>
      <Button isIconOnly aria-label={t('auth.user')} size="sm" variant="ghost" className="rounded-xl">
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

function CommandPalette({ onClose }: { onClose(): void }) {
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

  const go = useCallback(
    (to: string) => {
      onClose()
      navigate(to)
    },
    [navigate, onClose],
  )

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = []
    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        list.push({
          id: `nav:${item.to}`,
          section: t('palette.section.pages'),
          label: t(item.label),
          hint: item.to,
          icon: <item.icon size={15} />,
          run: () => go(item.to),
        })
      }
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
          onClose()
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
          onClose()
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
          onClose()
          void logout()
        },
      })
    }
    for (const recent of readRecentPlugins().slice(0, 4)) {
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
  }, [go, localize, onClose, packages, plugins, setMode, t, user, logout])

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
  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => !open && onClose()}>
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

function SidebarContent({
  collapsed,
  onToggle,
  onNavigate,
}: {
  collapsed: boolean
  onToggle?(): void
  onNavigate?(): void
}) {
  const { t } = useI18n()
  const location = useLocation()
  const envinfo = useService<{ koishi?: Record<string, string> }>('envinfo')
  const version = envinfo?.koishi?.Console

  // Accordion category state: only remember explicitly collapsed sections, so
  // new sections stay open by default.
  const [closedSections, setClosedSections] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('wc-sidebar-sections') ?? '{}')
    } catch {
      return {}
    }
  })
  const activeSection = useMemo(() => {
    const path = location.pathname
    return NAV_SECTIONS.find((section) =>
      section.items.some((item) => (item.end ? path === item.to : path.startsWith(item.to))),
    )?.key
  }, [location.pathname])

  useEffect(() => {
    if (!activeSection) return
    setClosedSections((current) => (current[activeSection] ? { ...current, [activeSection]: false } : current))
  }, [activeSection])

  useEffect(() => {
    try {
      localStorage.setItem('wc-sidebar-sections', JSON.stringify(closedSections))
    } catch {}
  }, [closedSections])

  const toggleSection = (key: string) => {
    setClosedSections((current) => ({ ...current, [key]: !current[key] }))
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn('flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-4', collapsed && 'justify-center px-2')}>
        <BrandMark className="size-9 shrink-0" />
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold tracking-tight text-foreground">WhiteCat</div>
            <div className="truncate text-[10px] text-muted">CONSOLE</div>
          </div>
        ) : null}
        {!collapsed && onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            title={t('nav.collapse')}
            className="hidden size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-foreground/6 hover:text-foreground md:flex"
          >
            <ChevronLeft size={16} />
          </button>
        ) : null}
      </div>

      <nav className="wc-scroll min-h-0 flex-1 overflow-y-auto px-2 py-4">
        {NAV_SECTIONS.map(({ key, items }, sectionIndex) => {
          const open = collapsed || !closedSections[key]
          const sectionId = `nav-section-${key}`
          return (
            <div key={key} className="mb-2 last:mb-0">
              {collapsed ? (
                sectionIndex > 0 ? <div className="mx-auto mb-2 h-px w-8 bg-border" /> : null
              ) : (
                <button
                  type="button"
                  onClick={() => toggleSection(key)}
                  aria-expanded={open}
                  aria-controls={sectionId}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-muted uppercase transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  <span>{t(key)}</span>
                  <ChevronDown
                    size={13}
                    className={cn('shrink-0 transition-transform duration-200', !open && '-rotate-90')}
                    aria-hidden
                  />
                </button>
              )}
              <div id={sectionId} hidden={!open} className={cn(collapsed ? 'mt-1' : 'mt-0.5', 'space-y-0.5')}>
                {items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      title={collapsed ? t(item.label) : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors',
                          collapsed ? 'justify-center px-0' : 'px-3',
                          isActive ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-foreground/5 hover:text-foreground',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon size={18} strokeWidth={isActive ? 2.1 : 1.9} className="shrink-0" />
                          {!collapsed ? <span className="truncate">{t(item.label)}</span> : null}
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      <div className={cn('shrink-0 border-t border-border p-2.5', collapsed && 'px-1.5')}>
        <div className={cn('flex items-center gap-2 rounded-xl border border-border bg-surface-secondary/70 px-2.5 py-2', collapsed && 'justify-center px-1.5')}>
          <ConnectionDot withLabel={!collapsed} />
        </div>
        {!collapsed ? (
          <div className="mt-2 px-1 text-[10px] text-muted/70">{version ? `Koishi Console ${version}` : 'React + HeroUI'}</div>
        ) : null}
        {collapsed && onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            title={t('nav.expand')}
            className="mx-auto mt-2 hidden size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-foreground/6 hover:text-foreground md:flex"
          >
            <ChevronRight size={16} />
          </button>
        ) : null}
      </div>
    </div>
  )
}

function MobileSidebar({ open, onClose }: { open: boolean; onClose(): void }) {
  const { t } = useI18n()
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-sm" onClick={onClose} />
      <aside className="absolute inset-y-0 left-0 w-[272px] border-r border-border bg-surface shadow-2xl">
        <div className="absolute end-2 top-2 z-10">
          <Button isIconOnly size="sm" variant="ghost" aria-label={t('common.close')} onPress={onClose}>
            <X size={18} />
          </Button>
        </div>
        <SidebarContent collapsed={false} onNavigate={onClose} />
      </aside>
    </div>
  )
}

export function AppLayout() {
  const { t } = useI18n()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('wc-sidebar') === '1'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const titleKey = usePageTitle()
  const toggle = useCallback(() => setCollapsed((value) => !value), [])

  useEffect(() => {
    try {
      localStorage.setItem('wc-sidebar', collapsed ? '1' : '0')
    } catch {}
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
    setPaletteOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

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

  return (
    <div className="wc-canvas min-h-screen">
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-40 hidden border-e border-border bg-surface/90 backdrop-blur-xl transition-[width] duration-200 md:block',
          collapsed ? 'w-[76px]' : 'w-[248px]',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggle={toggle} />
      </aside>

      <MobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200', collapsed ? 'md:ps-[76px]' : 'md:ps-[248px]')}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur-xl md:h-16 md:px-6">
          <Button
            isIconOnly
            size="sm"
            variant="ghost"
            className="md:hidden"
            aria-label={t('nav.expand')}
            onPress={() => setMobileOpen(true)}
          >
            <Menu size={19} />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-foreground">{t(titleKey)}</div>
            <div className="hidden text-[10px] text-muted sm:block">WhiteCat Console</div>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 items-center gap-2 rounded-xl border border-border bg-surface/70 px-2.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-foreground"
          >
            <Search size={14} />
            <span className="hidden sm:inline">{t('nav.search')}</span>
            <kbd className="hidden items-center gap-0.5 rounded-md border border-border bg-background-secondary px-1.5 py-0.5 text-[10px] md:flex">
              <Command size={9} />K
            </kbd>
          </button>

          <div className="hidden sm:block">
            <ConnectionDot />
          </div>
          <ThemeMenu />
          <div className="hidden sm:block">
            <LocaleMenu />
          </div>
          <UserMenu />
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1500px] flex-1 px-3 py-4 pb-8 md:px-6 md:py-6">
          <div key={location.pathname} className="wc-rise">
            <Outlet />
          </div>
        </main>
      </div>

      {paletteOpen ? <CommandPalette onClose={() => setPaletteOpen(false)} /> : null}
    </div>
  )
}
