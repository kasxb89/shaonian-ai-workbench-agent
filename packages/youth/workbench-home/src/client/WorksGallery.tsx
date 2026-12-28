/** Workspace album with project previews, favorites and file actions. */
import { useCallback, useMemo, useState, type SyntheticEvent } from 'react'
import {
  IconEditOutlineRegular, IconFolderOpenOutlineRegular, IconRefreshOutlineRegular, IconTrashOutlineRegular,
  IconTriangleRightFillRegular, IconWarningOutlineRegular, Modal, TextShimmer, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Star } from './ActivityGallery.tsx'
import { WorkCover, type WorkCoverProps } from './WorkCover.tsx'
import type { WorkCard, WorksFailure, WorksState } from './works-store.ts'
import { createThumbnailQueue, type ReadPreviewFile, type WatchWork } from './work-thumbnail.ts'
import css from './WorksGallery.module.css'

/** Entry-injected state and actions of the works gallery. */
export interface WorksGalleryInjected {
  hooks: { works: ObservableSnapshot<WorksState> }
  refresh: () => void
  run: (work: WorkCard) => void
  publish: (work: WorkCard) => void
  continueWork: (work: WorkCard) => void
  rename: (folder: string, name: string) => Promise<WorksFailure | null>
  remove: (folder: string) => Promise<WorksFailure | null>
  toggleFavorite: (folder: string) => void
  openDirections: () => void
}

/** Gallery controls, including the workspace picker when hosted by the projects view. */
export type WorksGalleryProps = PropsLocale<'workbench'> & InjectFace<WorksGalleryInjected> & {
  onChooseWorkspace?: () => void
  readPreviewFile?: ReadPreviewFile | undefined
  watchWork?: WatchWork
  openStudio?: ((work: WorkCard) => void) | undefined
}

type Action = 'rename' | 'remove'
type TileProps = WorkCoverProps & Pick<WorksGalleryProps, 'run' | 'publish' | 'continueWork' | 'rename' | 'remove' | 'toggleFavorite'> & {
  openStudio: WorksGalleryProps['openStudio']
  busy: boolean
}
type DialogProps = Pick<TileProps, 't' | 'work' | 'busy' | 'rename' | 'remove'> & {
  action: Action
  dismiss: () => void
}

function modifiedLabel(timestamp: number, t: WorksGalleryProps['t']): string {
  const elapsed = Math.max(0, Date.now() - timestamp)
  if (elapsed < 60_000) return t('works.time.now')
  if (elapsed < 3_600_000) return t('works.time.minutes', { count: Math.floor(elapsed / 60_000) })
  if (elapsed < 86_400_000) return t('works.time.hours', { count: Math.floor(elapsed / 3_600_000) })
  return new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric' }).format(new Date(timestamp))
}

