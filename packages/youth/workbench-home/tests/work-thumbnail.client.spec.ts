// @vitest-environment jsdom
/** Cancellable first-view capture for the gallery. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createThumbnailQueue, type ReadPreviewFile, type WatchWork } from '../src/client/work-thumbnail.ts'

const session = 'student' as never
const entry = '/workspace/作品/game/index.html'
const page = new TextEncoder().encode('<html><body><canvas></canvas><script>play()</script></body></html>')
const frame = () => document.querySelector('iframe')

function tile() {
  const canvas = document.createElement('canvas')
  canvas.hidden = true
  const lifetime = new AbortController()
  return { canvas, lifetime }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.replaceChildren()
})

it('accepts the matching isolated frame only and draws an image without inserting its markup', async () => {
  const read = vi.fn<ReadPreviewFile>().mockResolvedValue(page)
  const { canvas, lifetime } = tile()
  const drawImage = vi.fn()
  Object.defineProperty(canvas, 'getContext', { value: () => ({ drawImage, fillRect: vi.fn() }) })
  const decode = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('Image', class { decode = decode })
  createThumbnailQueue(read, session)('game', entry, canvas, lifetime.signal)
  await vi.advanceTimersByTimeAsync(0)
  expect(read).toHaveBeenCalledWith(session, 'game', 'index.html', expect.any(AbortSignal))
  const source = frame()?.contentWindow
  if (!source) throw new Error('Expected a work preview frame')
  expect(frame()?.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame()?.srcdoc).toContain("default-src 'none'")
  expect(frame()?.srcdoc).toContain('play()')
  expect(frame()?.referrerPolicy).toBe('no-referrer')
  const data = { kind: 'work-thumbnail', xml: '<html xmlns="http://www.w3.org/1999/xhtml"><body id="sample">Hi</body></html>' }
  window.dispatchEvent(new MessageEvent('message', { source: window, origin: 'null', data }))
  window.dispatchEvent(new MessageEvent('message', { source, origin: 'https://example.com', data }))
  expect(frame()).not.toBeNull()
  expect(decode).not.toHaveBeenCalled()
  window.dispatchEvent(new MessageEvent('message', { source, origin: 'null', data }))
  expect(frame()).toBeNull()
  await vi.advanceTimersByTimeAsync(0)
  expect(document.getElementById('sample')).toBeNull()
  expect(drawImage).toHaveBeenCalledOnce()
  expect(drawImage.mock.calls[0]?.[0]).toHaveProperty('src', expect.stringMatching(/^data:image\/svg\+xml/))
  expect([canvas.width, canvas.height, canvas.hidden]).toEqual([960, 540, false])
  lifetime.abort()
})

it('limits running games to one, skips discarded work and removes a stalled frame', async () => {
  const read = vi.fn<ReadPreviewFile>().mockResolvedValue(page)
  const request = createThumbnailQueue(read, session)
  const first = tile()
  const second = tile()
  const gone = tile()
  request('game', entry, first.canvas, first.lifetime.signal)
  request('gone', entry, gone.canvas, gone.lifetime.signal)
  request('next', entry, second.canvas, second.lifetime.signal)
  gone.lifetime.abort()
  await vi.advanceTimersByTimeAsync(0)
  expect(read).toHaveBeenCalledOnce()
  expect(document.querySelectorAll('iframe')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(5000)
  expect(first.canvas.hidden).toBe(true)
  expect(read.mock.calls.map(call => call[1])).toEqual(['game', 'next'])
  expect(document.querySelectorAll('iframe')).toHaveLength(1)
  second.lifetime.abort()
  expect(frame()).toBeNull()
  expect(second.canvas.hidden).toBe(true)
})

it('coalesces file changes and cancels in-flight work when the visible card is released', async () => {
  const read = vi.fn<ReadPreviewFile>().mockResolvedValue(page)
  const watch = vi.fn<WatchWork>().mockResolvedValue(undefined)
  const { canvas, lifetime } = tile()
  createThumbnailQueue(read, session, watch)('game', entry, canvas, lifetime.signal)
  await vi.advanceTimersByTimeAsync(0)
  expect(watch).toHaveBeenCalledWith(session, '/workspace/作品/game', lifetime.signal, expect.any(Function))
  const changed = watch.mock.calls[0]![3]
  changed()
  expect(frame()).toBeNull()
  changed()
  await vi.advanceTimersByTimeAsync(500)
  expect(read).toHaveBeenCalledTimes(2)
  expect(frame()).not.toBeNull()
  changed()
  lifetime.abort()
  await vi.advanceTimersByTimeAsync(500)
  expect(read).toHaveBeenCalledTimes(2)
  expect(frame()).toBeNull()
})

it('keeps a finished cover during a refresh and falls back when the entry is missing', async () => {
  const read = vi.fn<ReadPreviewFile>().mockResolvedValueOnce(page).mockResolvedValueOnce(undefined)
  const request = createThumbnailQueue(read, session)
  const { canvas, lifetime } = tile()
  canvas.hidden = false
  request('game', entry, canvas, lifetime.signal)
  await vi.advanceTimersByTimeAsync(0)
  expect(canvas.hidden).toBe(false)
  expect(canvas.dataset.pending).toBe('')
  lifetime.abort()
  const next = new AbortController()
  request('game', entry, canvas, next.signal)
  await vi.advanceTimersByTimeAsync(0)
  expect(canvas.hidden).toBe(true)
  expect(canvas.dataset.pending).toBeUndefined()
  next.abort()
})
