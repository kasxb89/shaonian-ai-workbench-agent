/** Orthographic views of the project atlas planets. Coordinates are in units of the planet radius. */
const worlds = [
  { tilt: -18, rings: .26, deep: [5, 29, 111], gas: [24, 157, 233], ice: [164, 251, 255], storm: [-.43, 5.6, .045] },
  { tilt: 15, rings: 0, deep: [94, 28, 58], gas: [245, 122, 52], ice: [255, 223, 157], storm: [-.15, 1.8, .037] },
  { tilt: 31, rings: .38, deep: [49, 18, 108], gas: [146, 90, 224], ice: [244, 198, 255], storm: [-.57, -3.1, .086] },
  { tilt: -39, rings: 0, deep: [5, 46, 85], gas: [21, 183, 164], ice: [191, 252, 208], storm: [-.24, 0, .117] },
  { tilt: -28, rings: .19, deep: [85, 22, 86], gas: [220, 70, 133], ice: [255, 210, 203], storm: [-.29, 3.6, .06] },
  { tilt: 22, rings: 0, deep: [48, 57, 113], gas: [105, 166, 211], ice: [228, 248, 255], storm: [-.68, -2.2, .029] },
] as const

function unit(value: number) {
  return Math.min(1, Math.max(0, value))
}

function blend(a: number, b: number, weight: number) {
  return a + (b - a) * weight
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function weather(seed: string, [center, spin, wind]: readonly [number, number, number]) {
  let state = 1
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619)
  const grid = new Float32Array(16384)
  for (let i = 0; i < grid.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    grid[i] = state / 2147483648
  }

  function noise(x: number, y: number) {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const i = ix + iy * 317
    const u = smooth(x - ix)
    return blend(
      blend(grid[i & 16383] ?? 0, grid[(i + 1) & 16383] ?? 0, u),
      blend(grid[(i + 317) & 16383] ?? 0, grid[(i + 318) & 16383] ?? 0, u),
      smooth(y - iy),
    )
  }

  // Warp the latitude field around a low-pressure eye, then shear the fine cloud layers along it.
  const eye = -.32 + noise(19, 8) * .22
  const phase = noise(10, 4) * 6
  return (u: number, v: number) => {
    const dx = (u - eye) * 4.4
    const dy = (v - center) * 8
    const vortex = Math.exp(-dx * dx - dy * dy)
    const angle = spin * vortex
    const s = Math.sin(angle)
    const c = Math.cos(angle)
    const x = eye + (dx * c - dy * s) / 4.4
    const y = center + (dy * c + dx * s) / 8
    const flow = noise(4 * x, 9 * y) + .45 * noise(12 * x, 23 * y) + .19 * noise(31 * x, 55 * y)
    const w = y + wind * flow + .004 * noise(76 * x, 137 * y)
    const filaments = noise(7 * x, 80 * w) + .6 * noise(24 * x, 172 * w) + .25 * noise(108 * x, 290 * w)
    const bands = Math.sin(24 * w + phase) + .64 * Math.sin(43 * w - phase) + .34 * Math.sin(98 * w)
    return unit(.43 + .19 * bands + .16 * filaments + .13 * flow + .43 * vortex - .47 * vortex ** 12)
  }
}

// Integrate optical density along the radius so a pixel covers many thin ringlets at grazing angles.
function makeRings() {
  const sums = new Float32Array(2049)
  let total = 0
  for (let i = 1; i < sums.length; i++) {
    const r = 1 + i / 2500
    let density = 0
    if (r < 1.28) density = .26 * unit((r - 1.08) * 6)
    else if (r < 1.51) density = .73 + .21 * Math.sin(55 * r)
    else if (r < 1.55) density = .07
    else if (r < 1.67) density = .55 + .16 * Math.sin(132 * r)
    else if (r < 1.712) density = .22
    else if (r > 1.73 && r < 1.744) density = .77
    const grain = .13 * Math.sin(316 * r) + .16 * Math.sin(458 * r) + .23 * Math.sin(890 * r)
    total += unit(density * (1 + grain))
    sums[i] = total
  }
  return (radius: number, footprint: number) => {
    const center = Math.round((radius - 1) * 2500)
    const half = Math.max(1, Math.round(footprint * 1250))
    const hi = sums[Math.min(2048, center + half)] ?? total
    const lo = sums[Math.max(0, center - half)] ?? 0
    return (hi - lo) / (2 * half)
  }
}

/**
 * Draw a single transparent sprite, with the sphere occupying 56% of the canvas width.
 * @param canvas - Square canvas sized by the atlas for this view.
 * @param seed - Stable project identity for cloud detail.
 * @param variant - Palette and axial tilt, cycling through six worlds.
 * @returns After the pixel buffer is painted, or immediately if 2D drawing is unavailable.
 */
