/** Pack a work's declared local assets without mounting its HTML in the workbench. */

const MAX_FILES = 24
const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_TOTAL_BYTES = 8 * 1024 * 1024
const MAX_URL_BYTES = 12 * 1024 * 1024
const TYPES = {
  script: new Map([['js', 'text/javascript'], ['mjs', 'text/javascript']]),
  link: new Map([['css', 'text/css']]),
  img: new Map(Object.entries({
    svg: 'image/svg+xml', png: 'image/png', apng: 'image/apng', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/vnd.microsoft.icon',
  })),
}
const INVALID_PART = /^[. ]|[. ]$|[\\/:*?"<>|#%\u0000-\u001f\u007f]|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
const EXCLUDED_DIRECTORY = /^(?:node_modules|bower_components|__pycache__)$/i

function localPath(reference: string, directory: string): string | undefined {
  const raw = reference.trim().split(/[?#]/u, 1)[0]
  if (!raw || raw.length > 1024 || /%2[ef]|%5c/iu.test(raw)) return undefined
  const parts = directory ? directory.split('/') : []
  for (const segment of raw.split('/')) {
    if (segment === '.') continue
    if (segment === '..' && directory && parts.pop() !== undefined) continue
    let name: string
    try {
      name = decodeURIComponent(segment)
    } catch {
      return undefined
    }
    if (!name || name.length > 255 || INVALID_PART.test(name) || EXCLUDED_DIRECTORY.test(name) || parts.length >= 16) return undefined
    parts.push(name)
  }
  const path = parts.join('/')
  if (path.length > 1024 || /\.config\.m?js$/iu.test(path)) return undefined
  return path
}

function dataUrl(type: string, data: Uint8Array, remaining: number): string | undefined {
  const prefix = `data:${type};base64,`
  if (prefix.length + 4 * Math.ceil(data.byteLength / 3) > remaining) return undefined
  const chunks: string[] = []
  for (let i = 0; i < data.length; i += 0x8000) {
    chunks.push(String.fromCharCode(...data.subarray(i, i + 0x8000)))
  }
  return prefix + btoa(chunks.join(''))
}

/**
 * Inline direct scripts, stylesheets and images for the sandboxed gallery preview.
 * Missing or unsupported files stay unresolved under the frame's network policy.
 * @param html - Complete entry page.
 * @param read - Read a decoded, relative path within the work, without following symlinks.
 * @param signal - Cancels outstanding reads and prevents publishing a partial result.
 * @returns The original source when no local dependency was packed, otherwise the rewritten document.
 */
export async function preparePreviewSource(
  html: string,
  read: (path: string, signal: AbortSignal) => Promise<Uint8Array<ArrayBuffer> | undefined>,
  signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted()
  // An html fragment in the template's inert document retains head and body attributes.
  const root = document.createElement('template').content.ownerDocument.createElement('html')
  root.innerHTML = html
  if (root.querySelector('base[href]')) return html

  const cache = new Map<string, string | undefined>()
  let bytes = 0
  let urlBytes = 0

  async function asset(reference: string, kind: keyof typeof TYPES, directory = ''): Promise<string | undefined> {
    signal.throwIfAborted()
    const path = localPath(reference, directory)
    if (!path) return undefined
    const dot = path.lastIndexOf('.')
    if (dot <= path.lastIndexOf('/')) return undefined
    const type = TYPES[kind].get(path.slice(dot + 1).toLowerCase())
    if (!type) return undefined
    if (!cache.has(path)) {
      if (cache.size >= MAX_FILES || bytes >= MAX_TOTAL_BYTES) return undefined
      cache.set(path, undefined)
      let data: Uint8Array<ArrayBuffer> | undefined
      try {
        data = await read(path, signal)
      } catch {
        signal.throwIfAborted()
        return undefined
      }
      signal.throwIfAborted()
      if (!data) return undefined
      bytes += data.byteLength
      if (data.byteLength > MAX_FILE_BYTES || bytes > MAX_TOTAL_BYTES) return undefined
      if (kind === 'link') {
        // The final stylesheet URL will account for the embedded images.
        const before = urlBytes
        const css = await images(new TextDecoder().decode(data), path.slice(0, Math.max(0, path.lastIndexOf('/'))))
        urlBytes = before
        data = new TextEncoder().encode(css)
      }
      cache.set(path, dataUrl(type, data, MAX_URL_BYTES - urlBytes))
    }
    const url = cache.get(path)
    // References can repeat a large file many times, even inside one stylesheet.
    if (!url || urlBytes + url.length > MAX_URL_BYTES) return undefined
    urlBytes += url.length
    return url
  }

  async function images(css: string, directory = ''): Promise<string> {
    const urls = /\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s'")]+))\s*\)/giu
    let result = ''
    let start = 0
    for (const match of css.matchAll(urls)) {
      const url = await asset(match[1] ?? match[2] ?? match[3] ?? '', 'img', directory)
      if (!url) continue
      result += css.slice(start, match.index) + `url("${url}")`
      start = match.index + match[0].length
    }
    return result + css.slice(start)
  }

  for (const node of root.querySelectorAll('script[src], link[rel~="stylesheet" i][href], img[src], style, [style]')) {
    const kind = node.localName
    if (kind === 'script' || kind === 'link' || kind === 'img') {
      const attr = kind === 'link' ? 'href' : 'src'
      const url = await asset(node.getAttribute(attr) ?? '', kind)
      if (url) node.setAttribute(attr, url)
    }
    if (kind === 'style') node.textContent = await images(node.textContent)
    const style = node.getAttribute('style')
    if (style) node.setAttribute('style', await images(style))
  }
  signal.throwIfAborted()
  if (!urlBytes) return html
  const opening = /^\s*(?:<!doctype[^>]*>\s*)?(<html\b(?:[^>"']|"[^"]*"|'[^']*')*>)/iu.exec(html)?.[1]
  return `<!doctype html>${opening ?? '<html>'}${root.innerHTML}</html>`
}
