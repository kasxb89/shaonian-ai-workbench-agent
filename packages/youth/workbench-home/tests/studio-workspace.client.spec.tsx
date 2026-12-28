// @vitest-environment jsdom
/** Follow a child from an editable preview to a saved work or a chat draft, without a real workspace. */
import { createRef } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { zh } from '../src/client/locales.ts'
import { StudioWorkspace, type StudioHandle } from '../src/client/StudioWorkspace.tsx'
import { readStudioSettings, stripStudioPage } from '../src/client/studio-runtime.ts'
import type { StudioDraft, StudioSave } from '../src/client/studio-types.ts'
import type { ReadPreviewFile } from '../src/client/work-thumbnail.ts'
import type { WorkCard, WorksState } from '../src/client/works-store.ts'

const revealError = vi.fn()
beforeAll(() => {
  const proto = HTMLParagraphElement.prototype
  const original = Object.getOwnPropertyDescriptor(proto, 'scrollIntoView')
  Object.defineProperty(proto, 'scrollIntoView', { configurable: true, value: revealError })
  return () => {
    if (original) Object.defineProperty(proto, 'scrollIntoView', original)
    else Reflect.deleteProperty(proto, 'scrollIntoView')
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const labels = new Map(Object.entries(zh))
const t: PropsLocale<'workbench'>['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const card: WorkCard = {
  folder: 'forest', title: '森林地图', entryPath: '/studio/作品/forest/index.html', updatedAt: 123, fileCount: 3, favorite: false,
}
const source = '<!doctype html><html><head><title>森林</title><script src="./scripts/game.js"></script></head>'
  + '<body><img id="hero" src="leaf.png"></body></html>'
const files = new Map([['index.html', source], ['scripts/game.js', 'window.ready = true'], ['leaf.png', 'leaf']])
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const instruction = () => screen.getByRole<HTMLInputElement>('textbox', { name: '你想做什么？' })
const type = (value: string) => fireEvent.change(instruction(), { target: { value } })
const stage = () => screen.getByTitle<HTMLIFrameElement>('作品舞台')

function openStudio(initial?: WorkCard) {
  const ref = createRef<StudioHandle>()
  const works: WorksState = { phase: 'ready', sessionId: 'student' as never, workspaceRoot: '/studio', works: [card] }
  const read = vi.fn<ReadPreviewFile>(async (_session, _folder, path) => {
    const text = files.get(path)
    return text === undefined ? undefined : new TextEncoder().encode(text)
  })
  const save = vi.fn<StudioSave>().mockResolvedValue(card)
  const draft = vi.fn<StudioDraft>().mockReturnValue(true)
  const showChat = vi.fn()
  render(<StudioWorkspace ref={ref} t={t} initial={initial} works={works} read={read} save={save} draft={draft}
    interactive canCreate showChat={showChat} showSessions={vi.fn()} refresh={vi.fn()} />)
  return { ref, read, save, draft, showChat }
}

it('lets the child check dictated text, try it locally, and undo or redo the same change', () => {
  type Listener = (event: { results: { transcript: string }[][] }) => void
  let result: Listener = () => { throw new Error('Recognition not started') }
  vi.stubGlobal('SpeechRecognition', class {
    start = vi.fn()
    abort = vi.fn()
    set onresult(callback: Listener) { result = callback }
  })
  const { save, draft } = openStudio()
  click('控制台')
  const speed = () => screen.getByRole<HTMLInputElement>('slider', { name: '速度' }).valueAsNumber
  click('说一说')
  click('开始说话')
  act(() => { result({ results: [[{ transcript: '慢一点。' }]] }) })
  expect(instruction().value).toBe('慢一点。')
  expect(speed()).toBe(1)
  click('试试看')
  expect(speed()).toBe(0.75)
  expect(instruction().value).toBe('')
  type('撤销')
  click('试试看')
  expect(speed()).toBe(1)
  expect(screen.queryByText('还没保存')).toBeNull()
  click('重做')
  expect(speed()).toBe(0.75)
  expect(screen.getByText('还没保存')).toBeTruthy()
  expect(save).not.toHaveBeenCalled()
  expect(draft).not.toHaveBeenCalled()
})

it('protects unsaved edits from navigation and closing, and honors staying or discarding', () => {
  const { ref } = openStudio()
  const next = vi.fn()
  const leave = () => { act(() => { ref.current?.leave(next) }) }
  const canClose = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  expect(canClose()).toBe(true)
  type('大一点')
  click('试试看')
  expect(canClose()).toBe(false)
  leave()
  click('接着做')
  expect(next).not.toHaveBeenCalled()
  expect(screen.getByText('还没保存')).toBeTruthy()
  leave()
  click('放弃修改')
  expect(next).toHaveBeenCalledOnce()
})

it('protects the current draft before starting a new project from the atlas', () => {
  const { save } = openStudio()
  type('快一点')
  click('试试看')
  click(zh['studio.planet'])
  click(zh['planet.new'])
  click(zh['studio.stay'])
  expect(readStudioSettings(stage().srcdoc)?.speed).toBe(1.25)
  click(zh['studio.planet'])
  click(zh['planet.new'])
  click(zh['studio.discard'])
  expect(readStudioSettings(stage().srcdoc)?.speed).toBe(1)
  expect(screen.queryByText(zh['studio.unsaved'])).toBeNull()
  expect(save).not.toHaveBeenCalled()
})

it('returns from the atlas to the same draft without prompting, reloading or losing undo', async () => {
  const { read, save } = openStudio(card)
  await screen.findByRole('heading', { name: card.title })
  type('快一点')
  click('试试看')
  const reads = read.mock.calls.length
  click(zh['studio.planet'])
  fireEvent.click(screen.getByRole('button', { name: /打开.*《森林地图》/u }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(readStudioSettings(stage().srcdoc)?.speed).toBe(1.25)
  fireEvent.change(screen.getByLabelText(zh['studio.open']), { target: { value: card.folder } })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(read).toHaveBeenCalledTimes(reads)
  expect(save).not.toHaveBeenCalled()
  click(zh['studio.undo'])
  expect(readStudioSettings(stage().srcdoc)?.speed).toBe(1)
})

it('keeps a different unsaved game when the child chooses to keep editing on the planet', () => {
  const { read, save } = openStudio()
  type('快一点')
  click('试试看')
  click(zh['studio.planet'])
  fireEvent.click(screen.getByRole('button', { name: /打开.*《森林地图》/u }))
  const dialog = within(screen.getByRole('dialog', { name: zh['studio.leave'] }))
  expect(dialog.getByRole('button', { name: zh['studio.discard'] })).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: zh['studio.stay'] }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(readStudioSettings(stage().srcdoc)?.speed).toBe(1.25)
  expect(read).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
})

it('packs linked files only for preview and keeps original references and the write guard on retry', async () => {
  const { read, save, ref } = openStudio(card)
  await screen.findByRole('heading', { name: card.title })
  expect(read.mock.calls.map(call => call[2])).toEqual(expect.arrayContaining(['index.html', 'scripts/game.js', 'leaf.png']))
  expect(stage().srcdoc).toContain('data:image/png;base64,')
  type('快一点')
  click('试试看')
  save.mockResolvedValueOnce('conflict')
  click('保存作品')
  click('保存')
  expect((await screen.findByRole('alert')).textContent).toBe(zh['studio.conflict'])
  expect(revealError).toHaveBeenCalledWith({ block: 'nearest' })
  const html = save.mock.calls[0]?.[2]
  if (!html) throw new Error('Missing saved entry')
  expect(save).toHaveBeenCalledWith('student', card.folder, html, source)
  expect(stripStudioPage(html)).toBe(source)
  expect(readStudioSettings(html)?.speed).toBe(1.25)
  expect(html).not.toContain('studio-select')
  click('保存')
  await screen.findByText(zh['studio.saved'])
  expect(save.mock.calls[1]).toEqual(save.mock.calls[0])
  expect(screen.queryByText('还没保存')).toBeNull()
  const next = vi.fn()
  act(() => { ref.current?.leave(next) })
  expect(next).toHaveBeenCalledOnce()
})

it('waits for a successful save before drafting an AI request for a new, edited game', async () => {
  const { draft, save, showChat } = openStudio()
  save.mockRejectedValueOnce(new Error('Write failed'))
  type('换到月球')
  click('试试看')
  type('把月亮变成一艘会飞的船')
  click('交给 AI 创作')
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText(zh['studio.saveFirst'])).toBeTruthy()
  fireEvent.change(dialog.getByRole('textbox'), { target: { value: card.title } })
  click('保存')
  expect((await dialog.findByRole('alert')).textContent).toBe(zh['studio.fail'])
  expect(save).toHaveBeenCalledWith('student', card.title, expect.stringContaining('<title>森林地图</title>'), undefined)
  expect(draft).not.toHaveBeenCalled()
  expect(showChat).not.toHaveBeenCalled()
  click('保存')
  await waitFor(() => { expect(showChat).toHaveBeenCalledOnce() })
  expect(draft).toHaveBeenCalledOnce()
  expect(draft).toHaveBeenCalledWith('student', expect.stringContaining(card.entryPath))
  expect(draft.mock.calls[0]?.[1]).toContain('把月亮变成一艘会飞的船')
})

it('adds only a paused stage selection to the draft and leaves the editor open when drafting fails', async () => {
  const { draft, showChat, save } = openStudio(card)
  await screen.findByRole('heading', { name: card.title })
  const select = () => fireEvent(window, new MessageEvent('message', {
    source: stage().contentWindow, origin: 'null', data: {
      kind: 'studio-select', selection: { selector: '#hero', label: '树叶', x: 0.25, y: 0.6, width: 0.2, height: 0.1 },
    },
  }))
  select()
  expect(screen.queryByText('选中了「树叶」')).toBeNull()
  click('暂停选一选')
  select()
  expect(screen.getByText('选中了「树叶」')).toBeTruthy()
  draft.mockReturnValueOnce(false)
  type('让它随风飘动')
  click('交给 AI 创作')
  expect(screen.getByRole('alert').textContent).toBe(zh['studio.noDraft'])
  expect(showChat).not.toHaveBeenCalled()
  expect(instruction().value).toBe('让它随风飘动')
  click('交给 AI 创作')
  expect(draft).toHaveBeenLastCalledWith('student', expect.stringMatching(/树叶.*25%.*60%/u))
  expect(showChat).toHaveBeenCalledOnce()
  expect(save).not.toHaveBeenCalled()
})
