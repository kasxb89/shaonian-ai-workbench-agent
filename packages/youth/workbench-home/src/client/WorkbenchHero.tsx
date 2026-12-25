/** Standalone home and the original conversation scroll body share a single composer. */
import { useEffect, type ReactNode } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { Direction, Example } from './directions.ts'
import { WorkbenchHome, type ActivityActions } from './WorkbenchHome.tsx'

/** Navigation stores and session actions shared with the sidebar. */
export interface WorkbenchHeroInjected extends ActivityActions {
  /** Open the recent workspace on first load when no main session is retained. */
  ensureSession: () => void
  hooks: {
    example: ObservableSnapshot<Example>
    directions: ObservableSnapshot<boolean>
    startRunning: ObservableSnapshot<boolean>
    favorites: ObservableSnapshot<readonly Direction[]>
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
  hero, children, ensureSession, useExample, useDirections, useWorkspaces, useSessions,
  useRemoteAccess, closeDirections, openDirections, chooseDirection, showExample, useStartRunning, useFavorites, toggleFavorite, t,
}: Props) {
  const example = useExample(value => value)
  const directions = useDirections(value => value)
  const startRunning = useStartRunning(value => value)
  const favorites = useFavorites(value => value)
  const hasWorkspace = useWorkspaces(state => state.phase === 'ready' && state.items.length > 0)
  const ready = useSessions(state => state.phase === 'ready')
  const canCreate = useRemoteAccess('session/create')
  useEffect(() => {
    if (hero && canCreate && hasWorkspace && ready) ensureSession()
  }, [hero, canCreate, hasWorkspace, ready, ensureSession])
  return (
    <div data-workbench={hero ? 'home' : 'session'}>
      {hero && (
        <WorkbenchHome
          startRunning={startRunning}
          favorites={favorites}
          toggleFavorite={toggleFavorite}
          openDirections={openDirections}
          showExample={showExample}
          example={example}
          directions={directions}
          closeDirections={closeDirections}
          chooseDirection={chooseDirection}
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