export function paintPlanet(canvas: HTMLCanvasElement, seed: string, variant: number): void {
  const size = canvas.width
  const ctx = canvas.getContext('2d')
  if (!ctx || !size) return
  const image = ctx.createImageData(size, size)
  const pixels = image.data
  const { tilt, rings, deep, gas, ice, storm } = worlds[variant % worlds.length] ?? worlds[0]
  const radius = .28 * size
  const clouds = weather(seed, storm)
  const opacity = makeRings()
  const sin = Math.sin(tilt * Math.PI / 180)
  const cos = Math.cos(tilt * Math.PI / 180)
  const opening = rings || .18
  const axis = Math.sqrt(1 - opening * opening)
  // Express the same upper-left sun in the tilted planet frame for both shadow intersections.
  const lx = -.75 * cos - .49 * sin
  const ly = .75 * sin - .49 * cos
  const lz = Math.sqrt(1 - .75 ** 2 - .49 ** 2)
  const sunHeight = lz * opening - ly * axis

  for (let row = 0; row < size; row++) {
    const py = (row + .5 - size / 2) / radius
    for (let col = 0; col < size; col++) {
      const px = (col + .5 - size / 2) / radius
      const x = cos * px + sin * py
      const y = cos * py - sin * px
      const d2 = x * x + y * y
      const ring2 = x * x + (y / opening) ** 2
      const belt = rings && ring2 > 1.02 && ring2 < 3.22 && (d2 > 1 || y > 0)
      if (d2 > 1.97 && !belt) continue
      const light = lx * x + ly * y
      let r: number = gas[0]
      let g: number = gas[1]
      let b: number = gas[2]
      let alpha = 1
      if (d2 <= 1) {
        const z = Math.sqrt(1 - d2)
        const latitude = y * axis - z * opening
        const dot = light + lz * z
        const value = clouds(x / (.64 + .36 * z), latitude)
        const shade = unit(2 * value)
        const frost = unit(2 * value - 1)
        let sunlight = unit(dot + .07) ** .72
        if (rings && latitude > 0 && dot > 0) {
          const t = latitude / sunHeight
          const shadow = Math.sqrt(1 + t * (2 * dot + t))
          if (shadow < 1.8) sunlight *= 1 - .66 * opacity(shadow, .024)
        }
        const limb = (1 - z) ** 3
        const diffuse = .081 + .95 * sunlight
        const sheen = 1.4 * limb + .42 * (1 - z) * sunlight
        const white = (90 * limb + 50 * frost ** 3) * sunlight
        r = blend(blend(deep[0], gas[0], shade), ice[0], frost) * diffuse + gas[0] * sheen + white
        g = blend(blend(deep[1], gas[1], shade), ice[1], frost) * diffuse + gas[1] * sheen + white
        b = blend(blend(deep[2], gas[2], shade), ice[2], frost) * diffuse + gas[2] * sheen + white
      } else {
        const edge = Math.sqrt(d2) - 1
        const air = Math.exp(-edge * 68)
        alpha = unit((.32 + unit(light)) * (.75 * air + .31 * Math.exp(-edge * 11)))
        r = blend(r, ice[0], air)
        g = blend(g, ice[1], air)
        b = blend(b, ice[2], air)
      }
      if (belt) {
        const orbitalRadius = Math.sqrt(ring2)
        const opacityAtPixel = opacity(orbitalRadius, Math.max(1, Math.abs(y) / (opening * opening * orbitalRadius)) / radius)
        const dot = Math.min(0, light + lz * y * axis / opening)
        const lit = .14 + .86 * unit((ring2 - dot * dot - .97) / .08)
        const sun = lit * (.88 + .18 * light + .25 * opacityAtPixel)
        const dust = unit((orbitalRadius - 1.15) * 2.4)
        alpha = opacityAtPixel + (1 - opacityAtPixel) * alpha
        const coverage = opacityAtPixel / Math.max(.0001, alpha)
        r = blend(r, blend(ice[0] * .73, 255, dust) * sun, coverage)
        g = blend(g, blend(ice[1] * .82, 225, dust) * sun, coverage)
        b = blend(b, blend(ice[2], 199, dust) * sun, coverage)
      }
      const i = (row * size + col) * 4
      pixels[i] = r
      pixels[i + 1] = g
      pixels[i + 2] = b
      pixels[i + 3] = alpha * 255
    }
  }
  ctx.putImageData(image, 0, 0)
}
