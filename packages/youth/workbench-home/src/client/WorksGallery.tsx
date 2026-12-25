/** Student works wall opened from the sidebar: run, continue, rename, remove and star works. */
import { useState } from 'react'
import {
  IconEditOutlineRegular, IconRefreshOutlineRegular, IconTrashOutlineRegular, IconTriangleRightFillRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { WorkCard, WorksFailure, WorksState } from './works-store.ts'
import css from './WorksGallery.module.css'

/** Entry-injected state and actions of the works gallery. */
export interface WorksGalleryInjected {
  hooks: { works: ObservableSnapshot<WorksState> }
  refresh: () => void
  run: (work: WorkCard) => void
  continueWork: (work: WorkCard) => void
  rename: (folder: string, name: string) => Promise<WorksFailure | null>
  remove: (folder: string) => Promise<WorksFailure | null>
  toggleFavorite: (folder: string) => void
  openDirections: () => void
}

/** Full props of the works gallery entry. */
export type WorksGalleryProps = PropsLocale<'workbench'> & InjectFace<WorksGalleryInjected>

/** Star used for the favorite toggle. */
function Star({ active }: { active: boolean }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" fill={active ? 'currentColor' : 'none'} aria-hidden="true">
      <path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1z" />
    </svg>
  )
}

/** Relative label for a work's last modification time. */
function modifiedLabel(timestamp: number, t: WorksGalleryProps['t']): string {
  const elapsed = Math.max(0, Date.now() - timestamp)
  if (elapsed < 60_000) return t('works.time.now')
  if (elapsed < 3_600_000) return t('works.time.minutes', { count: Math.floor(elapsed / 60_000) })
  if (elapsed < 86_400_000) return t('works.time.hours', { count: Math.floor(elapsed / 3_600_000) })
  return new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric' }).format(new Date(timestamp))
}

/**
 * Render the works wall from the shared works store.
 * @param props - Works snapshot hook, gallery actions and translator.
 * @returns the gallery with its loading, empty and error states.
 */
