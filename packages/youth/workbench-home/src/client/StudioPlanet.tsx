/** A spatial view of the same real projects, covers and guarded editor actions as the studio. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, IconCloseOutlineRegular,
  IconFlatListOutlineRegular, IconGlobeOutlineRegular, IconLayersOutlineMedium, IconPlusOutlineMedium,
  IconPauseOutlineRegular, IconPlayOutlineRegular, IconSearchOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { AtlasGlobe, AtlasSky, AtlasSpace } from './AtlasSpace.tsx'
import { guessWorkKind } from './studio-ideas.ts'
import { WorkCover, type WorkCoverProps } from './WorkCover.tsx'
import type { WorkCard } from './works-store.ts'
import css from './StudioPlanet.module.css'

type PlanetProps = PropsLocale<'workbench'> & Partial<Pick<WorkCoverProps, 'revision' | 'thumbnail'>> & {
  works: readonly WorkCard[]
  scope?: string
  onBack?: () => void
  onOpen: (work: WorkCard) => void
  onFuse: (a: WorkCard, b: WorkCard) => void
  onNew: () => void
}

const PER_PAGE = 6
const styles = ['ocean', 'amber', 'crystal', 'jade', 'coral', 'aurora'] as const

function readStyle(key: string) {
  try {
    const raw = localStorage.getItem(key)
    return raw !== null && styles[Number(raw)] ? Number(raw) : undefined
  } catch {
    // Storage may be unavailable in a private browser. The atlas still works in memory.
    return undefined
  }
}

/**
 * Resolve focus and ordered selections against the current works, including across search and pagination.
 * @param props - Saved works, preview queue, localized labels and guarded editor actions.
 * @returns The project atlas with a searchable list, a live inspector and two-stage mixing.
 */
