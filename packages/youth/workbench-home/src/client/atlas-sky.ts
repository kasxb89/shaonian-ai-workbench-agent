/** Static deep sky for the project atlas. The same stars frame every visit. */

function noiseField() {
  let seed = 3791
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const grid = Float32Array.from({ length: 65536 }, () => random() * 2 - 1)
  function noise(x: number, y: number) {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const u = (x - i) ** 2 * (3 - 2 * (x - i))
    const v = (y - j) ** 2 * (3 - 2 * (y - j))
    const k = i + j * 256
    const a = (grid[k & 65535] ?? 0) * (1 - u) + (grid[(k + 1) & 65535] ?? 0) * u
    const b = (grid[(k + 256) & 65535] ?? 0) * (1 - u) + (grid[(k + 257) & 65535] ?? 0) * u
    return a * (1 - v) + b * v
  }
  // Rotate the finer layers to hide the sample grid along the edges of the clouds.
  function turbulence(x: number, y: number) {
    let density = 0
    let weight = .48
    for (let layer = 0; layer < 6; layer++) {
      density += noise(x, y) * weight
      const nextX = 1.7 * x - 1.2 * y
      y = 1.2 * x + 1.7 * y
      x = nextX
      weight *= .65
    }
    return density
  }
  return { random, noise, turbulence }
}

function galaxy(x: number) {
  return .91 - 1.06 * x
}

function nebula(context: CanvasRenderingContext2D, field: ReturnType<typeof noiseField>) {
  const { width, height } = context.canvas
  const layer = document.createElement('canvas')
  const scale = Math.min(1, 760 / Math.max(width, height))
  layer.width = Math.ceil(width * scale)
  layer.height = Math.ceil(height * scale)
  const buffer = layer.getContext('2d')
  if (!buffer) return
  const image = buffer.createImageData(layer.width, layer.height)
  let offset = 0
  for (let row = 0; row < layer.height; row++) {
    const y = row / layer.height
    for (let column = 0; column < layer.width; column++) {
      const x = column / layer.width
      const u = 9 * x
      const v = 5 * y
      const drift = field.noise(u * .64 + 12, v * .64)
      const tint = field.noise(u * .55, v * .55 + 21)
      const depth = y - galaxy(x) + .105 * drift
      const haze = (19 + 9 * tint) / (1 + 24 * depth * depth)
      let light = 0
      if (Math.abs(depth) < .46) {
        const gas = field.turbulence(u + drift, v + tint)
        const dust = field.turbulence(u * 2.4 + gas, v * 2.4 + 18)
        const band = depth + .13 * gas
        const lane = band - .15 * dust - .022
        const glow = 55 / (1 + 84 * band * band) + 95 / (1 + 510 * band * band)
        const transmission = 1 - .9 / (1 + 4100 * lane * lane)
        const fade = Math.min(1, (.46 - Math.abs(depth)) * 6)
        light = glow * transmission * fade * Math.max(0, .61 + .99 * gas + .28 * dust)
      }
      const cyan = Math.min(1, Math.max(0, .52 + tint + .3 * drift))
      image.data[offset++] = 3 + .25 * haze + light * (.6 - cyan * .4)
      image.data[offset++] = 8 + .38 * haze + light * (.33 + cyan * .32)
      image.data[offset++] = 22 + haze + light
      image.data[offset++] = 255
    }
  }
  buffer.putImageData(image, 0, 0)
  context.drawImage(layer, 0, 0, width, height)
}

function flare(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  const glow = context.createRadialGradient(x, y, 0, x, y, radius)
  glow.addColorStop(0, '#ffffff')
  glow.addColorStop(.07, '#b0ddffb0')
  glow.addColorStop(.22, '#699dff47')
  glow.addColorStop(1, '#4863fc00')
  context.fillStyle = glow
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
  context.beginPath()
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    context.lineTo(x + .75 * dx - .75 * dy, y + .75 * dy + .75 * dx)
    context.lineTo(x - .55 * radius * dy, y + .55 * radius * dx)
  }
  context.fillStyle = '#e1f1ffbb'
  context.fill()
}

/**
 * Paint diffuse gas at a bounded resolution and resolve individual stars at canvas resolution.
 * @param canvas - Background with its backing dimensions set by the atlas.
 */
export function paintSky(canvas: HTMLCanvasElement): void {
  const { width, height } = canvas
  if (!width || !height) return
  const context = canvas.getContext('2d')
  if (!context) return
  const field = noiseField()
  const { random } = field
  context.save()
  context.fillStyle = '#030816'
  context.fillRect(0, 0, width, height)
  nebula(context, field)
  context.globalCompositeOperation = 'lighter'
  const count = Math.min(9000, width * height / 215)
  for (let i = 0; i < count; i++) {
    const u = random()
    const x = u * width
    let y = random()
    if (i % 2) y = galaxy(u) + (y + random() + random() - 1.5) * .23
    const brightness = random() ** 5
    const size = .55 + 1.12 * brightness
    context.globalAlpha = .25 + .64 * brightness
    context.fillStyle = i % 9 ? '#abcaff' : '#ffdeb8'
    context.fillRect(x, y * height, size, size)
    if (brightness > .986) flare(context, x + size / 2, y * height + size / 2, 6 + 16 * random())
  }
  context.restore()
}
