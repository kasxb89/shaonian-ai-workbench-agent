/** Brand and navigation for the youth workbench. */
import { useId, useState, type ReactNode } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import {
  IconAppsAddOutlineRegular, IconLayersOutlineRegular, IconPlusOutlineMedium, IconWindowOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SidebarBrandMarkOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { WORKBENCH_DIRECTIONS, type Example } from './directions.ts'
import { WorksGallery } from './WorksGallery.tsx'
import type { WorkCard, WorksFailure, WorksState } from './works-store.ts'
import css from './WorkbenchBrand.module.css'

/** Navigation actions shared with the home screen and its example picker. */
export interface WorkbenchNavigationInjected {
  onHome: () => void
  onDirections: () => void
  onExample: (id: Example) => void
  refreshWorks: () => void
  runWork: (work: WorkCard) => void
  continueWork: (work: WorkCard) => void
  renameWork: (folder: string, name: string) => Promise<WorksFailure | null>
  removeWork: (folder: string) => Promise<WorksFailure | null>
  toggleWorkFavorite: (folder: string) => void
  hooks: {
    example: ObservableSnapshot<Example>
    directions: ObservableSnapshot<boolean>
    works: ObservableSnapshot<WorksState>
  }
}

type Layer = PropsLocale<'workbench'> & { children: ReactNode }
type NavigationProps = Pick<PropsRuntime<'sidebar.workbench'>, 'wide' | 'closeDrawer' | 'useRemoteAccess'>
  & Layer & InjectFace<WorkbenchNavigationInjected>
type CreateProps = Pick<PropsRuntime<'sidebar.session.action'>, 'wide'>
  & Layer & Pick<WorkbenchNavigationInjected, 'onHome'>

/**
 * Decorative workbench emblem for the sidebar and headline.
 * @param props - Requested square edge in pixels.
 * @returns The two-tone mark.
 */
export function WorkbenchSidebarMark({ size }: SidebarBrandMarkOwnerProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <path fill="#987aff" d="M18 0C20 13 23 16 36 18C23 20 20 23 18 36C16 23 13 20 0 18C13 16 16 13 18 0Z" />
      <path fill="#d8ff32" d="M18 0C20 13 23 16 36 18C30 19 26 20 23 23L18 18Z" />
    </svg>
  )
}

/**
 * Render the localized workbench name.
 * @param props - Workbench translator.
 * @returns The sidebar wordmark.
 */
export function WorkbenchSidebarName({ t }: PropsLocale<'workbench'>) {
  return <span className={css.name}>{t('nav.brand')}</span>
}

/**
 * Open the clean conversation home from the permission-gated New Session row.
 * @param props - Original rail control and the shared conversation home action.
 * @returns A labeled workbench button or the original narrow control.
 */
export function WorkbenchCreate({
  wide, children, onHome, t,
}: CreateProps) {
  if (!wide) return children
  return (
    <button type="button" className={css.create} onClick={onHome}>
      <IconPlusOutlineMedium size={21} />
      {t('nav.create')}
    </button>
  )
}

/**
 * Keep the Workspace browser mounted while switching between real projects and sample activities.
 * @param props - Sidebar layout, native browser, translator and shared workbench actions.
 * @returns The workbench navigation and original project browser.
 */
export function WorkbenchNavigation({
  wide, closeDrawer, children, onHome, onDirections, onExample, useExample, useDirections, useWorks,
  refreshWorks, runWork, continueWork, renameWork, removeWork, toggleWorkFavorite, useRemoteAccess, t,
}: NavigationProps) {
  const canCreate = useRemoteAccess('session/create')
  const example = useExample(id => id)
  const gallery = useDirections(value => value)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [projectsView, setProjectsView] = useState<'works' | 'sessions'>('works')
  const projectsId = useId()
  const showProjects = projectsOpen || !canCreate
  const showWorkViews = wide && canCreate
  const openHome = (action: () => void) => {
    setProjectsOpen(false)
    closeDrawer()
    action()
  }

  return (
    <>
      {wide && canCreate && (
        <nav className={css.navigation} aria-label={t('nav.brand')}>
          <button type="button" className={css.link} onClick={() => { openHome(onHome) }}>
            <IconWindowOutlineRegular size={20} />
            {t('nav.home')}
          </button>
          <button
            type="button"
            className={css.link}
            aria-expanded={showProjects}
            aria-controls={projectsId}
            onClick={() => {
              if (!projectsOpen) refreshWorks()
              setProjectsOpen(open => !open)
            }}
          >
            <IconLayersOutlineRegular size={20} />
            {t('nav.projects')}
          </button>
          <button type="button" className={css.link} aria-current={gallery && !showProjects || undefined} onClick={() => { openHome(onDirections) }}>
            <IconAppsAddOutlineRegular size={20} />
            {t('nav.directions')}
          </button>
          {!showProjects && (
            <section className={css.examples} aria-label={t('nav.examples')}>
              <h2>{t('nav.examples')}<span>{WORKBENCH_DIRECTIONS.length}</span></h2>
              {WORKBENCH_DIRECTIONS.map(({ example: id }) => (
                <button
                  key={id}
                  type="button"
                  className={css.example}
                  aria-current={!gallery && example === id ? 'true' : undefined}
                  onClick={() => { openHome(() => { onExample(id) }) }}
                >
                  <span className={`${css.cover} wb-${id}`} aria-hidden="true" />
                  {t(`nav.${id}`)}
                </button>
              ))}
            </section>
          )}
        </nav>
      )}
      {showWorkViews && showProjects && (
        <div className={css.projectTabs} role="tablist" aria-label={t('works.tabsLabel')}>
          <button type="button" role="tab" aria-selected={projectsView === 'works'} onClick={() => { setProjectsView('works'); refreshWorks() }}>
            {t('works.tab')}
          </button>
          <button type="button" role="tab" aria-selected={projectsView === 'sessions'} onClick={() => { setProjectsView('sessions') }}>
            {t('works.tabSessions')}
          </button>
        </div>
      )}
      {showWorkViews && showProjects && projectsView === 'works' && (
        <WorksGallery
          useWorks={useWorks}
          refresh={refreshWorks}
          run={runWork}
          continueWork={continueWork}
          rename={renameWork}
          remove={removeWork}
          toggleFavorite={toggleWorkFavorite}
          openDirections={onDirections}
          t={t}
        />
      )}
      <div id={projectsId} className={css.projects} hidden={showWorkViews && (!showProjects || projectsView === 'works')}>{children}</div>
    </>
  )
}
