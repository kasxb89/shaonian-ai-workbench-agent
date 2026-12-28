/** Reversible, touch-friendly work adjustments and direct edits on a paused stage. */
import { useCallback, useRef, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { withBackdrop } from './studio-editor.ts'
import { animalArt } from './studio-game.ts'
import type { StudioChange, StudioSelection, StudioSettings } from './studio-types.ts'
import css from './StudioControls.module.css'

type Labels = PropsLocale<'workbench'>
type Controls = Labels & {
  settings: StudioSettings
  onChange: (settings: StudioSettings) => void
  selection: StudioSelection | undefined
  onClear: () => void
  onAnimal: (index: number) => void
  game: 'native' | 'mole' | 'generic'
}

const scenes = ['original', 'volcano', 'ice', 'moon'] as const
const animals = ['capsule.dino', 'capsule.bunny', 'capsule.cat', 'capsule.bear', 'capsule.chick', 'capsule.fox', 'studio.panda'] as const
const colors = [
  ['coral', '#ff7371'], ['gold', '#ffce50'], ['mint', '#59d5aa'], ['blue', '#60b3ff'], ['violet', '#ad8eff'],
] as const
const levels = [
  { level: 'easy', speed: .65, scale: 1.25, count: 6 },
  { level: 'medium', speed: 1, scale: 1, count: 9 },
  { level: 'hard', speed: 1.5, scale: .85, count: 12 },
] as const

function Scene({ name }: { name: StudioSettings['theme'] }) {
  return (
    <svg className={css.art} viewBox="0 0 100 56" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {name === 'original' && <>
        <rect width="100" height="56" fill="#98ddff" />
        <circle cx="72" cy="15" r="10" fill="#fff5ab" />
        <path d="M11 20a6 6 0 0 1 6-6a9 9 0 0 1 17-2a7 7 0 0 1 6 10H11" fill="white" />
        <path d="M0 42Q32 17 78 40L100 56H0" fill="#70cd8a" />
        <path d="M0 50Q51 48 100 25V56H0" fill="#3da475" />
      </>}
      {name === 'volcano' && <>
        <rect width="100" height="56" fill="#ffb078" />
        <circle cx="75" cy="16" r="11" fill="#fff1b7" />
        <path d="M0 48L20 27L45 48L85 29L100 38V56H0" fill="#ee735c" />
        <path d="M3 56Q24 45 37 19H58Q70 44 95 56" fill="#82395b" />
        <path d="M37 19H58L70 38L53 27L53 46L44 27L30 39Z" fill="#ff552c" />
        <path d="M39 20H56L51 24H41Z" fill="#ffdf51" />
        <path d="M42 12L36 7M50 12L54 5M59 13L64 10" stroke="#eb4926" strokeWidth="3" strokeLinecap="round" />
      </>}
      {name === 'ice' && <>
        <rect width="100" height="56" fill="#7ac8fd" />
        <path d="M-10 55L25 20L56 53L68 32L106 55" fill="#4f99ce" />
        <path d="M17 55L57 8L96 55Z" fill="#b9f6ff" />
        <path d="M57 8L63 35L43 54H94Z" fill="#639fda" />
        <path d="M37 32L57 8L76 32L59 25L51 34L47 26Z" fill="white" />
        <path d="M0 46Q33 56 70 47T100 49V56H0" fill="#e3feff" />
      </>}
      {name === 'moon' && <>
        <rect width="100" height="56" fill="#363886" />
        <circle cx="68" cy="20" r="13" fill="#ffebaf" />
        <path d="M18 11L21 17L27 19L21 21L18 27L16 21L10 19L16 17Z" fill="white" />
        <circle cx="37" cy="10" r="2.2" fill="#bcdfff" />
        <circle cx="88" cy="31" r="1.8" fill="white" />
        <path d="M-5 56Q37 23 105 49V56" fill="#a6aeec" />
        <ellipse cx="38" cy="45" rx="10" ry="3" fill="#8088c9" />
        <ellipse cx="73" cy="50" rx="6" ry="2" fill="#8088c9" />
      </>}
    </svg>
  )
}

function Slider({ t, label, value, commit }: Labels & { label: string; value: number; commit: (n: number) => void }) {
  const [draft, setDraft] = useState<number>()
  const editing = useRef(false)
  const shown = draft ?? value
  const release = (input: HTMLInputElement) => {
    if (!editing.current) return
    editing.current = false
    setDraft(undefined)
    if (input.valueAsNumber !== value) commit(input.valueAsNumber)
  }
  return (
    <label className={css.slider}>
      <span>{label}</span>
      <input
        type="range" min=".5" max="2" step=".05" value={shown} aria-label={label}
        aria-valuetext={t('controls.times', { value: shown })}
        onPointerDown={() => { editing.current = true }}
        onPointerUp={(event) => { release(event.currentTarget) }}
        onPointerCancel={() => { editing.current = false; setDraft(undefined) }}
        onKeyDown={(event) => {
          if (/^(Arrow|Home|End|Page)/u.test(event.key)) editing.current = true
        }}
        onKeyUp={(event) => { release(event.currentTarget) }}
        onBlur={(event) => { release(event.currentTarget) }}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber
          if (editing.current) setDraft(next)
          else if (value !== next) commit(next)
        }}
      />
      <span className={css.measure}>{t('controls.times', { value: shown })}</span>
    </label>
  )
}

