/** Project selection and local certificate details, shared by new and existing publications. */
import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import {
  IconCheckOutlineRegular, IconCopyOutlineRegular, IconLinkOutlineRegular, writeClipboard,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import type { WorksState } from './works-store.ts'
import type { PublicationActions, PublicationState } from './publication-store.ts'
import { drawCreationCertificate } from './creation-certificate.ts'
import { printCertificate } from './print-certificate.ts'
import templateUrl from './assets/creation-certificate.jpg'
import css from './CertificateCard.module.css'

/** Local print fields. These never become publication metadata. */
export interface CertificateDetails {
  student: string
  title: string
}

/** Save a PNG through the active platform's file service. */
export type SaveCertificate = (blob: Blob, name: string) => Promise<'saved' | 'requested' | 'cancelled'>

type Locale = PropsLocale<'workbench'>
type Draft = {
  kind: 'draft'
  works: WorksState
  initialFolder: string | undefined
  publications: PublicationState
  publish: PublicationActions['publish']
}
type Issued = {
  kind: 'issued'
  publication: WorkPublication
  details: CertificateDetails | undefined
  saveCertificate: SaveCertificate
}

function ShareLinks({ publication, t }: Locale & { publication: WorkPublication }) {
  const { url, title } = publication
  const [copy, setCopy] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle')
  const label = t('publishDialog.qr', { title })
  return (
    <div className={css.share}>
      <QRCodeSVG role="img" aria-label={label} title={label} value={url} level="M" marginSize={4} size={132} fgColor="#173775" />
      <div className={css.links}>
        <p>{t('publishDialog.scan', { title })}</p>
        <p className={css.url} dir="ltr">{url}</p>
        <div className={css.tools}>
          <a href={url} target="_blank" rel="noopener noreferrer">
            <IconLinkOutlineRegular size={16} aria-hidden="true" />{t('publishDialog.open')}
          </a>
          <button type="button" data-modal-autofocus disabled={copy === 'copying'} onClick={() => {
            setCopy('copying')
            void writeClipboard(url).then((ok) => { setCopy(ok ? 'copied' : 'failed') })
          }}>
            {copy === 'copied' ? <IconCheckOutlineRegular size={16} /> : <IconCopyOutlineRegular size={16} />}
            <span aria-live="polite">{t(copy === 'copied' ? 'publishDialog.copied' : 'publishDialog.copy')}</span>
          </button>
        </div>
        {copy === 'failed' && <p role="alert">{t('publishDialog.copyFailed')}</p>}
      </div>
    </div>
  )
}

function png(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new DOMException('PNG encoding failed', 'EncodingError'))
    }, 'image/png')
  })
}

/**
 * Drafts show the original artwork. Only a server publication supplies a QR code and date.
 * @param props - Current workspace selection or one verified publication and local print fields.
 * @returns Project information card with a live print preview and a publication or save action.
 */
