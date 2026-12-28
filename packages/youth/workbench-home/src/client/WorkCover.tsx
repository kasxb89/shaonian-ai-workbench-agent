/** Project artwork and live thumbnails shared by the album and the studio. */
import { useEffect, useRef, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { WorkCard } from './works-store.ts'
import type { RenderThumbnail } from './work-thumbnail.ts'
import css from './WorkCover.module.css'

/** A refresh changes the revision. Without a renderer, only saved artwork or the title initial appears. */
export type WorkCoverProps = PropsLocale<'workbench'> & {
  work: WorkCard
  thumbnail: RenderThumbnail | undefined
  revision: number | undefined
}

function WorkThumbnail({
  work: { folder, entryPath, updatedAt }, revision, render,
}: Pick<WorkCoverProps, 'work' | 'revision'> & { render: RenderThumbnail }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const target = canvas.current
    if (!target) return
    let pending: AbortController | undefined
    const update = (visible: boolean) => {
      if (!visible) {
        pending?.abort()
        pending = undefined
        target.hidden = true
        target.width = 0
      } else if (!pending) {
        pending = new AbortController()
        render(folder, entryPath, target, pending.signal)
      }
    }
    if (typeof IntersectionObserver === 'undefined') {
      update(true)
      return () => { pending?.abort() }
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) update(entry.isIntersecting)
    }, { rootMargin: '120px' })
    observer.observe(target.parentElement ?? target)
    return () => {
      observer.disconnect()
      pending?.abort()
    }
  }, [folder, entryPath, render, updatedAt, revision])
  return <canvas ref={canvas} hidden data-pending="" width={0} height={0} />
}

/**
 * Fill a positioned preview area while the parent control owns its accessible label and actions.
 * @param props - Project, localized labels, refresh revision and shared thumbnail queue.
 * @returns A decorative preview with saved artwork or the title initial as a fallback.
 */
export function WorkCover({ work, t, revision, thumbnail }: WorkCoverProps) {
  const [failedUrl, setFailedUrl] = useState<string>()
  return (
    <span className={css.cover} aria-hidden="true">
      {work.coverUrl !== undefined && work.coverUrl !== failedUrl ? (
        <img src={work.coverUrl} alt="" loading="lazy" onError={() => { setFailedUrl(work.coverUrl) }} />
      ) : (
        <>
          <span className={css.initial}>{Array.from(work.title)[0]}</span>
          {thumbnail && <span className={css.loadingCover}>{t('works.previewLoading')}</span>}
        </>
      )}
      {thumbnail && <WorkThumbnail work={work} revision={revision} render={thumbnail} />}
    </span>
  )
}