function Palette({ t, color, onPick, backdrop }: Labels & { color: string; onPick: (color: string) => void; backdrop?: boolean }) {
  const [chosen, setChosen] = useState<string>()
  return (
    <div className={css.group} role="group" aria-label={t(backdrop ? 'studio.bg' : 'studio.recolor')}>
      <strong>{t(backdrop ? 'studio.bg' : 'studio.recolor')}</strong>
      <div className={css.palette}>
        {backdrop && (
          <button type="button" aria-label={t('controls.resetColor')} aria-pressed={!color} onClick={() => { onPick('') }}>
            {t('controls.backdrop')}
          </button>
        )}
        {colors.map(([name, value]) => (
          <button
            type="button" key={name} aria-label={t(`controls.${name}`)} title={t(`controls.${name}`)} aria-pressed={value === color}
            onClick={() => { setChosen(undefined); onPick(value) }}
          ><span style={{ background: value }} /></button>
        ))}
        <label className={css.wheel} title={t('controls.choose')}>
          <input type="color" value={chosen ?? (color || '#1680ff')} aria-label={t('controls.choose')}
            onChange={(event) => { setChosen(event.currentTarget.value) }} />
        </label>
      </div>
      {chosen && chosen !== color && (
        <button type="button" onClick={() => { onPick(chosen); setChosen(undefined) }}>
          <span className={css.swatch} style={{ background: chosen }} />
          {t('controls.useColor')}
        </button>
      )}
    </div>
  )
}

function Selected({
  t, settings, selection, onChange, onClear, game,
}: Omit<Controls, 'onAnimal' | 'selection'> & { selection: StudioSelection }) {
  const [text, setText] = useState('')
  const selected = (change: StudioChange) => change.target.selector === selection.selector
  const color = settings.changes.findLast(change => selected(change) && change.action === 'color')?.value ?? ''
  const edit = useCallback((action: StudioChange['action'], value = '') => {
    const changes = [...settings.changes, { target: selection, action, value }]
    onChange({ ...settings, changes })
  }, [onChange, selection, settings])
  const chooseColor = useCallback((value: string) => {
    if (selection.selector === 'body') onChange(withBackdrop(settings, { background: value }))
    else edit('color', value)
  }, [edit, onChange, selection, settings])
  let name = selection.label || t('studio.selection')
  if (/^(svg|div|canvas|img|body|main|section|span|path|button)$/iu.test(name)) name = t('studio.selection')
  if (game === 'mole' && selection.selector === '#gameCanvas') name = t('controls.mole')
  return (
    <section className={css.selected} aria-label={t('studio.selection')}>
      <div className={css.heading}>
        <strong>{t('studio.selected', { name })}</strong>
        <button type="button" className={css.clear} onClick={onClear}>{t('studio.clearSelection')}</button>
      </div>
      {selection.selector !== 'body' && <>
        <form className={css.word} onSubmit={(event) => {
          event.preventDefault()
          if (text.trim()) { edit('text', text.trim()); setText('') }
        }}>
          <input value={text} aria-label={t('studio.replace')} placeholder={t('controls.text')} maxLength={80}
            onChange={(event) => { setText(event.currentTarget.value) }} />
          <button type="submit" disabled={!text.trim()} className={css.apply}>{t('studio.setText')}</button>
        </form>
        <div className={css.three}>
          <button type="button" onClick={() => { edit('grow') }}>{t('studio.bigger')}</button>
          <button type="button" onClick={() => { edit('shrink') }}>{t('studio.smaller')}</button>
          <button type="button" onClick={() => { edit('hide') }}>{t('studio.hide')}</button>
        </div>
      </>}
      <Palette t={t} color={selection.selector === 'body' ? settings.background : color} onPick={chooseColor} />
      {settings.changes.some(selected) && (
        <button type="button" onClick={() => { onChange({ ...settings, changes: settings.changes.filter(change => !selected(change)) }) }}>
          {t('controls.restore')}
        </button>
      )}
    </section>
  )
}

/**
 * Expose the selected page's supported controls and keep each change as one undoable edit.
 * @param props - Work settings, selection and studio actions.
 * @returns Localized controls for the current work.
 */
