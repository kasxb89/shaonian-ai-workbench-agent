// @vitest-environment jsdom
/** The workbench sidebar reuses the original project browser and compact controls. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { WorkbenchCreate, WorkbenchNavigation, WorkbenchSidebarName } from '../src/client/WorkbenchBrand.tsx'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const labels = new Map(Object.entries(zh))
const t = (key: string) => labels.get(key) ?? key
const button = (name: string) => screen.getByRole('button', { name })

function mountNavigation(wide = true, canCreate = true) {
  const actions = {
    closeDrawer: vi.fn(),
    onExample: vi.fn(),
    onHome: vi.fn(),
    onDirections: vi.fn(),
    refreshWorks: vi.fn(),
    runWork: vi.fn(),
    continueWork: vi.fn(),
    renameWork: vi.fn().mockResolvedValue(null),
    removeWork: vi.fn().mockResolvedValue(null),
    toggleWorkFavorite: vi.fn(),
  }
  render(
    <>
      <WorkbenchSidebarName t={t} />
      <WorkbenchNavigation
        t={t}
        wide={wide}
        {...actions}
        useRemoteAccess={() => canCreate}
        useDirections={select => select(false)}
        useExample={select => select('wave')}
        useWorks={select => select({ phase: 'ready', works: [] })}
      >
        <button type="button">Saved project</button>
      </WorkbenchNavigation>
    </>,
  )
  return actions
}

it('distinguishes examples from projects and retains the workspace browser while navigating', () => {
  const actions = mountNavigation()
  expect(screen.getByText('少年 AI 工作台')).toBeTruthy()
  expect(screen.getByRole('region', { name: '示例作品' })).toBeTruthy()
  expect(button('声波实验').getAttribute('aria-current')).toBe('true')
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
  expect(button('Saved project')).toBe(project)
  fireEvent.click(button('全部方向'))
  expect(actions.onDirections).toHaveBeenCalledOnce()
  expect(actions.closeDrawer).toHaveBeenCalledTimes(2)
})

it('opens the selected example and dismisses the mobile drawer', () => {
  const actions = mountNavigation()
  for (const label of ['月球漫游', '声波实验', '迷宫挑战']) fireEvent.click(button(label))
  expect(actions.onExample.mock.calls).toEqual([['moon'], ['wave'], ['maze']])
  expect(actions.closeDrawer).toHaveBeenCalledTimes(3)
})

it.each([[false, true], [true, false]])('keeps projects reachable for wide=%s and create access=%s', (wide, allowed) => {
  mountNavigation(wide, allowed)
  expect(button('Saved project')).toBeTruthy()
  expect(screen.queryByRole('navigation')).toBeNull()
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
