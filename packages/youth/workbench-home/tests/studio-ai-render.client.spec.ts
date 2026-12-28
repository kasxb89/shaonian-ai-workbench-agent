// @vitest-environment jsdom
/** Exercise model data conversion without network services, audio hardware or a live browser. */
import { afterEach, expect, it, vi } from 'vitest'
import { renderGeneratedAsset } from '../src/client/studio-ai-render.ts'
import { motionPoints, parseStudioAsset } from '../src/client/studio-assets.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function drawingSurface(painted: number) {
  const decoded: string[] = []
  vi.stubGlobal('Image', class {
    src = ''
    decode() {
      decoded.push(decodeURIComponent(this.src.slice(this.src.indexOf(',') + 1)))
      return Promise.resolve()
    }
  })
  const canvas = document.createElement('canvas')
  const drawImage = vi.fn()
  const getImageData = () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4).fill(255, 0, painted * 4) })
  Object.defineProperty(canvas, 'getContext', { value: () => ({ drawImage, getImageData }) })
  vi.spyOn(canvas, 'toDataURL').mockImplementation((type = 'image/png') => 'data:' + type + ';base64,YQ==')
  const factory: { createElement: (tag: 'canvas') => HTMLCanvasElement } = document
  vi.spyOn(factory, 'createElement').mockReturnValue(canvas)
  return { canvas, decoded, drawImage }
}

it('rebuilds the character drawing before decoding and stores just the transparent raster', async () => {
  const { canvas, decoded, drawImage } = drawingSurface(5000)
  const source = '<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><!--sketch-->'
    + '<g transform="translate(30, 10) rotate(-5 50 50)" fill="#ff4"><circle cx="30" cy="50" r="25"/>'
    + '<path d="M 10 50 Q30 80 50 50Z" fill="none" stroke="#203040" stroke-width="4"/></g></svg>'
  const hero = await renderGeneratedAsset('image', ' 橙子 ', source)
  expect(hero).toMatchObject({ kind: 'image', name: '橙子', data: 'data:image/png;base64,YQ==' })
  expect(decoded[0]).toContain('viewBox="0 0 128 128"')
  expect(decoded[0]).toContain('fill="#ff4"')
  expect(decoded[0]).not.toContain('sketch')
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 512, 512)
  expect([canvas.width, canvas.height]).toEqual([512, 512])
})

it('exports a full-stage backdrop and rejects a solid background on an actor', async () => {
  const { canvas, decoded } = drawingSurface(1024 * 640)
  const source = '<svg><rect width="100%" height="100%" fill="#87CEEB"/><polygon points="0,640 220,140 380,640"/></svg>'
  const scene = await renderGeneratedAsset('scene', '大山', source)
  expect(scene.data).toBe('data:image/webp;base64,YQ==')
  expect(decoded[0]).toContain('viewBox="0 0 1024 640"')
  expect([canvas.width, canvas.height]).toEqual([1024, 640])
  await expect(renderGeneratedAsset('image', '大山', source)).rejects.toThrow()
})

it('rejects empty or incomplete output after drawing', async () => {
  drawingSurface(0)
  for (const kind of ['image', 'scene'] as const) {
    await expect(renderGeneratedAsset(kind, '空白', '<svg><circle r="0"/></svg>')).rejects.toThrow()
  }
})

it('rejects unsupported XML, references, executable markup and unbounded geometry before decoding', async () => {
  const { decoded } = drawingSurface(1000)
  for (const xml of [
    '<svg/>', '<svg><circle></svg>', '<!DOCTYPE svg><svg><circle/></svg>', '<svg><script/></svg>',
    '<svg><use href="#test"/></svg>', '<svg><foreignObject/></svg>', '<svg><image href="https://example.com"/></svg>',
    '<svg><path d="M0 0 L2 2" style="fill:red"/></svg>', '<svg><rect fill="url(#mask)"/></svg>',
    '<svg><g onload="alert(1)"><circle/></g></svg>', '<svg><circle><animate/></circle></svg>',
    '<svg><path d="M0 0 X2 4"/></svg>', '<svg><circle r="1e999"/></svg>', '<svg viewBox="0 0 0 0"><rect/></svg>',
    '<svg><rect transform="url(test)"/></svg>', '<svg xmlns="urn:other"><circle/></svg>',
    '<svg>' + '<g>'.repeat(18) + '<circle/>' + '</g>'.repeat(18) + '</svg>',
    '<svg>' + '<circle/>'.repeat(401) + '</svg>', '<svg><!--' + '雪'.repeat(24_000) + '--><circle/></svg>',
  ]) await expect(renderGeneratedAsset('image', '雪人', xml)).rejects.toThrow()
  expect(decoded).toEqual([])
})

