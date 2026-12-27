/** Local interactions for the running waveform and maze examples. */
import { useEffect, useId, useRef, useState } from 'react'
import {
  IconChevronDownOutlineRegular, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular,
  IconChevronUpOutlineRegular, IconRefreshOutlineRegular, IconSparkleMedium,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './Experiments.module.css'

type Locale = PropsLocale<'workbench'>

const initialWave = { amplitude: 0.7, period: 4 }
const durationMs = 12

function Wave({ t }: Locale) {
  const [wave, setWave] = useState(initialWave)
  const shade = useId()
  const { amplitude, period } = wave
  const points = Array.from({ length: 361 }, (_, x) => {
    const time = x * durationMs / 360
    const y = 100 - amplitude * 90 * Math.sin(2 * Math.PI * time / period)
    return `${x},${y.toFixed(2)}`
  }).join(' ')

  return (
    <div className={css.experiment}>
      <div className={css.header}>
        <span>{t('wave.hint')}</span>
        <button type="button" className={css.reset} onClick={() => { setWave(initialWave) }}>
          <IconRefreshOutlineRegular size={16} />
          {t('wave.reset')}
        </button>
      </div>
      <div className={css.plot}>
        <svg role="img" aria-label={t('wave.graph')} viewBox="0 0 360 200" preserveAspectRatio="none">
          <defs>
            <linearGradient id={shade} x2="0" y2="1" gradientUnits="objectBoundingBox">
              <stop stopColor="var(--wb-blue)" stopOpacity=".2" />
              <stop offset=".5" stopColor="var(--wb-blue)" stopOpacity=".04" />
              <stop offset="1" stopColor="var(--wb-blue)" stopOpacity=".2" />
            </linearGradient>
          </defs>
          <polygon points={`0,100 ${points} 360,100`} fill={`url(#${shade})`} />
          <path d="M0 100H360" stroke="currentColor" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <polyline points={points} fill="none" stroke="var(--wb-blue)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        <span>{t('wave.milliseconds', { value: 0 })}</span>
        <span>{t('wave.milliseconds', { value: durationMs })}</span>
      </div>
      <div className={css.sliders}>
        <label>
          {t('wave.amplitude')}
          <span>{amplitude.toFixed(2)}</span>
          <input
            type="range" aria-label={t('wave.amplitude')} min={0} max={1} step={0.05} value={amplitude}
            onChange={(event) => { setWave({ amplitude: event.currentTarget.valueAsNumber, period }) }}
          />
        </label>
        <label>
          {t('wave.period')}
          <span>{t('wave.milliseconds', { value: period })}</span>
          <input
            type="range" aria-label={t('wave.period')} min={1} max={8} step={0.5} value={period}
            aria-valuetext={t('wave.milliseconds', { value: period })}
            onChange={(event) => { setWave({ amplitude, period: event.currentTarget.valueAsNumber }) }}
          />
        </label>
      </div>
    </div>
  )
}

const maze = [
  '...#.....',
  '.#.#.###.',
  '.#...#...',
  '.#####.#.',
  '...#...#.',
  '##.#.###.',
  '...#...#.',
] as const
const width = maze[0].length
const cells = maze.join('').split('')
const exit = cells.length - 1
const start = { position: 0, steps: 0 }
const directions = [
  { key: 'ArrowUp', label: 'maze.up', delta: -width, Icon: IconChevronUpOutlineRegular },
  { key: 'ArrowDown', label: 'maze.down', delta: width, Icon: IconChevronDownOutlineRegular },
  { key: 'ArrowLeft', label: 'maze.left', delta: -1, Icon: IconChevronLeftOutlineRegular },
  { key: 'ArrowRight', label: 'maze.right', delta: 1, Icon: IconChevronRightOutlineRegular },
] as const

function Maze({ t }: Locale) {
  const board = useRef<HTMLDivElement>(null)
  const hint = useId()
  const [{ position, steps }, setPlayer] = useState(start)
  const won = position === exit
  const moves = won ? [] : directions.filter(({ delta }) => {
    const next = position + delta
    return cells[next] === '.' && Math.abs(next % width - position % width) <= 1
  })
  useEffect(() => { board.current?.focus({ preventScroll: true }) }, [])

  function move(next: number) {
    setPlayer({ position: next, steps: steps + 1 })
    board.current?.focus({ preventScroll: true })
  }

  return (
    <div className={css.experiment}>
      <div className={css.header}>
        <span>{t('maze.steps', { count: steps })}</span>
        <button
          type="button" className={css.reset}
          onClick={() => {
            setPlayer(start)
            board.current?.focus({ preventScroll: true })
          }}
        >
          <IconRefreshOutlineRegular size={16} />
          {t('maze.restart')}
        </button>
      </div>
      <div className={css.field}>
        <div
          className={css.board} ref={board} role="group" tabIndex={0}
          aria-label={t('maze.board')} aria-describedby={hint}
          onKeyDown={(event) => {
            if (event.altKey || event.metaKey || event.ctrlKey || !directions.some(d => d.key === event.key)) return
            event.preventDefault()
            const direction = moves.find(d => d.key === event.key)
            if (direction) move(position + direction.delta)
          }}
        >
          {cells.map((cell, index) => {
            if (cell === '#') return <span key={index} className={css.wall} />
            if (index === position) return <span key={index} className={css.player} />
            const direction = moves.find(d => index === position + d.delta)
            const goal = index === exit && <IconSparkleMedium size={22} />
            if (!direction) return <span key={index} className={css.path}>{goal}</span>
            return (
              <button
                key={index} type="button" className={css.move}
                aria-label={t(direction.label)} aria-description={goal ? t('maze.exit') : undefined}
                onClick={() => { move(index) }}
              >
                {goal || <direction.Icon size={18} />}
              </button>
            )
          })}
        </div>
      </div>
      <div id={hint} role="status" className={won ? css.won : css.hint}>
        {won ? t('maze.done') : t('maze.hint')}
      </div>
    </div>
  )
}

/**
 * Each run starts with fresh controls or a new player at the maze entrance.
 * @param props - Running example and workbench translator.
 * @returns The interactive area of the selected example.
 */
export function Experiments({ example, t }: { example: 'wave' | 'maze' } & Locale) {
  return example === 'wave' ? <Wave t={t} /> : <Maze t={t} />
}
