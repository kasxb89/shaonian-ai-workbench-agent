/** Print and preview share the original 1280 × 1812 template coordinates. */
const WIDTH = 1280
const HEIGHT = 1812
const SCALE = 2
const TITLE_WIDTH = 536
const TYPEFACE = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'

function lettering(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number): void {
  if (!text) return
  ctx.font = `500 ${size}px ${TYPEFACE}`
  const measured = ctx.measureText(text).width
  if (measured > width) ctx.font = `500 ${size * width / measured}px ${TYPEFACE}`
  ctx.fillText(text, x, y, width)
}

/** Keep the title between the printed brackets, balancing long lines without splitting a grapheme. */
function drawTitle(ctx: CanvasRenderingContext2D, title: string): void {
  ctx.font = `500 26px ${TYPEFACE}`
  const width = ctx.measureText(title).width
  if (width <= TITLE_WIDTH) {
    lettering(ctx, title, 640, 1122, TITLE_WIDTH, 36)
    return
  }
  const graphemes = new Intl.Segmenter('zh', { granularity: 'grapheme' })
  let split = 0
  let best = width
  for (const { index } of graphemes.segment(title)) {
    const difference = Math.abs(ctx.measureText(title.slice(0, index)).width - width / 2)
    if (difference > best) break
    best = difference
    split = index
  }
  lettering(ctx, title.slice(0, split).trimEnd(), 640, 1087, TITLE_WIDTH, 28)
  lettering(ctx, title.slice(split).trimStart(), 640, 1124, TITLE_WIDTH, 28)
}

function drawCode(ctx: CanvasRenderingContext2D, qr: HTMLCanvasElement): void {
  const x = 111.5
  const y = 1519
  const side = 162
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr, x, y, side, side)
  // Lighten replaces black modules with ink and leaves the white quiet zone intact.
  const ink = ctx.createLinearGradient(x, y, x + side, y + side)
  ink.addColorStop(0, '#10255e')
  ink.addColorStop(0.55, '#1642ac')
  ink.addColorStop(1, '#382486')
  ctx.globalCompositeOperation = 'lighten'
  ctx.fillStyle = ink
  ctx.fillRect(x, y, side, side)
}

/**
 * Draw a double-resolution certificate, leaving unpublished fields and the campus box blank.
 * @param canvas - Dedicated preview and PNG export surface.
 * @param template - Decoded certificate artwork.
 * @param data - Local display names, publication time in milliseconds and a rendered black-on-white
 * QR code with a four-module margin for the verified project link.
 * @throws A DOM exception if the browser cannot draw the certificate.
 */
export function drawCreationCertificate(
  canvas: HTMLCanvasElement,
  template: HTMLImageElement,
  data: { student: string; title: string; publishedAt?: number; qr?: HTMLCanvasElement },
): void {
  if (canvas.width !== WIDTH * SCALE) canvas.width = WIDTH * SCALE
  if (canvas.height !== HEIGHT * SCALE) canvas.height = HEIGHT * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new DOMException('Canvas 2D unavailable', 'NotSupportedError')
  ctx.save()
  try {
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    ctx.drawImage(template, 0, 0, WIDTH, HEIGHT)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#173775'
    lettering(ctx, data.student.trim(), 626.5, 964, 286, 36)
    drawTitle(ctx, data.title.trim())
    if (data.publishedAt !== undefined) {
      const date = new Date(data.publishedAt)
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      lettering(ctx, `${date.getFullYear()}.${month}.${day}`, 902, 1366, 186, 24)
    }
    if (data.qr) drawCode(ctx, data.qr)
  } finally {
    ctx.restore()
  }
}
