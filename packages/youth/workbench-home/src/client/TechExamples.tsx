/** Five workbench activities that run entirely inside the preview. */
import { useEffect, useState } from 'react'
import {
  IconChevronDownOutlineMedium, IconChevronLeftOutlineMedium,
  IconChevronRightOutlineMedium, IconChevronUpOutlineMedium,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './TechExamples.module.css'

type Locale = PropsLocale<'workbench'>

const budget = 20
const snacks = [
  { id: 'milk', price: 3 },
  { id: 'bread', price: 5 },
  { id: 'rice', price: 4 },
] as const
const emptyCart = { milk: 0, bread: 0, rice: 0 }

function Snack({ id }: { id: typeof snacks[number]['id'] }) {
  return (
    <svg viewBox="0 0 56 56" aria-hidden="true" className={css.snack}>
      <ellipse cx="28" cy="48" rx="22" ry="4" fill="var(--wb-muted)" opacity=".14" />
      {id === 'milk' && (
        <g transform="rotate(-9 28 28)">
          <path fill="#f2fbff" d="M12 18 19 9V5h22v5l4 8v29H12z" />
          <path fill="#68c6ff" d="M19 5h22v5H19zM12 19h33v23H12z" />
          <path fill="#3775be" d="m36 18 5-8 4 8v29h-9z" />
          <path fill="white" d="M24 22q-12 15 0 16 12-1 0-16Z" />
        </g>
      )}
      {id === 'bread' && (
        <g transform="rotate(9 28 28)">
          <path fill="#cb7032" d="M10 45V29Q0 7 27 6q29 0 20 23v16q0 4-5 4H15q-5 0-5-4Z" />
          <path fill="#ffd078" d="M14 41V26Q5 10 27 10q24 0 16 16v15q0 3-4 3H18q-4 0-4-3Z" />
          <path stroke="#fff5c8" strokeWidth="4" fill="none" strokeLinecap="round" d="M16 20q0-6 12-6" />
          <rect fill="#fff4a0" x="22" y="21" width="14" height="12" rx="3" />
        </g>
      )}
      {id === 'rice' && (
        <g>
          <path fill="#f9f6ed" d="M18 13Q28 1 38 13l13 23q5 12-9 12H14Q0 48 5 36Z" />
          <path fill="#c7d5db" d="M5 36q4 7 10 7h22q11 0 9-16l5 9q5 12-9 12H14Q0 48 5 36Z" />
          <path fill="#365047" d="M19 31h18v18H19z" />
          <path stroke="#9faeae" strokeWidth="2" strokeLinecap="round" d="m23 16 2 1m8 4-2 1m-14 4 1-2" />
        </g>
      )}
    </svg>
  )
}

function Shop({ t }: Locale) {
  const [cart, setCart] = useState(emptyCart)
  const [ordered, setOrdered] = useState(false)
  const total = snacks.reduce((sum, { id, price }) => sum + cart[id] * price, 0)
  const left = budget - total

  return (
    <>
      <div>{t('tech.shop.hint', { budget })}</div>
      <div className={css.menu}>
        {snacks.map(({ id, price }) => {
          const item = t(`tech.shop.${id}`)
          return (
            <div key={id} className={css.product} data-picked={cart[id] > 0}>
              <Snack id={id} />
              <span>{item}</span>
              <span className={css.price}>{t('tech.shop.price', { price })}</span>
              <button
                type="button" aria-label={t('tech.shop.remove', { item })} disabled={ordered || !cart[id]}
                onClick={() => { setCart({ ...cart, [id]: cart[id] - 1 }) }}
              >
                {t('tech.shop.minus')}
              </button>
              <span>{cart[id]}</span>
              <button
                type="button" aria-label={t('tech.shop.add', { item })} disabled={ordered || price > left}
                onClick={() => { setCart({ ...cart, [id]: cart[id] + 1 }) }}
              >
                {t('tech.shop.plus')}
              </button>
            </div>
          )
        })}
      </div>
      <div className={css.summary}>
        <span role="status">{t(ordered ? 'tech.shop.done' : 'tech.shop.total', { total, left })}</span>
        <button
          type="button" className={css.primary} disabled={total === 0}
          onClick={() => {
            if (ordered) setCart(emptyCart)
            setOrdered(!ordered)
          }}
        >
          {t(ordered ? 'tech.shop.again' : 'tech.shop.submit')}
        </button>
      </div>
    </>
  )
}

const topics = ['box', 'paws', 'play'] as const
type Answer = { topic: typeof topics[number]; part: 'reply' | 'more' }

function Cat({ t }: Locale) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const followUp = answer?.part === 'more'
  return (
    <>
      <div className={css.notice}>{t('tech.cat.note')}</div>
      <div className={css.chat}>
        <div className={css.sesame} aria-hidden="true" />
        <div className={css.bubble}>
          <div role="status">{answer ? t(`tech.cat.${answer.topic}.${answer.part}`) : t('tech.cat.hello')}</div>
          {answer && (
            <button
              type="button" className={css.more}
              onClick={() => { setAnswer({ topic: answer.topic, part: followUp ? 'reply' : 'more' }) }}
            >
              {t(followUp ? 'tech.cat.back' : 'tech.cat.more')}
              <IconChevronRightOutlineMedium size={14} />
            </button>
          )}
        </div>
      </div>
      <div className={css.choices}>
        {topics.map(topic => (
          <button
            type="button" key={topic} aria-pressed={answer?.topic === topic}
            onClick={() => { setAnswer({ topic, part: 'reply' }) }}
          >
            {t(`tech.cat.${topic}`)}
          </button>
        ))}
      </div>
    </>
  )
}

