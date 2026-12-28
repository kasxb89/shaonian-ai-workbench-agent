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

function mount(state: WorksState, preview: Pick<WorksGalleryProps, 'readPreviewFile' | 'watchWork'> = {}) {
  const actions = {
    refresh: vi.fn(),
    run: vi.fn(),
    publish: vi.fn(),
    continueWork: vi.fn(),
    rename: vi.fn<(folder: string, name: string) => Promise<'invalid-name' | 'name-taken' | 'not-found' | 'failed' | null>>().mockResolvedValue(null),
    remove: vi.fn<(folder: string) => Promise<'invalid-name' | 'name-taken' | 'not-found' | 'failed' | null>>().mockResolvedValue(null),
    toggleFavorite: vi.fn(),
    openDirections: vi.fn(),
    onChooseWorkspace: vi.fn(),
  }
  const gallery = (snapshot: WorksState) => (
    <WorksGallery t={t} useWorks={select => select(snapshot)} {...actions} {...preview} />
  )
  const view = render(gallery(state))
  return { ...actions, update: (snapshot: WorksState) => { view.rerender(gallery(snapshot)) } }
}

const button = (name: string) => screen.getByRole('button', { name })

it('regenerates the same tile on a manual refresh, but leaves it active when starred', async () => {
  const work = card('alpha')
  const readPreviewFile = vi.fn().mockResolvedValue(new TextEncoder().encode('<body>game</body>'))
  const state: WorksState = { phase: 'ready', sessionId: 'student' as never, works: [work], revision: 1 }
  const actions = mount(state, { readPreviewFile })
  await waitFor(() => { expect(document.querySelector('iframe')).not.toBeNull() })
  const original = document.querySelector('iframe')
  const canvas = document.querySelector('canvas')
  actions.update({ ...state, works: [{ ...work, favorite: true }] })
  expect(document.querySelector('iframe')).toBe(original)
  actions.update({ ...state, revision: 2 })
  await waitFor(() => { expect(readPreviewFile).toHaveBeenCalledTimes(2) })
  expect(document.querySelector('canvas')).toBe(canvas)
  expect(original?.isConnected).toBe(false)
  expect(actions.run).not.toHaveBeenCalled()
  expect(actions.publish).not.toHaveBeenCalled()
  fireEvent.click(button('运行作品 alpha'))
  expect(actions.run).toHaveBeenCalledWith(work)
  actions.update({ phase: 'idle', works: [] })
  expect(document.querySelector('iframe')).toBeNull()
})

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
  fireEvent.click(button('发布作品 月球冒险'))
  expect(actions.publish).toHaveBeenCalledWith(alpha)
  fireEvent.click(button('取消收藏月球冒险'))
  expect(actions.toggleFavorite).toHaveBeenCalledWith('alpha')
  fireEvent.click(button('刷新作品列表'))
  expect(actions.refresh).toHaveBeenCalledOnce()
})

it('keeps a refused name editable in the dialog and allows retry', async () => {
  const actions = mount({ phase: 'ready', works: [card('alpha', { title: '月球冒险' })] })
  actions.rename.mockResolvedValueOnce('name-taken')
  fireEvent.click(button('重命名月球冒险'))
  expect(screen.getByRole('dialog', { name: '重命名月球冒险' })).toBeTruthy()
  const input = screen.getByLabelText('作品名称')
  expect(document.activeElement).toBe(input)
  fireEvent.change(input, { target: { value: ' ' } })
  expect(button('保存').hasAttribute('disabled')).toBe(true)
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
  expect(screen.getByRole('dialog', { name: '确认删除' })).toBeTruthy()
  expect(document.activeElement).toBe(button('取消'))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(button('删除月球冒险'))
  expect(screen.getByText('删除《月球冒险》？删除后无法恢复。')).toBeTruthy()
  expect(actions.remove).not.toHaveBeenCalled()
  const confirm = screen.getAllByRole('button', { name: '删除' }).at(-1)
  if (confirm === undefined) throw new Error('missing confirm button')
  fireEvent.click(confirm)
  expect(actions.remove).toHaveBeenCalledWith('alpha')
  await waitFor(() => { expect(screen.queryByText('删除《月球冒险》？删除后无法恢复。')).toBeNull() })
})

it('offers a direct workspace picker before a session is chosen', () => {
  const actions = mount({ phase: 'idle', works: [] })
  expect(button('刷新作品列表').hasAttribute('disabled')).toBe(true)
  fireEvent.click(button(t('works.chooseWorkspace')))
  expect(actions.onChooseWorkspace).toHaveBeenCalledOnce()
})

it('narrows the album to starred works and restores all after the final star is removed', () => {
  const first = card('alpha', { favorite: true })
  const second = card('beta')
  const actions = mount({ phase: 'ready', works: [first, second] })
  fireEvent.click(button('我的收藏'))
  expect(screen.getByRole('status').textContent).toBe('1 件作品')
  expect(screen.queryByRole('article', { name: 'beta' })).toBeNull()
  fireEvent.click(button('取消收藏alpha'))
  expect(actions.toggleFavorite).toHaveBeenCalledWith('alpha')
  actions.update({ phase: 'ready', works: [card('alpha'), second] })
  expect(screen.getByText(t('works.noFavorites'))).toBeTruthy()
  fireEvent.click(button('全部'))
  expect(screen.getAllByRole('article')).toHaveLength(2)
})

it('drops a pending confirmation when the session changes to a same-named work', () => {
  const works = [card('alpha')]
  const actions = mount({ phase: 'ready', sessionId: 'a' as never, works })
  fireEvent.click(button('删除alpha'))
  expect(screen.getByRole('dialog')).toBeTruthy()
  actions.update({ phase: 'ready', sessionId: 'b' as never, works })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(actions.remove).not.toHaveBeenCalled()
})

it('keeps the work visible when removal fails and lets the student cancel', async () => {
  const actions = mount({ phase: 'ready', works: [card('alpha')] })
  actions.remove.mockRejectedValueOnce(new Error('disconnected'))
  fireEvent.click(button('删除alpha'))
  fireEvent.click(button('删除'))
  expect((await screen.findByRole('alert')).textContent).toBe(zh['works.error.failed'])
  expect(screen.getByRole('dialog')).toBeTruthy()
  fireEvent.click(button('取消'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('article', { name: 'alpha' })).toBeTruthy()
})

it('locks the list and the confirmation while a change is pending', () => {
  const state: WorksState = { phase: 'ready', sessionId: 'a' as never, works: [card('alpha')] }
  const actions = mount(state)
  fireEvent.click(button('删除alpha'))
  actions.update({ ...state, busyFolder: 'alpha' })
  fireEvent.click(button('删除'))
  fireEvent.click(button('刷新作品列表'))
  fireEvent.click(button('运行作品 alpha'))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(actions.remove).not.toHaveBeenCalled()
  expect(actions.refresh).not.toHaveBeenCalled()
  expect(actions.run).not.toHaveBeenCalled()
})

it('falls back to the first character if a cover cannot be displayed', () => {
  mount({ phase: 'ready', works: [card('alpha', { coverUrl: 'blob:missing', title: '我的实验' })] })
  fireEvent.error(screen.getByAltText(''))
  expect(button('运行作品 我的实验').textContent).toBe('我')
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
