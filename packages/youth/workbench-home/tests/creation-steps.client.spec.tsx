// @vitest-environment jsdom
/** The creation steps bar selects, checks and inserts step prompts above the composer. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CreationSteps, type CreationStepsViewProps } from '../src/client/CreationSteps.tsx'
import { zh } from '../src/client/locales.ts'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { stepsZh } from '../src/client/steps-locale.ts'
import type { StepProgress } from '../src/client/steps-store.ts'

afterEach(cleanup)

const SESSION = 'session-1' as SessionId
const labels = new Map(Object.entries(zh))
const t: CreationStepsViewProps['t'] = ((key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name])))

function locale(active: string): LocaleSnapshot {
  return { active, locales: [], revision: 1 }
}

function mount(progress: StepProgress | undefined, active = 'zh') {
  const bySession: Record<string, StepProgress> = progress === undefined ? {} : { [SESSION]: progress }
  const state = { mainSessionId: SESSION, bySession }
  const actions = {
    select: vi.fn(),
    toggleDone: vi.fn(),
    setHidden: vi.fn(),
    clear: vi.fn(),
    insertSuggestion: vi.fn().mockReturnValue(true),
    advanceStep: vi.fn(),
  }
  render(
    <CreationSteps
      t={t}
      sessionId={SESSION}
      useSteps={select => select(state)}
      useLocale={select => select(locale(active))}
      {...actions}
    />,
  )
  return actions
}

const button = (name: string) => screen.getByRole('button', { name })

it('renders nothing for a session without steps', () => {
  mount(undefined)
  expect(screen.queryByRole('region', { name: '创作步骤' })).toBeNull()
})

it('shows the direction steps, checks a step and inserts the current prompt', () => {
  const actions = mount({ direction: 'web', done: 0, current: 0 })
  expect(screen.getByRole('region', { name: '创作步骤' })).toBeTruthy()
  expect(screen.getByText('0/4')).toBeTruthy()
  expect(screen.getByText(stepsZh.web[0]?.prompt ?? '')).toBeTruthy()
  fireEvent.click(button('完成：定主题'))
  expect(actions.toggleDone).toHaveBeenCalledWith(SESSION, 0, 4)
  fireEvent.click(button('搭页面'))
  expect(actions.select).toHaveBeenCalledWith(SESSION, 1)
  fireEvent.click(button('加入草稿'))
  expect(actions.insertSuggestion).toHaveBeenCalledWith(SESSION, `（第 1 步 · 定主题）${stepsZh.web[0]?.prompt ?? ''}`)
  expect(actions.advanceStep).toHaveBeenCalledWith(SESSION, 0, 4)
})

it('stays on the current step when the draft cannot take the suggestion', () => {
  const actions = mount({ direction: 'web', done: 0, current: 0 })
  actions.insertSuggestion.mockReturnValueOnce(false)
  fireEvent.click(button('加入草稿'))
  expect(actions.insertSuggestion).toHaveBeenCalledOnce()
  expect(actions.advanceStep).not.toHaveBeenCalled()
})

it('shows completion once every step is checked', () => {
  mount({ direction: 'web', done: 4, current: 3 })
  expect(screen.getByText(labels.get('steps.complete') ?? '')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '加入草稿' })).toBeNull()
})

it('collapses to a chip and closes the wizard', () => {
  const actions = mount({ direction: 'story', done: 1, current: 1, hidden: true })
  expect(screen.queryByRole('region', { name: '创作步骤' })).toBeNull()
  fireEvent.click(button('展开创作步骤'))
  expect(actions.setHidden).toHaveBeenCalledWith(SESSION, false)
  cleanup()
  const open = mount({ direction: 'story', done: 1, current: 1 })
  fireEvent.click(button('收起创作步骤'))
  expect(open.setHidden).toHaveBeenCalledWith(SESSION, true)
  fireEvent.click(button('关闭创作步骤'))
  expect(open.clear).toHaveBeenCalledWith(SESSION)
})

it('falls back to English step text for other UI languages', () => {
  mount({ direction: 'web', done: 0, current: 0 }, 'en')
  expect(screen.getByText('创作步骤 · 做网页')).toBeTruthy()
  expect(screen.getAllByText('Pick a topic').length).toBeGreaterThan(0)
  expect(screen.getByText('Give me three fun website topics to choose from.')).toBeTruthy()
})
