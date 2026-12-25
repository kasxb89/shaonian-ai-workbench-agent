// @vitest-environment jsdom
/** Local interactions, feedback and replay in the technology examples. */
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { TechExamples } from '../src/client/TechExamples.tsx'
import { techExamplesEn, techExamplesZh } from '../src/client/tech-examples-locale.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function translate(dict: typeof techExamplesZh) {
  const labels = new Map(Object.entries(dict))
  return (key: string, params?: Record<string, unknown>) =>
    (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
}

const t = translate(techExamplesZh)
const button = (name: string) => screen.getByRole('button', { name })
const status = () => screen.getByRole('status').textContent
function click(...names: string[]) {
  for (const name of names) fireEvent.click(button(name))
}

it('limits a practice order to the budget and empties the cart for the next order', () => {
  render(<TechExamples example="miniprogram" t={t} />)
  expect(button('模拟下单').hasAttribute('disabled')).toBe(true)
  click('加一份牛奶', '加一份饭团', '加一份面包', '加一份面包')
  expect(status()).toBe('合计 17 元，剩 3 元')
  expect(button('加一份饭团').hasAttribute('disabled')).toBe(true)
  click('加一份牛奶', '减一份面包')
  expect(status()).toBe('合计 15 元，剩 5 元')
  click('加一份面包', '模拟下单')
  expect(status()).toBe('模拟完成！共 20 元，未扣款')
  expect(button('减一份面包').hasAttribute('disabled')).toBe(true)
  click('重新点单')
  expect(status()).toBe('合计 0 元，剩 20 元')
  expect(button('减一份牛奶').hasAttribute('disabled')).toBe(true)
})

it('keeps follow-up answers with the selected preset topic', () => {
  render(<TechExamples example="assistant" t={t} />)
  expect(screen.getByText('本地预设问答 · 不调用 AI 模型')).toBeDefined()
  click('爱钻纸箱？')
  expect(status()).toContain('小树洞')
  click('再讲一点')
  expect(status()).toContain('小窗')
  click('为什么踩奶？')
  expect(status()).toContain('小时候')
  click('再讲一点')
  expect(status()).toContain('软毯子')
  click('再听一遍')
  expect(status()).toContain('小时候')
  click('想玩什么？', '再讲一点')
  expect(status()).toContain('小老鼠')
})

it('shows the scores, winner and winning margin for the selected event', () => {
  render(<TechExamples example="data" t={translate(techExamplesEn)} />)
  expect(status()).toBe('Sprint winner · Class 1 leads by 5 points')
  expect(screen.getByText('95 pts')).toBeDefined()
  click('Jump rope')
  expect(status()).toBe('Jump rope winner · Class 3 leads by 11 points')
  expect(screen.queryByText('95 pts')).toBeNull()
  expect(screen.getByText('99 pts')).toBeDefined()
  click('Relay')
  expect(status()).toBe('Relay winner · Class 2 leads by 8 points')
  expect(button('Relay').getAttribute('aria-pressed')).toBe('true')
})

it('accepts the destination of each clue, allows a retry and restarts the hunt', () => {
  render(<TechExamples example="puzzle" t={t} />)
  click('A1')
  expect(status()).toBe('A1 没有宝藏，再试试')
  click('C2')
  expect(status()).toBe('找到宝藏了！')
  click('下一关', 'A2', '下一关', 'B1')
  expect(status()).toBe('三处宝藏都找到了！')
  click('再玩一次')
  expect(status()).toBe('点一格挖宝')
  expect(screen.getByText(/第 1 关/)).toBeDefined()
})

function execute(steps: number) {
  click('执行指令')
  for (let i = 0; i < steps; i++) act(() => { vi.advanceTimersToNextTimer() })
}

it('stops the rover at row edges and rocks, then runs the edited route to the flag', () => {
  vi.useFakeTimers()
  render(<TechExamples example="robot" t={t} />)
  click('向左')
  execute(1)
  expect(status()).toContain('第 1 步越界')
  click('撤销', '向右', '向上')
  execute(2)
  expect(status()).toContain('第 2 步遇到岩石')
  expect(screen.getByRole('img', { name: /探测车在第 3 行第 2 列/ })).toBeDefined()
  click('撤销', '向右')
  execute(2)
  expect(status()).toContain('还没到红旗')
  click('向上', '向右', '向右', '向上', '向左')
  execute(6)
  expect(status()).toBe('成功抵达红旗！共走了 6 步')
  expect(screen.getByRole('img', { name: /探测车在第 1 行第 5 列/ })).toBeDefined()
  expect(vi.getTimerCount()).toBe(0)
})

it('caps the queue, allows clearing during a run and cancels pending steps on unmount', () => {
  vi.useFakeTimers()
  const { unmount } = render(<TechExamples example="robot" t={t} />)
  for (let i = 0; i < 5; i++) click('向右', '向左')
  expect(status()).toContain('指令已满')
  expect(button('向上').hasAttribute('disabled')).toBe(true)
  execute(10)
  expect(status()).toContain('指令用完了')
  execute(1)
  expect(status()).toBe('正在执行第 2 步')
  expect(button('撤销').hasAttribute('disabled')).toBe(true)
  click('清空')
  expect(vi.getTimerCount()).toBe(0)
  expect(screen.getByText('指令 0 / 10')).toBeDefined()
  click('向右', '执行指令')
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