const events = ['dash', 'rope', 'relay'] as const
const scores = [
  { number: 1, dash: 95, rope: 74, relay: 81 },
  { number: 2, dash: 68, rope: 88, relay: 97 },
  { number: 3, dash: 82, rope: 99, relay: 60 },
  { number: 4, dash: 90, rope: 55, relay: 89 },
] as const

function Sports({ t }: Locale) {
  const [event, setEvent] = useState<typeof events[number]>(events[0])
  const winner = scores.reduce((best, team) => team[event] > best[event] ? team : best)
  const runnerUp = Math.max(...scores.filter(team => team !== winner).map(team => team[event]))
  const gap = winner[event] - runnerUp
  const teamLabel = (team: typeof scores[number]) => t('tech.sport.class', { number: team.number })
  return (
    <>
      <div className={css.choices}>
        {events.map(id => (
          <button type="button" key={id} aria-pressed={event === id} onClick={() => { setEvent(id) }}>
            {t(`tech.sport.${id}`)}
          </button>
        ))}
      </div>
      <div className={css.chart}>
        {scores.map(team => (
          <div className={css.score} key={team.number} data-lead={team === winner}>
            <span>{teamLabel(team)}</span>
            <div className={css.track}><div style={{ transform: `scaleX(${team[event] / 100})` }} /></div>
            <span>{t('tech.sport.points', { value: team[event] })}</span>
          </div>
        ))}
      </div>
      <div role="status" className={css.highlight}>
        {t('tech.sport.winner', { event: t(`tech.sport.${event}`), team: teamLabel(winner), gap })}
      </div>
    </>
  )
}

const clues = [
  { hint: 'tech.map.first', start: 'A1', target: 'C2' },
  { hint: 'tech.map.second', start: 'C3', target: 'A2' },
  { hint: 'tech.map.third', start: 'A3', target: 'B1' },
] as const
const squares = [1, 2, 3].flatMap(row => ['A', 'B', 'C'].map(col => `${col}${row}`))

function Treasure({ t }: Locale) {
  const [clue, setClue] = useState<typeof clues[number]>(clues[0])
  const [dig, setDig] = useState<string>()
  const level = clues.indexOf(clue) + 1
  const next = clues[level]
  const found = dig === clue.target
  let feedback = t('tech.map.hint')
  if (dig) feedback = t('tech.map.miss', { cell: dig })
  if (found) feedback = t(next ? 'tech.map.found' : 'tech.map.done')
  return (
    <>
      <div>{t('tech.map.level', { level, hint: t(clue.hint) })}</div>
      <div className={css.island}>
        {squares.map(cell => (
          <button
            key={cell} type="button" data-start={cell === clue.start} data-dug={cell === dig}
            data-found={cell === dig && found} disabled={found}
            aria-description={cell === clue.start ? t('tech.map.start', { cell }) : undefined}
            onClick={() => { setDig(cell) }}
          >
            {cell}
          </button>
        ))}
      </div>
      <div className={css.summary}>
        <span role="status">{feedback}</span>
        {found && (
          <button
            type="button" className={css.primary}
            onClick={() => {
              setClue(next ?? clues[0])
              setDig(undefined)
            }}
          >
            {t(next ? 'tech.map.next' : 'tech.map.again')}
          </button>
        )}
      </div>
    </>
  )
}

const rows = ['..#.F', '.#...', 'S..#.'] as const
const terrain = rows.join('').split('')
const columns = rows[0].length
const moves = [
  { label: 'tech.rover.left', delta: -1, Icon: IconChevronLeftOutlineMedium },
  { label: 'tech.rover.up', delta: -columns, Icon: IconChevronUpOutlineMedium },
  { label: 'tech.rover.down', delta: columns, Icon: IconChevronDownOutlineMedium },
  { label: 'tech.rover.right', delta: 1, Icon: IconChevronRightOutlineMedium },
] as const
type Move = typeof moves[number]
const maxMoves = 10

