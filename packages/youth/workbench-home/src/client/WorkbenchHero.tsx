/** Standalone home and the original conversation scroll body share a single composer. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconChevronDownOutlineMedium, IconSparkleRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { Direction, Example } from './directions.ts'
import type { StepsState } from './steps-store.ts'
import { WorkbenchHome, type ActivityActions } from './WorkbenchHome.tsx'

/** Navigation stores and session actions shared with the sidebar. */
export interface WorkbenchHeroInjected extends ActivityActions {
  /** Open the recent workspace on first load when no main session is retained. */
  ensureSession: () => void
  hooks: {
    example: ObservableSnapshot<Example>
    directions: ObservableSnapshot<boolean>
    greeting: ObservableSnapshot<boolean>
    startRunning: ObservableSnapshot<boolean>
    favorites: ObservableSnapshot<readonly Direction[]>
    steps: ObservableSnapshot<StepsState>
  }
}

type Props = PropsRuntime<'conversation.hero.frame'> & InjectFace<WorkbenchHeroInjected>
  & PropsLocale<'workbench'> & { children: ReactNode }

/**
 * Open the recent workspace once its lists have arrived and show the selected activity.
 * @param props - Frame state, locale and the native composer subtree.
 * @returns A stable wrapper that leaves active conversations in the native layout.
 */
export function WorkbenchHero({
  hero, children, ensureSession, useExample, useDirections, useGreeting, useWorkspaces, useSessions,
  useRemoteAccess, closeDirections, openDirections, chooseDirection, showExample, useStartRunning, useFavorites, useSteps,
  prepareExample, toggleFavorite, t,
}: Props) {
  const example = useExample(value => value)
  const directions = useDirections(value => value)
  const greeting = useGreeting(value => value)
  const startRunning = useStartRunning(value => value)
  const favorites = useFavorites(value => value)
  const stepsActive = useSteps(state => state.mainSessionId !== undefined && state.bySession[state.mainSessionId] !== undefined)
  const hasWorkspace = useWorkspaces(state => state.phase === 'ready' && state.items.length > 0)
  const ready = useSessions(state => state.phase === 'ready')
  const canCreate = useRemoteAccess('session/create')
  const surface = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (hero && surface.current) surface.current.scrollTop = 0
  }, [hero, greeting, directions, example])
  useEffect(() => {
    if (hero && canCreate && hasWorkspace && ready) ensureSession()
  }, [hero, canCreate, hasWorkspace, ready, ensureSession])
  return (
    <div ref={surface} data-workbench={hero ? 'home' : 'session'}
      data-welcome={hero && greeting && !directions || undefined}
      data-browsing={hero && directions || undefined}>
      {hero && (
        <WorkbenchHome
          startRunning={startRunning}
          favorites={favorites}
          toggleFavorite={toggleFavorite}
          openDirections={openDirections}
          showExample={showExample}
          example={example}
          directions={directions}
          greeting={greeting}
          closeDirections={closeDirections}
          chooseDirection={chooseDirection}
          prepareExample={prepareExample}
          stepsActive={stepsActive}
          t={t}
        />
      )}
      {children}
    </div>
  )
}

/**
 * Label an editable blank draft, leaving workspace and model prompts to the composer.
 * @param props - Workbench translator.
 * @returns The short prompt.
 */
export function WorkbenchPlaceholder({ t }: PropsLocale<'workbench'>) {
  return <span>{t('placeholder')}</span>
}

/**
 * Reveal the native workspace, preset, permission and model controls on the welcome page.
 * @param props - Workbench translator.
 * @returns The compact composer disclosure.
 */
export function WorkbenchAssistant({ t }: PropsLocale<'workbench'>) {
  const [open, setOpen] = useState(false)
  return (
    <button type="button" data-assistant-toggle="" aria-expanded={open}
      title={t('home.options')} onClick={() => { setOpen(value => !value) }}>
      <IconSparkleRegular size={22} />
      {t('home.assistant')}
      <IconChevronDownOutlineMedium size={16} />
    </button>
  )
}
