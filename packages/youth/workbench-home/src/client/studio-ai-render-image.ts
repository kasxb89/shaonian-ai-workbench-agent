/** The studio only renders a closed subset of SVG comprising flat, unreferenced shapes. */
const SVG = 'http://www.w3.org/2000/svg'
const dimensions = new Map<string, string[]>([
  ['svg', ['width', 'height']],
  ['g', []],
  ['path', []],
  ['rect', ['x', 'y', 'width', 'height', 'rx', 'ry']],
  ['circle', ['cx', 'cy', 'r']],
  ['ellipse', ['cx', 'cy', 'rx', 'ry']],
  ['line', ['x1', 'y1', 'x2', 'y2']],
  ['polygon', []],
  ['polyline', []],
])
const commands = new Map<string, number>([
  ['M', 2], ['L', 2], ['H', 1], ['V', 1], ['C', 6], ['S', 4], ['Q', 4], ['T', 2], ['A', 7], ['Z', 0],
])

function numeric(value: string) {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) && Math.abs(Number(value)) <= 32768
}

function numbers(value: string) {
  const parts = value.trim().split(/[\s,]+/)
  if (!parts.every(numeric)) throw new Error('Invalid SVG numbers')
  return parts.map(Number)
}

function validPath(value: string) {
  if (!/^[Mm]/.test(value)) return false
  const tokens = value.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[^\s,]/g) ?? []
  let arity = 0
  let count = 0
  for (const token of tokens) {
    const next = commands.get(token.toUpperCase())
    if (next !== undefined) {
      if (arity && (!count || count % arity)) return false
      arity = next
      count = 0
    } else {
      if (!arity || !numeric(token)) return false
      count++
    }
  }
  return !arity || (count > 0 && count % arity === 0)
}

function validTransform(value: string) {
  let count = 0
  const remainder = value.replace(/(translate|scale|rotate|matrix)\s*\(([^()]*)\)/g, (_match, type: string, args: string) => {
    const values = numbers(args)
    const sizes = type === 'matrix' ? [6] : type === 'rotate' ? [1, 3] : [1, 2]
    if (!sizes.includes(values.length)) throw new Error('Invalid transform')
    count++
    return ''
  })
  return count > 0 && count <= 8 && /^[\s,]*$/.test(remainder)
}

function allowed(tag: string, key: string, value: string) {
  switch (key) {
    case 'fill':
    case 'stroke':
      return /^(?:none|black|white|transparent|#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8}))$/i.test(value)
    case 'opacity':
    case 'fill-opacity':
    case 'stroke-opacity':
      return numeric(value) && Number(value) >= 0 && Number(value) <= 1
    case 'stroke-width':
      return numeric(value) && Number(value) >= 0
    case 'stroke-linecap':
      return /^(butt|round|square)$/.test(value)
    case 'stroke-linejoin':
      return /^(round|bevel|miter)$/.test(value)
    case 'fill-rule':
      return /^(nonzero|evenodd)$/.test(value)
    case 'transform':
      return validTransform(value)
    case 'd':
      return tag === 'path' && validPath(value)
    case 'points': {
      const coords = numbers(value)
      return (tag === 'polygon' || tag === 'polyline') && coords.length >= 4 && coords.length % 2 === 0
    }
    default:
      return dimensions.get(tag)?.includes(key) && (numeric(value) || (value === '100%' && (key === 'width' || key === 'height')))
  }
}

function drawing(source: string, width: number, height: number) {
  const markup = source.replace(/<!--[\s\S]*?-->/g, '').trim()
  if (/<[?!]|&/.test(markup)) throw new Error('Unsupported XML')
  const input = new DOMParser().parseFromString(markup, 'application/xml').documentElement
  if (input.tagName !== 'svg') throw new Error('Invalid SVG')
  const output = document.implementation.createDocument(SVG, 'svg')
  let elements = 0
  let shapes = 0

  // Never attach model nodes to the application or pass the original string to an image decoder.
  function copy(node: Element, target: Element, depth: number) {
    const tag = node.tagName
    if (++elements > 400 || depth > 16 || !dimensions.has(tag) || (depth && tag === 'svg')
      || (node.namespaceURI && node.namespaceURI !== SVG)) throw new Error('Unsupported SVG element')
    const group = tag === 'g' || tag === 'svg'
    if (!group) shapes++
    for (const attr of Array.from(node.attributes)) {
      const key = attr.name
      const value = attr.value.trim()
      if (tag === 'svg' && ((key === 'xmlns' && value === SVG) || key === 'viewBox')) continue
      if (attr.namespaceURI || !allowed(tag, key, value)) throw new Error('Unsupported SVG attribute')
      target.setAttribute(key, value)
    }
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim()) continue
      if (!group || !(child instanceof Element)) throw new Error('Unsupported SVG content')
      const shape = output.createElementNS(SVG, child.tagName)
      copy(child, shape, depth + 1)
      target.appendChild(shape)
    }
  }

  const svg = output.documentElement
  copy(input, svg, 0)
  if (!shapes) throw new Error('No shapes')
  const viewBox = input.getAttribute('viewBox')
  const box = viewBox === null
    ? [0, 0, Number(input.getAttribute('width')) || width, Number(input.getAttribute('height')) || height]
    : numbers(viewBox)
  if (box.length !== 4 || !(box[2] && box[2] > 0 && box[3] && box[3] > 0)) throw new Error('Invalid viewBox')
  svg.setAttribute('viewBox', box.join(' '))
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('preserveAspectRatio', width === height ? 'xMidYMid meet' : 'xMidYMid slice')
  return new XMLSerializer().serializeToString(svg)
}

/**
 * Rasterize the model's drawing with only validated shapes and paint values.
 * @param source - The model's SVG document.
 * @param kind - A transparent actor or a full-stage backdrop.
 * @returns A raster data URL with no executable or external content.
 */
export async function rasterizeDrawing(source: string, kind: 'image' | 'scene'): Promise<string> {
  const width = kind === 'image' ? 512 : 1024
  const height = kind === 'image' ? 512 : 640
  const markup = drawing(source, width, height)
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  context.drawImage(image, 0, 0, width, height)
  const pixels = context.getImageData(0, 0, width, height).data
  let painted = 0
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i]) painted++
  }
  if (!painted || (kind === 'image' ? painted === width * height : painted < width * height * .95)) {
    throw new Error('Incompatible drawing coverage')
  }
  return kind === 'image' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/webp', .92)
}