function WorkDialog({ t, work, busy, rename, remove, action, dismiss }: DialogProps) {
  const editing = action === 'rename'
  const [name, setName] = useState(work.title)
  const [failure, setFailure] = useState<WorksFailure | null>(null)
  const invalid = editing && (name.trim() === '' || name.length > 32)
  const close = useCallback(() => { if (!busy) dismiss() }, [busy, dismiss])
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || invalid) return
    const result = editing ? rename(work.folder, name) : remove(work.folder)
    void result.then((error) => {
      if (error === null) dismiss()
      else setFailure(error)
    }, () => { setFailure('failed') })
  }
  return (
    <Modal
      open
      className={css.dialog ?? ''}
      contentClassName={css.dialogContent ?? ''}
      onClose={close}
      title={editing ? t('works.renameAria', { title: work.title }) : t('works.confirmLabel')}
      closeLabel={t('close')}
    >
      <form className={css.form} onSubmit={submit} aria-busy={busy}>
        {editing ? (
          <label className={css.field}>
            {t('works.renameLabel')}
            <input
              data-modal-autofocus
              value={name}
              maxLength={32}
              disabled={busy}
              aria-invalid={invalid || failure === 'invalid-name' || failure === 'name-taken'}
              onChange={(event) => { setName(event.target.value); setFailure(null) }}
            />
          </label>
        ) : (
          <p className={css.warning}>{t('works.confirmText', { title: work.title })}</p>
        )}
        {failure !== null && <p className={css.error} role="alert">{t(`works.error.${failure}`)}</p>}
        <div className={css.formButtons}>
          <button type="button" data-modal-autofocus={editing ? undefined : true} className={css.secondary} onClick={close} disabled={busy}>
            {t('works.cancel')}
          </button>
          <button type="submit" className={editing ? css.primary : css.danger} disabled={busy || invalid}>
            {t(editing ? 'works.save' : 'works.remove')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function WorkTile({
  work, busy, thumbnail, revision, run, publish, continueWork, rename, remove, toggleFavorite, t, openStudio,
}: TileProps) {
  const [action, setAction] = useState<Action | null>(null)
  const dismiss = useCallback(() => { setAction(null) }, [])
  const title = work.title
  const starLabel = t(work.favorite ? 'works.unstar' : 'works.star', { title })
  const editLabel = t('works.renameAria', { title })
  const deleteLabel = t('works.removeAria', { title })
  return (
    <article className={css.tile} aria-label={title}>
      <div className={css.preview}>
        <button type="button" className={css.cover} onClick={() => { run(work) }} aria-label={t('works.runAria', { title })} disabled={busy}>
          <WorkCover t={t} work={work} revision={revision} thumbnail={thumbnail} />
        </button>
        <Tooltip label={starLabel} side="bottom" portal>
          <button
            type="button"
            className={css.star}
            aria-label={starLabel}
            aria-pressed={work.favorite}
            disabled={busy}
            onClick={() => { toggleFavorite(work.folder) }}
          >
            <Star active={work.favorite} />
          </button>
        </Tooltip>
      </div>
      <div className={css.caption}>
        <h3 className={css.title}>{title}</h3>
        <Tooltip label={editLabel} side="top" portal>
          <button type="button" className={css.icon} aria-label={editLabel} disabled={busy} onClick={() => { setAction('rename') }}>
            <IconEditOutlineRegular size={18} />
          </button>
        </Tooltip>
        <Tooltip label={deleteLabel} side="top" portal>
          <button type="button" className={css.icon} aria-label={deleteLabel} disabled={busy} onClick={() => { setAction('remove') }}>
            <IconTrashOutlineRegular size={18} />
          </button>
        </Tooltip>
      </div>
      <p className={css.meta}>{t('works.meta', { files: work.fileCount, time: modifiedLabel(work.updatedAt, t) })}</p>
      <div className={css.actions}>
        <button type="button" className={css.secondary} disabled={busy} onClick={() => { run(work) }}>
          <IconTriangleRightFillRegular size={15} />
          {t('works.run')}
        </button>
        <button type="button" className={css.continue} disabled={busy} onClick={() => { continueWork(work) }}>
          {t('works.continue')}
        </button>
        {openStudio && <button type="button" className={css.continue} disabled={busy} aria-label={t('studio.edit', { title })}
          onClick={() => { openStudio(work) }}>{t('studio.title')}</button>}
        <button type="button" className={css.primary} aria-label={t('publication.publishAria', { title })}
          disabled={busy} onClick={() => { publish(work) }}>
          {t('publication.publish')}
        </button>
      </div>
      {action !== null && (
        <WorkDialog
          t={t}
          action={action}
          work={work}
          busy={busy}
          rename={rename}
          remove={remove}
          dismiss={dismiss}
        />
      )}
    </article>
  )
}

/**
 * List projects from one workspace. Switching sessions drops any pending edit and favorite filter.
 * @param props - Store selector, localized labels, project operations and navigation commands.
 * @returns A responsive album or a workspace, loading, empty or retry prompt.
 */
export function WorksGallery({ useWorks, ...props }: WorksGalleryProps) {
  const state = useWorks(value => value)
  return <Album key={state.sessionId} state={state} {...props} />
}

function Album({
  state, refresh, run, publish, continueWork, rename, remove, toggleFavorite,
  openDirections, onChooseWorkspace, readPreviewFile, watchWork, openStudio, t,
}: Omit<WorksGalleryProps, 'useWorks'> & { state: WorksState }) {
  const [savedOnly, setSavedOnly] = useState(false)
  const thumbnail = useMemo(() => state.sessionId && readPreviewFile
    ? createThumbnailQueue(readPreviewFile, state.sessionId, watchWork)
    : undefined, [state.sessionId, readPreviewFile, watchWork])
  const works = savedOnly ? state.works.filter(work => work.favorite) : state.works
  const busy = state.busyFolder !== undefined || state.phase === 'loading'
  return (
    <section className={css.gallery} aria-label={t('works.title')}>
      <header className={css.header}>
        <div className={css.headline}>
          <h2 className={css.heading}>{t('works.title')}</h2>
          {state.phase === 'ready' && <span role="status" className={css.count}>{t('works.count', { count: works.length })}</span>}
        </div>
        {state.works.length > 0 && (
          <div className={css.filters}>
            <button type="button" aria-pressed={!savedOnly} onClick={() => { setSavedOnly(false) }}>{t('gallery.all')}</button>
            <button type="button" aria-pressed={savedOnly} onClick={() => { setSavedOnly(true) }}>
              <Star active={savedOnly} />
              {t('gallery.saved')}
            </button>
          </div>
        )}
        <Tooltip label={t('works.refresh')} side="bottom" portal>
          <button type="button" className={css.icon} aria-label={t('works.refresh')} disabled={busy || state.sessionId === undefined} onClick={refresh}>
            <IconRefreshOutlineRegular size={20} />
          </button>
        </Tooltip>
      </header>
      <div className={css.results}>
        {state.phase === 'idle' && (
          <div className={css.empty}>
            <IconFolderOpenOutlineRegular size={48} />
            <p>{t('works.noSession')}</p>
            {onChooseWorkspace && <button type="button" className={css.primary} onClick={onChooseWorkspace}>{t('works.chooseWorkspace')}</button>}
          </div>
        )}
        {state.phase === 'loading' && works.length === 0 && (
          <div className={css.empty} role="status"><TextShimmer>{t('works.loading')}</TextShimmer></div>
        )}
        {state.phase === 'error' && (
          <div className={css.empty}>
            <IconWarningOutlineRegular size={42} />
            <p role="alert">{t('works.loadFailed')}</p>
            <button type="button" className={css.primary} onClick={refresh}>{t('works.retry')}</button>
          </div>
        )}
        {state.phase === 'ready' && state.works.length === 0 && (
          <div className={css.empty}>
            <div className={`${css.postcard} wb-animation`} aria-hidden="true" />
            <p>{t('works.empty')}</p>
            <button type="button" className={css.primary} onClick={openDirections}>{t('works.goCreate')}</button>
          </div>
        )}
        {state.phase === 'ready' && state.works.length > 0 && works.length === 0 && (
          <div className={css.empty}>
            <Star active />
            <p>{t('works.noFavorites')}</p>
          </div>
        )}
        {works.length > 0 && (
          <div className={css.list} aria-busy={busy}>
            {works.map(work => (
              <WorkTile
                key={work.folder}
                t={t}
                work={work}
                thumbnail={thumbnail}
                openStudio={openStudio}
                revision={state.revision}
                busy={busy}
                run={run}
                publish={publish}
                continueWork={continueWork}
                rename={rename}
                remove={remove}
                toggleFavorite={toggleFavorite}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
