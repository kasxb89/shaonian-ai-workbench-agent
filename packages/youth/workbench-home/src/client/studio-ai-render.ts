/** Convert generated drawings, motion coordinates and sound instructions to the studio's portable formats. */
import { motionData, parseStudioAsset } from './studio-assets.ts'
import type { StudioAsset, StudioPoint } from './studio-types.ts'
import { rasterizeDrawing } from './studio-ai-render-image.ts'
import { synthesizeEffect } from './studio-ai-render-audio.ts'

function coordinate(value: unknown) {
  if (typeof value !== 'number' || !(value >= 0 && value <= 100)) throw new Error('Invalid coordinate')
  return value / 100
}

// Interpolate through the control points, clamping overshoot at the edge of the stage.
function interpolate(a: number, b: number, c: number, d: number, t: number) {
  const from = (c - a) / 2
  const to = (d - b) / 2
  const value = b + t * (from + t * (3 * (c - b) - 2 * from - to + t * (2 * (b - c) + from + to)))
  return Math.min(1, Math.max(0, value))
}

function motion(source: string) {
  const parsed: unknown = JSON.parse(source)
  if (!Array.isArray(parsed) || parsed.length < 2 || parsed.length > 128) throw new Error('Invalid motion')
  const controls: StudioPoint[] = []
  for (const point of parsed) {
    if (!Array.isArray(point) || point.length !== 2) throw new Error('Expected a point')
    const x = coordinate(point[0])
    const y = coordinate(point[1])
    const last = controls.at(-1)
    if (!last || x !== last.x || y !== last.y) controls.push({ x, y })
  }
  const first = controls[0]
  if (!first || controls.length < 2) throw new Error('No movement')
  const curve = [{ ...first, distance: 0 }]
  let last = first
  let distance = 0
  for (const [i, b] of controls.entries()) {
    const c = controls[i + 1]
    if (!c) break
    const a = controls[i - 1] ?? b
    const d = controls[i + 2] ?? c
    for (let n = 1; n <= 16; n++) {
      const x = interpolate(a.x, b.x, c.x, d.x, n / 16)
      const y = interpolate(a.y, b.y, c.y, d.y, n / 16)
      const step = Math.hypot(x - last.x, y - last.y)
      if (!step) continue
      distance += step
      curve.push({ x, y, distance })
      last = { x, y }
    }
  }
  if (distance < .001) throw new Error('Motion too short')
  // The player advances by array index, so sample by arc length to avoid abrupt speed changes.
  const count = Math.min(256, Math.max(64, Math.ceil(distance * 80)))
  const points = [first]
  let segment = 1
  for (let i = 1; i < count - 1; i++) {
    const target = distance * i / (count - 1)
    while (segment < curve.length - 1 && (curve[segment]?.distance ?? 0) < target) segment++
    const start = curve[segment - 1]
    const end = curve[segment]
    if (!start || !end) throw new Error('Incomplete curve')
    const t = (target - start.distance) / (end.distance - start.distance)
    points.push({ x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t })
  }
  points.push(last)
  return motionData(points)
}

/**
 * Render a model response without executing generated code or retaining source markup.
 * @param kind - How the completed asset will be used.
 * @param name - Short display name for the local collection.
 * @param source - An SVG drawing, a JSON array of coordinates or a JSON array of effect layers.
 * @returns A validated asset that can be previewed, saved or applied to a work.
 */
export async function renderGeneratedAsset(kind: StudioAsset['kind'], name: string, source: string): Promise<StudioAsset> {
  if (!source || source.length > 65_536 || new TextEncoder().encode(source).length > 65_536) {
    throw new Error('Invalid asset size')
  }
  let data: string
  switch (kind) {
    case 'path':
      data = motion(source)
      break
    case 'audio':
      data = synthesizeEffect(source)
      break
    case 'image':
    case 'scene':
      data = await rasterizeDrawing(source, kind)
      break
  }
  const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
  const result = parseStudioAsset({ kind, name, data, id })
  if (!result) throw new Error('Invalid rendered asset')
  return result
}
