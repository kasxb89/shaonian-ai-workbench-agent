/** Playtest measurements and child-directed help for the current studio stage. */
import { useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { StudioReport, StudioSettings, StudioTester } from './studio-types.ts'
import css from './StudioDetective.module.css'

type Locale = PropsLocale<'workbench'>
type DetectiveProps = Locale & {
  settings: StudioSettings
  onChange: (settings: StudioSettings) => void
  onSelect: () => void
  onAsk: (prompt: string) => void
  onTest: (tester: StudioTester) => void
  testing: StudioTester | undefined
  report: StudioReport | undefined
  hasError: boolean
  disabled: boolean
}
type Symptom = 'speed' | 'size' | 'crash'
type Tool = 'hintMe' | 'together' | 'fix'
type HelpProps = Pick<DetectiveProps, 'settings' | 'onChange' | 'onSelect' | 'onAsk' | 'disabled' | 't'> & {
  issue: Symptom
  reportText: string
}

const players = ['slow', 'fast', 'curious', 'new'] as const
const playerLabels = { slow: 'studio.slow', fast: 'studio.fast', curious: 'studio.curious', new: 'studio.rookie' } as const
const playerColors = { slow: '#239b80', fast: '#ee7647', curious: '#8b6bda', new: '#4485e9' }

function Player({ tester }: { tester: StudioTester }) {
  const color = playerColors[tester]
  return (
    <svg className={css.face} viewBox="0 0 54 56" aria-hidden="true">
      <circle cx="27" cy="29" r="24" fill={color} opacity=".15" />
      <g fill={color} stroke={color} strokeLinejoin="round" strokeWidth="3">
        {tester === 'slow' && <path d="M27 21Q10 18 11 6q12 0 16 10Q31 6 43 6q-1 13-16 15" />}
        {tester === 'fast' && <path d="M19 24L35 4l-3 8h9L24 29Z" fill="#ffd354" />}
        {tester === 'curious' && <path d="M10 31L12 9l15 12L42 9l2 22" />}
        {tester === 'new' && <><path d="M27 20V8" /><circle cx="27" cy="8" r="4" fill="#ffd457" /></>}
        <rect x="7" y="18" width="40" height="28" rx="12" fill="white" />
      </g>
      <rect x="11" y="22" width="32" height="20" rx="9" fill="#1e3559" />
      <g fill="none" stroke="#bafffb" strokeWidth="3" strokeLinecap="round">
        {tester === 'slow' ? <path d="M17 31h5m10 0h5" /> : <path d="M20 28v4m14-4v4" />}
        <path d="M24 35q3 4 6 0" strokeWidth="2" />
      </g>
      {tester === 'curious' && <g stroke="#ffcd5a" fill="none" strokeWidth="3" strokeLinecap="round">
        <circle cx="35" cy="30" r="7" /><path d="M40 36l9 10" />
      </g>}
    </svg>
  )
}

function findings(report: StudioReport, t: Locale['t']): string[] {
  const notes: string[] = []
  if (report.errors > 0) notes.push(t('detective.errors', { count: report.errors }))
  if (report.overflow) notes.push(t('studio.wide'))
  if (report.smallTargets > 0) notes.push(t('studio.tiny', { count: report.smallTargets }))
  if (!report.targets) notes.push(t('studio.none'))
  else if (!report.reactions) notes.push(t('studio.quiet'))
  else if (!notes.length) notes.push(t('studio.good'))
  return notes
}

function Help({ t, issue, settings, onChange, onSelect, onAsk, disabled, reportText }: HelpProps) {
  const [tool, setTool] = useState<Tool>()
  const [previous, setPrevious] = useState<number>()
  const changingSpeed = issue === 'speed'
  const property = changingSpeed ? 'speed' : 'scale'
  const current = settings[property]
  const min = changingSpeed ? 0.5 : current
  const max = changingSpeed ? current : 2
  const suggested = Math.min(max, Math.max(min, Math.round((current + (changingSpeed ? -0.2 : 0.2)) * 10) / 10))
  const [choice, setChoice] = useState(suggested)
  const value = Math.min(max, Math.max(min, choice))
  const limit = min === max
  const aiHelp = issue === 'crash' || (changingSpeed && limit)
  const apply = (next: number) => {
    if (disabled || next === current) return
    setPrevious(current)
    setTool('fix')
    onChange({ ...settings, [property]: next })
  }
  const fix = () => {
    if (aiHelp) {
      const concern = changingSpeed ? t('detective.speedLimit') : t('studio.crashIssue')
      onAsk([t('studio.fixPrompt', { issue: concern }), reportText].filter(Boolean).join('\n'))
    } else if (limit) onSelect()
    else apply(suggested)
  }
  return (
    <>
      <div className={css.actions} role="group" aria-label={t('detective.next')}>
        {(['hintMe', 'together', 'fix'] as const).map(action => (
          <button type="button" key={action} className={css.action} aria-pressed={tool === action}
            disabled={disabled && action !== 'hintMe'}
            onClick={() => {
              if (action === 'fix') fix()
              else {
                setTool(action)
                setChoice(suggested)
              }
            }}>{t(`studio.${action}`)}</button>
        ))}
      </div>
      {tool === 'hintMe' && <p className={css.tip} role="status">{t(`studio.${issue}Hint`)}</p>}
      {tool === 'together' && (issue === 'crash' || limit) && <div className={css.tip}>
        <p>{t(issue === 'size' ? 'detective.sizeLimit' : 'detective.help')}</p>
        <button type="button" onClick={onSelect} className={css.link} disabled={disabled}>{t('detective.choose')}</button>
      </div>}
      {tool === 'together' && issue !== 'crash' && !limit && (
        <div className={css.tip}>
          <label className={css.slider}>{t(changingSpeed ? 'detective.speed' : 'detective.size', { value })}
            <input type="range" min={min} max={max} step={0.1} value={value} disabled={disabled}
              onChange={(event) => { setChoice(event.target.valueAsNumber) }} />
          </label>
          <button type="button" className={css.link} disabled={disabled || value === current}
            onClick={() => { apply(value) }}>{t('studio.apply')}</button>
        </div>
      )}
      {tool === 'fix' && previous !== undefined && previous !== current && (
        <p className={css.tip} role="status">{t('detective.applied', { before: previous, after: current })}</p>
      )}
      {aiHelp && <p className={css.note}>{changingSpeed && t('detective.speedLimit')} {t('studio.review')}</p>}
    </>
  )
}

/**
 * Let a child test a project, examine observed results and choose how much help to receive.
 * @param props - Current stage settings and measurements with their user-triggered actions.
 * @returns Test players, a report and a local repair guide.
 */
export function StudioDetective({
  t, settings, onChange, onAsk, onSelect, onTest, testing, report, hasError, disabled,
}: DetectiveProps) {
  const [picked, setPicked] = useState<Symptom>()
  const busy = testing !== undefined
  const locked = disabled || busy
  const measured = busy ? undefined : report
  const error = hasError || (measured?.errors ?? 0) > 0
  const issueSize = measured?.smallTargets ? 'size' : 'speed'
  const problem: Symptom = error ? 'crash' : issueSize
  const issue = picked ?? problem
  const notes = measured ? findings(measured, t) : []
  const metrics = measured ? t('studio.metrics', { attempts: measured.attempts, reactions: measured.reactions }) : ''
  const targets = measured ? t('detective.observed', { count: measured.targets }) : ''
  const player = measured ? t(playerLabels[measured.tester]) : ''
  const result = [player, metrics, targets, ...notes].filter(Boolean).join(' ')
  return (
    <section className={css.detective} aria-label={t('studio.detective')}>
      <h3 className={css.heading}>{t('studio.tester')}</h3>
      <p className={css.note}>{t('studio.testNote')}</p>
      <div className={css.players} aria-busy={busy}>
        {players.map(tester => (
          <button type="button" key={tester} aria-label={t(playerLabels[tester])} className={css.player}
            disabled={locked} data-playing={testing === tester} onClick={() => { onTest(tester) }}>
            <Player tester={tester} />
            <span>
              <strong>{t(playerLabels[tester])}</strong>
              <span className={css.detail}>{t(`detective.${tester}`)}</span>
            </span>
          </button>
        ))}
      </div>
      {testing && <p role="status" className={css.tip}>{t(playerLabels[testing])} {t('studio.testing')}</p>}
      {measured && <div className={css.tip} role="status">
        <strong>{t('detective.report')} · {player}</strong>
        <p>{metrics} {targets}</p>
        <ul className={css.results}>{notes.map(note => <li key={note}>{note}</li>)}</ul>
        <button type="button" className={css.link} disabled={disabled}
          onClick={() => { onAsk(t('studio.reportPrompt', { result })) }}>{t('studio.askReport')}</button>
      </div>}
      <h3 className={css.problem}>{t('studio.problem')}</h3>
      {error && <div className={css.tip} role="alert">
        <strong>{t('studio.error')}</strong>
        <button type="button" disabled={locked} className={css.link}
          onClick={() => { onAsk([t('detective.fixRuntime'), result].filter(Boolean).join('\n')) }}>
          {t('studio.send')}
        </button>
      </div>}
      <div role="group" aria-label={t('studio.issueQuestion')} className={css.actions}>
        {(['speed', 'size', 'crash'] as const).map(key => (
          <button type="button" key={key} className={css.choice} aria-pressed={key === issue}
            onClick={() => { setPicked(key) }}>{t(`studio.${key}Issue`)}</button>
        ))}
      </div>
      <Help key={issue} t={t} issue={issue} reportText={result} settings={settings} disabled={locked}
        onAsk={onAsk} onChange={onChange} onSelect={onSelect} />
    </section>
  )
}
