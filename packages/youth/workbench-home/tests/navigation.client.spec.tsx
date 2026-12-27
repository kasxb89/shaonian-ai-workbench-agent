// @vitest-environment jsdom
/** The workbench sidebar reuses the original project browser and compact controls. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { WorkbenchCreate, WorkbenchNavigation } from '../src/client/WorkbenchBrand.tsx'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const labels = new Map(Object.entries(zh))
const t = (key: string) => labels.get(key) ?? key
const button = (name: string) => screen.getByRole('button', { name })

function mountNavigation(wide = true, canCreate = true) {
  const actions = {
    closeDrawer: vi.fn(),
    onHome: vi.fn(),
    onDirections: vi.fn(),
    refreshWorks: vi.fn(),
    runWork: vi.fn(),
    continueWork: vi.fn(),
    renameWork: vi.fn().mockResolvedValue(null),
    removeWork: vi.fn().mockResolvedValue(null),
    toggleWorkFavorite: vi.fn(),
    publicationActions: { refresh: vi.fn(), show: vi.fn(), dismiss: vi.fn(), submit: vi.fn() },
  }
  render(
    <>
      <WorkbenchNavigation
        t={t}
        wide={wide}
        {...actions}
        useRemoteAccess={() => canCreate}
        useDirections={select => select(false)}
        usePanelInfo={select => select({ activePanelId: null })}
        useWorks={select => select({ phase: 'ready', sessionId: 'session-1' as never, works: [] })}
        usePublications={select => select({ phase: 'ready', items: [], error: null, action: null, busy: false, failure: null })}
      >
        <button type="button">Saved project</button>
        <div role="treeitem" aria-selected="true" tabIndex={0} onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') event.preventDefault()
        }}>
          <span>Current session</span>
          <button type="button">Session menu</button>
        </div>
      </WorkbenchNavigation>
    </>,
  )
  return actions
}

it('distinguishes examples from projects and retains the workspace browser while navigating', () => {
  const actions = mountNavigation()
  expect(screen.getByText('少年 AI 工作台')).toBeTruthy()
  expect(button('工作台').getAttribute('aria-current')).toBe('page')
  expect(screen.queryByRole('region', { name: '示例作品' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Saved project' })).toBeNull()
  fireEvent.click(button('我的作品'))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(1)
  expect(actions.closeDrawer).not.toHaveBeenCalled()
  expect(screen.getByRole('tablist', { name: '我的作品视图' })).toBeTruthy()
  expect(screen.getByRole('tab', { name: '作品' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.queryByRole('button', { name: 'Saved project' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  const project = button('Saved project')
  fireEvent.click(screen.getByRole('tab', { name: '作品' }))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  expect(screen.queryByRole('region', { name: '示例作品' })).toBeNull()
  fireEvent.click(button('工作台'))
  expect(actions.onHome).toHaveBeenCalledOnce()
  expect(actions.closeDrawer).toHaveBeenCalledOnce()
  fireEvent.click(button('我的作品'))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(3)
  fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  expect(button('Saved project')).toBe(project)
  fireEvent.click(button('全部方向'))
  expect(actions.onDirections).toHaveBeenCalledOnce()
  expect(actions.closeDrawer).toHaveBeenCalledTimes(2)
})

it('switches between the publication list and local works without leaving the workspace', () => {
  const actions = mountNavigation()
  fireEvent.click(button('我的发布'))
  expect(button('我的发布').getAttribute('aria-current')).toBe('page')
  expect(actions.publicationActions.refresh).toHaveBeenCalledOnce()
  expect(screen.getByText('还没发布过作品')).toBeTruthy()
  expect(screen.queryByRole('tablist')).toBeNull()
  fireEvent.click(button('刷新发布列表'))
  expect(actions.publicationActions.refresh).toHaveBeenCalledTimes(2)
  fireEvent.click(button('去我的作品'))
  expect(actions.refreshWorks).toHaveBeenCalledOnce()
  expect(button('我的发布').getAttribute('aria-expanded')).toBe('false')
  expect(button('我的作品').getAttribute('aria-current')).toBe('page')
  fireEvent.click(button('我的发布'))
  fireEvent.click(button('我的作品'))
  expect(screen.getByRole('tablist')).toBeTruthy()
})

it('leaves the library when starting a new project', () => {
  const actions = mountNavigation()
  fireEvent.click(button('我的作品'))
  fireEvent.click(button('新创作'))
  expect(actions.onHome).toHaveBeenCalledOnce()
  expect(button('我的作品').getAttribute('aria-expanded')).toBe('false')
})

it('returns to the current session on click and keyboard activation but leaves its menu open', () => {
  mountNavigation()
  for (const key of ['click', 'Enter', ' ']) {
    fireEvent.click(button('我的作品'))
    fireEvent.click(screen.getByRole('tab', { name: '会话' }))
    fireEvent.click(button('Session menu'))
    fireEvent.keyDown(screen.getByRole('treeitem'), { key: 'ArrowDown' })
    expect(button('我的作品').getAttribute('aria-expanded')).toBe('true')
    if (key === 'click') fireEvent.click(screen.getByText('Current session'))
    else fireEvent.keyDown(screen.getByRole('treeitem'), { key })
    expect(button('我的作品').getAttribute('aria-expanded')).toBe('false')
  }
})

it.each([[false, true], [true, false]])('keeps projects reachable for wide=%s and create access=%s', (wide, allowed) => {
  mountNavigation(wide, allowed)
  if (wide) {
    expect(screen.queryByRole('button', { name: '工作台' })).toBeNull()
    fireEvent.click(button('我的作品'))
    fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  }
  expect(button('Saved project')).toBeTruthy()
  if (!wide) expect(screen.queryByRole('navigation')).toBeNull()
})

it('opens the conversation home for a new creation and keeps the original rail shortcut', () => {
  const onHome = vi.fn()
  const row = (wide: boolean) => (
    <WorkbenchCreate wide={wide} t={t} onHome={onHome}>
      <button type="button">New session</button>
    </WorkbenchCreate>
  )
  const view = render(row(true))
  fireEvent.click(button('新创作'))
  expect(onHome).toHaveBeenCalledOnce()
  view.rerender(row(false))
  expect(button('New session')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '新创作' })).toBeNull()
})