export function StudioPlanet({ works, t, scope = '', thumbnail, revision, onOpen, onFuse, onNew, onBack }: PlanetProps) {
  const [pageIndex, setPage] = useState(0)
  const [focused, setFocus] = useState<string>()
  const [showing, setShowing] = useState(false)
  const showButton = useRef<HTMLButtonElement>(null)
  const [list, setList] = useState(false)
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<string[] | null>(null)
  const [overrides, setOverrides] = useState(new Map<string, number>())
  const [unsaved, setUnsaved] = useState(false)
  const styleKey = useCallback((work: WorkCard) => 'studio.atlas.v1:' + JSON.stringify([scope, work.folder]), [scope])
  const colors = useMemo(() => new Map(works.map((work, index) => {
    const key = styleKey(work)
    return [work.folder, overrides.get(key) ?? readStyle(key) ?? index % styles.length]
  })), [works, overrides, styleKey])
  const appearance = useCallback((work: WorkCard) => colors.get(work.folder) ?? 0, [colors])
  const customize = (work: WorkCard, index: number) => {
    const key = styleKey(work)
    setOverrides(prev => new Map(prev).set(key, index))
    try {
      localStorage.setItem(key, String(index))
      setUnsaved(false)
    } catch {
      setUnsaved(true)
    }
  }
  const filter = list ? query.trim().toLowerCase() : ''
  const results = filter ? works.filter(item => item.title.toLowerCase().includes(filter)) : works
  const pages = Math.max(1, Math.ceil(results.length / PER_PAGE))
  const page = Math.min(pages - 1, pageIndex)
  const group = results.slice(page * PER_PAGE, (page + 1) * PER_PAGE)
  const active = group.find(item => item.folder === focused) ?? group[0]
  const mixing = selection !== null && works.length >= 2
  const picks = useMemo(() => (selection ?? []).flatMap(folder => works.filter(item => item.folder === folder)), [selection, works])
  const [one, two] = picks
  const choose = useCallback((work: WorkCard) => {
    if (!mixing) {
      if (work === active && !list) onOpen(work)
      else setFocus(work.folder)
      return
    }
    const folders = picks.map(item => item.folder)
    if (folders.includes(work.folder)) setSelection(folders.filter(folder => folder !== work.folder))
    else if (folders.length < 2) setSelection([...folders, work.folder])
  }, [active, list, mixing, picks, onOpen])
  const search = (value: string) => { setQuery(value); setPage(0) }
  const showMap = () => {
    search('')
    if (active) goTo(active)
    setList(false)
  }
  const goTo = useCallback((work: WorkCard) => {
    setFocus(work.folder)
    setPage(Math.floor(works.indexOf(work) / PER_PAGE))
  }, [works])
  const exitShow = useCallback(() => {
    setShowing(false)
    window.requestAnimationFrame(() => { showButton.current?.focus() })
  }, [])
  const create = <button type="button" className={css.action} onClick={onNew}>
    <IconPlusOutlineMedium size={18} />{t('planet.new')}
  </button>
  const date = new Intl.DateTimeFormat(t('asset.language'), { year: 'numeric', month: 'short', day: 'numeric' })
  const cover = (work: WorkCard) => <WorkCover key={work.folder} t={t} work={work} revision={revision} thumbnail={thumbnail} />
  const controls = works.length > 0 && (
    <div className={css.views}>
      <button type="button" aria-pressed={!list} onClick={showMap}><IconGlobeOutlineRegular size={18} />{t('planet.chart')}</button>
      <button type="button" aria-pressed={list} onClick={() => { setList(true) }}>
        <IconFlatListOutlineRegular size={18} />{t('planet.list')}
      </button>
    </div>
  )
  return (
    <section className={css.atlas} aria-label={t('studio.planet')}>
      <AtlasSky />
      {showing && active ? (
        <AtlasShow t={t} works={works} active={active} variant={appearance(active)} revision={revision} thumbnail={thumbnail}
          onOpen={onOpen} goTo={goTo} exit={exitShow} />
      ) : <>
        <header className={css.bar}>
          <div className={css.title}>
            {onBack && <button type="button" onClick={onBack} className={css.back} aria-label={t('studio.back')} title={t('studio.back')}>
              <IconChevronLeftOutlineRegular size={20} /><span>{t('studio.back')}</span>
            </button>}
            <h2>{t('studio.planet')}</h2>
            <span>{t('works.count', { count: works.length })}</span>
          </div>
          {controls}
          <div className={css.actions}>
            {!mixing && active && <button className={css.show} ref={showButton} type="button"
              onClick={() => { showMap(); setShowing(true) }}>
              <IconPlayOutlineRegular size={18} />{t('planet.show')}
            </button>}
            {works.length > 1 && <button className={css.secondary} type="button" aria-pressed={mixing}
              onClick={() => { setSelection(mixing ? null : []) }}>
              <IconLayersOutlineMedium size={18} />{t(mixing ? 'planet.cancel' : 'planet.fuse')}
            </button>}
            {works.length > 0 && create}
          </div>
        </header>
        <div className={css.layout}>
          <div className={css.explorer}>
            {list && works.length > 0 ? (
              <div className={css.catalog}>
                <label className={css.search}>
                  <IconSearchOutlineRegular size={20} />
                  <input value={query} onChange={(event) => { search(event.currentTarget.value) }}
                    aria-label={t('planet.search')} placeholder={t('planet.search')} />
                  {query && <button type="button" onClick={() => { search('') }} aria-label={t('planet.clear')}>
                    <IconCloseOutlineRegular size={18} />
                  </button>}
                </label>
                {group.map((item) => {
                  const rank = picks.indexOf(item)
                  return (
                    <button className={css.row} type="button" key={item.folder}
                      aria-label={t(mixing ? 'planet.choose' : 'planet.focus', { title: item.title })}
                      aria-pressed={mixing ? rank >= 0 : item === active} disabled={mixing && picks.length === 2 && rank < 0}
                      onClick={() => { choose(item) }}>
                      <span className={css.thumb}>{cover(item)}</span>
                      <span className={css.name} title={item.title}>{item.title}</span>
                      <span className={css.category}>{t(`planet.${guessWorkKind(item.title)}`)}</span>
                      {mixing && rank >= 0 ? t('planet.order', { index: rank + 1 }) : <IconChevronRightOutlineRegular size={18} />}
                    </button>
                  )
                })}
                {!group.length && <p role="status">{t('planet.missing')}</p>}
              </div>
            ) : (
              <AtlasSpace key={page} group={group} active={active} picks={mixing ? picks : null}
                appearance={appearance} choose={choose} t={t} />
            )}
            {pages > 1 && <div className={css.pages}>
              <button type="button" disabled={page === 0} aria-label={t('planet.prev')}
                onClick={() => { setPage(page - 1) }}><IconChevronLeftOutlineRegular size={20} /></button>
              <span aria-live="polite">{t('planet.page', { current: page + 1, total: pages })}</span>
              <button type="button" disabled={page === pages - 1} aria-label={t('planet.next')}
                onClick={() => { setPage(page + 1) }}><IconChevronRightOutlineRegular size={20} /></button>
            </div>}
          </div>
          {mixing ? (
            <div className={css.panel}>
              <div className={css.meta}><IconLayersOutlineMedium size={22} />{t('planet.fuse')}
                <span aria-live="polite">{t('planet.selected', { count: picks.length })}</span>
              </div>
              <p>{t('planet.pick')}</p>
              {[one, two].map((item, i) => (
                <div className={css.stage} key={i}>
                  <span>{t('planet.order', { index: i + 1 })}</span>
                  {item ? <>
                    <span className={css.thumb}>{cover(item)}</span>
                    <span className={css.name} title={item.title}>{item.title}</span>
                    <button type="button" onClick={() => { choose(item) }} aria-label={t('planet.remove', { title: item.title })}>
                      <IconCloseOutlineRegular size={18} />
                    </button>
                  </> : t('planet.slot')}
                </div>
              ))}
              <div className={css.actions}>
                <button type="button" className={css.secondary} disabled={!one || !two}
                  onClick={() => { if (one && two) setSelection([two.folder, one.folder]) }}>{t('planet.swap')}</button>
                <button type="button" className={css.action} disabled={!one || !two} onClick={() => {
                  if (one && two) onFuse(one, two)
                }}>{t('planet.start')}<IconChevronRightOutlineRegular size={18} /></button>
              </div>
            </div>
          ) : active ? (
            <div className={css.panel}>
              <div className={css.meta}>
                <span>{t(`planet.${guessWorkKind(active.title)}`)}</span>
                <time>{t('planet.updated', { date: date.format(active.updatedAt) })}</time>
              </div>
              <h3 aria-live="polite" title={active.title}>{active.title}</h3>
              <button className={css.preview} type="button" onClick={() => { onOpen(active) }}
                aria-label={t('planet.open', { title: active.title })}>
                {cover(active)}
              </button>
              {!list && <div className={css.palette} role="group" aria-label={t('planet.style')}>
                <span>{t('planet.style')}</span>
                {styles.map((style, index) => (
                  <button type="button" key={style} aria-label={t(`planet.${style}`)} title={t(`planet.${style}`)}
                    data-style={style} aria-pressed={appearance(active) === index} onClick={() => { customize(active, index) }} />
                ))}
              </div>}
              {unsaved && <p role="alert">{t('planet.saveFailed')}</p>}
              <button className={css.action} type="button" onClick={() => { onOpen(active) }}>
                {t('planet.enter')}<IconChevronRightOutlineRegular size={20} />
              </button>
              {works.length === 1 && <div className={css.hint}>
                <IconLayersOutlineMedium size={18} />
                <p>{t('planet.needTwo')}</p>
              </div>}
            </div>
          ) : !works.length ? (
            <div className={css.panel}>
              <h3>{t('planet.empty')}</h3>
              <p>{t('planet.emptyHint')}</p>
              {create}
            </div>
          ) : null}
        </div>
      </>}
    </section>
  )
}

