// @vitest-environment jsdom
/** Standalone relay packaging and the cross-round message protocol. */
import { afterEach, expect, it } from 'vitest'
import { fusionPage, mountRelay } from '../src/client/studio-fusion.ts'
import { fusionZh } from '../src/client/studio-fusion-locale.ts'

const labels = new Map(Object.entries(fusionZh))
const t = (key: string) => labels.get(key) ?? key
const a = { title: '太阳系', html: '<!doctype html><body><h1 id="private">太阳</h1><script>play()</script></body>' }
const b = { title: '地鼠', html: '<canvas></canvas><script>start()</script>' }
let dispose: (() => void) | undefined

function setup(html: string) {
  const page = new DOMParser().parseFromString(html, 'text/html')
  document.body.innerHTML = page.body.innerHTML
  dispose = mountRelay(document)
}

function active() {
  const frame = document.querySelector('iframe')
  if (!frame?.contentWindow) throw new Error('Expected an active round')
  return frame
}

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
  delete document.body.dataset.complete
})

it('keeps untrusted markup, title tags and saved drawing settings out of the host DOM', () => {
  const custom = '<!--dsh-studio-v1--><script type="application/json" id="dsh-studio-settings">{"sound":"sample"}</script>'
  const title = '</title><script>unwanted()</script>'
  const html = fusionPage({ ...a, html: custom + a.html, title }, b, t)
  setup(html)
  expect(document.querySelectorAll('script')).toHaveLength(2)
  expect(document.querySelector('nav strong')?.textContent).toContain(title)
  expect(document.querySelector('#private,#dsh-studio-settings')).toBeNull()
  const frame = active()
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.srcdoc).toContain('{"sound":"sample"}')
  expect(frame.srcdoc).toContain('play()')
  expect(frame.srcdoc).not.toContain('start()')
  expect(frame.srcdoc).toContain("frame-src 'none'")
  expect(frame.srcdoc).toContain("connect-src 'none'")
})

it('only embeds local packed styles and scripts, removes navigations and inert nested frames', () => {
  const html = '<meta http-equiv="refresh" content="0;url=https://example.com">'
    + '<iframe srcdoc="hello"></iframe><form action="https://example.com"><a href="https://example.com">Hi</a></form>'
    + '<script src="https://example.com/play.js"></script>'
    + '<script src="data:text/javascript;base64,' + btoa('resume()') + '"></script>'
    + '<link rel="stylesheet" href="data:text/css;base64,' + btoa('p{color:green}') + '">'
  setup(fusionPage({ title: 'Hello', html }, b, t))
  const frame = active()
  expect(frame.srcdoc).not.toContain('example.com')
  expect(frame.srcdoc).not.toContain('<iframe')
  expect(frame.srcdoc).toContain('resume()')
  expect(frame.srcdoc).toContain('p{color:green}')
})

it('rejects local file references and nested relays', () => {
  expect(() => fusionPage({ ...a, html: '<img src="file:///Users/someone/secret.png">' }, b, t)).toThrow()
  expect(() => fusionPage({ ...a, html: fusionPage(a, b, t) }, b, t)).toThrow()
})

it('counts ordered stars once from only the current opaque round, preserves progress on swap and resets both rounds', () => {
  setup(fusionPage(a, b, t))
  const score = () => document.getElementById('relay-score')?.textContent
  const send = (step: number, source: Window | null = active().contentWindow, origin = 'null') => {
    window.dispatchEvent(new MessageEvent('message', { origin, source, data: { kind: 'relay-star', step } }))
  }
  const next = document.getElementById('relay-next')
  const old = active().contentWindow
  send(1, window)
  send(1, old, 'https://example.com')
  send(4)
  expect(score()).toBe('0')
  send(1)
  send(1)
  expect(score()).toBe('1')
  next?.click()
  expect(document.querySelectorAll('iframe')).toHaveLength(1)
  expect(active().srcdoc).toContain('start()')
  send(2, old)
  expect(score()).toBe('1')
  for (const step of [1, 2, 3, 4]) send(step)
  expect(score()).toBe('4')
  next?.click()
  send(1)
  send(2)
  expect(score()).toBe('6')
  expect(document.body.dataset.complete).toBe('true')
  expect(next?.hidden).toBe(true)
  document.getElementById('relay-again')?.click()
  expect(score()).toBe('0')
  expect(next?.hidden).toBe(false)
  expect(active().srcdoc).toContain('play()')
})
