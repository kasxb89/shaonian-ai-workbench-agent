// @vitest-environment jsdom
/** Check print coordinates and the distinction between draft and published certificates. */
import { expect, it, vi } from 'vitest'
import { drawCreationCertificate } from '../src/client/creation-certificate.ts'

function page() {
  const canvas = document.createElement('canvas')
  const template = document.createElement('img')
  const qr = document.createElement('canvas')
  const ink = { addColorStop: vi.fn() }
  const text: { value: string; x: number; y: number; width: number; size: number }[] = []
  const ctx = {
    save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), drawImage: vi.fn(),
    font: '', textAlign: '', textBaseline: '', fillStyle: '', globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true,
    createLinearGradient: vi.fn(() => ink),
    fillRect: vi.fn(),
    measureText(value: string) {
      return { width: Array.from(value).length * Number.parseFloat(this.font.split(' ')[1] ?? '') }
    },
    fillText(value: string, x: number, y: number) {
      text.push({ value, x, y, width: this.measureText(value).width, size: Number.parseFloat(this.font.split(' ')[1] ?? '') })
    },
  }
  Object.defineProperty(canvas, 'getContext', { value: () => ctx })
  return { canvas, template, qr, ctx, text, ink }
}

it('keeps the draft at print size with both QR boxes and the date empty', () => {
  const { canvas, template, ctx, text } = page()
  drawCreationCertificate(canvas, template, { student: '  ', title: '  星空漫游  ' })
  expect([canvas.width, canvas.height]).toEqual([2560, 3624])
  expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
  expect(ctx.drawImage.mock.calls).toEqual([[template, 0, 0, 1280, 1812]])
  expect(ctx.textAlign).toBe('center')
  expect(text).toEqual([{ value: '星空漫游', x: 640, y: 1122, width: 144, size: 36 }])
  expect(ctx.fillRect).not.toHaveBeenCalled()
})

it('places the name and local publication date on their lines and tints only the project code', () => {
  const { canvas, template, qr, ctx, text, ink } = page()
  const publishedAt = new Date(2026, 1, 3, 0, 5).getTime()
  drawCreationCertificate(canvas, template, { student: ' 小星 ', title: '星空', publishedAt, qr })
  expect(text).toMatchObject([
    { value: '小星', x: 626.5, y: 964 },
    { value: '星空', x: 640, y: 1122 },
    { value: '2026.02.03', x: 902, y: 1366 },
  ])
  expect(ctx.drawImage.mock.calls).toEqual([[template, 0, 0, 1280, 1812], [qr, 111.5, 1519, 162, 162]])
  expect(ctx.imageSmoothingEnabled).toBe(false)
  expect(ctx.globalCompositeOperation).toBe('lighten')
  expect(ctx.fillStyle).toBe(ink)
  expect(ink.addColorStop).toHaveBeenCalledTimes(3)
  expect(ctx.fillRect.mock.calls).toEqual([[111.5, 1519, 162, 162]])
  expect(ctx.restore).toHaveBeenCalledOnce()
})

it('fits a twelve-character name and keeps every title character in two balanced lines', () => {
  const { canvas, template, text } = page()
  const student = '星光'.repeat(6)
  const title = '星空旅行'.repeat(8)
  drawCreationCertificate(canvas, template, { student, title })
  expect(text).toHaveLength(3)
  expect(text[0]?.value).toBe(student)
  expect(text[0]?.width).toBeLessThanOrEqual(286)
  expect(text.slice(1).map(line => line.value).join('')).toBe(title)
  expect(text.slice(1)).toMatchObject([{ x: 640, y: 1087, width: 448 }, { x: 640, y: 1124, width: 448 }])
})

it('reports unavailable drawing support instead of exporting a blank page', () => {
  const canvas = document.createElement('canvas')
  Object.defineProperty(canvas, 'getContext', { value: () => null })
  expect(() => { drawCreationCertificate(canvas, document.createElement('img'), { student: '小星', title: '星空' }) })
    .toThrow(DOMException)
})