export function CertificateCard(props: Locale & (Draft | Issued)) {
  const { t } = props
  const [selected, setSelected] = useState(() => props.kind === 'draft' ? props.initialFolder : undefined)
  const publication = props.kind === 'issued' ? props.publication : undefined
  const works = props.kind === 'draft' ? props.works.works : []
  const work = selected === undefined ? works[0] : works.find(row => row.folder === selected)
  if (selected === undefined && work) setSelected(work.folder)
  const [student, setStudent] = useState(() => props.kind === 'issued' ? props.details?.student ?? '' : '')
  const [edited, setEdited] = useState(() => props.kind === 'issued' ? props.details?.title : undefined)
  const title = edited ?? publication?.title ?? work?.title ?? ''
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'requested' | 'failed' | 'printFailed'>('idle')
  const [image, setImage] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const template = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const qr = useRef<HTMLCanvasElement>(null)
  const tooLong = Array.from(title.trim()).length > 32
  const valid = !!student.trim() && !!title.trim() && !tooLong
  const busy = saving === 'saving' || (props.kind === 'draft' && props.publications.busy)
  const canPublish = props.kind === 'draft' && work && image === 'loaded'
    && props.works.phase === 'ready' && props.publications.phase === 'ready'
  const updating = props.kind === 'draft' && props.publications.items.some(item => item.folder === work?.folder)
  const url = publication?.url
  const publishedAt = publication?.publishedAt

  useEffect(() => {
    if (image !== 'loaded' || !template.current || !canvas.current) return
    try {
      const details = { student, title: tooLong ? '' : title }
      if (url && publishedAt !== undefined && qr.current) {
        drawCreationCertificate(canvas.current, template.current, { ...details, publishedAt, qr: qr.current })
      } else {
        drawCreationCertificate(canvas.current, template.current, details)
      }
    } catch {
      setImage('failed')
    }
  }, [student, title, tooLong, image, url, publishedAt])

  const confirm = () => {
    if (props.kind !== 'draft' || !valid || !canPublish || busy) return
    props.publish({
      kind: 'publish', title: work.title, folder: work.folder, updating,
      certificate: { student: student.trim(), title: title.trim() },
    })
  }
  const save = async () => {
    if (props.kind !== 'issued' || busy || !canvas.current || !valid || image !== 'loaded') return
    setSaving('saving')
    try {
      const preview = canvas.current
      const file = await png(preview)
      if (canvas.current !== preview) return
      const name = title.trim().replace(/[\\/:*?"<>|]/gu, '-')
      const status = await props.saveCertificate(file, t('certificate.filename', { name }))
      setSaving(status === 'cancelled' ? 'idle' : status)
    } catch {
      setSaving('failed')
    }
  }
  const print = () => {
    if (!canvas.current || busy || !valid || image !== 'loaded' || !publication) return
    try {
      printCertificate(canvas.current)
      setSaving('idle')
    } catch {
      setSaving('printFailed')
    }
  }

  return (
    <div className={css.container} data-issued={!!publication}>
      <div className={css.sheet}>
        <div className={css.fields}>
          <div className={css.intro}>
            <h3>{t('certificate.heading')}</h3>
            <p>{t(publication ? 'certificate.issued' : 'certificate.intro')}</p>
          </div>
          {props.kind === 'draft' && (
            <label className={css.field}>
              <span>{t('certificate.project')}</span>
              <select value={work?.folder ?? ''} disabled={busy || !works.length} onChange={(event) => {
                setSelected(event.currentTarget.value)
                setEdited(undefined)
                setStudent('')
              }}>
                {!work && <option value="">{t('certificate.select')}</option>}
                {works.map(row => (
                  <option key={row.folder} value={row.folder}>
                    {row.title === row.folder ? row.title : t('certificate.choice', { title: row.title, folder: row.folder })}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={css.field}>
            <span>{t('certificate.student')}</span>
            <input autoComplete="off" value={student} placeholder={t('certificate.studentHint')} maxLength={12}
              disabled={busy} required onChange={(event) => { setStudent(event.currentTarget.value); setSaving('idle') }} />
          </label>
          <label className={css.field}>
            <span>{t('certificate.title')}</span>
            <input autoComplete="off" value={title} placeholder={t('certificate.titleHint')} maxLength={32}
              aria-invalid={tooLong} disabled={busy} required onChange={(event) => { setEdited(event.currentTarget.value); setSaving('idle') }} />
          </label>
          {tooLong && <p role="alert">{t('certificate.length')}</p>}
          <p className={css.privacy}>{t('certificate.privacy')}</p>
          {publication && <ShareLinks publication={publication} t={t} />}
          {props.kind === 'draft' && props.works.phase === 'error' && <p role="alert">{t('works.loadFailed')}</p>}
          {props.kind === 'draft' && props.works.phase === 'ready' && !works.length && <p>{t('certificate.noProject')}</p>}
          {props.kind === 'draft' && props.publications.error && (
            <p role="alert">{t(`publication.error.${props.publications.error}`)}</p>
          )}
          {props.kind === 'draft' && work && (
            <div className={css.notice}>
              <p>{t('certificate.publicNotice')}</p>
              {updating && <p>{t('publishDialog.replace')}</p>}
            </div>
          )}
          {props.kind === 'draft' ? (
            <button className={css.primary} type="button" disabled={busy || !valid || !canPublish} onClick={confirm}>
              {t(busy ? 'publishDialog.publishing' : 'certificate.publish')}
            </button>
          ) : (
            <div className={css.outputs}>
              <button className={css.download} type="button" disabled={busy || !valid || image !== 'loaded'} onClick={() => { void save() }}>
                {t(busy ? 'certificate.saving' : 'certificate.save')}
              </button>
              <button className={css.primary} type="button" disabled={busy || !valid || image !== 'loaded'} onClick={print}>
                {t('certificate.print')}
              </button>
            </div>
          )}
          {saving === 'failed' && <p role="alert">{t('certificate.saveFailed')}</p>}
          {saving === 'printFailed' && <p role="alert">{t('certificate.printFailed')}</p>}
          {saving === 'saved' && <p role="status">{t('certificate.saved')}</p>}
          {saving === 'requested' && <p role="status">{t('certificate.requested')}</p>}
        </div>
        <div className={css.preview}>
          <img key={attempt} ref={template} src={templateUrl} alt="" hidden
            onLoad={() => { setImage('loaded') }} onError={() => { setImage('failed') }} />
          {url && <QRCodeCanvas ref={qr} hidden value={url} size={720} level="M" marginSize={4} />}
          {image === 'failed' ? (
            <div className={css.recovery}>
              <p role="alert">{t('certificate.previewFailed')}</p>
              <button type="button" onClick={() => { setImage('loading'); setAttempt(attempt + 1) }}>{t('works.retry')}</button>
            </div>
          ) : (
            <canvas ref={canvas} role="img" aria-label={t('certificate.preview')} aria-busy={image === 'loading'}
              className={css.paper} width={2560} height={3624} />
          )}
        </div>
      </div>
    </div>
  )
}
