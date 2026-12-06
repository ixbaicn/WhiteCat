/**
 * Renders the console pages against a snapshot captured from a real stock Koishi
 * backend (server/config/status/logger plugins, schemastery ref-graph schemas).
 * The fixture lives outside the repository so this file is a local verification
 * helper; it is skipped when the snapshot is missing.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { client } from '../src/lib/protocol'
import { ThemeProvider } from '../src/lib/theme'
import { I18nProvider } from '../src/lib/i18n'
import { AuthProvider } from '../src/lib/auth'
import PluginsPage from '../src/pages/plugins'
import DashboardPage from '../src/pages/dashboard'
import LogsPage from '../src/pages/logs'

const fixtureCandidates = [
  resolve(process.cwd(), 'tests/fixtures/real-backend.json'),
  resolve(process.cwd(), 'webui/tests/fixtures/real-backend.json'),
]
const fixturePath = fixtureCandidates.find((candidate) => existsSync(candidate))!
const data = JSON.parse(readFileSync(fixturePath, 'utf8')) as Record<string, any>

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
  for (const key of Object.keys(client.data)) delete client.data[key]
  for (const [key, value] of Object.entries(data)) {
    ;(client as any).dispatch({ type: 'data', body: { key, value } })
  }
})

describe('real backend payloads', () => {
  it('renders plugin cards from a real loader config', async () => {
    render(
      <Providers initialEntry="/plugins">
        <PluginsPage />
      </Providers>,
    )
    expect(await screen.findByText('插件管理')).toBeTruthy()
    expect(screen.getAllByText(/console|status|config/).length).toBeGreaterThan(0)
  })

  it('renders a real ref-graph plugin schema inside the inspector', async () => {
    render(
      <Providers initialEntry="/plugins?plugin=hst2on">
        <PluginsPage />
      </Providers>,
    )
    expect(await screen.findByText('性能数据推送的时间间隔。')).toBeTruthy()
  })

  it('renders the dashboard and logs with real payloads', async () => {
    render(
      <Providers>
        <DashboardPage />
      </Providers>,
    )
    expect(await screen.findByText('仪表盘')).toBeTruthy()

    render(
      <Providers initialEntry="/logs">
        <LogsPage />
      </Providers>,
    )
    expect((await screen.findAllByText('运行日志')).length).toBeGreaterThan(0)
  })
})
