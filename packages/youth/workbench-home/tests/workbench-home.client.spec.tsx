// @vitest-environment jsdom
/** Previews run locally and draft choices do not submit a conversation turn. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { WorkbenchHome, type ActivityActions } from '../src/client/WorkbenchHome.tsx'
import type { Example } from '../src/client/directions.ts'
import { zh } from '../src/client/locales.ts'

afterEach(cleanup)

const labels = new Map(Object.entries(zh))
const t = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const button = (name: string) => screen.getByRole('button', { name })

function mount(example: Example, directions = false, stepsActive = false, greeting = false) {
  const actions = {
    chooseDirection: vi.fn<ActivityActions['chooseDirection']>().mockResolvedValue(null),
    closeDirections: vi.fn(),
    openDirections: vi.fn(),
    prepareExample: vi.fn<ActivityActions['prepareExample']>().mockResolvedValue(null),
    showExample: vi.fn(),
    toggleFavorite: vi.fn(),
  }
  render(
    <WorkbenchHome
      t={t}
      favorites={['math']}
      startRunning={false}
      example={example}
      directions={directions}
      greeting={greeting}
      stepsActive={stepsActive}
      {...actions}
    />,
  )
  return actions
}

it('opens lunar facts locally and ends the visit without changing the draft', () => {
  const actions = mount('moon')
  fireEvent.click(button('运行'))
  expect(screen.getByRole('status').textContent).toBe(zh['moon.hint'])
  fireEvent.click(button('探索环形山'))
  expect(screen.getByText(zh['crater.info'])).toBeTruthy()
  fireEvent.click(button('探索月球基地'))
  expect(screen.queryByText(zh['crater.info'])).toBeNull()
  expect(screen.getByText(zh['base.info'])).toBeTruthy()
  fireEvent.click(button('结束运行'))
  expect(screen.queryByText(zh['base.info'])).toBeNull()
  expect(actions.chooseDirection).not.toHaveBeenCalled()
})

it.each([
  ['moon', '环形山', 'web', zh['crater.draft']],
  ['wave', '改变周期', 'lab', zh['period.draft']],
  ['maze', '限时挑战', 'game', zh['time.draft']],
] as const)('offers the %s starter to its matching preset only once while pending', async (id, name, preset, draft) => {
  const actions = mount(id)
  fireEvent.click(button(name))
  fireEvent.click(button(name))
  expect(actions.chooseDirection).toHaveBeenCalledExactlyOnceWith(preset, draft)
  await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
  expect(actions.closeDirections).not.toHaveBeenCalled()
})

it('keeps the picker available after an unavailable workspace or a rejected preset change', async () => {
  const actions = mount('moon', true)
  actions.chooseDirection.mockResolvedValueOnce('workspace').mockRejectedValueOnce(new Error('offline'))
  const select = () => fireEvent.click(button('开始创作 · 做绘本'))
  select()
  expect(await screen.findByText(zh.workspace)).toBeTruthy()
  select()
  expect(await screen.findByText(zh.failed)).toBeTruthy()
  expect(actions.closeDirections).not.toHaveBeenCalled()
  select()
  await waitFor(() => { expect(actions.showExample).toHaveBeenCalledWith('story', false) })
  expect(actions.chooseDirection).toHaveBeenLastCalledWith('story', zh['story.opener'])
})

it('lists the full set of activities in reading order', () => {
  mount('moon', true)
  expect(screen.getAllByRole('article').map(node => node.getAttribute('aria-label'))).toMatchInlineSnapshot(`
    [
      "做网页",
      "做绘本",
      "数学探索",
      "做游戏",
      "AI 小助手",
      "画图",
      "机器人编程",
      "英语练习",
      "3D 世界",
      "做演示文稿",
      "模拟实验室",
      "做小程序",
      "做动画",
      "写作工坊",
      "天文探索",
      "编程闯关",
      "数据报告",
      "做音乐",
    ]
  `)
})

it('combines keyword search with filters, clears an empty result and starts a local example', () => {
  const actions = mount('moon', true)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ppt' } })
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.getByText('恐龙博物馆')).toBeTruthy()
  fireEvent.click(button('艺术创作'))
  expect(screen.getByText(zh['gallery.empty'])).toBeTruthy()
  fireEvent.click(button('查看全部方向'))
  expect(screen.getAllByRole('article')).toHaveLength(18)
  fireEvent.click(button('体验森林邮差'))
  expect(actions.showExample).toHaveBeenCalledWith('story', true)
  expect(actions.chooseDirection).not.toHaveBeenCalled()
})

it('shows only saved activities and toggles the selected bookmark', () => {
  const actions = mount('moon', true)
  fireEvent.click(button('我的收藏'))
  expect(screen.getAllByRole('article')).toHaveLength(1)
  fireEvent.click(button('取消收藏数学探索'))
  expect(actions.toggleFavorite).toHaveBeenCalledWith('math')
})

it('uses a project-specific starter for a new activity', async () => {
  const actions = mount('english')
  fireEvent.click(button('参考示例创作'))
  await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
  expect(actions.prepareExample).toHaveBeenCalledWith('english')
  expect(actions.chooseDirection).toHaveBeenCalledWith('english', zh['english.starter'])
})

it('drafts from the written example starter page when the host provides one', async () => {
  const actions = mount('english')
  actions.prepareExample.mockResolvedValueOnce('示例/english/index.html')
  fireEvent.click(button('参考示例创作'))
  await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
  expect(actions.chooseDirection).toHaveBeenCalledWith('english', zh['gallery.starterDraft'].replace('{path}', '示例/english/index.html'))
})

it('hides the idea chips while the creation steps bar is active', () => {
  mount('english', false, true)
  expect(screen.queryByRole('button', { name: '参考示例创作' })).toBeNull()
  expect(screen.getByRole('button', { name: '运行' })).toBeTruthy()
})

it('opens a clean conversation home with a few prompts instead of the example preview', async () => {
  const actions = mount('moon', false, false, true)
  expect(screen.getByRole('region', { name: zh['home.region'] })).toBeTruthy()
  expect(screen.getByRole('heading', { name: zh['home.headline'] })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '运行' })).toBeNull()
  expect(screen.queryAllByRole('article')).toHaveLength(0)
  fireEvent.click(button('全部 18 个方向'))
  expect(actions.openDirections).toHaveBeenCalledOnce()
  fireEvent.click(button(zh['home.prompt.web']))
  fireEvent.click(button(zh['home.prompt.web']))
  expect(actions.chooseDirection).toHaveBeenCalledExactlyOnceWith('web', zh['web.opener'])
  await waitFor(() => { expect(actions.showExample).toHaveBeenCalledWith('moon', false) })
  expect(screen.queryByRole('status')).toBeNull()
})

it('lets students run any featured example before choosing a workspace', () => {
  const actions = mount('moon', false, false, true)
  for (const example of ['story', 'moon', 'math', 'maze'] as const) {
    fireEvent.click(button(`体验${zh[`nav.${example}`]}`))
    expect(actions.showExample).toHaveBeenLastCalledWith(example, true)
  }
  expect(actions.chooseDirection).not.toHaveBeenCalled()
})

it('shows the failure status on the clean home when a direction cannot start', async () => {
  const actions = mount('moon', false, false, true)
  actions.chooseDirection.mockResolvedValueOnce('workspace')
  fireEvent.click(button(zh['home.prompt.story']))
  expect(await screen.findByText(zh.workspace)).toBeTruthy()
  expect(actions.showExample).not.toHaveBeenCalled()
})
