/** Published snapshots are independent of the current set of local folders. */
import { QRCodeSVG } from 'qrcode.react'
import {
  IconRefreshOutlineRegular, IconWarningOutlineRegular, TextShimmer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PublicationActions, PublicationState } from './publication-store.ts'
import css from './WorksGallery.module.css'
import layout from './PublicationGallery.module.css'

type Props = PropsLocale<'workbench'> & {
  state: PublicationState
  actions: PublicationActions
  showWorks: () => void
}

/**
 * @param props - Server list, localized controls and access to the current project's folder.
 * @returns Public links, sharing controls and withdrawal actions for this workspace.
 */
export function PublicationGallery({ state, actions, showWorks, t }: Props) {
  const loading = state.phase === 'loading'
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <section className={css.gallery} aria-label={t('nav.publications')}>
      <header className={css.header}>
        <div className={css.headline}>
          <h2 className={css.heading}>{t('nav.publications')}</h2>
          {state.phase === 'ready' && <span className={`${css.count} ${layout.count}`}>{t('publication.count', { count: state.items.length })}</span>}
        </div>
        <button type="button" className={css.icon} aria-label={t('publication.refresh')}
          disabled={loading || state.busy || state.phase === 'idle'} onClick={actions.refresh}>
          <IconRefreshOutlineRegular size={20} />
        </button>
        <button type="button" className={css.primary} onClick={showWorks}>{t('publication.goToWorks')}</button>
      </header>
      <div className={css.results}>
        {state.phase === 'idle' && <div className={css.empty}><p>{t('works.noSession')}</p></div>}
        {loading && state.items.length === 0 && (
          <div className={css.empty} role="status"><TextShimmer>{t('publication.loading')}</TextShimmer></div>
        )}
        {state.error && (
          <div className={css.empty}>
            <IconWarningOutlineRegular size={42} />
            <p role="alert">{t(`publication.error.${state.error}`)}</p>
            <button type="button" className={css.secondary} onClick={actions.refresh}>{t('works.retry')}</button>
          </div>
        )}
        {state.phase === 'ready' && state.items.length === 0 && (
          <div className={css.empty}>
            <div className={layout.star} aria-hidden="true" />
            <h3 className={css.title}>{t('publication.empty')}</h3>
            <p>{t('publication.hint')}</p>
          </div>
        )}
        {state.items.length > 0 && !state.error && (
          <div className={layout.list} aria-busy={loading}>
            {state.items.map(publication => (
              <article key={publication.id} className={layout.row} aria-label={publication.title}>
                <QRCodeSVG aria-hidden="true" value={publication.url} size={100} marginSize={4} level="M" />
                <div className={layout.details}>
                  <h3 className={css.title}>{publication.title}</h3>
                  <p>{t('publication.meta', { date: date.format(publication.publishedAt), files: publication.fileCount })}</p>
                  <a href={publication.url} target="_blank" rel="noopener noreferrer" dir="ltr">{publication.url}</a>
                </div>
                <div className={layout.controls}>
                  <button type="button" className={css.continue} onClick={() => { actions.show({ kind: 'share', publication }) }}>
                    {t('publication.qr')}
                  </button>
                  <button type="button" className={css.secondary} disabled={loading}
                    onClick={() => { actions.show({ kind: 'unpublish', publication }) }}>
                    {t('publishDialog.unpublish')}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
