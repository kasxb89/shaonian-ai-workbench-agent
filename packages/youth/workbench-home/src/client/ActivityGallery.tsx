/** A searchable collection of local examples and matching project starters. */
import { useId, useState } from 'react'
import {
  IconCloseOutlineRegular, IconPlusOutlineMedium, IconSearchOutlineRegular, IconTriangleRightFillMedium,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { WORKBENCH_DIRECTIONS, type Activity, type Direction } from './directions.ts'
import css from './ActivityGallery.module.css'

const categories = ['all', 'code', 'arts', 'study', 'play', 'science', 'saved'] as const
type Category = typeof categories[number]

type Props = PropsLocale<'workbench'> & {
  visible: boolean
  pending: boolean
  favorites: readonly Direction[]
  toggleFavorite: (id: Direction) => void
  preview: (item: Activity) => void
  createProject: (item: Activity) => void
  close: () => void
}

function Star({ active }: { active: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" fill={active ? 'currentColor' : 'none'} aria-hidden="true">
      <path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1z" />
    </svg>
  )
}

/**
 * Filter project types without losing the query or scroll position during an example visit.
 * @param props - Shared favorites, draft state and navigation callbacks.
 * @returns A gallery with one playable example per activity.
 */
export function ActivityGallery({ visible, pending, favorites, toggleFavorite, preview, createProject, close, t }: Props) {
  const [category, setCategory] = useState<Category>('all')
  const [search, setSearch] = useState('')
  const inputId = useId()
  const terms = search.trim().toLowerCase().split(/\s+/)
  const matches = WORKBENCH_DIRECTIONS.filter(({ example, id, category: topic }) => {
    if (category === 'saved' ? !favorites.includes(id) : category !== 'all' && category !== topic) return false
    const content = [t(`${id}.title`), t(`${id}.subtitle`), t(`${id}.keywords`), t(`nav.${example}`), t(`gallery.${topic}`), id].join(' ').toLowerCase()
    return terms.every(term => content.includes(term))
  })
  const emptySaved = category === 'saved' && !favorites.length
  return (
    <section className={css.gallery} hidden={!visible} aria-label={t('nav.directions')}>
      <header className={css.header}>
        <h1>{t('nav.directions')}</h1>
        <span role="status" className={css.count}>{t('gallery.result', { count: matches.length })}</span>
        <div className={css.search}>
          <label htmlFor={inputId}><IconSearchOutlineRegular size={21} /></label>
          <input
            id={inputId}
            type="search"
            aria-label={t('gallery.search')}
            placeholder={t('gallery.search')}
            value={search}
            onChange={(event) => { setSearch(event.target.value) }}
          />
          {search && (
            <button type="button" aria-label={t('gallery.clear')} onClick={() => { setSearch('') }}>
              <IconCloseOutlineRegular size={16} />
            </button>
          )}
        </div>
        <button type="button" className={css.close} aria-label={t('close')} onClick={close}>
          <IconCloseOutlineRegular size={21} />
        </button>
      </header>
      <div className={css.filters} role="group" aria-label={t('gallery.category')}>
        {categories.map(key => (
          <button type="button" key={key} aria-pressed={category === key} onClick={() => { setCategory(key) }}>
            {key === 'saved' && <Star active={category === key} />}
            {t(`gallery.${key}`)}
          </button>
        ))}
      </div>
      <div className={css.results} key={category + '/' + search}>
        {matches.length > 0 ? (
          <div className={css.grid}>
            {matches.map((item) => {
              const { id, example } = item
              const title = t(`${id}.title`)
              const name = t(`nav.${example}`)
              const saved = favorites.includes(id)
              return (
                <article className={css.tile} key={id} aria-label={title}>
                  <button type="button" className={css.image} onClick={() => { preview(item) }} aria-label={t('gallery.demo', { title: name })}>
                    <span className={`${css.cover} wb-${example}`} aria-hidden="true" />
                    <span className={css.title}><IconTriangleRightFillMedium size={18} />{name}</span>
                  </button>
                  <button
                    type="button"
                    className={css.favorite}
                    aria-label={t(saved ? 'gallery.unsave' : 'gallery.save', { title })}
                    aria-pressed={saved}
                    onClick={() => { toggleFavorite(id) }}
                  >
                    <Star active={saved} />
                  </button>
                  <div className={css.details}>
                    <h2>{title}</h2>
                    <p>{t(`${id}.subtitle`)}</p>
                    <div className={css.actions}>
                      <button type="button" onClick={() => { preview(item) }}>{t('gallery.preview')}</button>
                      <button type="button" aria-label={t('gallery.make', { title })} disabled={pending} onClick={() => { createProject(item) }}>
                        <IconPlusOutlineMedium size={16} />{t('gallery.start')}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className={css.empty}>
            <strong>{t(emptySaved ? 'gallery.emptySaved' : 'gallery.empty')}</strong>
            {emptySaved && <p>{t('gallery.saveHint')}</p>}
            <button type="button" onClick={() => { setSearch(''); setCategory('all') }}>{t('gallery.reset')}</button>
          </div>
        )}
      </div>
    </section>
  )
}
