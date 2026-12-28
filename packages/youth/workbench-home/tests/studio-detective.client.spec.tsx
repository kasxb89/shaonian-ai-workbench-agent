// @vitest-environment jsdom
/** Drive the studio helper with measured playtest outcomes and child choices. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { zh } from '../src/client/locales.ts'
import { StudioDetective } from '../src/client/StudioDetective.tsx'
import type { StudioReport, StudioSettings } from '../src/client/studio-types.ts'

afterEach(cleanup)
const labels = new Map(Object.entries(zh))
const t: PropsLocale<'workbench'>['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const button = (name: string) => screen.getByRole('button', { name })
const settings: StudioSettings = {
  speed: 1, scale: 1, duration: 30, count: 9, theme: 'original', background: '', character: '', sound: '', route: [], changes: [],
}
const report: StudioReport = {
  tester: 'new', targets: 4, attempts: 5, reactions: 3, errors: 0, overflow: false, smallTargets: 0,
}

function controls() {
  return {
    t, settings, onChange: vi.fn(), onSelect: vi.fn(), onAsk: vi.fn(), onTest: vi.fn(),
    testing: undefined, report: undefined, hasError: false, disabled: false,
  }
}

it('offers four test styles, hides an earlier result during a test and locks out overlapping tests', () => {
  const props = controls()
  const page = render(<StudioDetective {...props} />)
  for (const name of ['慢慢玩', '飞快玩', '到处点', '新手玩']) fireEvent.click(button(name))
  expect(props.onTest.mock.calls).toEqual([['slow'], ['fast'], ['curious'], ['new']])
  page.rerender(<StudioDetective {...props} testing="curious" report={report} />)
  expect(screen.getByRole('status').textContent).toContain('到处点')
  expect(screen.queryByText(/尝试 5 次/)).toBeNull()
  fireEvent.click(button('慢慢玩'))
  fireEvent.click(button('帮我修好'))
  expect(props.onTest).toHaveBeenCalledTimes(4)
  expect(props.onChange).not.toHaveBeenCalled()
})

it('shows observed layout issues and sends measurements to the draft only when requested', () => {
  const props = controls()
  render(<StudioDetective {...props} report={{ ...report, smallTargets: 2, overflow: true }} />)
  expect(screen.getByText('画面超出了屏幕，试试缩小一点。')).toBeTruthy()
  expect(screen.getByText(/2 个按钮比较小/)).toBeTruthy()
  expect(button('看不清').getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByText(zh['studio.good'])).toBeNull()
  expect(props.onAsk).not.toHaveBeenCalled()
  fireEvent.click(button('请 AI 分析试玩'))
  expect(props.onAsk).toHaveBeenCalledWith(expect.stringMatching(/新手玩.*尝试 5 次.*3 次.*2 个按钮/))
})

it('distinguishes missing controls from a canvas whose text did not change', () => {
  const props = controls()
  const view = render(<StudioDetective {...props} report={{ ...report, targets: 0, attempts: 0, reactions: 0 }} />)
  expect(screen.getByText(zh['studio.none'])).toBeTruthy()
  view.rerender(<StudioDetective {...props} report={{ ...report, reactions: 0 }} />)
  expect(screen.getByText(zh['studio.quiet'])).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('offers hints, lets the child try a chosen value and applies a bounded adjustment directly', () => {
  const props = controls()
  const page = render(<StudioDetective {...props} />)
  fireEvent.click(button('提示我'))
  expect(screen.getByText(zh['studio.speedHint'])).toBeTruthy()
  fireEvent.click(button('一起解决'))
  fireEvent.change(screen.getByRole('slider'), { target: { value: '0.7' } })
  expect(props.onChange).not.toHaveBeenCalled()
  fireEvent.click(button('试试看'))
  expect(props.onChange).toHaveBeenCalledWith({ ...settings, speed: 0.7 })
  page.rerender(<StudioDetective {...props} settings={{ ...settings, speed: 0.7, scale: 1.9 }} />)
  expect(screen.getByRole('status').textContent).toContain('0.7')
  fireEvent.click(button('看不清'))
  fireEvent.click(button('帮我修好'))
  expect(props.onChange).toHaveBeenLastCalledWith({ ...settings, speed: 0.7, scale: 2 })
  expect(props.onAsk).not.toHaveBeenCalled()
})

it('lets a child identify a broken control and routes code errors to review without changing settings', () => {
  const props = controls()
  const page = render(<StudioDetective {...props} hasError report={{ ...report, errors: 2 }} />)
  expect(screen.getByRole('alert').textContent).toContain('遇到了问题')
  fireEvent.click(button('一起解决'))
  fireEvent.click(button('选出有问题的地方'))
  expect(props.onSelect).toHaveBeenCalledOnce()
  fireEvent.click(button('交给 AI 创作'))
  expect(props.onAsk).toHaveBeenCalledWith(expect.stringMatching(/排查.*程序错误[\s\S]*2 次运行错误/))
  page.rerender(<StudioDetective {...props} disabled />)
  fireEvent.click(button('帮我修好'))
  fireEvent.click(button('新手玩'))
  expect(props.onAsk).toHaveBeenCalledOnce()
  expect(props.onTest).not.toHaveBeenCalled()
  expect(props.onChange).not.toHaveBeenCalled()
})
