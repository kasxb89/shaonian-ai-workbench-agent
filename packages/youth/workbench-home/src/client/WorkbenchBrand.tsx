/** Top navigation and project library, with the original workspace browser kept mounted. */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { IconPlusOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SidebarBrandMarkOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { WorksGallery } from './WorksGallery.tsx'
import { StudioWorkspace, type StudioHandle } from './StudioWorkspace.tsx'
import type { StudioDraft, StudioSave } from './studio-types.ts'
import type { GenerateAssets } from './studio-ai.ts'
import { PublicationGallery } from './PublicationGallery.tsx'
import { PublishDialog } from './PublishDialog.tsx'
import type { SaveCertificate } from './CertificateCard.tsx'
import type { PublicationActions, PublicationState } from './publication-store.ts'
import type { WorkCard, WorksFailure, WorksState } from './works-store.ts'
import type { ReadPreviewFile, WatchWork } from './work-thumbnail.ts'
import css from './WorkbenchBrand.module.css'

/** Navigation actions shared by the home screen and the works library. */
export interface WorkbenchNavigationInjected {
  onHome: () => void
  onDirections: () => void
  refreshWorks: () => void
  readPreviewFile: ReadPreviewFile
  saveStudio: StudioSave
  generateAssets?: GenerateAssets | undefined
  studioDraft: StudioDraft
  watchWork: WatchWork
  runWork: (work: WorkCard) => void
  continueWork: (work: WorkCard) => void
  renameWork: (folder: string, name: string) => Promise<WorksFailure | null>
  removeWork: (folder: string) => Promise<WorksFailure | null>
  toggleWorkFavorite: (folder: string) => void
  publicationActions: PublicationActions
  saveCertificate: SaveCertificate
  hooks: {
    directions: ObservableSnapshot<boolean>
    works: ObservableSnapshot<WorksState>
    interactivePreview: ObservableSnapshot<boolean>
    publications: ObservableSnapshot<PublicationState>
  }
}

type Layer = PropsLocale<'workbench'> & { children: ReactNode }
type NavigationProps = Pick<PropsRuntime<'sidebar.workbench'>, 'wide' | 'closeDrawer' | 'useRemoteAccess' | 'usePanelInfo'>
  & Layer & InjectFace<WorkbenchNavigationInjected>
type CreateProps = Pick<PropsRuntime<'sidebar.session.action'>, 'wide'>
  & Layer & Pick<WorkbenchNavigationInjected, 'onHome'>

/**
 * Decorative folded star shared by the workbench and creation steps.
 * @param props - Requested width in pixels.
 * @returns The blue paper mark.
 */
export function WorkbenchSidebarMark({ size }: SidebarBrandMarkOwnerProps) {
  return <span className={css.mark} style={{ width: size }} aria-hidden="true" />
}

/**
 * Render the localized workbench name.
 * @param props - Workbench translator.
 * @returns The workbench wordmark.
 */
export function WorkbenchSidebarName({ t }: PropsLocale<'workbench'>) {
  return <span className={css.name}>{t('nav.brand')}</span>
}

/**
 * @param props - Original compact control and the shared home action.
 * @returns New creation action or the original rail control.
 */
export function WorkbenchCreate({ wide, children, onHome, t }: CreateProps) {
  if (!wide) return children
  return (
    <button type="button" className={css.create} onClick={onHome}>
      <IconPlusOutlineMedium size={18} />
      {t('nav.create')}
    </button>
  )
}

/**
 * Keep the workspace browser alive while the user moves between the gallery and the studio.
 * @param props - Navigation actions, localized labels and the native browser.
 * @returns Page navigation and the selected library view.
 */
export function WorkbenchNavigation({
  wide, closeDrawer, children, onHome, onDirections, useDirections, useWorks, usePanelInfo,
  refreshWorks, runWork, continueWork, renameWork, removeWork, toggleWorkFavorite, useRemoteAccess, t,
  publicationActions, usePublications, saveCertificate, readPreviewFile, useInteractivePreview, watchWork, saveStudio, studioDraft,
  generateAssets,
}: NavigationProps) {
  const canCreate = useRemoteAccess('session/create')
  const gallery = useDirections(value => value)
  const works = useWorks(state => state)
  const session = works.sessionId
  const interactive = useInteractivePreview(value => value)
  const panel = usePanelInfo(info => info.activePanelId)
  const publications = usePublications(state => state)
  const [library, setLibrary] = useState<'works' | 'sessions' | 'publications' | 'studio' | null>(null)
  const [initialWork, setInitialWork] = useState<WorkCard>()
  const studio = useRef<StudioHandle>(null)
  const [initialFolder, setInitialFolder] = useState<string>()
  const projectsOpen = library === 'works' || library === 'sessions'
  const [selection, setSelection] = useState({ session, panel })
  const projectsId = useId()
  if (selection.session !== session || selection.panel !== panel) {
    if (selection.session !== session) {
      setInitialFolder(undefined)
      setInitialWork(undefined)
    }
    setSelection({ session, panel })
    if (library === 'sessions') setLibrary(null)
  }
  const navigate = useCallback((action: () => void) => {
    if (studio.current) studio.current.leave(action)
    else action()
  }, [])
  const leave = useCallback((action: () => void) => {
    setLibrary(null)
    closeDrawer()
    action()
  }, [closeDrawer])
  const home = useCallback(() => { navigate(() => { leave(onHome) }) }, [leave, navigate, onHome])
  const browse = useCallback(() => { navigate(() => { leave(onDirections) }) }, [leave, navigate, onDirections])
  const play = useCallback((work: WorkCard) => { leave(() => { runWork(work) }) }, [leave, runWork])
  const resume = useCallback((work: WorkCard) => { leave(() => { continueWork(work) }) }, [leave, continueWork])
  const showSessions = useCallback(() => { setLibrary('sessions') }, [])
  const openStudio = useCallback((work?: WorkCard) => {
    setInitialWork(work)
    setLibrary('studio')
    refreshWorks()
  }, [refreshWorks])
  const showChat = useCallback(() => { setLibrary(null); closeDrawer() }, [closeDrawer])
  const pickWorkspace = useCallback(() => { navigate(showSessions) }, [navigate, showSessions])
  // Reopening the selected item leaves both the panel and session identifiers unchanged.
  const revealSelected = (event: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
    if ('key' in event && (!event.defaultPrevented || (event.key !== 'Enter' && event.key !== ' '))) return
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return
    const item = event.target.closest('button, [role="treeitem"]')
    if (item?.matches('button[aria-current="page"], [role="treeitem"][aria-selected="true"]')) setLibrary(null)
  }
  const showWorks = useCallback(() => {
    setLibrary('works')
    refreshWorks()
  }, [refreshWorks])
  const publish = useCallback((work: WorkCard) => {
    setInitialFolder(work.folder)
    setLibrary('publications')
  }, [])
  useEffect(() => {
    if (session && (library === 'publications' || library === 'works')) publicationActions.refresh()
  }, [session, library, publicationActions])
  const chooseStudio = library === 'studio' && !session
  if (!wide && library !== 'studio') return children
  return (
    <>
      <header className={css.header} data-workbench-nav="" translate="no">
        <button className={css.brand} type="button" onClick={home} disabled={!canCreate}>
          <WorkbenchSidebarMark size={48} />
          <WorkbenchSidebarName t={t} />
        </button>
        <nav className={css.navigation} aria-label={t('nav.brand')}>
          {canCreate && <>
            <button type="button" aria-current={!library && !gallery && !panel ? 'page' : undefined} onClick={home}>
              {t('nav.home')}
            </button>
            <button type="button" aria-current={!library && gallery && !panel ? 'page' : undefined} onClick={browse}>
              {t('nav.directions')}
            </button>
          </>}
          <button type="button" aria-expanded={library === 'studio'} aria-controls={projectsId}
            aria-current={library === 'studio' ? 'page' : undefined}
            onClick={() => { if (library !== 'studio') openStudio() }}>
            {t('studio.title')}
          </button>
          <button type="button" aria-expanded={projectsOpen} aria-controls={projectsId}
            aria-current={projectsOpen ? 'page' : undefined} onClick={() => { if (projectsOpen) setLibrary(null); else navigate(showWorks) }}>
            {t('nav.projects')}
          </button>
          <button type="button" aria-expanded={library === 'publications'} aria-controls={projectsId}
            aria-current={library === 'publications' ? 'page' : undefined}
            onClick={() => { navigate(() => {
              setInitialFolder(undefined)
              if (library !== 'publications') refreshWorks()
              setLibrary(library === 'publications' ? null : 'publications')
            }) }}>
            {t('nav.publications')}
          </button>
        </nav>
      </header>
      <div className={css.library} id={projectsId} data-workbench-library="" hidden={!library}>
        {chooseStudio ? (
          <div className={css.bar}>
            <strong>{t('studio.noSession')}</strong>
            {canCreate && <WorkbenchCreate t={t} wide onHome={home}>{null}</WorkbenchCreate>}
          </div>
        ) : library === 'studio' ? (
          <StudioWorkspace key={session} ref={studio} t={t} initial={initialWork} works={works}
            watchWork={watchWork}
            read={readPreviewFile} save={saveStudio} draft={studioDraft} interactive={interactive} generateAssets={generateAssets}
            canCreate={canCreate} showChat={showChat}
            showSessions={pickWorkspace} refresh={refreshWorks} />
        ) : library === 'publications' ? (
          <PublicationGallery key={session} state={publications} actions={publicationActions} showWorks={showWorks}
            useWorks={useWorks} refreshWorks={refreshWorks} initialFolder={initialFolder} t={t} />
        ) : <div className={css.bar}>
          <div className={css.projectTabs} role="tablist" aria-label={t('works.tabsLabel')}>
            <button type="button" role="tab" aria-selected={library === 'works'} onClick={showWorks}>
              {t('works.tab')}
            </button>
            <button type="button" role="tab" aria-selected={library === 'sessions'} onClick={showSessions}>
              {t('works.tabSessions')}
            </button>
          </div>
          {canCreate && <WorkbenchCreate t={t} wide onHome={home}>{null}</WorkbenchCreate>}
        </div>}
        {library === 'works' && (
          <WorksGallery
            useWorks={useWorks}
            readPreviewFile={interactive ? readPreviewFile : undefined}
            watchWork={watchWork}
            openStudio={openStudio}
            refresh={refreshWorks}
            run={play}
            publish={publish}
            continueWork={resume}
            rename={renameWork}
            remove={removeWork}
            toggleFavorite={toggleWorkFavorite}
            openDirections={browse}
            onChooseWorkspace={showSessions}
            t={t}
          />
        )}
        <div className={css.projects} hidden={library !== 'sessions' && !chooseStudio} onClick={revealSelected} onKeyDown={revealSelected}>
          {children}
        </div>
      </div>
      {publications.action && !(publications.action.kind === 'publish' && publications.busy) && (
        <PublishDialog
          action={publications.action}
          saveCertificate={saveCertificate}
          busy={publications.busy}
          failure={publications.failure}
          submit={publicationActions.submit}
          dismiss={publicationActions.dismiss}
          t={t}
        />
      )}
    </>
  )
}