type ShowProps = Pick<PlanetProps, 'works' | 'onOpen'> & Omit<WorkCoverProps, 'work'> & {
  active: WorkCard
  variant: number
  goTo: (work: WorkCard) => void
  exit: () => void
}

function AtlasShow({ t, active, works, variant, revision, thumbnail, onOpen, goTo, exit }: ShowProps) {
  const [playing, setPlaying] = useState(false)
  const close = useRef<HTMLButtonElement>(null)
  const index = works.indexOf(active)
  const multiple = works.length > 1
  const step = useCallback((direction: number) => {
    const next = works[(index + direction + works.length) % works.length]
    if (next) goTo(next)
  }, [index, works, goTo])
  useEffect(() => { close.current?.focus() }, [])
  useEffect(() => {
    if (!playing || !multiple) return
    const timer = window.setTimeout(() => { step(1) }, 8000)
    return () => { window.clearTimeout(timer) }
  }, [playing, multiple, step])
  return (
    <section className={css.theater} aria-label={t('planet.show')} onKeyDown={(event) => {
      if (event.key === 'Escape') exit()
      else if (multiple && event.key === 'ArrowRight') step(1)
      else if (multiple && event.key === 'ArrowLeft') step(-1)
      else return
      event.preventDefault()
      event.stopPropagation()
    }}>
      <header className={css.bar}>
        <h2>{t('planet.show')}</h2>
        <button type="button" className={css.secondary} onClick={exit} ref={close}>
          <IconCloseOutlineRegular size={18} />{t('planet.exit')}
        </button>
      </header>
      <div className={css.projection}>
        <div className={css.portrait} key={active.folder}>
          <div className={css.orb}><AtlasGlobe seed={active.folder} variant={variant} large /></div>
          <span>{t(`planet.${guessWorkKind(active.title)}`)}</span>
          <h3 aria-live="polite">{active.title}</h3>
        </div>
        <button className={css.screen} type="button" aria-label={t('planet.open', { title: active.title })}
          onClick={() => { onOpen(active) }}>
          <WorkCover key={active.folder} t={t} work={active} revision={revision} thumbnail={thumbnail} />
          <span>{t('planet.enter')}<IconChevronRightOutlineRegular size={18} /></span>
        </button>
      </div>
      {multiple && <div className={css.transport}>
        <button type="button" aria-label={t('planet.previous')} title={t('planet.previous')} onClick={() => { step(-1) }}>
          <IconChevronLeftOutlineRegular size={22} />
        </button>
        <span>{index + 1} / {works.length}</span>
        <button type="button" aria-label={t('planet.forward')} title={t('planet.forward')} onClick={() => { step(1) }}>
          <IconChevronRightOutlineRegular size={22} />
        </button>
        <button type="button" className={css.secondary} onClick={() => { setPlaying(!playing) }}>
          {playing ? <IconPauseOutlineRegular size={18} /> : <IconPlayOutlineRegular size={18} />}
          {t(playing ? 'planet.pause' : 'planet.play')}
        </button>
      </div>}
    </section>
  )
}
