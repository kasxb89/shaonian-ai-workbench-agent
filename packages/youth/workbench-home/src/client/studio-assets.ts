/** Workspace-local drawings, recordings and normalized motion paths. */
import type { StudioAsset, StudioPoint } from './studio-types.ts'

const MAX_ASSET_LENGTH = 480 * 1024
const MAX_ASSETS = 24
const MAX_POINTS = 256
const STORE = 'collections'

/** Coordinates are fractions of the drawing surface. */
export type AssetPoint = StudioPoint

/** A single stroke of the freehand drawing tool. */
export interface AssetStroke {
  color: string
  width: number
  points: AssetPoint[]
}

/**
 * Sample a finger stroke at evenly spaced indices and encode it for playback.
 * @param points - Captured motion.
 * @returns A bounded path retaining both endpoints.
 */
export function motionData(points: readonly AssetPoint[]): string {
  const size = Math.min(MAX_POINTS, points.length)
  return JSON.stringify(Array.from({ length: size }, (_, index) => {
    const point = points[Math.round(index * (points.length - 1) / Math.max(1, size - 1))]
    if (!point) throw new Error('Incomplete path')
    return { x: +point.x.toFixed(4), y: +point.y.toFixed(4) }
  }))
}

function fraction(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1
}

/**
 * Limit a persisted or dragged path before any SVG or stage rendering.
 * @param data - JSON from the motion tool.
 * @returns The normalized path, or no points if the input was invalid.
 */
export function motionPoints(data: string): AssetPoint[] {
  if (data.length > MAX_POINTS * 40) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(data)
  } catch (_malformed) {
    return []
  }
  if (!Array.isArray(parsed) || parsed.length < 2 || parsed.length > MAX_POINTS) return []
  const points: AssetPoint[] = []
  const entries: readonly unknown[] = parsed
  for (const item of entries) {
    if (!item || typeof item !== 'object' || !('x' in item) || !('y' in item) || !fraction(item.x) || !fraction(item.y)) return []
    points.push({ x: item.x, y: item.y })
  }
  return points
}

/**
 * Read only known fields and data formats from storage or a drag event.
 * @param value - Decoded asset record.
 * @returns An asset ready for use, or undefined for unsupported or oversized data.
 */
export function parseStudioAsset(value: unknown): StudioAsset | undefined {
  if (!value || typeof value !== 'object' || !('kind' in value) || !('name' in value) || !('id' in value) || !('data' in value)) {
    return undefined
  }
  const { id, name, kind, data } = value
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || typeof name !== 'string' || !name.trim() || name.length > 30
    || typeof data !== 'string' || data.length > MAX_ASSET_LENGTH) return undefined
  if (kind === 'path') {
    const points = motionPoints(data)
    return points.length ? { id, name: name.trim(), kind, data: motionData(points) } : undefined
  }
  if (kind !== 'image' && kind !== 'scene' && kind !== 'audio') return undefined
  const format = kind === 'audio' ? /^data:audio\/(?:webm|mp4|ogg|wav);base64,/ : /^data:image\/(?:jpeg|webp|png);base64,/
  if (!format.test(data)) return undefined
  const encoded = data.slice(data.indexOf(',') + 1)
  if (encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return undefined
  return { id, name: name.trim(), kind, data }
}

type Update =
  | { kind: 'add'; asset: StudioAsset }
  | { kind: 'generated'; assets: readonly StudioAsset[] }
  | { kind: 'rename'; id: string; name: string }
  | { kind: 'remove'; id: string }

function addGenerated(list: StudioAsset[], assets: readonly StudioAsset[]): StudioAsset[] {
  if (!assets.length || assets.length > 4) throw new Error('Invalid generation size')
  const known = new Map(list.map(item => [item.id, item]))
  const fresh: StudioAsset[] = []
  for (const candidate of assets) {
    const asset = parseStudioAsset(candidate)
    if (!asset) throw new Error('Invalid generated asset')
    const existing = known.get(asset.id)
    if (existing) {
      if (existing.kind !== asset.kind || existing.data !== asset.data) throw new Error('Conflicting asset ID')
      continue
    }
    known.set(asset.id, asset)
    fresh.push(asset)
  }
  return [...fresh.slice(0, MAX_ASSETS - list.length), ...list]
}

/**
 * Enforce collection limits against the current value within one transaction.
 * @param source - Stored list, absent for a new workspace.
 * @param change - Optional mutation.
 * @returns The updated collection. Generated batches fill free slots in order and preserve prior names on retry.
 */
export function editCollection(source: unknown, change?: Update): StudioAsset[] {
  if (source !== undefined && (!Array.isArray(source) || source.length > MAX_ASSETS)) throw new Error('Unreadable collection')
  const list: StudioAsset[] = []
  const rows: readonly unknown[] = Array.isArray(source) ? source : []
  for (const item of rows) {
    const asset = parseStudioAsset(item)
    if (!asset) throw new Error('Unreadable asset')
    list.push(asset)
  }
  if (!change) return list
  if (change.kind === 'generated') return addGenerated(list, change.assets)
  if (change.kind === 'add') {
    if (list.length >= MAX_ASSETS) throw new RangeError('Collection full')
    const asset = parseStudioAsset(change.asset)
    if (!asset || list.some(item => item.id === asset.id)) throw new Error('Invalid asset')
    return [asset, ...list]
  }
  if (!list.some(item => item.id === change.id)) throw new Error('Missing asset')
  if (change.kind === 'remove') return list.filter(item => item.id !== change.id)
  const name = change.name.trim()
  if (!name || name.length > 30) throw new Error('Invalid name')
  return list.map(item => item.id === change.id ? { ...item, name } : item)
}

