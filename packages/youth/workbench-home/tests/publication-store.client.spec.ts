// @vitest-environment jsdom
/** Publication confirmations, list refreshes and in-flight requests belong to the active session. */
import { expect, it, vi } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { RemoteError, type RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import { PublicationStore } from '../src/client/publication-store.ts'

type Remote = ConstructorParameters<typeof PublicationStore>[0]
const session = 'session-1' as SessionId
const otherSession = 'session-2' as SessionId
const ok = <T>(value: T): RemoteResult<T> => ({ ok: true, value })
const refused = (reason: 'unsafe' | 'unconfigured' | 'unverified'): RemoteResult<never> => ({
  ok: false, error: new RemoteError('workbench-works/publish-failed', 'refused', { reason }),
})

function work(id: string, folder: string): WorkPublication {
  return { id, folder, title: folder, url: `https://projects.example.org/p/${id}/`, publishedAt: 1, fileCount: 2 }
}

const map = work('a'.repeat(32), 'map')
const story = work('b'.repeat(32), 'story')
const certificate = { student: '小禾', title: '星空地图' }
const publish = { kind: 'publish', title: map.title, folder: map.folder, updating: false, certificate } as const
const share = { kind: 'share', publication: map, certificate } as const
const withdraw = { kind: 'unpublish', publication: map } as const

function setup() {
  const remote = {
    list: vi.fn<Remote['list']>().mockResolvedValue(ok([story])),
    publish: vi.fn<Remote['publish']>().mockResolvedValue(ok(map)),
    unpublish: vi.fn<Remote['unpublish']>().mockResolvedValue(ok(undefined)),
  }
  const store = new PublicationStore(remote)
  store.setSession(session)
  return { store, remote, actions: store.actions, snapshot: () => store.state.getSnapshot() }
}

it('loads on request and keeps a confirmation opened while the list was loading', async () => {
  const { store, remote, actions, snapshot } = setup()
  expect(snapshot().phase).toBe('idle')
  expect(remote.list).not.toHaveBeenCalled()
  const request = store.refresh()
  expect(snapshot().phase).toBe('loading')
  actions.show(publish)
  await request
  expect(remote.list).toHaveBeenCalledWith(session)
  expect(snapshot()).toMatchObject({ phase: 'ready', items: [story], action: publish })
  actions.dismiss()
  await store.submit()
  expect(snapshot().action).toBeNull()
  expect(remote.publish).not.toHaveBeenCalled()
})

it('publishes once per confirmation and replaces the same entry on update', async () => {
  const { store, remote, actions, snapshot } = setup()
  await store.refresh()
  actions.show(publish)
  const writing = store.submit()
  actions.submit()
  actions.refresh()
  actions.show(withdraw)
  actions.dismiss()
  store.setSession(session)
  expect(snapshot()).toMatchObject({ action: publish, busy: true, items: [story] })
  await writing
  expect(remote.publish.mock.calls).toEqual([[session, map.folder]])
  expect(snapshot()).toMatchObject({ phase: 'ready', items: [map, story], action: share, busy: false })
  expect(snapshot().items).toEqual([map, story])
  await store.submit()
  expect(remote.publish).toHaveBeenCalledOnce()
  expect(remote.unpublish).not.toHaveBeenCalled()
  actions.dismiss()
  actions.show({ kind: 'share', publication: map })
  expect(snapshot().action).toEqual({ kind: 'share', publication: map })
  actions.dismiss()
  const updated = { ...map, title: 'New map', publishedAt: 2, fileCount: 3 }
  remote.publish.mockResolvedValueOnce(ok(updated))
  const revised = { student: '小米', title: '新的星空' }
  actions.show({ ...publish, updating: true, certificate: revised })
  await store.submit()
  expect(snapshot()).toMatchObject({ items: [updated, story], action: { kind: 'share', publication: updated, certificate: revised } })
  expect(remote.list).toHaveBeenCalledOnce()
})

it('does not issue a certificate or repeat the upload when the publication cannot be verified', async () => {
  const { store, remote, actions, snapshot } = setup()
  await store.refresh()
  remote.publish.mockResolvedValueOnce(refused('unverified'))
  actions.show(publish)
  await store.submit()
  expect(snapshot()).toMatchObject({ action: publish, failure: 'unverified', busy: false, items: [story] })
  await store.submit()
  expect(remote.publish.mock.calls).toEqual([[session, map.folder]])
  actions.dismiss()
  expect(snapshot().action).toBeNull()
})

it('withdraws only the confirmed publication and closes the dialog', async () => {
  const { store, remote, actions, snapshot } = setup()
  remote.list.mockResolvedValueOnce(ok([map, story]))
  await store.refresh()
  actions.show(withdraw)
  await store.submit()
  expect(remote.unpublish).toHaveBeenCalledWith(session, map.id)
  expect(snapshot()).toMatchObject({ phase: 'ready', items: [story], action: null, busy: false, failure: null })
})

it('keeps the newest list when an older refresh fails later', async () => {
  const { store, remote, snapshot } = setup()
  const older = Promise.withResolvers<RemoteResult<readonly WorkPublication[]>>()
  remote.list.mockReturnValueOnce(older.promise)
  const request = store.refresh()
  await store.refresh()
  older.resolve(refused('unconfigured'))
  await request
  expect(snapshot()).toMatchObject({ phase: 'ready', items: [story], error: null })
})

it('reloads after publishing during a list request and ignores its pre-publication result', async () => {
  const { store, remote, actions, snapshot } = setup()
  const older = Promise.withResolvers<RemoteResult<readonly WorkPublication[]>>()
  remote.list.mockReturnValueOnce(older.promise).mockResolvedValueOnce(ok([story, map]))
  const request = store.refresh()
  actions.show(publish)
  await store.submit()
  expect(remote.list).toHaveBeenCalledTimes(2)
  older.resolve(ok([]))
  await request
  expect(snapshot()).toMatchObject({ phase: 'ready', items: [story, map], action: share })
})

it('drops pending replies across session switches, even after returning to the original workspace', async () => {
  const { store, remote, actions, snapshot } = setup()
  const delayed = Promise.withResolvers<RemoteResult<WorkPublication>>()
  remote.publish.mockReturnValueOnce(delayed.promise)
  actions.show(publish)
  const writing = store.submit()
  store.setSession(otherSession)
  expect(snapshot()).toMatchObject({ phase: 'idle', items: [], action: null, busy: false })
  const listing = store.refresh()
  expect(remote.list).toHaveBeenCalledWith(otherSession)
  store.setSession(session)
  actions.show(withdraw)
  delayed.resolve(ok(map))
  await Promise.all([listing, writing])
  expect(snapshot()).toMatchObject({ phase: 'idle', items: [], action: withdraw, busy: false })
  expect(remote.list).toHaveBeenCalledOnce()
})

it('clears the previous list and ignores gallery commands without a session', async () => {
  const { store, remote, actions, snapshot } = setup()
  await store.refresh()
  actions.show(withdraw)
  store.setSession(undefined)
  actions.show(publish)
  await store.refresh()
  await store.submit()
  expect(snapshot()).toEqual({ phase: 'idle', items: [], error: null, action: null, busy: false, failure: null })
  expect(remote.list).toHaveBeenCalledOnce()
  expect(remote.publish).not.toHaveBeenCalled()
  expect(remote.unpublish).not.toHaveBeenCalled()
})

it('clears stale entries on list errors and recovers after a successful refresh', async () => {
  const { store, remote, snapshot } = setup()
  await store.refresh()
  remote.list
    .mockResolvedValueOnce(refused('unconfigured'))
    .mockResolvedValueOnce({ ok: false, error: new RemoteError('workbench-works/no-workspace', 'missing', { sessionId: session }) })
    .mockResolvedValueOnce({ ok: false, error: new RemoteError('gateway/internal', 'offline', {}) })
    .mockRejectedValueOnce(new Error('offline'))
  for (const error of ['unconfigured', 'missing', 'failed', 'unreachable']) {
    await store.refresh()
    expect(snapshot()).toMatchObject({ phase: 'error', error, items: [], failure: null })
  }
  await store.refresh()
  expect(snapshot()).toMatchObject({ phase: 'ready', items: [story], error: null })
})

it('keeps a refused confirmation editable and clears its error on retry', async () => {
  const { store, remote, actions, snapshot } = setup()
  await store.refresh()
  remote.publish.mockResolvedValueOnce(refused('unsafe'))
  actions.show(publish)
  await store.submit()
  expect(snapshot()).toMatchObject({ action: publish, failure: 'unsafe', busy: false, items: [story] })
  remote.list.mockResolvedValueOnce(ok([map, story]))
  const retry = store.submit()
  expect(snapshot()).toMatchObject({ busy: true, failure: null })
  await retry
  expect(snapshot()).toMatchObject({ phase: 'ready', action: share, error: null, failure: null, items: [map, story] })
})

it('keeps the previous entry and blocks repeat withdrawal when the server outcome is uncertain', async () => {
  const { store, remote, actions, snapshot } = setup()
  remote.list.mockResolvedValueOnce(ok([map, story]))
  await store.refresh()
  remote.unpublish.mockRejectedValueOnce(new Error('disconnected'))
  actions.show(withdraw)
  await store.submit()
  expect(snapshot()).toMatchObject({ action: withdraw, failure: 'unverified', busy: false, items: [map, story] })
  await store.submit()
  expect(remote.unpublish).toHaveBeenCalledOnce()
  actions.dismiss()
  await store.refresh()
  expect(snapshot()).toMatchObject({ action: null, failure: null, items: [story], phase: 'ready' })
})

it('publishes directly from the information card once and keeps the student name local', async () => {
  const { store, remote, actions, snapshot } = setup()
  await store.refresh()
  actions.publish(publish)
  actions.publish(publish)
  expect(snapshot().busy).toBe(true)
  expect(remote.publish.mock.calls).toEqual([[session, map.folder]])
  await vi.waitFor(() => { expect(snapshot().action).toEqual(share) })
})
