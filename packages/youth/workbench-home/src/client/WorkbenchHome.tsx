/** Workbench home occupants: the direction-card dock, the brand headline, and the brand mark. */
import { useState, type CSSProperties } from 'react'
import type { HeroBrandMarkOwnerProps, InputZone } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { WORKBENCH_DIRECTIONS, type WorkbenchDirection } from './directions.ts'
import css from './WorkbenchHome.module.css'

/** Business share injected into the directions dock. */
export interface DirectionsDockInjected {
  /** Select the direction preset for this session and seed the composer opener; resolves to an error message or null. */
  readonly chooseDirection: (preset: string, opener: string) => Promise<string | null>
}

/** Props: the owner's session snapshot plus the injected choice action. */
export interface DirectionsDockProps {
  /** Owner point-in-time session snapshot; cards render only while it is blank. */
  readonly session: InputZone['session']
  /** Select a direction preset and seed the opener. */
  readonly chooseDirection: DirectionsDockInjected['chooseDirection']
}

function accentStyle(direction: WorkbenchDirection): CSSProperties {
  return { '--wb-accent': direction.accent } as CSSProperties
}

/**
 * Direction cards above the composer on a blank session. Choosing a card
 * selects that direction's agent preset and seeds the opener text.
 * @param props - the session snapshot and the injected choice action.
 * @returns the direction grid, or null once the session has started.
 */
export function DirectionsDock({ session, chooseDirection }: DirectionsDockProps) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!session.blank) return null
  const pick = (direction: WorkbenchDirection): void => {
    if (pendingId !== null) return
    setPendingId(direction.id)
    setError(null)
    void chooseDirection(direction.preset, direction.opener).then(
      (message) => {
        setPendingId(null)
        setError(message)
      },
      (cause: unknown) => {
        setPendingId(null)
        setError(cause instanceof Error ? cause.message : '切换方向失败，请再试一次')
      },
    )
  }
  return (
    <section className={css.root} aria-label="创作方向">
      <p className={css.tagline}>选一个方向，说出你的想法 —— AI 老师陪你把作品做出来</p>
      <div className={css.grid}>
        {WORKBENCH_DIRECTIONS.map((direction) => (
          <button
            key={direction.id}
            type="button"
            className={css.card}
            style={accentStyle(direction)}
            disabled={pendingId !== null}
            aria-label={`${direction.title}：${direction.subtitle}`}
            onClick={() => { pick(direction) }}
          >
            <span className={css.icon}><direction.Icon size={20} /></span>
            <span className={css.text}>
              <span className={css.title}>{direction.title}</span>
              <span className={css.subtitle}>{direction.subtitle}</span>
            </span>
          </button>
        ))}
      </div>
      {error !== null && <p role="alert" className={css.error}>{error}</p>}
      <p className={css.hint}>没想好做什么也可以，直接在下面告诉我想做什么</p>
    </section>
  )
}

/**
 * Brand headline for the standalone blank home.
 * @returns the workbench title with the brand gradient.
 */
export function WorkbenchHeadline() {
  return (
    <span
      className={css.headline}
      style={{ backgroundImage: 'linear-gradient(95deg, #4F6BFF 0%, #7C5CFF 45%, #E5489B 100%)' }}
    >
      少年 AI 工作台
    </span>
  )
}

/**
 * Brand mark for the standalone blank home, replacing the default fish.
 * @param props - the owner-requested square edge size.
 * @returns a rounded gradient tile with a sparkle.
 */
export function WorkbenchBrandMark({ size }: HeroBrandMarkOwnerProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label="少年 AI 工作台">
      <defs>
        <linearGradient id="wb-mark-gradient" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4F6BFF" />
          <stop offset="0.5" stopColor="#7C5CFF" />
          <stop offset="1" stopColor="#E5489B" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="34" height="34" rx="10" fill="url(#wb-mark-gradient)" />
      <path
        d="M17.5 7.6l2.3 5.9 5.9 2.3-5.9 2.3-2.3 5.9-2.9-5.9-5.9-2.3 5.9-2.3z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      <circle cx="26.6" cy="9.4" r="1.7" fill="#FFD75E" />
      <circle cx="9.8" cy="25.6" r="1.2" fill="#FFFFFF" fillOpacity="0.85" />
    </svg>
  )
}
