/** Self-contained picture book, flight, painting, tap and 3D scenes. */
import { useId, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './ArtExamples.module.css'

type Locale = PropsLocale<'workbench'>
const pages = ['arts.letter', 'arts.reach', 'arts.boat', 'arts.reply'] as const

function Forest({ t }: Locale) {
  const [page, setPage] = useState<typeof pages[number]>(pages[0])
  const index = pages.indexOf(page)
  const next = pages[index + 1]
  const previous = pages[index - 1]
  const hill = page === 'arts.reach'
  const lake = page === 'arts.boat' || page === 'arts.reply'
  const reply = page === 'arts.reply'

  return (
    <>
      <div className={css.forest}>
        <svg key={page} aria-hidden="true" viewBox="0 0 400 216" className={css.picture}>
          <g fill="#ffe8a1">
            <circle cx="287" cy="57" r="36" opacity=".12" />
            <circle cx="287" cy="57" r="26" />
            <path d="M79 31h2v10h-2zm-4 4h10v2H75zm118 8h2v8h-2zm-3 3h8v2h-8zm151 6h2v8h-2zm-3 3h8v2h-8z" />
            <path d="M-840 83H1250" stroke="#fff" strokeDasharray="2 53 1 72" />
          </g>
          <path fill="#487778" d="M-1500 146H0L87 74 153 129 221 98 262 127 344 74 416 136H1800V480H-1500Z" />
          <g fill="#1c5459">
            {[-280, -213, -136, -59, 5, 53, 214, 241, 326, 372, 424, 489, 555, 614, 694].map(x => (
              <path key={x} transform={`translate(${x} ${27 + (x % 67)})`} d="M0 0l-29 63h11l-27 53h39v60H6v-60h39L18 63h11Z" />
            ))}
          </g>
          {lake && (
            <>
              <path fill="#29617a" d="M-1600 137H1800V800H-1600Z" />
              <path stroke="#91c0b5" strokeWidth="2" d="M211 143h31m64 5h28m26 36h50m-236 22h33m98-4h33" />
              <ellipse fill="#ffdb88" cx="287" cy="171" rx="24" ry="12" />
              {reply && [43, 70, 105, 143].map(r => (
                <ellipse key={r} cx="287" cy="171" rx={r} ry={r / 4} fill="none" stroke="#ffe8a1" strokeWidth="2" />
              ))}
              <g transform={reply ? 'translate(284 174)' : 'translate(182 186)'}>
                <path fill="#fff3d7" d="M-21-9H-9L0-22 9-9H21L11 0H-11Z" />
                <path fill="#e59a54" d="M-21-9L11 0H-11ZM0-22L9-9H0Z" />
              </g>
            </>
          )}
          <g transform={hill ? 'translate(48 -34)' : 'translate(0 0)'}>
            <path fill="#103d42" d="M-1500 173H0Q85 152 147 169Q208 190 81 201L130 410H-1500Z" />
            <path fill="#9ac77a" d="M23 166l-6-15 10 9 4-18 2 21 10-5-4 8zm107 2 8-15 1 10 12-4-8 11z" />
            <g transform="translate(95 168)">
              <path fill="#f58645" d="M-6-3Q-59 5-58-48Q-15-41-6-3Z" />
              <path fill="#fff0ce" d="M-58-48Q-43-46-34-39L-42-37-41-30-51-32-54-26Z" />
              <path fill="#f58645" d="M-21 0Q-22-33 0-44Q19-39 19 0ZM-17-59L-20-86 1-69 23-83 22-59 42-48 7-34Q-21-33-17-59Z" />
              <path fill="#fff0ce" d="M-15-50Q2-60 15-47L42-48 7-34Q-10-35-15-50ZM-4 0Q-2-20 6-33Q16-32 19 0Z" />
              <path fill="#208f89" d="M-18-43L17-40 15-32-7-33-29-19-33-30Z" />
              <circle cx="14" cy="-56" r="2.4" />
              <circle cx="40" cy="-48" r="3.5" />
              {!lake && (
                <g transform={hill ? 'translate(49 -64) rotate(-22)' : 'translate(19 -18) rotate(8)'}>
                  <rect x="-16" y="-10" width="32" height="20" fill="#ffefd7" />
                  <path d="M-16-10L0 2 16-10" stroke="#bc7743" fill="none" strokeWidth="2" />
                  <circle r="4" fill="#ffb939" />
                </g>
              )}
            </g>
          </g>
        </svg>
      </div>
      <div className={css.footer}>
        <div role="status" className={css.caption}>{t(page)}</div>
        <div className={css.controls}>
          <button type="button" disabled={!previous} onClick={() => { if (previous) setPage(previous) }}>
            {t('arts.previous')}
          </button>
          <span>{t('arts.page', { page: index + 1, total: pages.length })}</span>
          <button type="button" className={css.primary} onClick={() => { setPage(next ?? pages[0]) }}>
            {t(next ? 'arts.next' : 'arts.reread')}
          </button>
        </div>
      </div>
    </>
  )
}

function Flight({ t }: Locale) {
  const [height, setHeight] = useState(55)
  const [paused, setPaused] = useState(() =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  return (
    <>
      <div className={css.sky} role="img" aria-label={t('arts.flight')} data-paused={paused}>
        <svg className={css.picture} viewBox="0 0 400 220" aria-hidden="true">
          <circle cx="296" cy="66" r="37" fill="#ffe7a3" />
          <path d="M-1300 165H-70L20 112 78 153 164 97 260 164 344 105 447 163H1700V950H-1300Z" fill="#80b6d1" />
          <path d="M-1300 187H-28L80 135 194 206 248 171 289 192 387 137 470 189H1700V950H-1300Z" fill="#558bab" />
          {[34, 65, 184, 216, 251, 305, 339, 371].map(x => (
            <g key={x} transform={`translate(${x} ${159 + x % 21})`}>
              <path fill="#fff0c4" d="M0 0h25v65H0Z" />
              <path fill="#d9674f" d="M-3 1L12-12 28 1Z" />
              <path fill="#5a5571" d="M5 6h5v7H5zm10 0h5v7h-5zm-10 12h5v7H5zm10 0h5v7h-5z" />
            </g>
          ))}
          <path d="M-1300 200H0Q66 156 186 213T400 195H1700V950H-1300Z" fill="#345c82" />
        </svg>
        <div className={css.clouds} />
        <div className={css.glide} style={{ bottom: `${14 + height * 0.55}%` }}>
          <svg className={css.plane} viewBox="0 0 120 70" aria-hidden="true">
            <path d="M2 11L118 22 33 43Z" fill="#5ea6ff" />
            <path d="M33 43L118 22 39 66Z" fill="#1342b8" />
            <path d="M39 66L49 37 118 22Z" fill="#0a2b84" />
            <path d="M16 54L118 22 49 37Z" fill="#e8f7ff" />
            <path d="M16 54L118 22 67 63Z" fill="var(--wb-blue)" />
            <path d="M90 19L118 22 98 38Z" fill="#ff563b" />
          </svg>
        </div>
      </div>
      <div className={css.controls}>
        <button type="button" className={css.primary} onClick={() => { setPaused(!paused) }}>
          {t(paused ? 'arts.resume' : 'arts.pause')}
        </button>
        <label>
          {t('arts.height')}
          <input
            type="range" min={0} max={100} value={height} aria-valuetext={`${height}%`}
            onChange={(event) => { setHeight(event.currentTarget.valueAsNumber) }}
          />
          <span aria-hidden="true">{height}%</span>
        </label>
      </div>
    </>
  )
}

const palettes = ['peach', 'violet', 'mint'] as const

function Sunset({ t }: Locale) {
  const [palette, setPalette] = useState<typeof palettes[number]>('peach')
  const [sun, setSun] = useState(45)
  const sky = useId()
  const water = useId()
  return (
    <>
      <div className={css.painting} data-palette={palette}>
        <svg className={css.picture} role="img" aria-label={t('arts.sea')} viewBox="0 0 400 220">
          <defs>
            <linearGradient id={sky} x2="0" y2="1" gradientUnits="objectBoundingBox">
              <stop stopColor="var(--sky)" offset=".7" />
              <stop stopColor="var(--horizon)" offset="1" />
            </linearGradient>
            <linearGradient id={water} x2="0" y2="1">
              <stop stopColor="var(--foam)" />
              <stop stopColor="var(--deep)" offset=".4" />
            </linearGradient>
          </defs>
          <rect x="-1500" y="-300" width="3600" height="430" fill={`url(#${sky})`} />
          <circle cx="239" cy={140 - sun} r="46" fill="var(--sun)" />
          <path stroke="var(--sun)" strokeWidth="3" strokeLinecap="round" d="M61 61h50m-11 7h60m120 0h50m-42 8h85" />
          <path fill="none" stroke="var(--land)" strokeWidth="2.5" strokeLinecap="round" d="M115 41q7-3 12 3 2-9 11-12m12 20q4-1 9 2 2-5 7-7" />
          <path fill="var(--land)" d="M-1500 77H-60Q3 80 36 96T189 130H-1500ZM290 130Q359 115 401 73T517 58H1800V130Z" />
          <rect x="-1500" y="130" width="3600" height="240" fill={`url(#${water})`} />
          <path stroke="var(--sun)" strokeWidth="4" strokeLinecap="round" d="M196 133h81m-58 6h30m7 0h13m-68 7h57m-34 7h40m-56 9h23m6 0h12m-36 11h51m-34 13h24m-38 12h14m11 0h7" />
          <path fill="none" stroke="var(--horizon)" opacity=".6" strokeWidth="2" d="M53 150h26m71 15h29m-94 25h50m46 10h21m87-46h40m-16 18h65m-357 0h27m305 35h24" />
          <path fill="var(--sun)" d="M112 168V94Q105 140 77 168ZM116 168V114L146 168Z" />
          <path fill="var(--land)" d="M70 172H154L140 182H84ZM110 90h4v83h-4Z" />
        </svg>
      </div>
      <div className={css.controls}>
        <div className={css.swatches}>
          {palettes.map(color => (
            <button
              type="button" key={color} data-palette={color} aria-pressed={palette === color}
              onClick={() => { setPalette(color) }}
            >
              {t(`arts.${color}`)}
            </button>
          ))}
        </div>
        <label>
          {t('arts.sun')}
          <input
            type="range" min={0} max={100} value={sun} aria-valuetext={`${sun}%`}
            onChange={(event) => { setSun(event.currentTarget.valueAsNumber) }}
          />
          <span aria-hidden="true">{sun}%</span>
        </label>
      </div>
    </>
  )
}

const emptyRhythm = { count: 0, times: [] as number[] }

function Planet({ t }: Locale) {
  const [{ count, times }, setRhythm] = useState(emptyRhythm)
  const first = times[0]
  const last = times.at(-1)
  let message = t('arts.silent')
  if (count) message = t('arts.more')
  if (first !== undefined && last !== undefined && last > first) {
    const tempo = Math.round(60_000 * (times.length - 1) / (last - first))
    message = t('arts.tempo', { tempo })
  }

  function tap() {
    const now = performance.now()
    const recent = last !== undefined && now - last <= 3000
    const samples = recent ? times.slice(-4) : []
    setRhythm({ count: count + 1, times: [...samples, now] })
  }

  return (
    <>
      <div className={css.space}>
        <button type="button" className={css.planet} onClick={tap} aria-label={t('arts.tap')}>
          <span className={css.orb} style={{ filter: `hue-rotate(${count * 32}deg)` }} />
          {count > 0 && <span key={count} className={css.pulse} />}
          <span className={css.counter} aria-hidden="true">{count}</span>
        </button>
      </div>
      <div className={css.controls}>
        <span role="status">{message}</span>
        <button type="button" disabled={!count} onClick={() => { setRhythm(emptyRhythm) }}>{t('arts.reset')}</button>
      </div>
    </>
  )
}

const towers = [
  { x: 9, y: 9, height: 22 },
  { x: 40, y: 9, height: 36 },
  { x: 71, y: 9, height: 14 },
  { x: 9, y: 40, height: 27 },
  { x: 40, y: 40, height: 52 },
  { x: 71, y: 40, height: 24 },
  { x: 9, y: 71, height: 13 },
  { x: 40, y: 71, height: 19 },
  { x: 71, y: 71, height: 32 },
]

function City({ t }: Locale) {
  const [angle, setAngle] = useState(35)
  const [night, setNight] = useState(false)
  return (
    <>
      <div className={css.city} data-night={night} role="img" aria-label={t('arts.city', { angle })}>
        <div className={css.block} style={{ transform: `rotateX(56deg) rotateZ(${angle}deg)` }}>
          {towers.map(({ x, y, height }) => (
            <span
              className={css.tower} key={`${x}-${y}`}
              style={{ left: `${x}%`, top: `${y}%`, transform: `translateZ(${height}em)` }}
            >
              {[0, 90, 180, 270].map(side => (
                <span
                  className={css.wall} key={side}
                  style={{ height: `${height}em`, transform: `rotateZ(${side}deg) translateY(10em) rotateX(-90deg)` }}
                />
              ))}
            </span>
          ))}
        </div>
      </div>
      <div className={css.controls}>
        <label>
          {t('arts.turn')}
          <input
            type="range" min={0} max={360} value={angle} aria-label={t('arts.turn')}
            aria-valuetext={t('arts.angle', { angle })} onChange={(event) => { setAngle(event.currentTarget.valueAsNumber) }}
          />
          <span>{t('arts.angle', { angle })}</span>
        </label>
        <button type="button" onClick={() => { setNight(!night) }}>{t(night ? 'arts.day' : 'arts.night')}</button>
      </div>
    </>
  )
}

const activities = { story: Forest, animation: Flight, art: Sunset, music: Planet, world3d: City }

/**
 * Mount a fresh, local art activity when the selection changes.
 * @param props - Activity and the workbench translator.
 * @returns The interactive scene and its controls.
 */
export function ArtExamples({ example, t }: { example: keyof typeof activities } & Locale) {
  const Activity = activities[example]
  return <div className={css.scene}><Activity t={t} /></div>
}