it('samples a curved motion at constant speed, retaining both endpoints', async () => {
  const asset = await renderGeneratedAsset('path', '跃起', '[[0,80],[0,80],[35,30],[68,20],[100,65]]')
  const points = motionPoints(asset.data)
  expect(points.length).toBeGreaterThan(64)
  expect(points[0]).toEqual({ x: 0, y: .8 })
  expect(points.at(-1)).toEqual({ x: 1, y: .65 })
  const distances = points.slice(1).map(({ x, y }, i) => Math.hypot(x - (points[i]?.x ?? 0), y - (points[i]?.y ?? 0)))
  expect(Math.max(...distances) / Math.min(...distances)).toBeLessThan(1.1)
  expect(parseStudioAsset(asset)).toEqual(asset)
})

it('refuses invalid paths or names instead of substituting other motions', async () => {
  for (const text of ['[]', 'null', '[[2,0],[2,0]]', '[[0,0],[101,0]]', '[[2,3],["4",2]]', '[[1,0],[-2,0]]']) {
    await expect(renderGeneratedAsset('path', '移动', text)).rejects.toThrow()
  }
  await expect(renderGeneratedAsset('path', ' ', '[[0,0],[100,100]]')).rejects.toThrow()
})

it('mixes effect layers into bounded 24kHz mono PCM with leading silence and no edge clicks', async () => {
  const layers = ['sine', 'square', 'triangle', 'sawtooth', 'noise'].map(wave => [wave, 20, 2980, 8000, 40, 1])
  const effect = await renderGeneratedAsset('audio', '飞过', JSON.stringify(layers))
  expect(parseStudioAsset(effect)).toEqual(effect)
  expect(effect.data).toMatch(/^data:audio\/wav;base64,/)
  const binary = atob(effect.data.slice(effect.data.indexOf(',') + 1))
  expect(binary.slice(0, 4)).toBe('RIFF')
  expect(binary.slice(8, 16)).toBe('WAVEfmt ')
  expect(binary.slice(36, 40)).toBe('data')
  const view = new DataView(Uint8Array.from(binary, ch => ch.charCodeAt(0)).buffer)
  expect(view.getUint32(4, true)).toBe(binary.length - 8)
  expect(view.getUint16(22, true)).toBe(1)
  expect(view.getUint32(24, true)).toBe(24_000)
  expect(view.getUint16(34, true)).toBe(16)
  expect(view.getUint32(40, true)).toBe(144_000)
  const pcm = new Int16Array(view.buffer, 44)
  expect(pcm.slice(0, 481).every(value => value === 0)).toBe(true)
  expect(pcm.at(-1)).toBe(0)
  expect(pcm.some(value => Math.abs(value) > 1000)).toBe(true)
  expect(pcm.every(value => Math.abs(value) <= 26214)).toBe(true)
})

it('rejects silent or unsupported effects and invalid layer limits', async () => {
  for (const value of [
    [], Array.from({ length: 25 }, () => ['noise', 10, 20, 50, 60, 1]),
    [['sine', 0, 120, 300, 200, 0]], [['unknown', 0, 20, 50, 50, 1]], [['square', 2990, 11, 20, 20, 1]],
    [['sine', 0, 100, 200, 400, 2]], [['sine', 0, 100, 10, 400, 1]], [['sine', 0, 5, 20, 400, 1]],
    [['triangle', -1, 100, 220, 200, 1]], [['noise', 0, 200, 500, 10001, 1]], [['sine', 0, 100, '20', 500, 1]],
  ]) await expect(renderGeneratedAsset('audio', '弹起', JSON.stringify(value))).rejects.toThrow()
})
