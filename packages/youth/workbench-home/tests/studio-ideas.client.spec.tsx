// @vitest-environment jsdom
/** Exercise the creative tools with real localized project names and explicit handoffs. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { StudioBuddy, StudioIdeas } from '../src/client/StudioIdeas.tsx'
import { StudioPlanet } from '../src/client/StudioPlanet.tsx'
import { drawnIdea, guessWorkKind, loadBuddy, starterIdea } from '../src/client/studio-ideas.ts'
import type { WorkCard } from '../src/client/works-store.ts'
import type { RenderThumbnail } from '../src/client/work-thumbnail.ts'
import { zh } from '../src/client/locales.ts'

const labels = new Map(Object.entries(zh))
const t: PropsLocale<'workbench'>['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const work = (title: string): WorkCard => ({
  folder: title, title, entryPath: '/works/' + title + '/index.html', fileCount: 1, updatedAt: 1, favorite: false,
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('opens with the playable starter, lets the child swap one part and makes a game only on request', () => {
  const onIdea = vi.fn()
  render(<StudioIdeas t={t} onIdea={onIdea} />)
  expect(starterIdea(t)).toMatchObject({ hero: '小恐龙', goal: '收集西瓜', place: '太空' })
  expect(drawnIdea(t, { hero: 5, place: 5, goal: 5 })).toMatchObject({ hero: '小狐狸', goal: '摘下苹果', place: '云端' })
  fireEvent.click(button('换个地点，现在是太空'))
  expect(screen.queryByText('太空')).toBeNull()
  expect(button('换个主角，现在是小恐龙')).toBeTruthy()
  expect(button('换个任务，现在是收集西瓜')).toBeTruthy()
  fireEvent.click(button('全都换一换'))
  expect(screen.queryByText('小恐龙')).toBeNull()
  expect(screen.queryByText('收集西瓜')).toBeNull()
  expect(onIdea).not.toHaveBeenCalled()
  fireEvent.click(button('用这个点子创作'))
  expect(onIdea).toHaveBeenCalledOnce()
})

it('uses the first choice to guide a second question and hands off only the approved text', () => {
  const onSuggest = vi.fn()
  const onAsk = vi.fn()
  render(<StudioBuddy t={t} scope="a" kind="game" title="打地鼠" onSuggest={onSuggest} onAsk={onAsk} />)
  fireEvent.click(button('一只金色地鼠'))
  fireEvent.click(button('靠近时闪闪发光'))
  expect(onAsk).not.toHaveBeenCalled()
  fireEvent.click(button('加入创意框'))
  expect(onSuggest).toHaveBeenCalledWith(expect.stringMatching(/打地鼠.*金色地鼠.*闪闪发光/))
  fireEvent.click(button('上一步'))
  fireEvent.change(screen.getByLabelText('我有自己的点子'), { target: { value: '让地鼠戴帽子' } })
  fireEvent.click(button('告诉伙伴'))
  fireEvent.click(button('去问 AI'))
  expect(onAsk).toHaveBeenCalledWith(expect.stringContaining('让地鼠戴帽子'))
})

it('stores the buddy appearance per workspace and recovers from bad preferences', () => {
  const props = { t, kind: 'story' as const, title: '森林绘本', onSuggest: vi.fn(), onAsk: vi.fn() }
  const page = render(<StudioBuddy {...props} scope="a" />)
  fireEvent.click(button('打扮伙伴'))
  fireEvent.change(screen.getByLabelText('伙伴的名字'), { target: { value: '圆圆' } })
  fireEvent.click(button('猫耳朵'))
  fireEvent.click(button('活泼'))
  fireEvent.click(button('换好啦'))
  expect(screen.getByText('圆圆')).toBeTruthy()
  page.rerender(<StudioBuddy {...props} scope="b" />)
  expect(screen.queryByText('圆圆')).toBeNull()
  page.rerender(<StudioBuddy {...props} scope="a" />)
  expect(screen.getByText('圆圆')).toBeTruthy()
  fireEvent.click(button('打扮伙伴'))
  expect(button('猫耳朵').getAttribute('aria-pressed')).toBe('true')
  expect(button('活泼').getAttribute('aria-pressed')).toBe('true')
  localStorage.setItem('invalid', '{')
  expect(loadBuddy('invalid', '小弧').name).toBe('小弧')
})

it('reads on request with a local device voice and stops when the question changes', () => {
  const speak = vi.fn()
  const cancel = vi.fn()
  const voice = { localService: true, lang: 'zh-CN' }
  vi.stubGlobal('speechSynthesis', { getVoices: () => [{ localService: false, lang: 'zh-CN' }, voice], speak, cancel })
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    constructor(readonly text: string) {}
  })
  render(<StudioBuddy t={t} scope="a" kind="game" title="打地鼠" onSuggest={vi.fn()} onAsk={vi.fn()} />)
  expect(speak).not.toHaveBeenCalled()
  fireEvent.click(button('读给我听'))
  expect(speak).toHaveBeenCalledWith(expect.objectContaining({ voice }))
  fireEvent.click(button('一只金色地鼠'))
  expect(cancel).toHaveBeenCalledOnce()
})

it('shows a single saved cover, refreshes its live preview and falls back when previews are off', () => {
  const item = { ...work('打地鼠'), coverUrl: 'blob:cover' }
  const onNew = vi.fn()
  const renderCover = vi.fn<RenderThumbnail>()
  const props = { t, works: [item], onNew, onFuse: vi.fn(), onOpen: vi.fn() }
  const view = render(<StudioPlanet {...props} thumbnail={renderCover} revision={1} />)
  const preview = button('打开《打地鼠》')
  expect(preview.querySelector('img')?.src).toBe(item.coverUrl)
  expect(renderCover).toHaveBeenCalledWith(item.folder, item.entryPath, preview.querySelector('canvas'), expect.any(AbortSignal))
  const first = renderCover.mock.calls[0]?.[3]
  view.rerender(<StudioPlanet {...props} thumbnail={renderCover} revision={2} />)
  expect(first?.aborted).toBe(true)
  expect(renderCover).toHaveBeenCalledTimes(2)
  view.rerender(<StudioPlanet {...props} />)
  expect(preview.querySelector('canvas')).toBeNull()
  expect(preview.querySelector('img')?.src).toBe(item.coverUrl)
  fireEvent.click(button('新建作品'))
  expect(onNew).toHaveBeenCalledOnce()
})

it('keeps fusion opt-in and requires two different, still-existing works across pages', () => {
  const onOpen = vi.fn()
  const onFuse = vi.fn()
  const works = ['打地鼠', '森林绘本', '科学实验', '我的主页', '飞行挑战', '音乐盒', '声波模拟'].map(work)
  const page = render(<StudioPlanet t={t} works={works} onOpen={onOpen} onFuse={onFuse} onNew={vi.fn()} />)
  expect(works.slice(0, 4).map(item => guessWorkKind(item.title))).toEqual(['game', 'story', 'science', 'web'])
  fireEvent.click(button('打开《打地鼠》'))
  expect(onOpen).toHaveBeenCalledWith(works[0])
  fireEvent.click(button('作品融合'))
  fireEvent.click(button('选择《打地鼠》参与融合'))
  expect(button('开始融合').hasAttribute('disabled')).toBe(true)
  fireEvent.click(button('下一页'))
  fireEvent.click(button('选择《声波模拟》参与融合'))
  expect(onFuse).not.toHaveBeenCalled()
  fireEvent.click(button('开始融合'))
  expect(onFuse).toHaveBeenCalledWith(works[0], works[6])
  page.rerender(<StudioPlanet t={t} works={works.slice(1)} onOpen={onOpen} onFuse={onFuse} onNew={vi.fn()} />)
  expect(button('开始融合').hasAttribute('disabled')).toBe(true)
  page.rerender(<StudioPlanet t={t} works={[]} onOpen={onOpen} onFuse={onFuse} onNew={vi.fn()} />)
  expect(screen.getByText('这里会展示你的作品')).toBeTruthy()
})

it('searches all pages and returns to the matching planet, keeping camera actions separate from opening it', () => {
  const works = ['甲', '乙', '丙', '丁', '戊', '己', 'Galaxy 迷宫'].map(work)
  const onOpen = vi.fn()
  const preview = vi.fn<RenderThumbnail>()
  render(<StudioPlanet t={t} works={works} onOpen={onOpen} onFuse={vi.fn()} onNew={vi.fn()} thumbnail={preview} />)
  const previous = button('打开《甲》').querySelector('canvas')
  expect(previous).not.toBeNull()
  fireEvent.click(button('查看《乙》'))
  expect(preview.mock.calls[0]?.[3].aborted).toBe(true)
  expect(button('打开《乙》').querySelector('canvas')).not.toBe(previous)
  fireEvent.click(button('放大'))
  expect(screen.getByText('120%')).toBeTruthy()
  fireEvent.click(button('回到中心'))
  expect(screen.getByText('100%')).toBeTruthy()
  fireEvent.click(button('轨道'))
  expect(button('轨道').getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(button('列表'))
  const input = screen.getByRole('textbox', { name: '搜索作品名称' })
  fireEvent.change(input, { target: { value: 'unmatched' } })
  expect(screen.getByText(zh['planet.missing'])).toBeTruthy()
  fireEvent.change(input, { target: { value: ' galAXY ' } })
  fireEvent.click(button('星图'))
  expect(screen.getByText('第 2 / 2 页')).toBeTruthy()
  expect(onOpen).not.toHaveBeenCalled()
  fireEvent.click(button('进入《Galaxy 迷宫》'))
  expect(onOpen).toHaveBeenCalledWith(works[6])
})

it('stores style changes by workspace and folder and reports storage failure without losing the preview', () => {
  const props = { t, works: [work('蓝星')], onOpen: vi.fn(), onFuse: vi.fn(), onNew: vi.fn() }
  const first = render(<StudioPlanet {...props} scope="a" />)
  fireEvent.click(button('紫晶'))
  first.unmount()
  const view = render(<StudioPlanet {...props} scope="a" />)
  expect(button('紫晶').getAttribute('aria-pressed')).toBe('true')
  view.rerender(<StudioPlanet {...props} scope="b" />)
  expect(button('冰海').getAttribute('aria-pressed')).toBe('true')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('quota') })
  fireEvent.click(button('翡翠'))
  expect(button('翡翠').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('alert').textContent).toBe(zh['planet.saveFailed'])
  expect(button('打开《蓝星》')).toBeTruthy()
})

it('presents projects on demand, advances across pages, stops and swaps the selected stages', () => {
  vi.useFakeTimers()
  const works = ['河流', '山川', '森林', '星星', '日出', '月亮', '云海'].map(work)
  const onFuse = vi.fn()
  render(<StudioPlanet t={t} works={works} onOpen={vi.fn()} onFuse={onFuse} onNew={vi.fn()} />)
  fireEvent.click(button('星际放映'))
  fireEvent.keyDown(button('退出放映'), { key: 'ArrowLeft' })
  expect(button('打开《云海》')).toBeTruthy()
  fireEvent.click(button('自动放映'))
  act(() => { vi.advanceTimersByTime(8000) })
  expect(button('打开《河流》')).toBeTruthy()
  fireEvent.click(button('暂停放映'))
  act(() => { vi.advanceTimersByTime(9000) })
  expect(button('打开《河流》')).toBeTruthy()
  fireEvent.keyDown(button('退出放映'), { key: 'Escape' })
  fireEvent.click(button('作品融合'))
  fireEvent.click(button('选择《河流》参与融合'))
  fireEvent.click(button('选择《森林》参与融合'))
  fireEvent.click(button('交换顺序'))
  fireEvent.click(button('开始融合'))
  expect(onFuse).toHaveBeenCalledWith(works[2], works[0])
})
