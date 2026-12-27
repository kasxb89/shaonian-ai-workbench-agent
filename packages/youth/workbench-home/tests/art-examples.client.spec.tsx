// @vitest-environment jsdom
/** Local controls, motion preferences and tap timing in the art examples. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ArtExamples } from '../src/client/ArtExamples.tsx'
import { artExamplesZh } from '../src/client/art-examples-locale.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const labels = new Map(Object.entries(artExamplesZh))
function t(key: string, params?: Record<string, unknown>) {
  return (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
}

function button(name: string) {
  return screen.getByRole('button', { name })
}

function slide(name: string, value: number) {
  fireEvent.change(screen.getByRole('slider', { name }), { target: { value: String(value) } })
}

it('navigates the forest story in both directions and returns to the letter after the reply', () => {
  render(<ArtExamples example="story" t={t} />)
  const caption = screen.getByRole('status')
  expect(button('上一页').hasAttribute('disabled')).toBe(true)
  fireEvent.click(button('下一页'))
  expect(caption.textContent).toBe(t('arts.reach'))
  fireEvent.click(button('下一页'))
  expect(caption.textContent).toBe(t('arts.boat'))
  fireEvent.click(button('上一页'))
  expect(screen.getByText('2 / 4')).toBeDefined()
  fireEvent.click(button('下一页'))
  fireEvent.click(button('下一页'))
  expect(caption.textContent).toBe(t('arts.reply'))
  fireEvent.click(button('再读一遍'))
  expect(caption.textContent).toBe(t('arts.letter'))
  expect(screen.getByText('1 / 4')).toBeDefined()
})

it('starts paused with reduced motion and retains the chosen height through pause and resume', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
  render(<ArtExamples example="animation" t={t} />)
  const flight = screen.getByRole('img')
  expect(flight.dataset.paused).toBe('true')
  fireEvent.click(button('继续飞'))
  expect(flight.dataset.paused).toBe('false')
  slide('飞行高度', 86)
  expect(screen.getByRole('slider', { name: '飞行高度' }).getAttribute('aria-valuetext')).toBe('86%')
  expect(screen.getByText('86%')).toBeDefined()
  fireEvent.click(button('暂停'))
  expect(flight.dataset.paused).toBe('true')
  fireEvent.click(button('继续飞'))
  expect(screen.getByDisplayValue('86')).toBeDefined()
})

it('changes the sunset palette without moving the sun or reusing a previous run', () => {
  const view = render(<ArtExamples example="art" t={t} />)
  const sea = screen.getByRole('img')
  const sun = sea.querySelector('circle')
  const initial = sun?.getAttribute('cy')
  slide('太阳高度', 100)
  expect(screen.getByRole('slider', { name: '太阳高度' }).getAttribute('aria-valuetext')).toBe('100%')
  expect(screen.getByText('100%')).toBeDefined()
  const high = sun?.getAttribute('cy')
  expect(Number(high)).toBeLessThan(Number(initial))
  fireEvent.click(button('暮紫'))
  expect(screen.getByRole('button', { pressed: true })).toBe(button('暮紫'))
  expect(sun?.getAttribute('cy')).toBe(high)
  view.rerender(<ArtExamples example="story" t={t} />)
  view.rerender(<ArtExamples example="art" t={t} />)
  expect(screen.getByRole('button', { pressed: true })).toBe(button('蜜桃'))
  expect(screen.getByRole('img').querySelector('circle')?.getAttribute('cy')).toBe(initial)
})

it('measures recent taps, starts a new sample after a pause and clears the beat count', () => {
  vi.useFakeTimers({ toFake: ['performance'] })
  render(<ArtExamples example="music" t={t} />)
  const planet = button('点按星球打拍子')
  const status = screen.getByRole('status')
  expect(status.textContent).toContain('无声')
  expect(button('重置').hasAttribute('disabled')).toBe(true)
  fireEvent.click(planet)
  vi.advanceTimersByTime(500)
  fireEvent.click(planet)
  expect(status.textContent).toBe('每分钟 120 拍')
  for (let i = 0; i < 4; i++) {
    vi.advanceTimersByTime(1000)
    fireEvent.click(planet)
  }
  expect(status.textContent).toBe('每分钟 60 拍')
  vi.advanceTimersByTime(3001)
  fireEvent.click(planet)
  expect(status.textContent).toBe(t('arts.more'))
  expect(planet.textContent).toBe('7')
  fireEvent.click(button('重置'))
  expect(planet.textContent).toBe('0')
  expect(status.textContent).toBe(t('arts.silent'))
})

it('keeps the city angle when switching from day to night and back', () => {
  render(<ArtExamples example="world3d" t={t} />)
  const city = screen.getByRole('img')
  slide('旋转', 270)
  fireEvent.click(button('切到夜晚'))
  expect(city.dataset.night).toBe('true')
  expect(city.getAttribute('aria-label')).toBe('立方城，当前旋转了 270 度')
  fireEvent.click(button('切到白天'))
  expect(city.dataset.night).toBe('false')
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('270°')
})
