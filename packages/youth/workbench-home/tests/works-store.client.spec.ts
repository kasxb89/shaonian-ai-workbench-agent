// @vitest-environment jsdom
/** The works store lists works, loads covers, persists favorites and maps Remote failures. */
import { describe, expect, it, vi } from 'vitest'
import { RemoteError, type RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkbenchWorkEntry, WorksList } from '@deepseek-ai/dsh-workbench-works/types'
import { WorksStore, WORKS_FAVORITES_KEY, type WorksRemote } from '../src/client/works-store.ts'

const SESSION = 'session-1' as SessionId

function entry(folder: string, extra: Partial<WorkbenchWorkEntry> = {}): WorkbenchWorkEntry {
  return {
    folder,
    title: folder,
    entryPath: `/w/作品/${folder}/index.html`,
    updatedAt: 1_700_000_000_000,
    fileCount: 2,
    ...extra,
  }
}

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value) },
    dump: () => Object.fromEntries(map),
  }
}

const ok = <T>(value: T): RemoteResult<T> => ({ ok: true, value })
const fail = (code: 'workbench-works/name-taken' | 'workbench-works/invalid-name'): RemoteResult<never> =>
  ({ ok: false, error: new RemoteError(code, 'refused', { name: 'x' }) })

function fakeRemote(overrides: Partial<WorksRemote> = {}): WorksRemote {
  return {
    list: vi.fn(async () => ok<WorksList>({ root: '/w', worksRoot: '/w/作品', works: [entry('alpha')] })),
    rename: vi.fn(async () => ok(entry('beta'))),
    remove: vi.fn(async () => ok(undefined)),
    readCover: vi.fn(async () => undefined),
    ...overrides,
  }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

function galleryWithCovers(...folders: string[]) {
  const works = folders.map(folder => entry(folder, { coverPath: `/w/作品/${folder}/cover.png` }))
  const readCover = vi.fn<WorksRemote['readCover']>().mockResolvedValue(undefined)
  const remote = fakeRemote({ list: async () => ok({ root: '/w', worksRoot: '/w/作品', works }), readCover })
  const createObjectUrl = vi.fn((data: Uint8Array) => `blob:${data[0]}`)
  const revokeObjectUrl = vi.fn()
  const store = new WorksStore({ remote, storage: memoryStorage(), createObjectUrl, revokeObjectUrl })
  return { store, remote, readCover, createObjectUrl, revokeObjectUrl }
}

describe('WorksStore', () => {
  it('lists works for the session, marks favorites and loads cover object URLs', async () => {
    const storage = memoryStorage({ [WORKS_FAVORITES_KEY]: JSON.stringify(['alpha']) })
    const remote = fakeRemote({
      list: vi.fn(async () => ok<WorksList>({
        root: '/w',
        worksRoot: '/w/作品',
        works: [entry('alpha', { coverPath: '/w/作品/alpha/cover.png' }), entry('gamma')],
      })),
      readCover: vi.fn(async () => new Uint8Array([1, 2, 3])),
    })
    const created: string[] = []
    const store = new WorksStore({
      remote, storage,
      createObjectUrl: (data, type) => { const url = `blob:${type}:${data.byteLength}`; created.push(url); return url },
      revokeObjectUrl: vi.fn(),
    })
    expect(store.state.getSnapshot().phase).toBe('idle')
    store.setSession(SESSION)
    expect(store.state.getSnapshot().phase).toBe('loading')
    await settle()
    const state = store.state.getSnapshot()
    expect(state.phase).toBe('ready')
    expect(state.works.map(work => work.folder)).toEqual(['alpha', 'gamma'])
    expect(state.works[0]?.favorite).toBe(true)
    expect(state.works[0]?.coverUrl).toBe('blob:image/png:3')
    expect(state.works[1]?.coverUrl).toBeUndefined()
    expect(created).toEqual(['blob:image/png:3'])
    expect(remote.readCover).toHaveBeenCalledWith(SESSION, 'alpha', 'cover.png')
  })

  it('reloads an overwritten cover and refreshes previews even if listing metadata is unchanged', async () => {
    const { store, readCover, revokeObjectUrl } = galleryWithCovers('alpha')
    readCover.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]))
    store.setSession(SESSION)
    await settle()
    expect(store.state.getSnapshot()).toMatchObject({ revision: 1, works: [{ coverUrl: 'blob:1' }] })
    const reload = store.refresh()
    expect(revokeObjectUrl).not.toHaveBeenCalled()
    await reload
    expect(store.state.getSnapshot()).toMatchObject({ revision: 2, works: [{ coverUrl: 'blob:2' }] })
    expect(revokeObjectUrl.mock.calls).toEqual([['blob:1']])
    await store.refresh()
    expect(store.state.getSnapshot().works[0]?.coverUrl).toBeUndefined()
    expect(revokeObjectUrl.mock.calls).toEqual([['blob:1'], ['blob:2']])
  })

  it('keeps the list and other images when a fallback cannot be read', async () => {
    const { store, readCover } = galleryWithCovers('alpha', 'beta')
    readCover.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce(new Uint8Array([2]))
    store.setSession(SESSION)
    await settle()
    const state = store.state.getSnapshot()
    expect(state.phase).toBe('ready')
    expect(state.works.map(work => work.coverUrl)).toEqual([undefined, 'blob:2'])
    store.dispose()
  })

  it('releases visible covers when the replacement listing fails', async () => {
    const { store, remote, readCover, revokeObjectUrl } = galleryWithCovers('alpha')
    readCover.mockResolvedValueOnce(new Uint8Array([1]))
    store.setSession(SESSION)
    await settle()
    remote.list = async () => { throw new Error('offline') }
    await store.refresh()
    expect(store.state.getSnapshot()).toMatchObject({ phase: 'error', workspaceRoot: '/w', works: [] })
    expect(revokeObjectUrl.mock.calls).toEqual([['blob:1']])
  })

  it('releases unfinished images on a workspace switch and ignores earlier bytes from the same path', async () => {
    const { store, readCover, createObjectUrl, revokeObjectUrl } = galleryWithCovers('alpha', 'beta')
    const delayed = Promise.withResolvers<Uint8Array<ArrayBuffer>>()
    const nextSession = 'session-2' as SessionId
    readCover.mockResolvedValueOnce(new Uint8Array([1])).mockReturnValueOnce(delayed.promise)
      .mockResolvedValueOnce(new Uint8Array([3]))
    store.setSession(SESSION)
    await settle()
    expect(store.state.getSnapshot().phase).toBe('loading')
    store.setSession(nextSession)
    expect(revokeObjectUrl.mock.calls).toEqual([['blob:1']])
    await settle()
    delayed.resolve(new Uint8Array([2]))
    await settle()
    expect(createObjectUrl).toHaveBeenCalledTimes(2)
    expect(store.state.getSnapshot()).toMatchObject({
      sessionId: nextSession, phase: 'ready', works: [{ coverUrl: 'blob:3' }, { folder: 'beta' }],
    })
    store.dispose()
    expect(revokeObjectUrl.mock.calls).toEqual([['blob:1'], ['blob:3']])
  })

  it('ignores a pending cover after the session closes', async () => {
    const { store, readCover, createObjectUrl } = galleryWithCovers('alpha')
    const delayed = Promise.withResolvers<Uint8Array<ArrayBuffer>>()
    readCover.mockReturnValueOnce(delayed.promise)
    store.setSession(SESSION)
    await settle()
    store.setSession(undefined)
    delayed.resolve(new Uint8Array([1]))
    await settle()
    expect(createObjectUrl).not.toHaveBeenCalled()
    expect(store.state.getSnapshot()).toEqual({ phase: 'idle', works: [] })
  })

  it('toggles favorites through browser storage without re-reading the list', async () => {
    const storage = memoryStorage()
    const remote = fakeRemote()
    const store = new WorksStore({ remote, storage })
    store.setSession(SESSION)
    await settle()
    store.toggleFavorite('alpha')
    expect(store.state.getSnapshot().works[0]?.favorite).toBe(true)
    expect(JSON.parse(storage.dump()[WORKS_FAVORITES_KEY] ?? '[]')).toEqual(['alpha'])
    expect(remote.list).toHaveBeenCalledTimes(1)
  })

  it('renames a work, moves its favorite and refreshes the list', async () => {
    const storage = memoryStorage({ [WORKS_FAVORITES_KEY]: JSON.stringify(['alpha']) })
    const remote = fakeRemote({
      rename: vi.fn(async () => ok(entry('beta', { title: 'beta' }))),
    })
    const store = new WorksStore({ remote, storage })
    store.setSession(SESSION)
    await settle()
    const failure = await store.rename('alpha', 'beta')
    expect(failure).toBeNull()
    expect(remote.rename).toHaveBeenCalledWith(SESSION, 'alpha', 'beta')
    expect(JSON.parse(storage.dump()[WORKS_FAVORITES_KEY] ?? '[]')).toEqual(['beta'])
    expect(remote.list).toHaveBeenCalledTimes(2)
    expect(store.state.getSnapshot().busyFolder).toBeUndefined()
  })

  it('maps rename refusals to gallery failures and clears the busy marker', async () => {
    const remote = fakeRemote({ rename: vi.fn(async () => fail('workbench-works/name-taken')) })
    const store = new WorksStore({ remote, storage: memoryStorage() })
    store.setSession(SESSION)
    await settle()
    expect(await store.rename('alpha', 'taken')).toBe('name-taken')
    expect(store.state.getSnapshot().busyFolder).toBeUndefined()
    expect(remote.list).toHaveBeenCalledTimes(1)
  })

  it('removes a work and reports list failures', async () => {
    const remote = fakeRemote()
    const store = new WorksStore({ remote, storage: memoryStorage() })
    store.setSession(SESSION)
    await settle()
    expect(await store.remove('alpha')).toBeNull()
    expect(remote.remove).toHaveBeenCalledWith(SESSION, 'alpha')
    expect(remote.list).toHaveBeenCalledTimes(2)

    remote.list = vi.fn(async () => ({ ok: false as const, error: new RemoteError('gateway/internal', 'offline', {}) }))
    await store.refresh()
    expect(store.state.getSnapshot().phase).toBe('error')
  })

  it('returns to idle when the session closes and revokes covers on dispose', async () => {
    const revoke = vi.fn()
    const remote = fakeRemote({
      list: vi.fn(async () => ok<WorksList>({ root: '/w', worksRoot: '/w/作品', works: [entry('alpha', { coverPath: '/w/作品/alpha/cover.png' })] })),
      readCover: vi.fn(async () => new Uint8Array([1])),
    })
    const store = new WorksStore({ remote, storage: memoryStorage(), createObjectUrl: () => 'blob:cover', revokeObjectUrl: revoke })
    store.setSession(SESSION)
    await settle()
    expect(store.state.getSnapshot().works[0]?.coverUrl).toBe('blob:cover')
    store.setSession(undefined)
    expect(revoke).toHaveBeenCalledWith('blob:cover')
    expect(store.state.getSnapshot()).toEqual({ phase: 'idle', works: [] })
  })
})
