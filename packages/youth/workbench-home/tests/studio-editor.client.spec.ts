// @vitest-environment jsdom
/** The editor keeps a private undo stack and exports working, standalone game pages. */
import { expect, it, vi } from 'vitest'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { zh } from '../src/client/locales.ts'
import { motionData, parseStudioAsset } from '../src/client/studio-assets.ts'
import { applyMaterial, commandFor, freshSettings, loadStudioDocument, newGame, revise, savedPage } from '../src/client/studio-editor.ts'
import { drawnIdea, starterIdea } from '../src/client/studio-ideas.ts'
import { readStudioSettings } from '../src/client/studio-runtime.ts'
import type { History } from '../src/client/studio-editor.ts'
import type { WorkCard } from '../src/client/works-store.ts'

const labels = new Map(Object.entries(zh))
const t: PropsLocale<'workbench'>['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const target = { selector: '#title', label: 'title', x: .5, y: .5, width: .2, height: .12 }

it('interprets local commands, preserving the distinction between costumes and a new game', () => {
  const state = freshSettings()
  expect(commandFor('把地鼠换成熊猫', state, target, t)).toEqual({ animal: 6 })
  expect(commandFor('小恐龙在太空吃西瓜', state, undefined, t)).toEqual({ idea: starterIdea(t) })
  expect(commandFor('这里放大一点', state, target, t)).toMatchObject({ settings: { changes: [{ action: 'grow', target }] } })
  expect(commandFor('文字改成加油', state, target, t)).toMatchObject({ settings: { changes: [{ action: 'text', value: '加油' }] } })
  expect(commandFor('加个双人模式', state, undefined, t)).toBeUndefined()
  expect(commandFor('游戏 60 秒', state, undefined, t)).toMatchObject({ settings: { duration: 60 } })
})

it('branches undo history and binds a material to the selected part only', () => {
  const state = freshSettings()
  const next = applyMaterial(state, { id: 'pic', kind: 'image', name: 'portrait', data: 'data:image/png;base64,YQ==' }, target)
  expect(next.character).toBe('')
  expect(next.changes).toMatchObject([{ target, action: 'image' }])
  const initial: History = { state, past: [], future: [] }
  const undo = revise(revise(initial, next), 'undo')
  expect(undo.state).toBe(state)
  expect(revise(undo, 'redo').state).toBe(next)
  const branch = revise(undo, { ...state, speed: 2 })
  expect(revise(branch, 'redo').state.speed).toBe(2)
})

it('applies a scene to the whole stage and reopens all four embedded materials', async () => {
  const project = newGame(starterIdea(t), t)
  const scene = { id: 'sea', name: '海底', kind: 'scene' as const, data: 'data:image/webp;base64,YQ==' }
  const sound = { id: 'bell', name: '叮', kind: 'audio' as const, data: 'data:audio/wav;base64,YQ==' }
  const character = { id: 'fox', name: '狐狸', kind: 'image' as const, data: 'data:image/png;base64,YQ==' }
  const route = [{ x: 0, y: 1 }, { x: .8, y: .3 }]
  const path = { id: 'go', name: '游泳', kind: 'path' as const, data: motionData(route) }
  expect(parseStudioAsset(scene)).toEqual(scene)
  expect(parseStudioAsset(sound)).toEqual(sound)
  expect(parseStudioAsset({ ...scene, data: sound.data })).toBeUndefined()
  expect(parseStudioAsset({ ...scene, data: 'data:image/png;base64,' + 'A'.repeat(480 * 1024) })).toBeUndefined()
  const background = applyMaterial({ ...project.initial, theme: 'moon', background: '#123456' }, scene, target)
  expect(background).toMatchObject({ theme: 'original', background: '', scene: scene.data, character: '', changes: [] })
  const state = applyMaterial(applyMaterial(applyMaterial(background, character), path), sound)
  expect(state).toMatchObject({ scene: scene.data, character: character.data, sound: sound.data, route })
  const html = savedPage(project, state, '海底奇遇')
  const work: WorkCard = { folder: 'a', title: '海底奇遇', entryPath: 'index.html', updatedAt: 1, fileCount: 1, favorite: false }
  const reopened = await loadStudioDocument('a' as never, async () => new TextEncoder().encode(html), [work], t, new AbortController().signal)
  expect(reopened.initial).toEqual(state)
  expect(commandFor('月球', state, undefined, t)).toMatchObject({ settings: { theme: 'moon', scene: '' } })
  expect(commandFor('蓝色', state, undefined, t)).toMatchObject({ settings: { background: '#3069f2', scene: '' } })
})

it('embeds valid, executable code and an escaped title, excluding the test player from a saved game', () => {
  const project = newGame(drawnIdea(t, { hero: 2, place: 1, goal: 4 }), t)
  const sound = 'data:audio/wav;base64,YQ=='
  const route = [{ x: 0, y: 0 }, { x: 1, y: 1 }]
  const html = savedPage(project, { ...project.initial, count: 12, theme: 'volcano', sound, route }, '猫</title> & 鲸')
  const doc = new DOMParser().parseFromString(html, 'text/html')
  expect(doc.title).toBe('猫</title> & 鲸')
  expect(doc.querySelector('h1[data-studio-title]')?.textContent).toBe(doc.title)
  expect(html).not.toContain('studio-report')
  expect(readStudioSettings(html)?.count).toBe(12)
  const frame = document.createElement('iframe')
  document.body.append(frame)
  try {
    const win = frame.contentWindow
    if (!win) throw new Error('No page')
    const page = win.document
    const run = (script: HTMLScriptElement) => {
      const copy = page.createElement('script')
      copy.textContent = script.textContent
      page.body.append(copy)
    }
    page.documentElement.innerHTML = doc.documentElement.innerHTML
    const frameRequest = vi.spyOn(win, 'requestAnimationFrame').mockImplementation(() => 1)
    const play = vi.spyOn(page.defaultView!.HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    for (const script of page.querySelectorAll<HTMLScriptElement>('script:not([type])')) run(script)
    const tick = frameRequest.mock.calls[0]?.[0]
    const hero = page.getElementById('hero')!
    tick?.(1)
    expect(hero.style.left).toBe('10%')
    for (let i = 1; i <= 10; i++) tick?.(1 + i * 100)
    expect(parseFloat(hero.style.left)).toBeGreaterThan(30)
    expect(play).not.toHaveBeenCalled()
    const pieces = page.querySelectorAll<HTMLButtonElement>('[data-studio-target]')
    expect(pieces).toHaveLength(12)
    page.querySelector<HTMLButtonElement>('#start')?.click()
    expect(pieces[0]?.disabled).toBe(false)
    if (!pieces[0]) throw new Error('Missing game piece')
    pieces[0].animate = vi.fn()
    pieces[0].click()
    expect(play).toHaveBeenCalledOnce()
    expect(play.mock.instances[0]).toHaveProperty('src', sound)
    expect(page.querySelector('#score')?.textContent).toBe('2')
    expect(page.querySelector('#clock')?.textContent).toBe('30')
  } finally {
    frame.remove()
  }
})

it('packs two separate works without mixing up their relative asset paths', async () => {
  const make = (folder: string): WorkCard => ({ folder, title: folder, entryPath: folder, updatedAt: 1, fileCount: 2, favorite: false })
  const read = vi.fn(async (_session, folder: string, path: string) =>
    new TextEncoder().encode(path === 'index.html' ? '<html><body><img src="pic.png"></body></html>' : folder))
  const result = await loadStudioDocument('a' as never, read, [make('one'), make('two')], t, new AbortController().signal)
  expect(result.work).toBeUndefined()
  expect(result.original).toBeUndefined()
  expect(result.base).toContain('id="relay-next"')
  expect(read.mock.calls.map(c => c[1])).toEqual(['one', 'one', 'two', 'two'])
})