export function WorksGallery({
  useWorks, refresh, run, continueWork, rename, remove, toggleFavorite, openDirections, t,
}: WorksGalleryProps) {
  const state = useWorks(value => value)
  const [editing, setEditing] = useState<{ folder: string; name: string } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [actionError, setActionError] = useState<{ folder: string; failure: WorksFailure } | null>(null)
  const busy = state.busyFolder !== undefined

  const beginRename = (work: WorkCard): void => {
    setConfirming(null)
    setActionError(null)
    setEditing({ folder: work.folder, name: work.title })
  }
  const saveRename = (event: { preventDefault: () => void }): void => {
    event.preventDefault()
    if (editing === null) return
    const { folder } = editing
    const name = editing.name
    void rename(folder, name).then((failure) => {
      if (failure === null) {
        setEditing(null)
        setActionError(null)
      } else {
        setActionError({ folder, failure })
      }
    })
  }
  const confirmRemove = (folder: string): void => {
    void remove(folder).then((failure) => {
      if (failure === null) {
        setConfirming(null)
        setActionError(null)
      } else {
        setActionError({ folder, failure })
      }
    })
  }

  return (
    <section className={css.gallery} aria-label={t('works.title')}>
      <header className={css.header}>
        <h2>{t('works.title')}</h2>
        {state.phase === 'ready' && <span role="status" className={css.count}>{t('works.count', { count: state.works.length })}</span>}
        <button type="button" className={css.refresh} aria-label={t('works.refresh')} disabled={state.sessionId === undefined} onClick={refresh}>
          <IconRefreshOutlineRegular size={17} />
        </button>
      </header>
      {state.phase === 'idle' && <p className={css.hint}>{t('works.noSession')}</p>}
      {state.phase === 'loading' && state.works.length === 0 && <p className={css.hint} role="status">{t('works.loading')}</p>}
      {state.phase === 'error' && (
        <div className={css.empty}>
          <p role="alert">{t('works.loadFailed')}</p>
          <button type="button" onClick={refresh}>{t('works.retry')}</button>
        </div>
      )}
      {state.phase === 'ready' && state.works.length === 0 && (
        <div className={css.empty}>
          <p>{t('works.empty')}</p>
          <button type="button" onClick={openDirections}>{t('works.goCreate')}</button>
        </div>
      )}
      <div className={css.list}>
        {state.works.map((work) => {
          const isEditing = editing?.folder === work.folder
          const isConfirming = confirming === work.folder
          const folderBusy = state.busyFolder === work.folder
          const folderError = actionError?.folder === work.folder ? actionError.failure : null
          return (
            <article key={work.folder} className={css.card} aria-label={work.title}>
              <div className={css.coverWrap}>
                <button type="button" className={css.cover} onClick={() => { run(work) }} aria-label={t('works.runAria', { title: work.title })}>
                  {work.coverUrl !== undefined
                    ? <img src={work.coverUrl} alt="" />
                    : <span className={css.coverFallback} aria-hidden="true">{work.title.slice(0, 1)}</span>}
                  <span className={css.coverPlay} aria-hidden="true"><IconTriangleRightFillRegular size={18} /></span>
                </button>
                <button
                  type="button"
                  className={css.star}
                  aria-label={t(work.favorite ? 'works.unstar' : 'works.star', { title: work.title })}
                  aria-pressed={work.favorite}
                  onClick={() => { toggleFavorite(work.folder) }}
                >
                  <Star active={work.favorite} />
                </button>
              </div>
              <div className={css.info}>
                {isEditing ? (
                  <form className={css.renameForm} onSubmit={saveRename}>
                    <input
                      autoFocus
                      value={editing.name}
                      maxLength={32}
                      aria-label={t('works.renameLabel')}
                      disabled={folderBusy}
                      onChange={(event) => { setEditing({ folder: work.folder, name: event.target.value }) }}
                    />
                    <div className={css.actions}>
                      <button type="submit" className={css.run} disabled={folderBusy || editing.name.trim() === ''}>{t('works.save')}</button>
                      <button type="button" className={css.ghost} onClick={() => { setEditing(null); setActionError(null) }}>{t('works.cancel')}</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h3 className={css.title}>{work.title}</h3>
                    <p className={css.meta}>{t('works.meta', { files: work.fileCount, time: modifiedLabel(work.updatedAt, t) })}</p>
                    <div className={css.actions}>
                      <button type="button" className={css.run} disabled={busy} onClick={() => { run(work) }}>{t('works.run')}</button>
                      <button type="button" className={css.continue} disabled={busy} onClick={() => { continueWork(work) }}>{t('works.continue')}</button>
                      <button type="button" className={css.icon} aria-label={t('works.renameAria', { title: work.title })} disabled={busy} onClick={() => { beginRename(work) }}>
                        <IconEditOutlineRegular size={16} />
                      </button>
                      <button type="button" className={css.icon} aria-label={t('works.removeAria', { title: work.title })} disabled={busy} onClick={() => { setActionError(null); setConfirming(work.folder) }}>
                        <IconTrashOutlineRegular size={16} />
                      </button>
                    </div>
                  </>
                )}
                {folderError !== null && <p className={css.error} role="alert">{t(`works.error.${folderError}`)}</p>}
                {isConfirming && (
                  <div className={css.confirm} role="group" aria-label={t('works.confirmLabel')}>
                    <p>{t('works.confirmText', { title: work.title })}</p>
                    <div className={css.actions}>
                      <button type="button" className={css.danger} disabled={folderBusy} onClick={() => { confirmRemove(work.folder) }}>{t('works.remove')}</button>
                      <button type="button" className={css.ghost} onClick={() => { setConfirming(null) }}>{t('works.cancel')}</button>
                    </div>
                  </div>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
