/** Creation step cards shown above the composer for a direction started from the workbench home. */
import { IconCheckOutlineRegular, IconChevronDownOutlineMedium, IconChevronUpOutlineMedium, IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { WORKBENCH_DIRECTIONS } from './directions.ts'
import { stepsEn, stepsZh } from './steps-locale.ts'
import type { StepsState } from './steps-store.ts'
import { WorkbenchSidebarMark } from './WorkbenchBrand.tsx'
import css from './CreationSteps.module.css'

/** Entry-injected step progress and wizard actions. */
export interface CreationStepsInjected {
  hooks: { steps: ObservableSnapshot<StepsState>; locale: ObservableSnapshot<LocaleSnapshot> }
  select: (sessionId: SessionId, index: number) => void
  toggleDone: (sessionId: SessionId, index: number, stepCount: number) => void
  setHidden: (sessionId: SessionId, hidden: boolean) => void
  clear: (sessionId: SessionId) => void
  /** Append one step prompt to the Session draft and focus its composer. */
  insertSuggestion: (sessionId: SessionId, text: string) => boolean
  /** Mark the inserted step done and show the next step. */
  advanceStep: (sessionId: SessionId, index: number, stepCount: number) => void
}

/** Full props of the creation steps dock entry. */
export type CreationStepsProps = PropsRuntime<'conversation.input.dock'> & InjectFace<CreationStepsInjected> & PropsLocale<'workbench'>

/** Props consumed by the creation steps view, without the framework standard seat. */
export type CreationStepsViewProps = Pick<
  CreationStepsProps,
  'sessionId' | 'useSteps' | 'useLocale' | 'select' | 'toggleDone' | 'setHidden' | 'clear' | 'insertSuggestion' | 'advanceStep' | 't'
>

/**
 * Render the steps in the composer stack while a started direction is active.
 * @param props - Session identity, step snapshot hook, wizard verbs and translator.
 * @returns the collapsed chip or expanded steps bar, or null without an active wizard.
 */
export function CreationSteps({
  sessionId, useSteps, useLocale, select, toggleDone, setHidden, clear, insertSuggestion, advanceStep, t,
}: CreationStepsViewProps) {
  const progress = useSteps(state => state.bySession[sessionId])
  const language = useLocale(state => state.active)
  if (progress === undefined) return null
  const steps = (language.toLowerCase().startsWith('zh') ? stepsZh : stepsEn)[progress.direction]
  const direction = WORKBENCH_DIRECTIONS.find(item => item.id === progress.direction)
  if (direction === undefined) return null
  const last = steps.length - 1
  const current = Math.min(Math.max(progress.current, 0), last)
  const step = steps[current]
  if (step === undefined) return null
  if (progress.hidden === true) {
    return (
      <div className={css.dock} data-wb-steps="collapsed">
        <button type="button" className={css.chip} onClick={() => { setHidden(sessionId, false) }} aria-label={t('steps.expand')}>
          <WorkbenchSidebarMark size={16} />
          {t('steps.chip', { title: t(`${direction.id}.title`), done: progress.done, total: steps.length })}
          <IconChevronUpOutlineMedium size={16} />
        </button>
      </div>
    )
  }
  const complete = progress.done >= steps.length
  return (
    <div className={css.dock} data-wb-steps>
      <section className={css.panel} aria-label={t('steps.region')}>
        <header className={css.header}>
          <span className={css.heading}><WorkbenchSidebarMark size={16} />{t('steps.heading', { title: t(`${direction.id}.title`) })}</span>
          <span className={css.progress}>{t('steps.progress', { done: progress.done, total: steps.length })}</span>
          <button type="button" className={css.tool} aria-label={t('steps.collapse')} onClick={() => { setHidden(sessionId, true) }}>
            <IconChevronDownOutlineMedium size={16} />
          </button>
          <button type="button" className={css.tool} aria-label={t('steps.dismiss')} title={t('steps.dismiss')} onClick={() => { clear(sessionId) }}>
            <IconCloseOutlineRegular size={16} />
          </button>
        </header>
        <ol className={css.steps} data-count={steps.length}>
          {steps.map((item, index) => {
            const done = index < progress.done
            return (
              <li key={item.title} className={css.step} data-current={index === current} data-done={done}>
                <button
                  type="button"
                  className={css.check}
                  aria-label={t(done ? 'steps.uncheck' : 'steps.check', { title: item.title })}
                  aria-pressed={done}
                  onClick={() => { toggleDone(sessionId, index, steps.length) }}
                >
                  {done ? <IconCheckOutlineRegular size={15} /> : <span aria-hidden="true">{index + 1}</span>}
                </button>
                <button
                  type="button"
                  className={css.label}
                  aria-current={index === current ? 'step' : undefined}
                  onClick={() => { select(sessionId, index) }}
                >
                  {item.title}
                </button>
              </li>
            )
          })}
        </ol>
        <div className={css.suggestion}>
          {complete
            ? <p className={css.done}>{t('steps.complete')}</p>
            : <p className={css.text}>{step.prompt}</p>}
          {!complete && (
            <button
              type="button"
              className={css.insert}
              onClick={() => {
                const inserted = insertSuggestion(sessionId, t('steps.draftLine', { step: current + 1, title: step.title, prompt: step.prompt }))
                if (inserted) advanceStep(sessionId, current, steps.length)
              }}
            >
              {t('steps.insert')}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
