/** Freeze the first view of a local work without leaving active games in the gallery. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { preparePreviewSource } from './work-preview-source.ts'

/** Only the Host can resolve a file relative to the selected work. */
export type ReadPreviewFile = (
  sessionId: SessionId, folder: string, path: string, signal: AbortSignal,
) => Promise<Uint8Array<ArrayBuffer> | undefined>

/** Observe edits to the work while its thumbnail is visible. */
export type WatchWork = (session: SessionId, directory: string, signal: AbortSignal, changed: () => void) => Promise<void>

/** One visible card's cancellable request. */
export type RenderThumbnail = (folder: string, entryPath: string, target: HTMLCanvasElement, signal: AbortSignal) => void

const WIDTH = 960
const HEIGHT = 540
const MAX_SNAPSHOT = 16 * 1024 * 1024
const POLICY = [
  "default-src 'none'", "script-src 'unsafe-inline' data:", "style-src 'unsafe-inline' data:", 'img-src data:', 'font-src data:',
  "base-uri 'none'", "form-action 'none'", "worker-src 'none'",
].join('; ')

// This function is serialized for an opaque-origin frame. Keep it self-contained.
function captureFirstView(): void {
  window.addEventListener('load', () => {
    window.setTimeout(() => {
      const root = document.documentElement.cloneNode(true) as HTMLElement
      const copies = root.querySelectorAll('canvas')
      let pixels = 0
      for (const [i, canvas] of document.querySelectorAll('canvas').entries()) {
        const copy = copies[i]
        if (!copy || !canvas.width || !canvas.height || !canvas.getClientRects().length) continue
        pixels += canvas.width * canvas.height
        if (pixels > 8_000_000) return
        copy.style.setProperty('background-image', 'url(' + canvas.toDataURL() + ')', 'important')
        copy.style.setProperty('background-size', '100% 100%', 'important')
      }
      for (const link of root.querySelectorAll('link[rel~="stylesheet" i]')) {
        const href = link.getAttribute('href')
        if (!href?.startsWith('data:text/css;base64,')) continue
        const style = document.createElement('style')
        style.textContent = new TextDecoder().decode(Uint8Array.from(atob(href.slice(href.indexOf(',') + 1)), c => c.charCodeAt(0)))
        style.media = link.getAttribute('media') ?? ''
        link.replaceWith(style)
      }
      for (const node of root.querySelectorAll('script, iframe, object, embed, base, meta, audio, video, link')) node.remove()
      const body = root.querySelector('body')
      if (!body || (!body.textContent.trim() && !body.children.length)) return
      const freeze = document.createElement('style')
      freeze.textContent = '*,*::before,*::after { animation-play-state: paused !important; transition: none !important }'
      root.append(freeze)
      const xml = new XMLSerializer().serializeToString(root)
      parent.postMessage({ kind: 'work-thumbnail', xml }, '*')
    }, 350)
  }, { once: true })
}

/** Dispose the frame at capture time, before any decoding by the gallery. */
function capture(html: string, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.setAttribute('aria-hidden', 'true')
    frame.allow = "autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'"
    frame.referrerPolicy = 'no-referrer'
    frame.inert = true
    frame.tabIndex = -1
    frame.style.cssText = `position:fixed;top:0;left:0;width:${WIDTH}px;height:${HEIGHT}px;border:0;opacity:0;pointer-events:none`
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}">`
      + `<script>(${captureFirstView.toString()})()</script>${html}`
    function dispose() {
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', abort)
      frame.remove()
    }
    function abort() {
      dispose()
      reject(new DOMException('Thumbnail cancelled', 'AbortError'))
    }
    function receive(event: MessageEvent<unknown>) {
      if (event.source !== frame.contentWindow || event.origin !== 'null') return
      const message = event.data
      if (!message || typeof message !== 'object' || !('kind' in message) || message.kind !== 'work-thumbnail'
        || !('xml' in message) || typeof message.xml !== 'string') return
      dispose()
      if (!message.xml.length || message.xml.length > MAX_SNAPSHOT) reject(new Error('Invalid work snapshot size'))
      else resolve(message.xml)
    }
    window.addEventListener('message', receive)
    signal.addEventListener('abort', abort, { once: true })
    document.body.append(frame)
  })
}

async function render(
  read: ReadPreviewFile, session: SessionId, folder: string, target: HTMLCanvasElement, signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted()
  const entry = await read(session, folder, 'index.html', signal)
  if (!entry?.length) throw new Error('Empty work entry')
  const html = await preparePreviewSource(new TextDecoder().decode(entry), (path, abort) => read(session, folder, path, abort), signal)
  const xml = await capture(html, signal)
  signal.throwIfAborted()
  // Decode as an image only. The frame's markup never joins the privileged page DOM.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">`
    + `<foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  const cancel = () => { image.removeAttribute('src') }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await image.decode()
  } finally {
    signal.removeEventListener('abort', cancel)
  }
  signal.throwIfAborted()
  target.width = WIDTH
  target.height = HEIGHT
  const context = target.getContext('2d')
  if (!context) return
  context.fillStyle = '#fff'
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.drawImage(image, 0, 0)
  target.hidden = false
}

/**
 * Serialize work startup within this album. A failed or slow project keeps its fallback.
 * @param read - Scoped preview file loader.
 * @param session - Session that listed these works.
 * @param watch - Optional folder observer for live edits.
 * @returns Queue shared by visible cards.
 */
export function createThumbnailQueue(read: ReadPreviewFile, session: SessionId, watch?: WatchWork): RenderThumbnail {
  let tail = Promise.resolve()
  function enqueue(folder: string, target: HTMLCanvasElement, signal: AbortSignal) {
    target.dataset.pending = ''
    tail = tail.then(async () => {
      const cancelled = () => signal.aborted
      if (cancelled()) return
      const timeout = new AbortController()
      const timer = window.setTimeout(() => { timeout.abort() }, 5000)
      try {
        await render(read, session, folder, target, AbortSignal.any([signal, timeout.signal]))
      } catch (_unavailable) {
        // A failed refresh must not pass an earlier snapshot off as the latest screen.
        if (!cancelled()) target.hidden = true
      } finally {
        if (!cancelled()) delete target.dataset.pending
        window.clearTimeout(timer)
      }
    })
  }
  return (folder, entryPath, target, signal) => {
    if (signal.aborted) return
    let attempt = new AbortController()
    let debounce: number | undefined
    const start = () => { enqueue(folder, target, AbortSignal.any([signal, attempt.signal])) }
    start()
    if (!watch) return
    const directory = entryPath.slice(0, Math.max(entryPath.lastIndexOf('/'), entryPath.lastIndexOf('\\')))
    signal.addEventListener('abort', () => { window.clearTimeout(debounce) }, { once: true })
    void watch(session, directory, signal, () => {
      if (signal.aborted) return
      attempt.abort()
      attempt = new AbortController()
      window.clearTimeout(debounce)
      debounce = window.setTimeout(start, 450)
    }).catch(() => {
      // The manual gallery refresh is still available on Hosts without file watching.
    })
  }
}
