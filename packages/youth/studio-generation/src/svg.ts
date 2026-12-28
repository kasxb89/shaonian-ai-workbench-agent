/** Recognize a small static XML grammar before any model output crosses the Remote boundary. */
const geometry = new Map([
  ['svg', ['width', 'height']],
  ['g', []],
  ['rect', ['x', 'y', 'width', 'height', 'rx', 'ry']],
  ['ellipse', ['cx', 'cy', 'rx', 'ry']],
  ['circle', ['cx', 'cy', 'r']],
  ['line', ['x1', 'y1', 'x2', 'y2']],
  ['path', ['d']],
  ['polyline', ['points']],
  ['polygon', ['points']],
])

function number(value: string): boolean {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) && Math.abs(Number(value)) <= 32768
}

function transform(value: string): boolean {
  let count = 0
  const pattern = /[\s,]*(translate|scale|rotate|matrix)\s*\(([^()]*)\)/y
  while (pattern.lastIndex < value.length) {
    const match = pattern.exec(value)
    if (!match?.[2] || ++count > 8) return false
    const values = match[2].trim().split(/[\s,]+/)
    const lengths = match[1] === 'matrix' ? [6] : match[1] === 'rotate' ? [1, 3] : [1, 2]
    if (!lengths.includes(values.length) || !values.every(number)) return false
  }
  return count > 0
}

function attribute(tag: string, key: string, value: string, box: string): boolean {
  switch (key) {
    case 'xmlns': return tag === 'svg' && value === 'http://www.w3.org/2000/svg'
    case 'viewBox': return tag === 'svg' && value.split(/[\s,]+/).join(' ') === box
    case 'fill':
    case 'stroke': return /^(?:none|white|black|transparent|#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8}))$/i.test(value)
    case 'stroke-width': return number(value) && Number(value) >= 0
    case 'stroke-linecap': return /^(?:round|butt|square)$/.test(value)
    case 'stroke-linejoin': return /^(?:round|bevel|miter)$/.test(value)
    case 'fill-rule': return /^(?:nonzero|evenodd)$/.test(value)
    case 'opacity':
    case 'fill-opacity':
    case 'stroke-opacity': return number(value) && Number(value) >= 0 && Number(value) <= 1
    case 'transform': return transform(value)
    case 'd': return tag === 'path' && /^[Mm][\s,\d+\-.eEmMzZlLhHvVcCsSqQtTaA]+$/.test(value)
    case 'points': {
      const points = value.split(/[\s,]+/)
      return (tag === 'polygon' || tag === 'polyline') && points.length >= 4 && !(points.length % 2) && points.every(number)
    }
    default:
      return !!geometry.get(tag)?.includes(key) && (number(value) || (value === '100%' && (key === 'width' || key === 'height')))
  }
}

/**
 * Accept a single static drawing with no text, links, entities, style or events.
 * The client independently rebuilds allowed shapes and checks rendered coverage.
 * @param source - Size-limited, untrusted SVG.
 * @param kind - Determines the coordinate system.
 * @returns The checked drawing without comments, or undefined on invalid syntax.
 */
export function staticSvg(source: string, kind: 'image' | 'scene'): string | undefined {
  const markup = source.replace(/<!--[\s\S]*?-->/g, '').trim()
  if (/[&\u0000-\u0008\u000b\u000c\u000e-\u001f]|<[!?]/.test(markup)) return undefined
  const box = kind === 'image' ? '0 0 512 512' : '0 0 1024 640'
  const stack: string[] = []
  const element = /\s*<(\/?)([a-z]+)([^<>]*)>/y
  const attr = /\s+([a-zA-Z0-9-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y
  let count = 0
  let shapes = 0
  while (element.lastIndex < markup.length) {
    const match = element.exec(markup)
    if (!match?.[2] || match[3] === undefined) return undefined
    const tag = match[2]
    const suffix = match[3]
    if (match[1]) {
      if (suffix.trim() || stack.pop() !== tag) return undefined
      continue
    }
    if (!geometry.has(tag) || ++count > 400 || stack.length > 16) return undefined
    if (count === 1 ? tag !== 'svg' : tag === 'svg' || (stack.at(-1) !== 'g' && stack.at(-1) !== 'svg')) return undefined
    if (tag !== 'svg' && tag !== 'g') shapes++
    const closed = suffix.endsWith('/')
    const attributes = (closed ? suffix.slice(0, -1) : suffix).trimEnd()
    const keys = new Set<string>()
    attr.lastIndex = 0
    while (attr.lastIndex < attributes.length) {
      const pair = attr.exec(attributes)
      if (!pair?.[1]) return undefined
      const key = pair[1]
      const value = (pair[2] ?? pair[3] ?? '').trim()
      if (keys.has(key) || !attribute(tag, key, value, box)) return undefined
      keys.add(key)
    }
    if (tag === 'svg' && !keys.has('viewBox')) return undefined
    if (!closed) stack.push(tag)
  }
  return !stack.length && shapes ? markup : undefined
}