export function StudioControls({ t, settings, onChange, selection, onClear, onAnimal, game }: Controls) {
  const update = useCallback((patch: Partial<StudioSettings>) => {
    if (Object.entries(patch).some(([key, value]) => settings[key as keyof StudioSettings] !== value)) {
      onChange({ ...settings, ...patch })
    }
  }, [onChange, settings])
  const chooseBackground = useCallback((background: string, theme = settings.theme) => {
    if (settings.scene || background !== settings.background || theme !== settings.theme
      || settings.changes.some(edit => edit.target.selector === 'body' && edit.action === 'color')) {
      onChange(withBackdrop(settings, { background, theme }))
    }
  }, [onChange, settings])
  const changeSpeed = useCallback((speed: number) => { update({ speed }) }, [update])
  const changeScale = useCallback((scale: number) => { update({ scale }) }, [update])
  return (
    <section className={css.controls} aria-label={t('studio.settings')}>
      {selection && (
        <Selected key={selection.selector} t={t} settings={settings} selection={selection}
          onChange={onChange} onClear={onClear} game={game} />
      )}
      {game === 'generic' && !selection && <p>{t('studio.generic')}</p>}
      {selection?.selector !== 'body' && (
        <div className={css.group} role="group" aria-label={t('studio.costume')}>
          <strong>{t(selection ? 'controls.actor' : 'studio.costume')}</strong>
          <div className={css.animals}>
            {animals.map((key, index) => (
              <button type="button" key={key} aria-label={t(key)} title={t(key)} onClick={() => { onAnimal(index) }}>
                <img alt="" src={'data:image/svg+xml,' + encodeURIComponent(animalArt(index))} />
              </button>
            ))}
          </div>
        </div>
      )}
      {(settings.character || settings.scene || settings.route.length > 0 || settings.sound) && (
        <div className={css.used} role="group" aria-label={t('controls.applied')}>
          {settings.character && <button type="button" onClick={() => { update({ character: '' }) }}>{t('studio.clearHero')}</button>}
          {settings.scene && <button type="button" onClick={() => { update({ scene: '' }) }}>{t('controls.clearScene')}</button>}
          {settings.route.length > 0 && <button type="button" onClick={() => { update({ route: [] }) }}>{t('studio.clearPath')}</button>}
          {settings.sound && <button type="button" onClick={() => { update({ sound: '' }) }}>{t('studio.clearSound')}</button>}
        </div>
      )}
      <div className={css.group} role="group" aria-label={t('studio.try')}>
        <strong>{t('studio.try')}</strong>
        <div className={css.scenes}>
          {scenes.map(scene => (
            <button type="button" key={scene} aria-label={t(`studio.${scene}`)} aria-pressed={!settings.scene && settings.theme === scene}
              onClick={() => { chooseBackground('', scene) }}>
              <Scene name={scene} />
              <span>{t(`controls.${scene}`)}</span>
            </button>
          ))}
        </div>
      </div>
      {game === 'native' && settings.theme !== 'original' && <p>{t(`controls.hint.${settings.theme}`)}</p>}
      {game !== 'generic' && (
        <div className={css.group} role="group" aria-label={t('studio.challenge')}>
          <strong>{t('studio.challenge')}</strong>
          <div className={css.three}>
            {levels.map(({ level, ...patch }) => (
              <button type="button" key={level}
                aria-pressed={settings.speed === patch.speed && settings.scale === patch.scale && settings.count === patch.count}
                onClick={() => { update(patch) }}>
                {t(`studio.${level}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className={css.parameters}>
        <Slider t={t} label={t('studio.speed')} value={settings.speed} commit={changeSpeed} />
        <Slider t={t} label={t(game === 'generic' ? 'controls.scale' : 'studio.size')} value={settings.scale}
          commit={changeScale} />
        {game !== 'generic' && <>
          <div className={css.options} role="group" aria-label={t('studio.time')}>
            <strong>{t('studio.time')}</strong>
            {[15, 30, 60, 90].map(duration => (
              <button type="button" key={duration} aria-pressed={settings.duration === duration}
                onClick={() => { update({ duration }) }}>
                {t('controls.seconds', { value: duration })}
              </button>
            ))}
          </div>
          <div className={css.options} role="group" aria-label={t(game === 'mole' ? 'studio.holes' : 'studio.count')}>
            <strong>{t(game === 'mole' ? 'studio.holes' : 'studio.count')}</strong>
            {[6, 9, 12].map(count => (
              <button key={count} type="button" aria-pressed={settings.count === count} onClick={() => { update({ count }) }}>
                {count}
              </button>
            ))}
          </div>
        </>}
      </div>
      <Palette t={t} color={settings.background} onPick={chooseBackground} backdrop />
    </section>
  )
}
