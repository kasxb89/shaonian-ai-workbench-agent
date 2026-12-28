// @vitest-environment jsdom
/** Local studio assets and consent before dictation. No hardware or external service is used. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { StudioAssets, VoiceInput } from '../src/client/StudioAssets.tsx'
import { clearPaper, editCollection, motionData, motionPoints, parseStudioAsset, photoData, studioCollection } from '../src/client/studio-assets.ts'
import { recordEffect } from '../src/client/studio-asset-media.ts'
import { assetsZh } from '../src/client/studio-assets-locale.ts'
import type { StudioAsset } from '../src/client/studio-types.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const image: StudioAsset = { id: 'a', name: '橙子', kind: 'image', data: 'data:image/png;base64,YQ==' }
const labels = new Map(Object.entries(assetsZh))
const t = (key: string) => labels.get(key) ?? key

it('retains both endpoints on long paths and refuses coordinates outside the stage', () => {
  const trail = Array.from({ length: 1001 }, (_, index) => ({ x: index / 1000, y: 0.5 }))
  const replay = motionPoints(motionData(trail))
  expect(replay).toHaveLength(256)
  expect(replay[0]).toEqual(trail[0])
  expect(replay.at(-1)).toEqual(trail.at(-1))
  expect(motionPoints('[]')).toEqual([])
  expect(motionPoints('[{"x":1,"y":0},{"x":1.1,"y":1}]')).toEqual([])
  expect(motionPoints('broken')).toEqual([])
})

it('rejects remote URLs, SVG markup and oversized dragged assets', () => {
  expect(parseStudioAsset(image)).toEqual(image)
  for (const data of ['https://example.com/img', 'data:image/svg+xml;base64,YQ==', 'data:image/png;base64,' + 'a'.repeat(480 * 1024)]) {
    expect(parseStudioAsset({ ...image, data })).toBeUndefined()
  }
  expect(parseStudioAsset({ ...image, kind: 'audio' })).toBeUndefined()
  expect(parseStudioAsset({ ...image, kind: 'audio', data: 'data:audio/webm;base64,YQ==' })?.kind).toBe('audio')
})

it('edits named assets without mutating prior results, losing unrelated items or exceeding the collection limit', () => {
  const first = editCollection(undefined, { kind: 'add', asset: image })
  const second = editCollection(first, { kind: 'add', asset: { ...image, id: 'b' } })
  const renamed = editCollection(second, { kind: 'rename', id: 'b', name: '  太阳  ' })
  expect(renamed.map(row => row.name)).toEqual(['太阳', '橙子'])
  expect(second[0]?.name).toBe('橙子')
  expect(editCollection(renamed, { kind: 'remove', id: 'b' })).toEqual(first)
  expect(() => editCollection(renamed, { kind: 'remove', id: 'gone' })).toThrow()
  const full = Array.from({ length: 24 }, (_, index) => ({ ...image, id: String(index) }))
  expect(() => editCollection(full, { kind: 'add', asset: image })).toThrow(RangeError)
  expect(() => editCollection([{ ...image, data: 'broken' }], { kind: 'add', asset: image })).toThrow()
})

it('stores a generated set in order and keeps renamed items and unrelated work on retry', () => {
  const existing = { ...image, id: 'original' }
  const assets: StudioAsset[] = [
    image,
    { ...image, id: 'b', kind: 'scene', name: '果园' },
    { id: 'c', kind: 'path', name: '跳跃', data: motionData([{ x: 0, y: 1 }, { x: 1, y: 0 }]) },
    { id: 'd', kind: 'audio', name: '水滴', data: 'data:audio/wav;base64,Yg==' },
  ]
  const first = editCollection([existing], { kind: 'generated', assets })
  expect(first).toEqual([...assets, existing])
  const renamed = editCollection(first, { kind: 'rename', id: 'a', name: '甜橙' })
  expect(editCollection(renamed, { kind: 'generated', assets })).toEqual(renamed)
  expect(editCollection(undefined, { kind: 'generated', assets: [image, image] })).toEqual([image])
})

it('fills only the available slots and can save the rest when space is available', () => {
  const prior = Array.from({ length: 23 }, (_, index) => ({ ...image, id: String(index) }))
  const second = { ...image, id: 'b' }
  const assets = [image, second]
  const full = editCollection(prior, { kind: 'generated', assets })
  expect(full).toEqual([image, ...prior])
  expect(editCollection(full, { kind: 'generated', assets })).toEqual(full)
  const reduced = editCollection(full, { kind: 'remove', id: '0' })
  expect(editCollection(reduced, { kind: 'generated', assets })).toEqual([second, ...reduced])
})

it('writes a generated batch under the workspace key and reports success only after the IndexedDB commit', async () => {
  const prior = { ...image, id: 'earlier' }
  const sound: StudioAsset = { id: 'pop', name: '水滴', kind: 'audio', data: 'data:audio/wav;base64,Yg==' }
  const read = { result: [prior], onsuccess: undefined as (() => void) | undefined }
  const store = { get: vi.fn(() => read), put: vi.fn() }
  const transaction = {
    objectStore: vi.fn(() => store),
    oncomplete: undefined as (() => void) | undefined,
    onabort: undefined as (() => void) | undefined,
  }
  const db = { transaction: vi.fn(() => transaction), close: vi.fn() }
  const opening = { result: db, onsuccess: undefined as (() => void) | undefined }
  vi.stubGlobal('indexedDB', { open: () => opening })

  const change = { kind: 'generated', assets: [image, sound] } as const
  const commit = studioCollection('/workspace', change)
  opening.onsuccess?.()
  await Promise.resolve()
  read.onsuccess?.()
  expect(db.transaction).toHaveBeenCalledWith('collections', 'readwrite')
  expect(store.get).toHaveBeenCalledWith('/workspace')
  expect(store.put).toHaveBeenCalledExactlyOnceWith([image, sound, prior], '/workspace')
  expect(await Promise.race([commit, Promise.resolve('pending')])).toBe('pending')
  transaction.oncomplete?.()
  expect(await commit).toEqual([image, sound, prior])

  read.result = [image, sound, prior]
  const retry = studioCollection('/workspace', change)
  opening.onsuccess?.()
  await Promise.resolve()
  read.onsuccess?.()
  transaction.oncomplete?.()
  expect(await retry).toEqual([image, sound, prior])
  expect(store.put).toHaveBeenCalledOnce()

  const aborted = studioCollection('/workspace', { kind: 'generated', assets: [{ ...image, id: 'new' }] })
  opening.onsuccess?.()
  await Promise.resolve()
  read.onsuccess?.()
  transaction.onabort?.()
  await expect(aborted).rejects.toThrow()
  expect(db.close).toHaveBeenCalledTimes(3)
})

it('rejects oversized, conflicting or invalid batches even when the bad item would not fit', () => {
  const prior = Array.from({ length: 23 }, (_, index) => ({ ...image, id: String(index) }))
  const invalid = { ...image, id: 'b', data: 'broken' }
  const conflict = { ...image, data: 'data:image/png;base64,Yg==' }
  for (const assets of [[image, invalid], [image, conflict], prior.slice(0, 5)]) {
    expect(() => editCollection(prior, { kind: 'generated', assets })).toThrow()
  }
  expect(() => editCollection([image], { kind: 'generated', assets: [conflict] })).toThrow()
})

it('only clears edge-connected white paper, preserving the white center of a drawing', () => {
  const pixels = new Uint8ClampedArray(5 * 5 * 4).fill(255)
  for (const index of [7, 11, 13, 17]) pixels[4 * index] = 0
  clearPaper(pixels, 5)
  expect(pixels[3]).toBe(0)
  expect(pixels[4 * 6 + 3]).toBe(0)
  expect(pixels[4 * 7 + 3]).toBe(255)
  expect(pixels[4 * 12 + 3]).toBe(255)
})

it('refuses unsupported photos before decoding any image', async () => {
  const decode = vi.fn()
  vi.stubGlobal('createImageBitmap', decode)
  await expect(photoData(new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }), false)).rejects.toThrow()
  expect(decode).not.toHaveBeenCalled()
})

it('stops a late microphone grant without recording after the tool closes', async () => {
  const cancel = new AbortController()
  const stop = vi.fn()
  const started = vi.fn()
  const grant = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] })
  vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: grant } })
  const request = recordEffect(cancel.signal, started)
  cancel.abort()
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  expect(started).not.toHaveBeenCalled()
  expect(stop).toHaveBeenCalledOnce()
})

it('lets a child draw and apply a route even without browser storage', async () => {
  vi.stubGlobal('indexedDB', undefined)
  const onUse = vi.fn<(asset: StudioAsset) => void>()
  render(<StudioAssets t={t} scope="scope" onUse={onUse} />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '动作' }))
  const pad = screen.getByRole('img', { name: '动作' })
  Object.defineProperty(pad, 'setPointerCapture', { value: vi.fn() })
  Object.defineProperty(pad, 'getBoundingClientRect', { value: () => ({ left: 0, top: 0, width: 200, height: 200 }) })
  const draw = (type: string, x: number) => fireEvent(pad, new MouseEvent(type, {
    clientX: x, clientY: 100, bubbles: true, button: 0,
  }))
  draw('pointerdown', 0)
  draw('pointermove', 200)
  draw('pointerup', 200)
  fireEvent.click(screen.getByRole('button', { name: '用到作品' }))
  expect(onUse).toHaveBeenCalledOnce()
  const route = onUse.mock.calls[0]?.[0]
  expect(route?.kind).toBe('path')
  expect(motionPoints(route?.data ?? '')).toEqual([{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }])
  fireEvent.click(screen.getByRole('button', { name: '清空' }))
  expect(screen.getByRole('button', { name: '用到作品' }).hasAttribute('disabled')).toBe(true)
})

it('only requests the camera picker through an explicit photo button', async () => {
  vi.stubGlobal('indexedDB', undefined)
  const { container } = render(<StudioAssets t={t} scope="scope" onUse={vi.fn()} />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '照片' }))
  const camera = container.querySelector<HTMLInputElement>('input[capture="environment"]')
  if (!camera) throw new Error('Missing photo picker')
  const click = vi.spyOn(camera, 'click').mockImplementation(() => undefined)
  expect(click).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '拍照' }))
  expect(click).toHaveBeenCalledOnce()
})

it('warns before dictation, inserts text once and discards callbacks after cancellation', () => {
  const start = vi.fn()
  const abort = vi.fn()
  const onText = vi.fn()
  type Listener = (event: { results: { transcript: string }[][] }) => void
  let result: Listener = () => { throw new Error('Recognition not started') }
  vi.stubGlobal('SpeechRecognition', class {
    start = start
    abort = abort
    set onresult(callback: Listener) { result = callback }
  })
  const button = (name: string) => screen.getByRole('button', { name })
  const view = render(<VoiceInput t={t} onText={onText} />)
  fireEvent.click(button('说一说'))
  expect(start).not.toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toContain('联网')
  fireEvent.click(button('开始说话'))
  expect(start).toHaveBeenCalledOnce()
  act(() => { result({ results: [[{ transcript: ' 让恐龙飞起来 ' }]] }) })
  expect(onText).toHaveBeenCalledWith('让恐龙飞起来')
  fireEvent.click(button('说一说'))
  fireEvent.click(button('开始说话'))
  view.unmount()
  act(() => { result({ results: [[{ transcript: 'too late' }]] }) })
  expect(onText).toHaveBeenCalledOnce()
  expect(abort).toHaveBeenCalledTimes(2)
})
