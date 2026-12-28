/** Published snapshots are independent of the current set of local folders. */
import { QRCodeSVG } from 'qrcode.react'
import {
  IconRefreshOutlineRegular, TextShimmer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PublicationActions, PublicationState } from './publication-store.ts'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { WorkbenchNavigationInjected } from './WorkbenchBrand.tsx'
import { CertificateCard } from './CertificateCard.tsx'
import css from './WorksGallery.module.css'
import layout from './PublicationGallery.module.css'

type Props = PropsLocale<'workbench'> & Pick<InjectFace<WorkbenchNavigationInjected>, 'useWorks' | 'refreshWorks'> & {
  initialFolder: string | undefined
  state: PublicationState
  actions: PublicationActions
  showWorks: () => void
}

/**
 * @param props - Server list, localized controls and access to the current project's folder.
 * @returns Public links, sharing controls and withdrawal actions for this workspace.
 */
export function PublicationGallery({ state, actions, showWorks, t, useWorks, refreshWorks, initialFolder }: Props) {
  const works = useWorks(value => value)
  const loading = state.phase === 'loading'
  // Clear the shared workstation's draft only when a new certificate has been issued.
  const issued = state.action?.kind === 'share' && state.action.certificate
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <section className={css.gallery} aria-label={t('nav.publications')}>
      <header className={css.header}>
        <div className={css.headline}>
          <h2 className={css.heading}>{t('nav.publications')}</h2>
          {state.phase === 'ready' && <span className={`${css.count} ${layout.count}`}>{t('publication.count', { count: state.items.length })}</span>}
        </div>
        <button type="button" className={css.icon} aria-label={t('publication.refresh')}
          disabled={loading || state.busy || !works.sessionId} onClick={() => { refreshWorks(); actions.refresh() }}>
          <IconRefreshOutlineRegular size={20} />
        </button>
        <button type="button" className={css.secondary} onClick={showWorks}>{t('publication.goToWorks')}</button>
      </header>
      <div className={css.results}>
        <CertificateCard key={issued ? 'issued' : 'draft'} kind="draft" t={t} works={works}
          initialFolder={initialFolder} publications={state} publish={actions.publish} />
        {state.phase === 'idle' && <div className={css.empty}><p>{t('works.noSession')}</p></div>}
        {loading && state.items.length === 0 && (
          <div className={css.empty} role="status"><TextShimmer>{t('publication.loading')}</TextShimmer></div>
        )}
        {state.phase === 'ready' && state.items.length === 0 && (
          <p className={layout.empty}>{t('publication.empty')}</p>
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
