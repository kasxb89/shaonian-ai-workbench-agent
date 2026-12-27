/** Interactive project examples and the activity picker above the native composer. */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  IconCloseOutlineRegular, IconFullscreenOutlineRegular, IconStopFillRegular, IconTriangleRightFillRegular,
  IconChevronLeftOutlineMedium,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { WORKBENCH_DIRECTIONS, type Direction, type Example, type Activity } from './directions.ts'
import { ActivityGallery } from './ActivityGallery.tsx'
import { ArtExamples } from './ArtExamples.tsx'
import { SchoolExamples } from './SchoolExamples.tsx'
import { TechExamples } from './TechExamples.tsx'
import { Experiments } from './Experiments.tsx'
import { WorkbenchSidebarMark } from './WorkbenchBrand.tsx'
import css from './WorkbenchHome.module.css'

const ideas = {
  moon: ['crater', 'base'],
  wave: ['height', 'period'],
  maze: ['keys', 'time'],
} as const

const CALM_PROMPTS = [
  { id: 'web', label: 'home.prompt.web' },
  { id: 'story', label: 'home.prompt.story' },
  { id: 'game', label: 'home.prompt.game' },
  { id: 'assistant', label: 'home.prompt.assistant' },
] as const

const RECOMMENDATIONS = ['story', 'moon', 'math', 'maze'] as const

type Problem = 'workspace' | 'failed' | 'blocked'
type Locale = PropsLocale<'workbench'>

/** Activity selection only initializes the draft. The composer owns submission. */
export interface ActivityActions {
  closeDirections: () => void
  openDirections: () => void
  showExample: (id: Example, run: boolean) => void
  toggleFavorite: (id: Direction) => void
  chooseDirection: (preset: Direction, prompt: string) => Promise<Problem | null>
  /** Write the direction's starter page into the workspace; resolves its relative path or null. */
  prepareExample: (example: Example) => Promise<string | null>
}

type Props = Locale & ActivityActions & {
  example: Example
  directions: boolean
  /** Whether the clean conversation home replaces the selected example preview. */
  greeting: boolean
  startRunning: boolean
  favorites: readonly Direction[]
  /** Whether the main Session already runs the creation steps bar. */
  stepsActive: boolean
}

function Moon({ running, t }: Locale & { running: boolean }) {
  const [place, setPlace] = useState<typeof ideas.moon[number] | null>(null)
  return (
    <>
      {ideas.moon.map(id => (
        <button
          key={id}
          type="button"
          className={css.spot}
          data-place={id}
          aria-label={t(`${id}.explore`)}
          aria-pressed={place === id}
          onClick={() => { setPlace(place === id ? null : id) }}
        />
      ))}
      {place !== null ? (
        <aside className={css.fact} aria-live="polite">
          <button type="button" aria-label={t('close')} onClick={() => { setPlace(null) }}>
            <IconCloseOutlineRegular size={18} />
          </button>
          <strong>{t(`${place}.label`)}</strong>
          <p>{t(`${place}.info`)}</p>
        </aside>
      ) : running && <span role="status" className={css.hint}>{t('moon.hint')}</span>}
    </>
  )
}

function Demo({ example, t }: Locale & { example: Exclude<Example, 'moon'> }) {
  switch (example) {
    case 'maze':
    case 'wave':
      return <Experiments example={example} t={t} />
    case 'music':
    case 'animation':
    case 'story':
    case 'art':
    case 'world3d':
      return <ArtExamples example={example} t={t} />
    case 'math':
    case 'english':
    case 'space':
    case 'writing':
    case 'slides':
      return <SchoolExamples example={example} t={t} />
    case 'miniprogram':
    case 'puzzle':
    case 'robot':
    case 'assistant':
    case 'data':
      return <TechExamples example={example} t={t} />
  }
}

function Preview({ item, startRunning, openDirections, t }: Locale & Pick<Props, 'startRunning' | 'openDirections'> & { item: Activity }) {
  const { example } = item
  const [running, setRunning] = useState(startRunning)
  const [expanded, setExpanded] = useState(false)
  const [fullscreenError, setFullscreenError] = useState(false)
  const preview = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sync = () => { setExpanded(document.fullscreenElement === preview.current) }
    document.addEventListener('fullscreenchange', sync)
    return () => { document.removeEventListener('fullscreenchange', sync) }
  }, [])
  const expand = () => {
    const stage = preview.current
    if (!stage) return
    setFullscreenError(false)
    const result = expanded ? document.exitFullscreen() : stage.requestFullscreen()
    void result.catch(() => { setFullscreenError(true) })
  }
  return (
    <div ref={preview} className={css.preview}>
      <header className={css.heading}>
        <div className={css.name}>
          <button type="button" className={css.kind} aria-label={t('gallery.back')} onClick={openDirections}>
            <IconChevronLeftOutlineMedium size={18} />
            {t('nav.directions')} <span> / </span>
            {example === 'moon' || example === 'wave' || example === 'maze' ? t(`${example}.kind`) : t(`${item.id}.title`)}
          </button>
          <h1>{t(`nav.${example}`)}</h1>
        </div>
        <button
          type="button"
          className={css.run}
          aria-pressed={running}
          onClick={() => { setRunning(!running) }}
        >
          {running ? <IconStopFillRegular size={20} /> : <IconTriangleRightFillRegular size={22} />}
          {t(running ? 'stop' : 'run')}
        </button>
        {document.fullscreenEnabled && (
          <button
            type="button"
            className={css.expand}
            aria-label={t(expanded ? 'collapse' : 'expand')}
            onClick={expand}
          >
            {expanded ? <IconCloseOutlineRegular size={22} /> : <IconFullscreenOutlineRegular size={22} />}
          </button>
        )}
      </header>
      {fullscreenError && <p role="status" className={css.status}>{t('fullscreenError')}</p>}
      <div className={css.stage} data-example={example} data-playing={running} aria-label={t(`nav.${example}`)} role="group">
        {example === 'moon' || !running ? (
          <div className={`${css.art} wb-${example}`} data-running={running}>
            {example === 'moon' && <Moon key={String(running)} running={running} t={t} />}
          </div>
        ) : <Demo example={example} t={t} />}
      </div>
    </div>
  )
}

