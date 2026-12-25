// @vitest-environment jsdom
/** The workbench replaces its own untouched draft when switching direction and keeps student edits. */
import { expect, it } from 'vitest'
import { OwnedDrafts } from '../src/client/draft-ownership.ts'

const SESSION = 'session-1'

it('replaces an empty draft or byte-identical workbench text on the next direction', () => {
  const drafts = new OwnedDrafts()
  expect(drafts.replaces(SESSION, '')).toBe(true)
  drafts.replaced(SESSION, '我想做一个网页：')
  expect(drafts.replaces(SESSION, '我想做一个网页：')).toBe(true)
  expect(drafts.owns(SESSION, '我想做一个网页：')).toBe(true)
  expect(drafts.replaces(SESSION, '我想做一个网页：\n\n我自己加的一句话')).toBe(false)
  expect(drafts.owns(SESSION, '我想做一个网页：\n\n我自己加的一句话')).toBe(false)
})

it('keeps ownership through appended step prompts while the student has not edited the draft', () => {
  const drafts = new OwnedDrafts()
  drafts.replaced(SESSION, '我想做一个网页：')
  const afterStep = '我想做一个网页：\n\n（第 1 步 · 定主题）先帮我想三个有趣的网页主题。'
  drafts.appended(SESSION, '我想做一个网页：', afterStep)
  expect(drafts.owns(SESSION, afterStep)).toBe(true)
  expect(drafts.replaces(SESSION, afterStep)).toBe(true)
  drafts.appended(SESSION, '学生改过的草稿', '学生改过的草稿\n\n（第 2 步 · 搭页面）...')
  expect(drafts.owns(SESSION, '学生改过的草稿\n\n（第 2 步 · 搭页面）...')).toBe(false)
})

it('forgets a session so its next draft starts fresh', () => {
  const drafts = new OwnedDrafts()
  drafts.replaced(SESSION, '我想做一个网页：')
  drafts.forget(SESSION)
  expect(drafts.owns(SESSION, '我想做一个网页：')).toBe(false)
  expect(drafts.replaces(SESSION, '我想做一个网页：')).toBe(false)
})
