// @vitest-environment jsdom
/** Check the AI asset workflow from one spoken or typed idea to a reversible edit. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { StudioGenerateResult } from '@deepseek-ai/dsh-studio-generation/types'
import { StudioWorkspace } from '../src/client/StudioWorkspace.tsx'
import { zh } from '../src/client/locales.ts'
import type { GenerateAssets } from '../src/client/studio-ai.ts'
import * as storage from '../src/client/studio-assets.ts'
import { readStudioSettings } from '../src/client/studio-runtime.ts'
import type { StudioAsset, StudioSave } from '../src/client/studio-types.ts'
import type { WorksState } from '../src/client/works-store.ts'

vi.mock('../src/client/studio-ai-render-image.ts', () => ({
  rasterizeDrawing: (_source: string, kind: string) =>
    Promise.resolve(kind === 'image' ? 'data:image/png;base64,YQ==' : 'data:image/webp;base64,Yg=='),
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const labels = new Map(Object.entries(zh))
const t: PropsLocale<'workbench'>['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const idea = '戴星星帽的小兔在月光森林里蹦跳，落地时发出啵啵声。'
const kit: StudioGenerateResult = {
  model: 'test-model',
  parts: [
    { kind: 'image', name: '星星兔', source: '<svg><circle cx="200" cy="200" r="128"/></svg>' },
    { kind: 'scene', name: '月光森林', source: '<svg><rect width="100%" height="100%" fill="#244"/></svg>' },
    { kind: 'path', name: '跳高高', source: '[[10,90],[50,10],[90,90]]' },
    { kind: 'audio', name: '啵啵', source: '[["sine",0,140,1200,250,0.5]]' },
  ],
}
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const promptBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: '描述你的创意' })
const settings = () => readStudioSettings(screen.getByTitle<HTMLIFrameElement>('作品舞台').srcdoc)

function openMaker(initial: StudioAsset[] = []) {
  const works: WorksState = { phase: 'ready', sessionId: 'student' as never, workspaceRoot: '/studio', works: [] }
  const generate = vi.fn<GenerateAssets>().mockResolvedValue(kit)
  const save = vi.fn<StudioSave>()
  const draft = vi.fn()
  const shelves = new Map<string, StudioAsset[]>([['/studio', initial]])
  const collection = vi.spyOn(storage, 'studioCollection').mockImplementation(async (scope, change) => {
    const next = storage.editCollection(shelves.get(scope), change)
    if (change) shelves.set(scope, next)
    return next
  })
  const mount = (state: WorksState) => render(<StudioWorkspace ref={null} t={t} initial={undefined} works={state} generateAssets={generate}
    read={vi.fn()} save={save} draft={draft} interactive canCreate showChat={vi.fn()} showSessions={vi.fn()} refresh={vi.fn()} />)
  let view = mount(works)
  click('AI 素材')
  const reopen = (workspaceRoot = '/studio') => {
    view.unmount()
    view = mount({ ...works, sessionId: 'another-session' as never, workspaceRoot })
    click('AI 素材')
  }
  return { generate, save, draft, collection, shelves, reopen }
}

function submit(text: string) {
  fireEvent.change(promptBox(), { target: { value: text } })
  click('生成素材')
}

it('previews all four generated assets and applies them as one undoable edit without saving or drafting', async () => {
  const { generate, save, draft } = openMaker()
  const before = settings()
  submit(idea)
  await screen.findByRole('button', { name: '全部用到作品' })
  expect(generate).toHaveBeenCalledOnce()
  expect(generate.mock.calls[0]?.[0]).toEqual({ sessionId: 'student', kind: 'all', prompt: idea, language: 'zh' })
  expect(screen.getByAltText('星星兔').getAttribute('src')).toBe('data:image/png;base64,YQ==')
  expect(screen.getByAltText('月光森林').getAttribute('src')).toBe('data:image/webp;base64,Yg==')
  const audio = screen.getByLabelText<HTMLAudioElement>('啵啵').src
  expect(audio).toMatch(/^data:audio\/wav;base64,/)
  expect(screen.getByRole('img', { name: '素材预览' }).querySelector('animateMotion')).toBeTruthy()
  expect(settings()).toEqual(before)
  expect(screen.queryByText('还没保存')).toBeNull()
  click('全部用到作品')
  const applied = settings()
  expect(applied?.character).toBe('data:image/png;base64,YQ==')
  expect(applied?.scene).toBe('data:image/webp;base64,Yg==')
  expect(applied?.sound).toBe(audio)
  expect(applied?.route[0]).toEqual({ x: .1, y: .9 })
  expect(applied?.route.at(-1)).toEqual({ x: .9, y: .9 })
  expect(screen.getByText('还没保存')).toBeTruthy()
  click('撤销')
  expect(settings()).toEqual(before)
  expect(screen.queryByText('还没保存')).toBeNull()
  expect(save).not.toHaveBeenCalled()
  expect(draft).not.toHaveBeenCalled()
  click('重做')
  save.mockResolvedValueOnce({
    folder: '兔子', title: '兔子', entryPath: '/studio/作品/兔子/index.html', updatedAt: 123, fileCount: 1, favorite: false,
  })
  click('保存作品')
  click('保存')
  await screen.findByText(zh['studio.saved'])
  const html = save.mock.calls[0]?.[2] ?? ''
  expect(readStudioSettings(html)).toEqual(applied)
  expect(html).not.toContain(idea)
})

it('automatically saves all four previews and reopens them in the same workspace across sessions', async () => {
  const { generate, collection, reopen, shelves } = openMaker()
  submit(idea)
  await screen.findByText(zh['ai.autoSaved'])
  expect(shelves.get('/studio')?.map(item => item.name)).toEqual(kit.parts.map(part => part.name))
  expect(screen.getAllByText(zh['ai.saved'])).toHaveLength(4)
  reopen('/other')
  click('素材百宝箱')
  await screen.findByText(zh['asset.empty'])
  reopen()
  fireEvent.click(await screen.findByRole('button', { name: /素材百宝箱.*4/ }))
  for (const part of kit.parts) expect(screen.getByRole('button', { name: '使用' + part.name })).toBeTruthy()
  click('使用跳高高')
  expect(settings()?.route[0]).toEqual({ x: .1, y: .9 })
  expect(collection.mock.calls.filter(([, change]) => change)).toHaveLength(1)
  expect(generate).toHaveBeenCalledOnce()
})

it('saves the valid parts even when one rendering fails', async () => {
  const { generate, shelves } = openMaker()
  generate.mockResolvedValueOnce({
    ...kit,
    parts: kit.parts.map(part => part.kind === 'audio' ? { ...part, source: '[]' } : part),
  })
  const before = settings()
  submit(idea)
  expect(await screen.findByText(zh['ai.partial'])).toBeTruthy()
  expect(screen.queryByLabelText('啵啵')).toBeNull()
  await screen.findByText(zh['ai.autoSaved'])
  expect(shelves.get('/studio')?.map(item => item.kind)).toEqual(['image', 'scene', 'path'])
  expect(settings()).toEqual(before)
  click('使用月光森林')
  expect(settings()).toEqual({ ...before, scene: 'data:image/webp;base64,Yg==' })
})

it('aborts an in-flight request and ignores its response even after a newer preview succeeds', async () => {
  const { generate, collection } = openMaker()
  const pending = Promise.withResolvers<StudioGenerateResult>()
  generate.mockReturnValueOnce(pending.promise)
  submit('我想画一只松鼠')
  const signal = generate.mock.calls[0]?.[1]
  expect(signal?.aborted).toBe(false)
  click('取消')
  expect(signal?.aborted).toBe(true)
  submit(idea)
  await screen.findByRole('button', { name: '重新生成星星兔' })
  await act(async () => {
    pending.resolve({ model: 'slow', parts: [{ kind: 'image', name: '小松鼠', source: '<svg><circle r="40"/></svg>' }] })
    await pending.promise
  })
  expect(screen.queryByRole('button', { name: '重新生成小松鼠' })).toBeNull()
  expect(collection.mock.calls.filter(([, change]) => change)).toHaveLength(1)
  expect(screen.getByRole('button', { name: '重新生成星星兔' })).toBeTruthy()
  expect(promptBox().value).toBe(idea)
  expect(screen.queryByText('还没保存')).toBeNull()
})

it('preserves previous previews and the work when a follow-up request fails', async () => {
  const { generate } = openMaker()
  const before = settings()
  submit(idea)
  await screen.findByRole('button', { name: '全部用到作品' })
  generate.mockResolvedValueOnce('timeout')
  submit('把月光森林改成山谷')
  expect(await screen.findByText(zh['ai.timeout'])).toBeTruthy()
  for (const item of kit.parts) expect(screen.getByRole('button', { name: '重新生成' + item.name })).toBeTruthy()
  expect(settings()).toEqual(before)
  expect(screen.queryByText('还没保存')).toBeNull()
})

it('replaces only the requested motion, preserving the other three previews', async () => {
  const { generate, shelves } = openMaker()
  submit(idea)
  await screen.findByRole('button', { name: '重新生成跳高高' })
  generate.mockResolvedValueOnce({ model: kit.model, parts: [{ kind: 'path', name: '向左飞', source: '[[90,50],[10,50]]' }] })
  click('重新生成跳高高')
  await screen.findByRole('button', { name: '重新生成向左飞' })
  expect(shelves.get('/studio')?.map(item => item.name)).toEqual(['向左飞', '星星兔', '月光森林', '跳高高', '啵啵'])
  expect(generate.mock.calls[1]?.[0]).toMatchObject({ kind: 'path', prompt: idea })
  expect(screen.queryByRole('button', { name: '重新生成跳高高' })).toBeNull()
  for (const name of ['星星兔', '月光森林', '啵啵']) expect(screen.getByRole('button', { name: '重新生成' + name })).toBeTruthy()
  click('全部用到作品')
  expect(settings()?.route[0]).toEqual({ x: .9, y: .5 })
  expect(settings()?.route.at(-1)).toEqual({ x: .1, y: .5 })
})

it('persists a result even if the child is looking at a different tool when it arrives', async () => {
  const { generate, shelves } = openMaker()
  const pending = Promise.withResolvers<StudioGenerateResult>()
  generate.mockReturnValueOnce(pending.promise)
  submit(idea)
  click('灵感')
  pending.resolve(kit)
  await waitFor(() => { expect(shelves.get('/studio')).toHaveLength(4) })
  click('AI 素材')
  await screen.findByText(zh['ai.autoSaved'])
})

it('does not announce success before commit and can retry a storage failure without calling AI', async () => {
  const { collection, generate, shelves } = openMaker()
  const write = Promise.withResolvers<StudioAsset[]>()
  collection.mockImplementationOnce(() => write.promise)
  submit(idea)
  await screen.findByText(zh['ai.saving'])
  expect(screen.queryByText(zh['ai.autoSaved'])).toBeNull()
  const canReload = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  expect(canReload()).toBe(false)
  write.reject(new Error('quota'))
  await screen.findByText(/没能保存.*月光森林/)
  expect(screen.getByAltText('星星兔')).toBeTruthy()
  expect(shelves.get('/studio')).toHaveLength(0)
  click('灵感')
  expect(screen.getByText(zh['ai.unsaved'])).toBeTruthy()
  expect(canReload()).toBe(false)
  click('AI 素材')
  await screen.findByText(/没能保存.*月光森林/)
  click('重试保存')
  await screen.findByText(zh['ai.autoSaved'])
  expect(screen.queryByText(zh['ai.unsaved'])).toBeNull()
  expect(canReload()).toBe(true)
  expect(shelves.get('/studio')).toHaveLength(4)
  expect(generate).toHaveBeenCalledOnce()
})

it('names only the assets that did not fit and leaves the original library intact', async () => {
  const old = Array.from({ length: 22 }, (_, i): StudioAsset =>
    ({ id: String(i), kind: 'image', name: '画' + String(i), data: 'data:image/png;base64,YQ==' }))
  const { shelves } = openMaker(old)
  submit(idea)
  await screen.findByText(/百宝箱满了.*跳高高.*啵啵/)
  expect(screen.queryByText(zh['ai.autoSaved'])).toBeNull()
  expect(shelves.get('/studio')?.slice(2)).toEqual(old)
  expect(screen.getAllByText(zh['ai.saved'])).toHaveLength(2)
  click('使用跳高高')
  expect(settings()?.route[0]).toEqual({ x: .1, y: .9 })
})

it('waits for voice consent, then sends exactly one request when recognition finishes', async () => {
  type Listener = (event: { results: { transcript: string }[][] }) => void
  let speak: Listener = () => { throw new Error('Recognition not started') }
  const start = vi.fn()
  vi.stubGlobal('SpeechRecognition', class {
    start = start
    abort = vi.fn()
    set onresult(callback: Listener) { speak = callback }
  })
  const { generate } = openMaker()
  click('说完就生成')
  expect(start).not.toHaveBeenCalled()
  expect(generate).not.toHaveBeenCalled()
  click('开始说话')
  expect(start).toHaveBeenCalledOnce()
  expect(generate).not.toHaveBeenCalled()
  act(() => {
    speak({ results: [[{ transcript: ' ' + idea + ' ' }]] })
    speak({ results: [[{ transcript: '重复结果' }]] })
  })
  await screen.findByRole('button', { name: '全部用到作品' })
  expect(generate).toHaveBeenCalledOnce()
  expect(generate.mock.calls[0]?.[0]).toMatchObject({ prompt: idea, kind: 'all' })
  expect(promptBox().value).toBe(idea)
  await screen.findByText(zh['ai.autoSaved'])
  expect(screen.queryByText('还没保存')).toBeNull()
})
