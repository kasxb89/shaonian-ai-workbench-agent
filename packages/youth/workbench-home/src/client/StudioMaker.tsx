/** Create one set or refine a single asset before changing the work. */
import { useState, type ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconRefreshOutlineRegular, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { motionPoints } from './studio-assets.ts'
import type { StudioAsset } from './studio-types.ts'
import type { StudioGenerationState } from './studio-ai.ts'
import css from './StudioAssets.module.css'

type Props = PropsLocale<'workbench'> & {
  maker: StudioGenerationState
  voice: ReactNode
  items: readonly StudioAsset[]
  busy: boolean
  onUse: (asset: StudioAsset) => void
  onUseSet: () => void
  onKeep: (assets: readonly StudioAsset[]) => void
  clear: () => void
}

function Preview({ assets, t }: PropsLocale<'workbench'> & { assets: readonly StudioAsset[] }) {
  const [replay, setReplay] = useState(0)
  const actor = assets.find(asset => asset.kind === 'image')
  const scene = assets.find(asset => asset.kind === 'scene')
  const path = assets.find(asset => asset.kind === 'path')
  const sound = assets.find(asset => asset.kind === 'audio')
  const points = path && motionPoints(path.data).map(p => `${50 + p.x * 380},${50 + p.y * 200}`).join(' ')
  const size = path ? 96 : 168
  return (
    <div className={css.preview}>
      {(actor || scene || path) && (
        <svg viewBox="0 0 480 300" role="img" aria-label={t('ai.preview')}>
          {scene && <image href={scene.data} width="480" height="300" />}
          {points && <polyline points={points} fill="none" stroke="var(--wb-blue)" strokeWidth="4"
            strokeLinecap="round" strokeDasharray="4 10" />}
          <g key={`${path?.id}-${replay}`} transform={points ? undefined : 'translate(240 150)'}>
            {points && <animateMotion dur="2.6s" fill="freeze" path={'M' + points} />}
            {actor ? <image href={actor.data} x={-size / 2} y={-size / 2} width={size} height={size} />
              : points && <circle r="13" fill="var(--wb-blue)" stroke="white" strokeWidth="3" />}
          </g>
        </svg>
      )}
      {path && <button type="button" onClick={() => { setReplay(value => value + 1) }}>
        <IconRefreshOutlineRegular size={16} />{t('asset.replay')}
      </button>}
      {sound && <audio controls preload="metadata" src={sound.data} aria-label={sound.name} />}
    </div>
  )
}

/**
 * @param props - Local project actions, browser dictation and the session-bound model request.
 * @returns Prompt controls and safe, portable previews of the AI output.
 */
export function StudioMaker({ t, maker, voice, items, busy, onUse, onUseSet, onKeep, clear }: Props) {
  const { kind, prompt, phase, assets, error } = maker
  const stored = new Set(items.map(item => item.id))
  const missing = assets.filter(asset => !stored.has(asset.id) && maker.unsaved.has(asset.id))
  const storageError = missing.some(asset => maker.unsaved.get(asset.id) === 'storage')
  const start = (target: typeof kind) => {
    clear()
    void maker.start(prompt, target)
  }
  return (
    <div className={css.maker}>
      <strong>{t('ai.title')}</strong>
      <textarea aria-label={t('ai.prompt')} rows={3} placeholder={t('ai.example')} value={prompt}
        disabled={!!phase} maxLength={300} onChange={(event) => { maker.setPrompt(event.currentTarget.value) }} />
      <div className={css.kinds} role="group" aria-label={t('ai.choose')}>
        {(['all', 'image', 'scene', 'path', 'audio'] as const).map(key => (
          <button type="button" key={key} aria-pressed={kind === key} disabled={!!phase}
            onClick={() => { maker.setKind(key) }}>{t(`ai.${key}`)}</button>
        ))}
      </div>
      {phase ? (
        <div className={css.row}>
          <p role="status"><TextShimmer>{t(`ai.${phase}`)}</TextShimmer></p>
          {phase !== 'saving' && <button type="button" onClick={maker.cancel}>{t('asset.cancel')}</button>}
        </div>
      ) : (
        <div className={css.row}>
          {voice}
          <button type="button" className={css.primary} disabled={!prompt.trim()}
            onClick={() => { start(kind) }}>{t('ai.make')}</button>
        </div>
      )}
      <p>{t('ai.privacy')}</p>
      {error && <p role="alert" className={css.notice}>{t(`ai.${error}`)}</p>}
      {assets.length > 0 && (
        <>
          {!busy && !phase && assets.every(asset => stored.has(asset.id)) && (
            <p role="status" className={css.notice}>{t('ai.autoSaved')}</p>
          )}
          {!busy && !phase && missing.length > 0 && <div className={css.row}>
            <p role="alert">{t(storageError ? 'ai.saveFailed' : 'ai.full', { names: missing.map(asset => asset.name).join(' / ') })}</p>
            <button type="button" onClick={() => { onKeep(missing) }}>{t('ai.retrySave')}</button>
          </div>}
          {assets.length > 1 && <button type="button" className={css.primary} disabled={!!phase}
            onClick={onUseSet}>{t('ai.apply')}</button>}
          <Preview t={t} assets={assets} />
          <p>{t('ai.after')}</p>
          <ul>
            {assets.map((asset) => {
              const saved = stored.has(asset.id)
              const title = asset.name
              return (
                <li key={asset.id} className={css.item}>
                  <div className={css.row}>
                    {(asset.kind === 'image' || asset.kind === 'scene') && <img src={asset.data} alt={title} />}
                    <strong>{t(`ai.${asset.kind}`)}</strong>
                    <span>{title}</span>
                  </div>
                  <div className={css.row}>
                    <button type="button" aria-label={t('asset.useNamed', { title })} disabled={!!phase}
                      onClick={() => { onUse(asset) }}>{t('asset.use')}</button>
                    <button type="button" aria-label={t('ai.redoNamed', { title })} disabled={!!phase || !prompt.trim()}
                      onClick={() => { start(asset.kind) }}>{t('ai.redo')}</button>
                    {saved ? <span>{t('ai.saved')}</span> : (
                      <button type="button" aria-label={t('ai.saveNamed', { title })} disabled={busy || !!phase}
                        onClick={() => { onKeep([asset]) }}>{t('ai.collect')}</button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          <p>{t('ai.source', { model: maker.model })}</p>
        </>
      )}
    </div>
  )
}