/**
 * Run a workspace-scoped transaction. Concurrent tabs read the latest collection before editing.
 * @param scope - Current workspace identity.
 * @param change - Omit to load without updating.
 * @returns Validated assets after commit. Check the returned IDs for generated items that did not fit.
 */
export async function studioCollection(scope: string, change?: Update): Promise<StudioAsset[]> {
  if (!scope) throw new Error('Select a workspace')
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('youth.workbench.assets', 1)
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE) }
    request.onerror = () => { reject(request.error ?? new Error('Failed to open collection')) }
    request.onblocked = () => {
      request.onsuccess = () => { request.result.close() }
      reject(new Error('Collection busy'))
    }
    request.onsuccess = () => { resolve(request.result) }
  })
  try {
    return await new Promise<StudioAsset[]>((resolve, reject) => {
      const transaction = database.transaction(STORE, change ? 'readwrite' : 'readonly')
      const store = transaction.objectStore(STORE)
      const request = store.get(scope)
      let list: StudioAsset[]
      transaction.oncomplete = () => { resolve(list) }
      transaction.onabort = () => { reject(transaction.error ?? new Error('Cancelled collection edit')) }
      request.onsuccess = () => {
        try {
          const source: unknown = request.result
          list = editCollection(source, change)
          if (change?.kind === 'generated' && Array.isArray(source) && list.length === source.length) return
          if (change) store.put(list, scope)
        } catch (error) {
          transaction.abort()
          reject(error instanceof Error ? error : new Error('Invalid collection'))
        }
      }
    })
  } finally {
    database.close()
  }
}

/**
 * Remove connected near-white regions starting at the edges, preserving enclosed white details.
 * @param pixels - RGBA pixels to modify.
 * @param width - Raster width.
 */
export function clearPaper(pixels: Uint8ClampedArray, width: number): void {
  const count = pixels.length / 4
  const queue = new Uint32Array(count)
  let length = 0
  const visit = (index: number) => {
    const pos = 4 * index
    if (!pixels[pos + 3] || Math.min(pixels[pos] ?? 0, pixels[pos + 1] ?? 0, pixels[pos + 2] ?? 0) < 220) return
    pixels[pos + 3] = 0
    queue[length++] = index
  }
  for (let i = 0; i < count; i++) {
    if (i < width || i >= count - width || i % width === 0 || i % width === width - 1) visit(i)
  }
  for (let next = 0; next < length; next++) {
    const index = queue[next]
    if (index === undefined) break
    if (index % width) visit(index - 1)
    if (index % width !== width - 1) visit(index + 1)
    if (index >= width) visit(index - width)
    if (index + width < count) visit(index + width)
  }
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  return context
}

/**
 * Turn a selected photo into a bounded raster image without original metadata.
 * @param file - Browser-selected raster file.
 * @param transparent - Whether to clear a white margin.
 * @returns An image data URL.
 */
export async function photoData(file: File, transparent: boolean): Promise<string> {
  if (file.size > 10 * 1024 * 1024) throw new RangeError('File too large')
  if (!/^image\/(?:jpeg|png|webp|heic|heif|avif)$/.test(file.type)) throw new Error('Unsupported image')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const context = surface(width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    if (transparent) {
      const image = context.getImageData(0, 0, width, height)
      clearPaper(image.data, width)
      context.putImageData(image, 0, 0)
    }
    const data = context.canvas.toDataURL('image/webp', 0.85)
    if (data.length <= MAX_ASSET_LENGTH) return data
    return context.canvas.toDataURL('image/png')
  } finally {
    bitmap.close()
  }
}

/**
 * Crop the transparent drawing around its strokes for use as a character.
 * @param strokes - Lines in a drawing space 480 units wide and 320 high.
 * @returns Transparent PNG ready for the stage.
 */
export function drawingData(strokes: readonly AssetStroke[]): string {
  let left = 480
  let top = 320
  let right = 0
  let bottom = 0
  for (const { points, width } of strokes) {
    for (const point of points) {
      left = Math.min(left, Math.floor(point.x * 480 - width))
      right = Math.max(right, Math.ceil(point.x * 480 + width))
      top = Math.min(top, Math.floor(point.y * 320 - width))
      bottom = Math.max(bottom, Math.ceil(point.y * 320 + width))
    }
  }
  const context = surface(right - left, bottom - top)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (const { points, color, width } of strokes) {
    const first = points[0]
    if (!first) continue
    context.strokeStyle = color
    context.lineWidth = width
    context.beginPath()
    context.moveTo(480 * first.x - left, 320 * first.y - top)
    for (const point of points) context.lineTo(480 * point.x - left, 320 * point.y - top)
    context.stroke()
  }
  return context.canvas.toDataURL('image/png')
}
