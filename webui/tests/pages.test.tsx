import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { resetConsole, seedConsole } from './fixtures'
import { ThemeProvider } from '../src/lib/theme'
import { I18nProvider } from '../src/lib/i18n'
import { AuthProvider } from '../src/lib/auth'
import DashboardPage from '../src/pages/dashboard'
import PluginsPage from '../src/pages/plugins'
import PluginDetailPage from '../src/pages/plugin-detail'
import MarketPage from '../src/pages/market'
import LogsPage from '../src/pages/logs'
import SettingsPage from '../src/pages/settings'
import LoginPage from '../src/pages/login'

function Providers({ children, initialEntry = '/' }: { children: ReactNode; initialEntry?: string }) {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialEntry]}>{children}</MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}

beforeEach(() => {
  resetConsole()
  seedConsole()
})

describe('pages render', () => {
  it('renders the dashboard with live services', async () => {
    render(
      <Providers>
        <DashboardPage />
      </Providers>,
    )
    expect(await screen.findByText('仪表盘')).toBeTruthy()
    expect(screen.getByText('CPU 占用')).toBeTruthy()
    expect(screen.getByText('白猫')).toBeTruthy()
  })

  it('renders plugin cards for every plugin, including groups', async () => {
    render(
      <Providers initialEntry="/plugins">
        <PluginsPage />
      </Providers>,
    )
    expect(await screen.findByText('插件管理')).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByText('显示运行状态')).toBeTruthy()
      expect(screen.getAllByText('复读机').length).toBeGreaterThan(0)
      expect(screen.getAllByText('工具').length).toBeGreaterThan(0)
    })
  })

  it('renders the plugin detail with a schema driven form', async () => {
    render(
      <Providers initialEntry="/plugins/sta01">
        <Routes>
          <Route path="plugins/*" element={<PluginDetailPage />} />
        </Routes>
      </Providers>,
    )
    expect(await screen.findByText('性能数据推送间隔')).toBeTruthy()
    expect(screen.getByText('统计模式')).toBeTruthy()
  })

  it('renders the market with plugin cards and dependencies tab', async () => {
    render(
      <Providers initialEntry="/market">
        <MarketPage />
      </Providers>,
    )
    expect(await screen.findAllByText('插件市场')).toBeTruthy()
    await waitFor(() => {
      expect(screen.getAllByText('koishi-plugin-echo').length).toBeGreaterThan(0)
      expect(screen.getAllByText('天气查询').length).toBeGreaterThan(0)
    })
  })

  it('renders the log stream', async () => {
    render(
      <Providers initialEntry="/logs">
        <LogsPage />
      </Providers>,
    )
    expect(await screen.findByText('运行日志')).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByText(/app started/)).toBeTruthy()
    })
  })

  it('renders settings tabs', async () => {
    render(
      <Providers initialEntry="/settings">
        <SettingsPage />
      </Providers>,
    )
    expect(await screen.findByText('设置')).toBeTruthy()
    expect(screen.getByText('外观')).toBeTruthy()
  })

  it('renders the login screen', async () => {
    render(
      <Providers initialEntry="/login">
        <LoginPage />
      </Providers>,
    )
    expect((await screen.findAllByText(/WhiteCat/)).length).toBeGreaterThan(0)
  })
})