function trace(program: Move[], step: number | null) {
  let position = terrain.indexOf('S')
  const trail = new Set([position])
  for (const move of program.slice(0, step ?? 0)) {
    const next = position + move.delta
    if (!terrain[next] || Math.abs(next % columns - position % columns) > 1) {
      return { position, trail, message: 'tech.rover.edge' } as const
    }
    if (terrain[next] === '#') return { position, trail, message: 'tech.rover.rock' } as const
    position = next
    trail.add(position)
    if (terrain[next] === 'F') return { position, trail, message: 'tech.rover.done' } as const
  }
  if (step === null) {
    const message = program.length === maxMoves ? 'tech.rover.full' : 'tech.rover.hint'
    return { position, trail, message } as const
  }
  if (step === maxMoves) return { position, trail, message: 'tech.rover.limit' } as const
  const message = step === program.length ? 'tech.rover.short' : 'tech.rover.step'
  return { position, trail, message } as const
}

function Rover({ t }: Locale) {
  const [program, setProgram] = useState<Move[]>([])
  const [step, setStep] = useState<number | null>(null)
  const { position, trail, message } = trace(program, step)
  const running = message === 'tech.rover.step'
  const activeStep = running && step !== null ? step + 1 : step
  const row = Math.floor(position / columns)
  const col = position % columns
  useEffect(() => {
    if (!running || step === null) return
    const timer = window.setTimeout(() => { setStep(step + 1) }, 340)
    return () => { window.clearTimeout(timer) }
  }, [running, step])

  function edit(moves: Move[]) {
    setProgram(moves)
    setStep(null)
  }

  return (
    <>
      <div role="status" className={css.message} data-complete={message === 'tech.rover.done'}>
        {t(message, { step: activeStep })}
      </div>
      <div className={css.field}>
        <div className={css.mars} role="img" aria-label={t('tech.rover.map', { row: row + 1, col: col + 1 })}>
          {terrain.map((tile, cell) => (
            <div key={cell} className={css.tile} data-visited={trail.has(cell)}>
              {tile === '#' && (
                <svg viewBox="0 0 50 42" aria-hidden="true">
                  <path fill="#ad6449" d="M2 30 9 12 28 4 44 14 48 32 19 38Z" />
                  <path fill="#f4aa73" d="M2 30 9 12 28 4 20 18Z" />
                  <path fill="#d8895d" d="M20 18 28 4 44 14Z" />
                  <path fill="#79433a" d="M20 18 44 14 48 32 19 38Z" />
                </svg>
              )}
              {tile === 'F' && (
                <svg viewBox="0 0 50 42" aria-hidden="true">
                  <path stroke="#804633" strokeWidth="3" d="M14 3v35" />
                  <path fill="#ff5656" d="M16 3 45 13 16 23Z" />
                </svg>
              )}
            </div>
          ))}
          <div className={css.rover} data-moving={step !== null} style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}>
            <svg viewBox="0 0 56 48" aria-hidden="true">
              <path stroke="#465b73" strokeWidth="4" d="M15 28V10h14" />
              <rect x="18" y="3" width="22" height="13" fill="#ffdc88" rx="5" />
              <rect x="22" y="6" width="14" height="7" fill="#242946" rx="3" />
              <path fill="#9defe1" d="M25 8h3v3h-3zm6 0h3v3h-3z" />
              <path fill="#fff6d9" d="M4 21h48l-4 15H8Z" />
              <path stroke="#e99e46" strokeWidth="4" d="M10 26h36" />
              {[12, 28, 44].map(cx => (
                <circle key={cx} cx={cx} cy="37" r="6" stroke="#2d2934" strokeWidth="4" fill="#b4a5a2" />
              ))}
            </svg>
          </div>
        </div>
      </div>
      <div className={css.program}>
        <div className={css.sequence}>
          <span>{t('tech.rover.program', { count: program.length, max: maxMoves })}</span>
          {program.map(({ label, Icon }, index) => (
            <span key={index} role="img" aria-label={t(label)} data-current={activeStep === index + 1}><Icon size={16} /></span>
          ))}
        </div>
        <div className={css.commands}>
          {moves.map(move => (
            <button
              type="button" key={move.label} aria-label={t(move.label)} disabled={running || program.length === maxMoves}
              onClick={() => { edit([...program, move]) }}
            >
              <move.Icon size={20} />
            </button>
          ))}
          <button type="button" disabled={running || !program.length} onClick={() => { edit(program.slice(0, -1)) }}>
            {t('tech.rover.undo')}
          </button>
          <button type="button" disabled={!program.length} onClick={() => { edit([]) }}>{t('tech.rover.clear')}</button>
          <button
            type="button" className={css.primary} disabled={running || !program.length} onClick={() => { setStep(0) }}
          >
            {t('tech.rover.run')}
          </button>
        </div>
      </div>
    </>
  )
}

const activities = { miniprogram: Shop, assistant: Cat, data: Sports, puzzle: Treasure, robot: Rover }

/**
 * Mounts the selected activity with fresh state for each run.
 * @param props - Example id and workbench translator.
 * @returns The interactive content covering the preview image.
 */
export function TechExamples({ example, t }: { example: keyof typeof activities } & Locale) {
  const Activity = activities[example]
  return (
    <div className={css.overlay} data-activity={example}>
      <div className={css.frame}>
        <Activity t={t} />
      </div>
    </div>
  )
}
