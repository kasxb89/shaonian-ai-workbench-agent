// @vitest-environment jsdom
/** Local input and reset behavior in the running examples. */
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Experiments } from '../src/client/Experiments.tsx'
import { experimentZh } from '../src/client/experiment-locale.ts'

afterEach(cleanup)

const labels = new Map(Object.entries(experimentZh))
function t(key: string, params?: Record<string, unknown>) {
  return (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
}

it('changes wave height and period independently, then restores the starting plot', () => {
  render(<Experiments example="wave" t={t} />)
  const points = () => screen.getByRole('img').querySelector('polyline')?.getAttribute('points')
  const original = points()
  const amplitude = screen.getByRole('slider', { name: '振幅' })
  const period = screen.getByRole('slider', { name: '周期' })
  fireEvent.change(period, { target: { value: '2' } })
  expect(points()).not.toBe(original)
  expect(period.getAttribute('aria-valuetext')).toBe('2 毫秒')
  fireEvent.change(amplitude, { target: { value: '0' } })
  expect(points()?.split(' ').every(point => point.endsWith(',100.00'))).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '重置' }))
  expect(points()).toBe(original)
})

it('keeps keyboard input inside the maze and blocks walls and row edges', () => {
  render(<Experiments example="maze" t={t} />)
  const board = screen.getByRole('group', { name: '迷宫' })
  expect(document.activeElement).toBe(board)
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(board, { key: 'ArrowLeft' })
  fireEvent.click(screen.getByRole('button', { name: '向下走' }))
  expect(document.activeElement).toBe(board)
  fireEvent.keyDown(board, { key: 'ArrowLeft' })
  fireEvent.keyDown(board, { key: 'ArrowRight' })
  expect(screen.getByText('已走 1 步')).toBeDefined()
})

it('allows a complete maze run, stops at the star and restarts at the entrance', () => {
  render(<Experiments example="maze" t={t} />)
  const board = screen.getByRole('group', { name: '迷宫' })
  for (const direction of ['Right', 'Down', 'Right', 'Up', 'Right', 'Right', 'Down', 'Down', 'Down']) {
    fireEvent.keyDown(board, { key: `Arrow${direction}` })
    fireEvent.keyDown(board, { key: `Arrow${direction}` })
  }
  expect(screen.getByRole('status').textContent).toBe('到达终点！')
  fireEvent.keyDown(board, { key: 'ArrowUp' })
  expect(screen.getByText('已走 18 步')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '重新开始' }))
  expect(screen.getByText('已走 0 步')).toBeDefined()
  expect(document.activeElement).toBe(board)
})
