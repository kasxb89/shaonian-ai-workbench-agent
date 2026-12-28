/** The interactive sky is a view of saved works. Camera movements never change work files. */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconEyeOffOutlineRegular, IconEyeOutlineRegular, IconGoalOutlineRegular, IconPlusOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkCard } from './works-store.ts'
import { paintPlanet } from './atlas-planet.ts'
import { paintSky } from './atlas-sky.ts'
import css from './AtlasSpace.module.css'

type Locale = PropsLocale<'workbench'>
type SpaceProps = Locale & {
  group: readonly WorkCard[]
  active: WorkCard | undefined
  picks: readonly WorkCard[] | null
  appearance: (work: WorkCard) => number
  choose: (work: WorkCard) => void
}

/** @returns A stationary sky that only repaints after a change in the available space. */
export function AtlasSky() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    if (!surface || typeof ResizeObserver === 'undefined') return
    let timer: number | undefined
    const draw = () => {
      const { clientWidth: width, clientHeight: height } = surface
      if (!width || !height) return
      const scale = Math.min(window.devicePixelRatio, 2048 / width, 1280 / height)
      surface.width = Math.round(width * scale)
      surface.height = Math.round(height * scale)
      paintSky(surface)
    }
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer)
      timer = window.setTimeout(draw, 100)
    })
    observer.observe(surface)
    return () => { observer.disconnect(); window.clearTimeout(timer) }
  }, [])
  return <canvas ref={canvas} className={css.sky} aria-hidden="true" />
}

/**
 * @param props - Stable work identity, appearance and render resolution.
 * @returns A transparent planet with a ring and atmosphere where applicable.
 */
export function AtlasGlobe({ seed, variant, large }: { seed: string; variant: number; large: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    if (!surface || !surface.clientWidth) return
    const size = large ? 768 : 226
    surface.width = surface.height = size
    paintPlanet(surface, seed, variant)
  }, [seed, variant, large])
  return <canvas ref={canvas} className={css.globe} aria-hidden="true" />
}

function Orbits() {
  return (
    <svg className={css.orbits} viewBox="0 0 1000 700" preserveAspectRatio="none" aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="1">
        <ellipse cx="500" cy="330" rx="650" ry="266" transform="rotate(-19 500 330)" />
        <ellipse cx="500" cy="330" rx="697" ry="284" transform="rotate(-19 500 330)" strokeDasharray="3 9" />
        <ellipse cx="500" cy="330" rx="470" ry="230" transform="rotate(21 500 330)" opacity=".5" />
        <ellipse cx="500" cy="330" rx="384" ry="303" strokeDasharray="2 8" opacity=".66" />
      </g>
      <g fill="currentColor">
        <circle cx="21" cy="313" r="3" /><circle cx="873" cy="260" r="3" />
      </g>
    </svg>
  )
}

const overview = { x: 0, y: 0, zoom: 1 }
const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value))

/**
 * Keep the selected world central. The other worlds keep stable, keyboard-accessible buttons.
 * @param props - Visible works, focus, optional ordered fusion picks and local appearance.
 * @returns A bounded, pannable view with an always reachable reset control.
 */
export function AtlasSpace({ group, active, picks, appearance, choose, t }: SpaceProps) {
  const [camera, setCamera] = useState(overview)
  const [lines, setLines] = useState(true)
  const drag = useRef<{ id: number; left: number; top: number } | undefined>(undefined)
  const [dragging, setDragging] = useState(false)
  const selected = active ? group.indexOf(active) : 0
  const reset = () => { setCamera(overview) }
  const zoom = (delta: number) => {
    setCamera(view => ({ ...view, zoom: Math.max(.6, Math.min(1.8, Math.round((view.zoom + delta) * 10) / 10)) }))
  }
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary || (event.target instanceof Element && event.target.closest('button'))) return
    drag.current = { id: event.pointerId, left: event.clientX - camera.x, top: event.clientY - camera.y }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  const pan = (event: PointerEvent<HTMLDivElement>) => {
    const point = drag.current
    if (!point || point.id !== event.pointerId) return
    const x = limit(event.clientX - point.left, event.currentTarget.clientWidth * .42)
    const y = limit(event.clientY - point.top, event.currentTarget.clientHeight * .42)
    setCamera(view => ({ ...view, x, y }))
  }
  return (
    <div className={css.space}>
      <div className={css.field} onPointerDown={start} onPointerMove={pan}
        onLostPointerCapture={() => { drag.current = undefined; setDragging(false) }} data-dragging={dragging}>
        <div className={css.worlds} style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}>
          {lines && <Orbits />}
          {group.length === 0 && <div className={css.body} data-slot="0"><AtlasGlobe seed="studio" variant={0} large /></div>}
          {group.length <= 1 && lines && <>
            <span className={css.moon} aria-hidden="true"><AtlasGlobe seed="west" variant={1} large={false} /></span>
            <span className={css.moon} aria-hidden="true"><AtlasGlobe seed="east" variant={5} large={false} /></span>
          </>}
          {group.map((item, index) => {
            const slot = index === selected ? 0 : index === 0 ? selected : index
            const rank = picks?.indexOf(item) ?? -1
            const label = t(picks ? 'planet.choose' : item === active ? 'planet.visit' : 'planet.focus', { title: item.title })
            return (
              <button type="button" className={css.body} key={item.folder} data-slot={slot} data-picked={rank >= 0}
                aria-label={label} aria-pressed={picks ? rank >= 0 : item === active}
                disabled={picks?.length === 2 && rank < 0} title={item.title}
                onFocus={(event) => { if (camera !== overview && event.currentTarget.matches(':focus-visible')) reset() }}
                onClick={() => { reset(); choose(item) }}>
                <AtlasGlobe seed={item.folder} variant={appearance(item)} large={slot === 0} />
                <span className={css.label}>
                  {rank >= 0 && <span className={css.rank}>{t('planet.order', { index: rank + 1 })}</span>}
                  <span>{item.title}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <div className={css.controls}>
        <div className={css.zoom} role="group" aria-label={t('planet.zoom')}>
          <button type="button" onClick={() => { zoom(-.2) }} disabled={camera.zoom <= .6}
            title={t('planet.out')} aria-label={t('planet.out')}><span className={css.minus} /></button>
          <output>{Math.round(camera.zoom * 100)}%</output>
          <button type="button" onClick={() => { zoom(.2) }} disabled={camera.zoom >= 1.8}
            title={t('planet.in')} aria-label={t('planet.in')}><IconPlusOutlineMedium size={18} /></button>
          <button type="button" onClick={reset} title={t('planet.reset')} aria-label={t('planet.reset')}>
            <IconGoalOutlineRegular size={20} />
          </button>
        </div>
        <button type="button" className={css.toggle} onClick={() => { setLines(!lines) }} aria-pressed={lines}>
          {lines ? <IconEyeOutlineRegular size={19} /> : <IconEyeOffOutlineRegular size={19} />}
          {t('planet.lines')}
        </button>
      </div>
    </div>
  )
}