/**
 * Let students try an example before selecting an activity and drafting a prompt.
 * @param props - Current selection, gallery actions, draft editor and translator.
 * @returns The gallery or the current project above the composer.
 */
export function WorkbenchHome({
  example, directions, greeting, startRunning, favorites, toggleFavorite, showExample, closeDirections, openDirections, chooseDirection,
  prepareExample, stepsActive, t,
}: Props) {
  const [status, setStatus] = useState<Problem | 'pending' | null>(null)
  const pending = status === 'pending'
  const project = WORKBENCH_DIRECTIONS.find(item => item.example === example)
  const pick = useCallback(async (item: Activity, prompt: string) => {
    if (pending) return
    setStatus('pending')
    const problem = await chooseDirection(item.id, prompt).catch(() => 'failed' as const)
    setStatus(problem)
    if (problem === null && (directions || greeting)) showExample(item.example, false)
  }, [pending, chooseDirection, directions, greeting, showExample])
  const pickStarter = useCallback(async (item: Activity) => {
    if (pending) return
    setStatus('pending')
    const path = await prepareExample(item.example).catch(() => null)
    const prompt = path === null ? t(`${item.id}.starter`) : t('gallery.starterDraft', { path })
    const problem = await chooseDirection(item.id, prompt).catch(() => 'failed' as const)
    setStatus(problem)
    if (problem === null && directions) showExample(item.example, false)
  }, [pending, prepareExample, chooseDirection, directions, showExample, t])
  const preview = useCallback((item: Activity) => { showExample(item.example, true) }, [showExample])
  const createProject = useCallback((item: Activity) => { void pick(item, t(`${item.id}.opener`)) }, [pick, t])
  if (!project) return null

  return (
    <section className={css.home} aria-label={t('nav.home')} data-gallery={directions}
      data-guided={stepsActive || undefined} data-greeting={greeting && !directions || undefined}>
      <ActivityGallery
        visible={directions}
        pending={pending}
        favorites={favorites}
        toggleFavorite={toggleFavorite}
        preview={preview}
        createProject={createProject}
        close={closeDirections}
        t={t}
      />
      {!directions && (greeting ? (
        <section className={css.calm} aria-label={t('home.region')}>
          <div className={css.banner}>
            <h1>{t('home.headline')}</h1>
          </div>
          <div className={css.recommendations}>
            <div className={css.starters} role="group" aria-label={t('home.prompts')}>
              {CALM_PROMPTS.map((entry) => {
                const item = WORKBENCH_DIRECTIONS.find(direction => direction.id === entry.id)
                if (item === undefined) return null
                return (
                  <button
                    key={entry.id}
                    data-starter={entry.id}
                    type="button"
                    disabled={pending}
                    onClick={() => { void pick(item, t(`${entry.id}.opener`)) }}
                  >
                    {t(entry.label)}
                  </button>
                )
              })}
            </div>
            <div className={css.intro}>
              <h2>{t('home.inspiration')}</h2>
              <button type="button" className={css.browse} onClick={openDirections}>
                {t('home.browse', { count: WORKBENCH_DIRECTIONS.length })}
              </button>
            </div>
            <div className={css.shelf}>
              {RECOMMENDATIONS.map(id => (
                <button type="button" key={id} className={css.recommendation}
                  aria-label={t('gallery.demo', { title: t(`nav.${id}`) })} onClick={() => { showExample(id, true) }}>
                  <span className={css.picture} data-scene={id} aria-hidden="true" />
                  <strong>{t(`nav.${id}`)}</strong>
                  <span>{t(`home.${id}`)}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <>
          <Preview key={example} item={project} startRunning={startRunning} openDirections={openDirections} t={t} />
          {!stepsActive && (
            <div className={css.ideas}>
              {example === 'moon' || example === 'wave' || example === 'maze' ? (
                <>
                  <h2><WorkbenchSidebarMark size={31} />{t(`${example}.question`)}</h2>
                  {ideas[example].map(idea => (
                    <button
                      key={idea}
                      type="button"
                      disabled={pending}
                      onClick={() => { void pick(project, t(`${idea}.draft`)) }}
                    >
                      {t(`${idea}.label`)}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <h2><WorkbenchSidebarMark size={31} />{t('gallery.question')}</h2>
                  <button type="button" disabled={pending} onClick={() => { void pickStarter(project) }}>
                    {t('gallery.starter')}
                  </button>
                  <button type="button" disabled={pending} onClick={() => { void pick(project, t(`${project.id}.opener`)) }}>
                    {t('gallery.fresh')}
                  </button>
                </>
              )}
            </div>
          )}
        </>
      ))}
      {status !== null && <p className={css.status} role="status">{t(status)}</p>}
    </section>
  )
}
