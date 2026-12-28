/** Public project confirmation, link sharing and removal. */
import { useCallback } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { CertificateCard, type CertificateDetails, type SaveCertificate } from './CertificateCard.tsx'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PublicationFailure, WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import css from './PublishDialog.module.css'

/** The gallery owns the current publication request and its result. */
export type PublishDialogProps = PropsLocale<'workbench'> & {
  action: { kind: 'publish'; title: string; folder: string; updating: boolean; certificate: CertificateDetails }
    | { kind: 'share'; publication: WorkPublication; certificate?: CertificateDetails | undefined }
    | { kind: 'unpublish'; publication: WorkPublication }
  saveCertificate: SaveCertificate
  busy: boolean
  failure: PublicationFailure | null
  submit: () => void
  dismiss: () => void
}

/**
 * Confirm a public change or share a verified URL without another request.
 * @param props - Selected project or publication, operation state and gallery actions.
 * @returns The active dialog with localized controls and feedback.
 */
export function PublishDialog({ action, busy, failure, submit, dismiss, saveCertificate, t }: PublishDialogProps) {
  const close = useCallback(() => { if (!busy) dismiss() }, [busy, dismiss])
  const title = action.kind === 'publish'
    ? t(action.updating ? 'publishDialog.update' : 'publishDialog.publish')
    : t(action.kind === 'share' ? 'publishDialog.share' : 'publishDialog.unpublish')
  const confirm = action.kind === 'publish'
    ? t(action.updating ? 'publishDialog.confirmUpdate' : 'publishDialog.confirm')
    : t('publishDialog.confirmRemoval')
  const progress = t(action.kind === 'publish' ? 'publishDialog.publishing' : 'publishDialog.removing')
  return (
    <Modal
      key={action.kind}
      open
      className={action.kind === 'share' ? `${css.dialog} ${css.issued}` : css.dialog ?? ''}
      contentClassName={css.content ?? ''}
      onClose={close}
      title={title}
      closeLabel={t('close')}
    >
      {action.kind === 'share' ? (
        <CertificateCard key={action.publication.url} kind="issued" publication={action.publication}
          details={action.certificate} saveCertificate={saveCertificate} t={t} />
      ) : (
        <div className={css.body} aria-busy={busy}>
          {action.kind === 'publish' ? (
            <>
              <p className={css.lead}>{t('publishDialog.public', { title: action.title })}</p>
              <p className={css.notice}>{t('publishDialog.files')}</p>
              <p className={css.note}>{t('publishDialog.replace')}</p>
            </>
          ) : (
            <p className={css.lead}>{t('publishDialog.remove', { title: action.publication.title })}</p>
          )}
          {failure !== null && <p className={css.error} role="alert">{t(`publication.error.${failure}`)}</p>}
          <div className={css.actions}>
            <Button data-modal-autofocus variant="outline" onClick={close} disabled={busy}>
              {t(failure === 'unverified' ? 'publishDialog.dismiss' : 'works.cancel')}
            </Button>
            {failure !== 'unverified' && (
              <Button variant="primary" onClick={submit} disabled={busy}>
                {busy ? progress : confirm}
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
