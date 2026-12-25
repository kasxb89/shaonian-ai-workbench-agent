// @vitest-environment jsdom
/** Learner choices and feedback in the five local school activities. */
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SchoolExamples } from '../src/client/SchoolExamples.tsx'
import { schoolExamplesEn as en, schoolExamplesZh as zh } from '../src/client/school-examples-locale.ts'

afterEach(cleanup)

function translate(dictionary: typeof zh) {
  const labels = new Map(Object.entries(dictionary))
  return (key: string, params?: Record<string, unknown>) =>
    (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
}

const t = translate(zh)
const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const feedback = () => screen.getByRole('status').textContent

it('keeps a separate comparison for each sense and previews the complete line', () => {
  render(<SchoolExamples example="writing" t={t} />)
  const write = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } })
  write('彩色的蘑菇')
  expect(feedback()).toContain('校门口，一把把伞像彩色的蘑菇。')
  click('听一听')
  expect(screen.queryByDisplayValue('彩色的蘑菇')).toBeNull()
  write('一阵掌声')
  expect(feedback()).toContain('雨点敲着教室的窗，听起来像一阵掌声。')
  click('闻一闻')
  write('一杯新茶')
  expect(feedback()).toContain('雨后的草地闻起来像一杯新茶。')
  click('看一看')
  expect(screen.getByDisplayValue('彩色的蘑菇')).toBe(screen.getByRole('textbox'))
})

it('confirms the chosen drink, size and destination for consecutive café orders', () => {
  render(<SchoolExamples example="english" t={t} />)
  click(zh['school.cafe.juice'])
  click(zh['school.cafe.large'])
  click(zh['school.cafe.away'])
  expect(screen.getByText('Here’s your large apple juice to take away. Enjoy!')).toBeDefined()
  click('再点一次')
  click(zh['school.cafe.cocoa'])
  click(zh['school.cafe.small'])
  click(zh['school.cafe.here'])
  expect(screen.getByText('Here’s your small hot chocolate. Enjoy!')).toBeDefined()
})

it('compares slices with half a pizza and clears the selection after each new cut', () => {
  render(<SchoolExamples example="math" t={t} />)
  click('第 1 块披萨')
  expect(feedback()).toContain(zh['school.pizza.add'])
  click('第 2 块披萨')
  expect(feedback()).toMatch(/2\/4\s*=\s*1\/2/)
  click('第 3 块披萨')
  expect(feedback()).toContain(zh['school.pizza.remove'])
  click('第 3 块披萨')
  expect(button('第 3 块披萨').getAttribute('aria-pressed')).toBe('false')
  expect(feedback()).toContain(zh['school.pizza.done'])
  for (const count of [6, 8]) {
    click(t('school.pizza.cut', { count }))
    const slices = screen.getAllByRole('button', { name: /块披萨/, pressed: false })
    expect(slices).toHaveLength(count)
    for (const slice of slices.slice(0, count / 2)) fireEvent.click(slice)
    expect(feedback()).toContain(zh['school.pizza.done'])
  }
})

it('shows speaker tips for the current slide and returns to the first dinosaur', () => {
  render(<SchoolExamples example="slides" t={t} />)
  expect(button('上一页').hasAttribute('disabled')).toBe(true)
  expect(screen.queryByText(zh['school.dino.horns.tip'])).toBeNull()
  click('讲解提示')
  expect(screen.getByText(zh['school.dino.horns.tip'])).toBeDefined()
  click('下一页')
  expect(screen.getByText(zh['school.dino.plates.tip'])).toBeDefined()
  click('上一页')
  expect(screen.getByText('三角龙')).toBeDefined()
  click('下一页')
  click('下一页')
  expect(screen.getByText('腕龙')).toBeDefined()
  click('回到第一页')
  expect(screen.getByText('三角龙')).toBeDefined()
})

it('pairs each planet with its position from the Sun and its English fact', () => {
  render(<SchoolExamples example="space" t={translate(en)} />)
  expect(button('Earth').getAttribute('aria-pressed')).toBe('true')
  const planets = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
  planets.forEach((planet, index) => {
    const name = en[`school.orbit.${planet}`]
    click(name)
    expect(screen.getByRole('button', { pressed: true })).toBe(button(name))
    expect(feedback()).toContain(`Planet ${index + 1} from the Sun`)
    expect(feedback()).toContain(en[`school.orbit.${planet}.fact`])
  })
})
