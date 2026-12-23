/** Blank-home backdrop: drifting aurora orbs, twinkling stars, and an occasional shooting star. */
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import type { HeroFrameOwnerProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import css from './WorkbenchHome.module.css'

const ORB_COLORS = ['#6C8CFF', '#9B7BFF', '#FF8DC2', '#5FE0CF', '#FFC46B'] as const
const STAR_COLORS = ['#7C8CFF', '#F4A8D0', '#F7C873', '#6FD8FF'] as const

interface Orb { readonly x: number; readonly y: number; readonly r: number; readonly phase: number; readonly speed: number; readonly color: string }
interface Star { readonly x: number; readonly y: number; readonly r: number; readonly phase: number; readonly speed: number; readonly color: string }

function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function buildOrbs(): readonly Orb[] {
  const random = seededRandom(20261224)
  return ORB_COLORS.map((color, index): Orb => ({
    x: random(),
    y: random(),
    r: 0.34 + random() * 0.18,
    phase: index * 1.7 + random(),
    speed: 0.00006 + random() * 0.00006,
    color,
  }))
}

function buildStars(): readonly Star[] {
  const random = seededRandom(97531)
  return Array.from({ length: 56 }, (_, index): Star => ({
    x: random(),
    y: random(),
    r: 0.7 + random() * 1.4,
    phase: index * 0.9 + random() * 3,
    speed: 0.4 + random() * 0.9,
    color: STAR_COLORS[index % STAR_COLORS.length] as string,
  }))
}

function isDarkTheme(): boolean {
  return document.body.hasAttribute('data-ds-dark-theme')
}

function drawScene(ctx: CanvasRenderingContext2D, width: number, height: number, timeMs: number): void {
  const time = timeMs / 1000
  const dark = isDarkTheme()
  ctx.clearRect(0, 0, width, height)
  const longest = Math.max(width, height)
  for (const orb of buildOrbsCache) {
    const cx = orb.x * width + Math.sin(time * 0.09 + orb.phase) * width * 0.05
    const cy = orb.y * height + Math.cos(time * 0.07 + orb.phase * 1.3) * height * 0.05
    const radius = orb.r * longest
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
    const alpha = dark ? 0.30 : 0.20
    gradient.addColorStop(0, `${orb.color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`)
    gradient.addColorStop(0.55, `${orb.color}${Math.round(alpha * 0.35 * 255).toString(16).padStart(2, '0')}`)
    gradient.addColorStop(1, `${orb.color}00`)
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const star of starCache) {
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase))
    ctx.globalAlpha = (dark ? 0.85 : 0.55) * twinkle
    ctx.fillStyle = star.color
    ctx.beginPath()
    ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  // A shooting star crosses the upper sky on a fixed cadence.
  const cycle = 9000
  const local = timeMs % cycle
  if (local < 1300) {
    const progress = local / 1300
    const startX = width * 0.72 + progress * width * 0.22
    const startY = height * 0.08 + progress * height * 0.18
    const tailX = startX - 90
    const tailY = startY - 64
    const gradient = ctx.createLinearGradient(startX, startY, tailX, tailY)
    gradient.addColorStop(0, `rgba(255, 232, 170, ${(0.9 * (1 - progress)).toFixed(3)})`)
    gradient.addColorStop(1, 'rgba(255, 232, 170, 0)')
    ctx.strokeStyle = gradient
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.lineTo(tailX, tailY)
    ctx.stroke()
  }
}

let orbBuild: readonly Orb[] | undefined
let starBuild: readonly Star[] | undefined
const buildOrbsCache: readonly Orb[] = (orbBuild ??= buildOrbs())
const starCache: readonly Star[] = (starBuild ??= buildStars())

/**
 * Frame-layer backdrop for the blank home. Wraps the Conversation scroll body
 * without changing its layout and paints the animated scene at negative z-index.
 * @param props - the hero flag and wrapped children.
 * @returns the layout-neutral frame.
 */
export function WorkbenchBackdrop({ hero, children }: HeroFrameOwnerProps & { readonly children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const setCanvas = useCallback((canvas: HTMLCanvasElement | null) => { canvasRef.current = canvas }, [])
  useEffect(() => {
    if (!hero) return
    const canvas = canvasRef.current
    if (canvas === null) return
    const ctx = canvas.getContext('2d')
    if (ctx === null) return
    let width = 0
    let height = 0
    const resize = (): void => {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(() => { resize() })
    observer.observe(canvas)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      drawScene(ctx, width, height, 0)
      return () => { observer.disconnect() }
    }
    let frame = 0
    const tick = (time: number): void => {
      drawScene(ctx, width, height, time)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [hero])
  return (
    <div className={css.frameLayer}>
      {hero && <canvas ref={setCanvas} className={css.backdrop} aria-hidden="true" />}
      {children}
    </div>
  )
}
