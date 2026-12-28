/** Convert independent model-drawn layers to bounded SVG primitives. No model text becomes markup. */
const colors = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/
const commands = new Map([['M', 2], ['Q', 4], ['C', 6], ['L', 2], ['Z', 0]])

function coordinate(value: string) {
  return number.test(value) && Math.abs(Number(value)) <= 4096
}

function curve(data: string): string | undefined {
  const tokens = data.replace(/([MQLCZ])/g, ' $1 ').trim().split(/\s+/)
  if (tokens[0] && coordinate(tokens[0])) tokens.unshift('M')
  if (tokens[0] !== 'M' || tokens.length > 512) return undefined
  let arity = 0
  let n = 0
  for (const token of tokens) {
    const size = commands.get(token)
    if (size !== undefined) {
      if (arity && (n === 0 || n % arity)) return undefined
      arity = size
      n = 0
    } else {
      if (!arity || !coordinate(token)) return undefined
      n++
    }
  }
  return arity && (!n || n % arity) ? undefined : tokens.join(' ')
}

function layer(kind: string, color: string, values: string[]): string | undefined {
  const paint = `fill="${color}"`
  if (kind === 'PATH' || kind === 'STROKE') {
    const width = kind === 'STROKE' ? values.shift() : undefined
    const d = curve(values.join(' '))
    if (!d) return undefined
    if (kind === 'PATH') return `<path ${paint} d="${d}"/>`
    if (!width || !coordinate(width) || !(Number(width) > 0 && Number(width) <= 80)) return undefined
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  if (!values.every(coordinate)) return undefined
  const [x, y, a, b, r] = values
  if (kind === 'RECT' && (values.length === 4 || values.length === 5) && Number(a) > 0 && Number(b) > 0) {
    return `<rect ${paint} x="${x}" y="${y}" width="${a}" height="${b}" rx="${r ?? 0}"/>`
  }
  if (kind === 'CIRCLE' && values.length === 3 && Number(a) > 0) {
    return `<circle ${paint} cx="${x}" cy="${y}" r="${a}"/>`
  }
  if (kind === 'ELLIPSE' && values.length === 4 && Number(a) > 0 && Number(b) > 0) {
    return `<ellipse ${paint} cx="${x}" cy="${y}" rx="${a}" ry="${b}"/>`
  }
  if ((kind === 'POLYGON' || kind === 'POLY') && values.length >= 6 && values.length <= 256 && !(values.length % 2)) {
    return `<polygon ${paint} points="${values.join(' ')}"/>`
  }
  return undefined
}

/**
 * Build a drawing from individually validated primitives selected by the model.
 * @param source - Size-bounded lines of shape data.
 * @param kind - The actor uses transparency and the scene uses a model-selected base color.
 * @returns A drawing for the static SVG validator, or an empty string for unusable instructions.
 */
export function shapeDrawing(source: string, kind: 'image' | 'scene'): string {
  if (/[<>&]/u.test(source)) return ''
  const lines = source.trim().split(/[\n;]+/)
  if (lines.length > 400) return ''
  let sky = ''
  let base = ''
  const layers: string[] = []
  for (const line of lines) {
    const [tag, value, ...args] = line.trim().split(/[\s,，:：]+/u)
    if (kind === 'scene' && tag && colors.test(tag) && !value && !layers.length) {
      sky = tag.startsWith('#') ? tag : '#' + tag
      continue
    }
    if (!tag || !value || !colors.test(value)) continue
    const color = value.startsWith('#') ? value : '#' + value
    const shape = tag.toUpperCase()
    if (kind === 'scene' && (shape === 'BG' || shape === 'BACKGROUND') && !args.length) {
      sky = color
      continue
    }
    const svg = layer(shape, color, args)
    if (!svg) continue
    // If the model omitted the base, extend its first landscape layer to the edges.
    if (!base && (shape === 'RECT' || shape === 'PATH' || shape === 'POLYGON')) base = color
    layers.push(svg)
  }
  if (layers.length < 3) return ''
  if (kind === 'scene' && (sky || base)) {
    layers.unshift(`<rect width="1024" height="640" fill="${sky || base}"/>`)
  }
  const box = kind === 'image' ? '512 512' : '1024 640'
  return `<svg viewBox="0 0 ${box}">${layers.join('')}</svg>`
}
