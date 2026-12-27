/** Public project confirmation, link sharing and removal. */
import { useCallback, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Button, IconCheckOutlineRegular, IconCopyOutlineRegular, IconLinkOutlineRegular, Modal, writeClipboard,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PublicationFailure, WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import css from './PublishDialog.module.css'

/** The gallery owns the current publication request and its result. */
export type PublishDialogProps = PropsLocale<'workbench'> & {
  action: { kind: 'publish'; title: string; folder: string; updating: boolean }
    | { kind: 'share' | 'unpublish'; publication: WorkPublication }
  busy: boolean
  failure: PublicationFailure | null
  submit: () => void
  dismiss: () => void
}

function ShareResult({ publication, t }: PropsLocale<'workbench'> & { publication: WorkPublication }) {
  const { title, url } = publication
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle')
  const copy = useCallback(() => {
    setCopyState('copying')
    void writeClipboard(url).then((ok) => { setCopyState(ok ? 'copied' : 'failed') })
  }, [url])
  const copied = copyState === 'copied'
  const label = t('publishDialog.qr', { title })
  return (
    <div className={css.body}>
      <div className={css.result}>
        <QRCodeSVG
          role="img"
          aria-label={label}
          title={label}
          className={css.qr}
          size={240}
          marginSize={4}
          level="M"
          value={url}
        />
        <p className={css.lead}>{t('publishDialog.scan', { title })}</p>
      </div>
      <p className={css.url} dir="ltr">{url}</p>
      {copyState === 'failed' && <p className={css.error} role="alert">{t('publishDialog.copyFailed')}</p>}
      <div className={css.actions}>
        <a className={css.open} href={url} target="_blank" rel="noopener noreferrer">
          <IconLinkOutlineRegular size={16} aria-hidden="true" />
          {t('publishDialog.open')}
        </a>
        <Button
          data-modal-autofocus
          variant="primary"
          disabled={copyState === 'copying'}
          onClick={copy}
          icon={copied ? <IconCheckOutlineRegular size={16} /> : <IconCopyOutlineRegular size={16} />}
        >
          <span aria-live="polite">{t(copied ? 'publishDialog.copied' : 'publishDialog.copy')}</span>
        </Button>
      </div>
    </div>
  )
}

/**
 * Confirm a public change or share a verified URL without another request.
 * @param props - Selected project or publication, operation state and gallery actions.
 * @returns The active dialog with localized controls and feedback.
 */
export function PublishDialog({ action, busy, failure, submit, dismiss, t }: PublishDialogProps) {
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
      className={css.dialog ?? ''}
      contentClassName={css.content ?? ''}
      onClose={close}
      title={title}
      closeLabel={t('close')}
    >
      {action.kind === 'share' ? (
        <ShareResult key={action.publication.url} publication={action.publication} t={t} />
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
