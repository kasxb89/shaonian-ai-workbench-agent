// @vitest-environment jsdom
/** The works gallery lists work cards and drives run, continue, rename, remove and favorite actions. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { WorksGallery, type WorksGalleryProps } from '../src/client/WorksGallery.tsx'
import { zh } from '../src/client/locales.ts'
import type { WorkCard, WorksState } from '../src/client/works-store.ts'

afterEach(cleanup)

const labels = new Map(Object.entries(zh))
const t: WorksGalleryProps['t'] = ((key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name])))

function card(folder: string, extra: Partial<WorkCard> = {}): WorkCard {
  return {
    folder,
    title: folder,
    entryPath: `/w/作品/${folder}/index.html`,
    updatedAt: Date.now(),
    fileCount: 2,
    favorite: false,
    ...extra,
  }
}

function mount(state: WorksState) {
  const actions = {
    refresh: vi.fn(),
    run: vi.fn(),
    continueWork: vi.fn(),
    rename: vi.fn<(folder: string, name: string) => Promise<'invalid-name' | 'name-taken' | 'not-found' | 'failed' | null>>().mockResolvedValue(null),
    remove: vi.fn<(folder: string) => Promise<'invalid-name' | 'name-taken' | 'not-found' | 'failed' | null>>().mockResolvedValue(null),
    toggleFavorite: vi.fn(),
    openDirections: vi.fn(),
  }
  render(<WorksGallery t={t} useWorks={select => select(state)} {...actions} />)
  return actions
}

const button = (name: string) => screen.getByRole('button', { name })

it('renders work cards with covers and runs, continues or stars a work', () => {
  const alpha = card('alpha', { title: '月球冒险', coverUrl: 'blob:cover', favorite: true })
  const actions = mount({ phase: 'ready', sessionId: 'session-1' as never, works: [alpha] })
  expect(screen.getByRole('status').textContent).toBe('1 件作品')
  const cover = screen.getByAltText('') as HTMLImageElement
  expect(cover.src).toBe('blob:cover')
  fireEvent.click(button('运行作品 月球冒险'))
  fireEvent.click(button('运行'))
  expect(actions.run).toHaveBeenCalledTimes(2)
  expect(actions.run).toHaveBeenCalledWith(alpha)
  fireEvent.click(button('继续创作'))
  expect(actions.continueWork).toHaveBeenCalledWith(alpha)
  fireEvent.click(button('取消收藏月球冒险'))
  expect(actions.toggleFavorite).toHaveBeenCalledWith('alpha')
  fireEvent.click(button('刷新作品列表'))
  expect(actions.refresh).toHaveBeenCalledOnce()
})

it('renames a work inline and reports a refused name', async () => {
  const actions = mount({ phase: 'ready', works: [card('alpha', { title: '月球冒险' })] })
  actions.rename.mockResolvedValueOnce('name-taken')
  fireEvent.click(button('重命名月球冒险'))
  const input = screen.getByLabelText('作品名称')
  fireEvent.change(input, { target: { value: '火星冒险' } })
  fireEvent.click(button('保存'))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toBe(zh['works.error.name-taken'])
  expect(actions.rename).toHaveBeenCalledWith('alpha', '火星冒险')
  actions.rename.mockResolvedValueOnce(null)
  fireEvent.click(button('保存'))
  await waitFor(() => { expect(screen.queryByLabelText('作品名称')).toBeNull() })
})

it('asks for confirmation before deleting a work', async () => {
  const actions = mount({ phase: 'ready', works: [card('alpha', { title: '月球冒险' })] })
  fireEvent.click(button('删除月球冒险'))
  expect(screen.getByText('删除《月球冒险》？删除后无法恢复。')).toBeTruthy()
  expect(actions.remove).not.toHaveBeenCalled()
  const confirm = screen.getAllByRole('button', { name: '删除' }).at(-1)
  if (confirm === undefined) throw new Error('missing confirm button')
  fireEvent.click(confirm)
  expect(actions.remove).toHaveBeenCalledWith('alpha')
  await waitFor(() => { expect(screen.queryByText('删除《月球冒险》？删除后无法恢复。')).toBeNull() })
})

it('shows empty, error and loading states', () => {
  const empty = mount({ phase: 'ready', works: [] })
  fireEvent.click(button('去全部方向'))
  expect(empty.openDirections).toHaveBeenCalledOnce()
  expect(screen.getByText(zh['works.empty'])).toBeTruthy()
  cleanup()
  const failed = mount({ phase: 'error', works: [] })
  expect(screen.getByRole('alert').textContent).toBe(zh['works.loadFailed'])
  fireEvent.click(button('重试'))
  expect(failed.refresh).toHaveBeenCalledOnce()
  cleanup()
  mount({ phase: 'loading', works: [] })
  expect(screen.getByText(zh['works.loading'])).toBeTruthy()
})
