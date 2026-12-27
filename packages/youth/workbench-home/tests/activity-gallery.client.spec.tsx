// @vitest-environment jsdom
/** Gallery examples can be explored independently of the current project draft. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ActivityGallery } from '../src/client/ActivityGallery.tsx'
import { WORKBENCH_DIRECTIONS } from '../src/client/directions.ts'
import { en, zh } from '../src/client/locales.ts'

afterEach(cleanup)

function mount(locale: typeof en, pending = false) {
  const labels = new Map(Object.entries(locale))
  const t = (key: string, params?: Record<string, unknown>) =>
    (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
  const actions = { preview: vi.fn(), createProject: vi.fn(), toggleFavorite: vi.fn(), close: vi.fn() }
  render(<ActivityGallery visible pending={pending} t={t} favorites={[]} {...actions} />)
  return actions
}

it('matches full-width keywords and restores search focus when the student clears the query', () => {
  mount(zh)
  const search = screen.getByRole('searchbox')
  fireEvent.click(screen.getByRole('button', { name: zh['gallery.study'] }))
  fireEvent.change(search, { target: { value: 'ＰＰＴ 恐龙' } })
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.getByRole('heading', { name: zh['nav.slides'] })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: zh['gallery.clear'] }))
  expect(document.activeElement).toBe(search)
  expect(screen.getAllByRole('article')).toHaveLength(WORKBENCH_DIRECTIONS.filter(item => item.category === 'study').length)
})

it('keeps the example name and creation direction together while a draft is pending', () => {
  const actions = mount(en, true)
  for (const item of WORKBENCH_DIRECTIONS) {
    const title = en[`${item.id}.title`]
    const card = within(screen.getByRole('article', { name: title }))
    expect(card.getByRole('heading', { name: en[`nav.${item.example}`] })).toBeTruthy()
    fireEvent.click(card.getByRole('button', { name: en['gallery.preview'] }))
    expect(actions.preview).toHaveBeenLastCalledWith(item)
    expect(card.getByRole('button', { name: en['gallery.make'].replace('{title}', title) }).hasAttribute('disabled')).toBe(true)
  }
  expect(actions.createProject).not.toHaveBeenCalled()
})
