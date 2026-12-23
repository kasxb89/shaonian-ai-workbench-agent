/** Blank-home frame layer: the workbench backdrop plus the auto-open effect for a cold start. */
import { useEffect, type ReactNode } from 'react'
import type { HeroFrameOwnerProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { WorkbenchBackdrop } from './WorkbenchBackdrop.tsx'

/** Business share injected into the blank-home frame layer. */
export interface WorkbenchHeroInjected {
  /** Open a blank session in the recent workspace when the app starts without one. */
  readonly ensureSession: () => void
}

/** Frame layer props: hero flag, wrapped scroll body, and the injected session starter. */
export interface WorkbenchHeroProps extends HeroFrameOwnerProps {
  /** The wrapped scroll body. */
  readonly children: ReactNode
  /** Open a blank session when none is current. */
  readonly ensureSession: WorkbenchHeroInjected['ensureSession']
}

/**
 * Frame layer for the blank home: mounts the animated backdrop and, when the
 * app starts with no session at all, opens one in the recent workspace so the
 * direction cards and composer are usable immediately.
 * @param props - hero flag, wrapped children, and injected session starter.
 * @returns the backdrop layer wrapping the children.
 */
export function WorkbenchHero({ hero, children, ensureSession }: WorkbenchHeroProps) {
  useEffect(() => {
    if (!hero) return
    const timer = setTimeout(() => { ensureSession() }, 250)
    return () => { clearTimeout(timer) }
  }, [hero, ensureSession])
  return <WorkbenchBackdrop hero={hero}>{children}</WorkbenchBackdrop>
}
