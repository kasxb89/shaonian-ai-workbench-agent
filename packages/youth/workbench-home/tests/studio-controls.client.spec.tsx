// @vitest-environment jsdom
/** One-gesture control changes and selection-specific actions. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { afterEach, expect, it, vi } from 'vitest'
import { StudioControls } from '../src/client/StudioControls.tsx'
import { zh } from '../src/client/locales.ts'
import type { StudioSelection, StudioSettings } from '../src/client/studio-types.ts'

const labels = new Map(Object.entries(zh))
const t: PropsLocale<'workbench'>['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const button = (name: string) => screen.getByRole('button', { name })
const settings: StudioSettings = {
  speed: 1, scale: 1, count: 9, duration: 30, theme: 'original', background: '#ffeedd', character: '', sound: '', route: [], changes: [],
}
const selection: StudioSelection = { selector: '#hero', label: '小鸟', x: .3, y: .6, width: .25, height: .25 }

afterEach(cleanup)

function mount(game: 'generic' | 'mole' | 'native' = 'native', target?: StudioSelection, value = settings) {
  const actions = { onChange: vi.fn(), onClear: vi.fn(), onAnimal: vi.fn() }
  render(<StudioControls t={t} game={game} selection={target} settings={value} {...actions} />)
  return actions
}

it('sends exactly one undoable update per drag and respects keyboard adjustments', () => {
  const { onChange } = mount()
  const speed = screen.getByRole('slider', { name: '速度' })
  fireEvent.pointerDown(speed)
  fireEvent.change(speed, { target: { value: '1.2' } })
  fireEvent.change(speed, { target: { value: '1.4' } })
  expect(onChange).not.toHaveBeenCalled()
  expect(speed.getAttribute('aria-valuetext')).toBe('1.4 倍')
  fireEvent.pointerUp(speed)
  fireEvent.blur(speed)
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...settings, speed: 1.4 })
  fireEvent.keyDown(speed, { key: 'ArrowLeft' })
  fireEvent.change(speed, { target: { value: '.9' } })
  fireEvent.keyUp(speed, { key: 'ArrowLeft' })
  expect(onChange).toHaveBeenCalledTimes(2)
  expect(onChange).toHaveBeenLastCalledWith({ ...settings, speed: .9 })
})

it('combines difficulty changes, applies a scene and offers game-specific hole counts', () => {
  const { onChange, onAnimal } = mount('mole')
  fireEvent.click(button('刚刚好'))
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.click(button('慢慢来'))
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...settings, speed: .65, scale: 1.25, count: 6 })
  fireEvent.click(button('冰雪世界'))
  expect(onChange).toHaveBeenLastCalledWith({ ...settings, theme: 'ice', background: '' })
  fireEvent.click(within(screen.getByRole('group', { name: '地洞数量' })).getByRole('button', { name: '12' }))
  expect(onChange).toHaveBeenLastCalledWith({ ...settings, count: 12 })
  fireEvent.click(button('60 秒'))
  expect(onChange).toHaveBeenLastCalledWith({ ...settings, duration: 60 })
  fireEvent.click(button('熊猫'))
  expect(onAnimal).toHaveBeenCalledExactlyOnceWith(6)
})

it('clears the scene on request, on a theme switch or on a new background color', () => {
  const painted = { ...settings, scene: 'data:image/png;base64,YQ==', background: '', sound: 'sound' }
  const { onChange } = mount('native', undefined, painted)
  fireEvent.click(button('移除场景图'))
  expect(onChange).toHaveBeenLastCalledWith({ ...painted, scene: '' })
  fireEvent.click(button('冰雪世界'))
  expect(onChange).toHaveBeenLastCalledWith({ ...painted, theme: 'ice', scene: '' })
  fireEvent.click(button('晴空蓝'))
  expect(onChange).toHaveBeenLastCalledWith({ ...painted, background: '#60b3ff', scene: '' })
})

it('edits and restores one selected target without changing unrelated work settings', () => {
  const previous: StudioSettings = { ...settings, changes: [{ target: selection, action: 'grow', value: '' }] }
  const { onChange, onClear } = mount('generic', selection, previous)
  expect(screen.queryByText('难度')).toBeNull()
  expect(screen.queryByText('游戏时间')).toBeNull()
  fireEvent.change(screen.getByRole('textbox', { name: '改成什么字？' }), { target: { value: '  起飞  ' } })
  fireEvent.click(button('改文字'))
  expect(onChange).toHaveBeenCalledWith({
    ...previous, changes: [...previous.changes, { target: selection, action: 'text', value: '起飞' }],
  })
  fireEvent.click(button('还原这里'))
  expect(onChange).toHaveBeenLastCalledWith(settings)
  fireEvent.click(button('取消选择'))
  expect(onClear).toHaveBeenCalledOnce()
})

it('removes one applied asset at a time and leaves custom colors pending until applied', () => {
  const withAssets = { ...settings, sound: 'sound', route: [{ x: 0, y: 1 }, { x: 1, y: 1 }], character: 'sprite' }
  const { onChange } = mount('generic', undefined, withAssets)
  fireEvent.change(screen.getByLabelText('自选颜色'), { target: { value: '#ff0055' } })
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.click(button('用这个颜色'))
  expect(onChange).toHaveBeenLastCalledWith({ ...withAssets, background: '#ff0055' })
  fireEvent.click(button('移除声音'))
  expect(onChange).toHaveBeenLastCalledWith({ ...withAssets, sound: '' })
  fireEvent.click(button('移除动作'))
  expect(onChange).toHaveBeenLastCalledWith({ ...withAssets, route: [] })
  fireEvent.click(button('恢复原角色'))
  expect(onChange).toHaveBeenLastCalledWith({ ...withAssets, character: '' })
})
