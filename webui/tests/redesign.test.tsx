import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { resetConsole, seedConsole } from './fixtures'
import { ThemeProvider } from '../src/lib/theme'
import { I18nProvider } from '../src/lib/i18n'
import { AuthProvider } from '../src/lib/auth'
import { manager } from '../src/lib/manager'
import { AppLayout } from '../src/components/layout'
import PluginsPage from '../src/pages/plugins'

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
  vi.restoreAllMocks()
})

describe('Console v2 interaction model', () => {
  it('uses a top command bar and a command palette instead of a sidebar', async () => {
    render(
      <Providers>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<div>dashboard-content</div>} />
          </Route>
        </Routes>
      </Providers>,
    )
    expect(await screen.findByText('dashboard-content')).toBeTruthy()
    // navigation lives in the top bar (and the mobile bottom bar), not a sidebar
    expect(screen.getAllByText('插件管理').length).toBeGreaterThan(0)
    expect(screen.getAllByText('插件市场').length).toBeGreaterThan(0)

    // ⌘K / Ctrl+K opens the palette
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const search = await screen.findByPlaceholderText('搜索页面、插件或操作…')
    fireEvent.change(search, { target: { value: '显示运行状态' } })
    await waitFor(() => expect(screen.getByText('显示运行状态')).toBeTruthy())
    expect(screen.getAllByText('仪表盘').length).toBeGreaterThan(0)
  })

  it('supports multi-select with a floating bulk action bar', async () => {
    render(
      <Providers initialEntry="/plugins">
        <PluginsPage />
      </Providers>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /多选/ }))
    const article = (await screen.findByText('显示运行状态')).closest('article')!
    fireEvent.click(article)
    expect(await screen.findByText('已选 1 项')).toBeTruthy()
    expect(screen.getByRole('button', { name: /批量停用/ })).toBeTruthy()
  })

  it('regroups plugins by dragging a card onto a group lane', async () => {
    const teleport = vi.spyOn(manager, 'teleport').mockResolvedValue(undefined)
    render(
      <Providers initialEntry="/plugins">
        <PluginsPage />
      </Providers>,
    )
    const card = screen.getAllByText('复读机')[0].closest('article')!
    const lane = screen.getAllByText('工具')[0].closest('section')!
    fireEvent.dragStart(card, { dataTransfer: { setData: () => {}, effectAllowed: 'move' } })
    fireEvent.dragOver(lane)
    fireEvent.drop(lane)
    await waitFor(() => expect(teleport).toHaveBeenCalled())
    expect(teleport.mock.calls[0][0]).toBe('')
    expect(teleport.mock.calls[0][1]).toBe('echo:ech01')
    expect(teleport.mock.calls[0][2]).toBe('grp01')
  })
})
