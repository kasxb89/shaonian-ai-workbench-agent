// @vitest-environment jsdom
/** Exercise local file selection and packing before the preview iframe is created. */
import { expect, it, vi } from 'vitest'
import { preparePreviewSource } from '../src/client/work-preview-source.ts'

function bytes(text: string) {
  return new TextEncoder().encode(text)
}

it('preserves a self-contained document verbatim without executing it or reading paths in scripts', async () => {
  const html = `<!DOCTYPE html><html lang="zh"><head id="head"><style>body{color:red}</style></head>
    <body class="game"><script>document.title = "unexpected"; const text = '<img src="fake.png">'</script>
    <img src="data:image/png;base64,AA=="></body></html>`
  const title = document.title
  const read = vi.fn(async () => undefined)
  expect(await preparePreviewSource(html, read, new AbortController().signal)).toBe(html)
  expect(read).not.toHaveBeenCalled()
  expect(document.title).toBe(title)
})

it('packs local assets once and resolves CSS images from the stylesheet directory', async () => {
  const html = `<!doctype html><html lang="zh"><head id="top"><link rel="stylesheet" href="./css/game.css">
    <style>.hero{background:url('images/星 空.png')}</style></head><body class="game">
    <img src="./images/星%20空.png?version=5#x"><div style="background:url(icon.svg)"></div>
    <script defer src="game.js?v=1"></script></body></html>`
  const files = new Map([
    ['css/game.css', bytes('.bg{background:url("../images/星 空.png")}p{background:url(bg.webp)}')],
    ['images/星 空.png', new Uint8Array([0, 255])],
    ['css/bg.webp', bytes('bg')],
    ['game.js', bytes('play()')],
    ['icon.svg', bytes('<svg/>')],
  ])
  const read = vi.fn(async (path: string) => files.get(path))
  const output = await preparePreviewSource(html, read, new AbortController().signal)
  const doc = new DOMParser().parseFromString(output, 'text/html')
  expect(read).toHaveBeenCalledTimes(files.size)
  expect(doc.documentElement.lang).toBe('zh')
  expect(doc.head.id).toBe('top')
  expect(doc.body.className).toBe('game')
  expect(doc.querySelector('script[defer]')?.getAttribute('src')).toBe(`data:text/javascript;base64,${btoa('play()')}`)
  const png = 'data:image/png;base64,AP8='
  expect(doc.querySelector('img')?.src).toBe(png)
  expect(doc.querySelector('style')?.textContent).toContain(png)
  expect(doc.querySelector('div')?.getAttribute('style')).toContain('data:image/svg+xml;base64,')
  const css = `.bg{background:url("${png}")}p{background:url("data:image/webp;base64,${btoa('bg')}")}`
  expect(doc.querySelector('link')?.href).toBe(`data:text/css;base64,${btoa(css)}`)
})

it('never reads absolute, escaping, hidden, encoded traversal, or mismatched resources', async () => {
  const paths = [
    '/outside.png', 'https://host/img.png', '//host/img.png', 'C:\\outside.png', 'file:///other.png',
    '../a.png', '%2e%2e/a.png', '..%2fa.png', '%252e%252e/a.png', '.cache/a.png', 'a%5cb.png',
    'bad%xx.png', '%00.png', 'node_modules/foo.png', 'config.json', 'file.js', 'png',
  ]
  const html = paths.map(path => `<img src="${path}">`).join('')
    + '<script src="notes.txt"></script><link rel="stylesheet" href="script.js"><link rel="icon" href="icon.css">'
  const read = vi.fn(async () => undefined)
  const signal = new AbortController().signal
  expect(await preparePreviewSource(html, read, signal)).toBe(html)
  const other = '<base href="https://host/"><img src="icon.png">'
  expect(await preparePreviewSource(other, read, signal)).toBe(other)
  expect(read).not.toHaveBeenCalled()
})

it('keeps packing after a missing or oversized file and limits failed lookups', async () => {
  const read = vi.fn(async (path: string) => {
    if (path === 'large.png') return new Uint8Array(2 * 1024 * 1024 + 1)
    if (path === 'error.png') throw new Error('unavailable')
    if (path === 'game.js') return bytes('start()')
    return undefined
  })
  const html = '<img src="large.png"><img src="error.png"><img src="error.png"><script src="game.js"></script>'
    + Array.from({ length: 30 }, (_, i) => `<img src="missing-${i}.png">`).join('')
  const result = await preparePreviewSource(html, read, new AbortController().signal)
  expect(result).toContain('data:text/javascript;base64,')
  expect(result).not.toContain('data:image/')
  expect(read).toHaveBeenCalledTimes(24)
})

it('propagates cancellation even when a read returns after disposal', async () => {
  const controller = new AbortController()
  const read = vi.fn(async (_path: string, signal: AbortSignal) => {
    expect(signal).toBe(controller.signal)
    controller.abort()
    return bytes('abc')
  })
  await expect(preparePreviewSource('<img src="a.png"><img src="b.png">', read, controller.signal))
    .rejects.toBe(controller.signal.reason)
  expect(read).toHaveBeenCalledOnce()
})
