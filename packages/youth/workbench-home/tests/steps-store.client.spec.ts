// @vitest-environment jsdom
/** Creation steps track done and current perSession and persist progress. */
import { describe, expect, it } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { StepsStore, STEPS_STORAGE_KEY } from '../src/client/steps-store.ts'

const SESSION = 'session-1' as SessionId

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value) },
    dump: () => Object.fromEntries(map),
  }
}

describe('StepsStore', () => {
  it('starts a wizard, checks steps and advances the current suggestion', () => {
    const store = new StepsStore({ storage: memoryStorage() })
    store.begin(SESSION, 'web')
    expect(store.progressOf(SESSION)).toEqual({ direction: 'web', done: 0, current: 0 })
    store.toggleDone(SESSION, 0, 4)
    expect(store.progressOf(SESSION)).toEqual({ direction: 'web', done: 1, current: 1 })
    store.toggleDone(SESSION, 1, 4)
    expect(store.progressOf(SESSION)).toEqual({ direction: 'web', done: 2, current: 2 })
    store.toggleDone(SESSION, 1, 4)
    expect(store.progressOf(SESSION)).toEqual({ direction: 'web', done: 1, current: 1 })
    store.select(SESSION, 3)
    expect(store.progressOf(SESSION)).toEqual({ direction: 'web', done: 1, current: 3 })
  })

  it('persists progress, hidden state and clears a session', () => {
    const storage = memoryStorage()
    const store = new StepsStore({ storage })
    store.begin(SESSION, 'story')
    store.setHidden(SESSION, true)
    expect(store.progressOf(SESSION)).toEqual({ direction: 'story', done: 0, current: 0, hidden: true })
    const reloaded = new StepsStore({ storage })
    expect(reloaded.progressOf(SESSION)).toEqual({ direction: 'story', done: 0, current: 0, hidden: true })
    reloaded.setHidden(SESSION, false)
    expect(reloaded.progressOf(SESSION)).toEqual({ direction: 'story', done: 0, current: 0 })
    reloaded.clear(SESSION)
    expect(reloaded.progressOf(SESSION)).toBeUndefined()
    expect(JSON.parse(storage.dump()[STEPS_STORAGE_KEY] ?? '{}')).toEqual({})
  })

  it('tracks the main session and ignores corrupt stored progress', () => {
    const storage = memoryStorage({ [STEPS_STORAGE_KEY]: '{oops' })
    const store = new StepsStore({ storage })
    expect(store.state.getSnapshot().bySession).toEqual({})
    store.setMainSession(SESSION)
    expect(store.state.getSnapshot().mainSessionId).toBe(SESSION)
    store.setMainSession(undefined)
    expect(store.state.getSnapshot().mainSessionId).toBeUndefined()
  })

  it('checks the inserted step and moves to the next one after an insertion', () => {
    const storage = memoryStorage()
    const store = new StepsStore({ storage })
    store.begin(SESSION, 'web')
    store.advanceAfterInsert(SESSION, 0, 4)
    expect(store.progressOf(SESSION)).toMatchObject({ done: 1, current: 1 })
    store.advanceAfterInsert(SESSION, 0, 4)
    expect(store.progressOf(SESSION)).toMatchObject({ done: 1, current: 1 })
    store.advanceAfterInsert(SESSION, 3, 4)
    expect(store.progressOf(SESSION)).toMatchObject({ done: 4, current: 3 })
    expect(JSON.parse(storage.dump()[STEPS_STORAGE_KEY] ?? '{}')).toMatchObject({ [SESSION]: { done: 4, current: 3 } })
  })
})
