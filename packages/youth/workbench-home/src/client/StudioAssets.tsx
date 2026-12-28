/** Hands-on asset creation and workspace-scoped reuse in the creative studio. */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  IconMicrophoneOutlineRegular, IconStopFillRegular, IconTriangleRightFillRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudioAsset } from './studio-types.ts'
import {
  drawingData, motionData, motionPoints, parseStudioAsset, photoData, studioCollection, type AssetPoint, type AssetStroke,
} from './studio-assets.ts'
import { dictationEngine, recordEffect } from './studio-asset-media.ts'
import { StudioMaker } from './StudioMaker.tsx'
import type { StudioGenerationState } from './studio-ai.ts'
import type { assetsZh } from './studio-assets-locale.ts'
import css from './StudioAssets.module.css'

type Locale = PropsLocale<'workbench'>
type Message = keyof typeof assetsZh
type Tools = Locale & {
  apply: (asset: StudioAsset) => void
  edit: (change: Parameters<typeof studioCollection>[1]) => Promise<boolean>
  busy: boolean
  notice: (message: Message | undefined) => void
}
type Tool = 'draw' | 'path' | 'photo' | 'audio'
type StudioProps = Locale & {
  scope: string
  onUse: (asset: StudioAsset) => boolean | void
  onUseSet?: (assets: readonly StudioAsset[]) => boolean
  maker?: StudioGenerationState
}

/**
 * One utterance at a time, with an explicit disclosure before starting the browser service.
 * @param props - Workbench labels and the text draft callback.
 * @returns Dictation controls and permission feedback.
 */
export function VoiceInput({ t, onText, generate }: Locale & { onText: (text: string) => void; generate?: boolean }) {
  const [state, setState] = useState<'idle' | 'confirm' | 'listening' | 'error' | 'missing'>('idle')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => { active.current?.abort() }, [])
  const close = () => {
    active.current?.abort()
    setState('idle')
  }
  const start = () => {
    const Engine = dictationEngine()
    if (!Engine) {
      setState('missing')
      return
    }
    const session = new AbortController()
    active.current?.abort()
    active.current = session
    try {
      const speech = new Engine()
      speech.lang = t('asset.language')
      const fail = () => {
        if (session.signal.aborted) return
        session.abort()
        setState('error')
      }
      speech.onend = fail
      speech.onerror = fail
      speech.onresult = (event) => {
        if (session.signal.aborted) return
        const text = event.results[0]?.[0]?.transcript.trim()
        if (!text) {
          fail()
          return
        }
        close()
        onText(text)
      }
      const timer = window.setTimeout(fail, 20_000)
      session.signal.addEventListener('abort', () => {
        window.clearTimeout(timer)
        speech.abort()
      }, { once: true })
      setState('listening')
      speech.start()
    } catch (_unavailable) {
      session.abort()
      setState('error')
    }
  }
  return (
    <div className={css.voice}>
      {state === 'idle' ? (
        <button type="button" onClick={() => { setState(dictationEngine() ? 'confirm' : 'missing') }}>
          <IconMicrophoneOutlineRegular size={18} />{t(generate ? 'ai.voice' : 'asset.speak')}
        </button>
      ) : (
        <>
          <p role="status">{state === 'missing' ? t('asset.speechMissing') : state === 'error' ? t('asset.speechError')
            : state === 'listening' ? t('asset.listening') : t(generate ? 'ai.voiceHint' : 'asset.speechHint')}</p>
          {(state === 'confirm' || state === 'error') && (
            <button type="button" className={css.primary} onClick={start}>{t('asset.speechStart')}</button>
          )}
          <button type="button" onClick={close}>{t('asset.cancel')}</button>
        </>
      )}
    </div>
  )
}

function Save({ t, mode, available, make, apply, edit, busy, notice }: Tools & { mode: Tool; available: boolean; make: () => string }) {
  const [name, setName] = useState('')
  const submit = (save: boolean) => {
    let asset
    try {
      asset = parseStudioAsset({
        kind: mode === 'draw' || mode === 'photo' ? 'image' : mode,
        data: make(),
        id: crypto.getRandomValues(new Uint32Array(4)).join('-'),
        name: name.trim() || t(`asset.${mode}`),
      })
    } catch (_noCanvas) {
      notice('asset.error'); return
    }
    if (!asset) {
      notice('asset.large')
      return
    }
    if (save) void edit({ kind: 'add', asset })
    else apply(asset)
  }
  return (
    <div className={css.stack}>
      <input aria-label={t('asset.name')} placeholder={t('asset.name')} maxLength={30} value={name}
        onChange={(event) => { setName(event.currentTarget.value) }} />
      <div className={css.row}>
        <button type="button" disabled={!available || busy} onClick={() => { submit(true) }}>{t('asset.save')}</button>
        <button type="button" disabled={!available} className={css.primary} onClick={() => { submit(false) }}>{t('asset.use')}</button>
      </div>
    </div>
  )
}

const palette = [
  ['ink', '#13264a'], ['rose', '#e33762'], ['sun', '#f9ab1b'], ['green', '#089e7d'], ['sky', '#206ef8'], ['purple', '#9556db'],
] as const

function vector(points: readonly AssetPoint[]): string {
  return points.map(p => `${Math.round(p.x * 480)},${Math.round(p.y * 320)}`).join(' ')
}

function Drawing({ mode, ...tools }: Tools & { mode: 'draw' | 'path' }) {
  const { t, notice } = tools
  const path = mode === 'path'
  const [color, setColor] = useState<string>(palette[0][1])
  const [width, setWidth] = useState(12)
  const [strokes, setStrokes] = useState<AssetStroke[]>([])
  const [replay, setReplay] = useState(0)
  const pen = useRef<number | null>(null)
  const points = strokes[0]?.points ?? []
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const clamp = (value: number) => Math.min(1, Math.max(0, value))
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) }
  }
  const begin = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || pen.current !== null) return
    pen.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    const stroke = { color, width, points: [point(event)] }
    setStrokes(path ? [stroke] : [...strokes, stroke])
    setReplay(0)
    notice(undefined)
  }
  const draw = (event: PointerEvent<SVGSVGElement>) => {
    if (pen.current !== event.pointerId) return
    const next = point(event)
    setStrokes((current) => {
      const last = current.at(-1)
      if (!last || last.points.length >= 4096) return current
      return [...current.slice(0, -1), { ...last, points: [...last.points, next] }]
    })
  }
  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (pen.current !== event.pointerId) return
    pen.current = null
    if (path && points.length > 1) setReplay(1)
  }
  const valid = path ? points.length > 1 : !!strokes.length
  const make = useCallback(() => path ? motionData(strokes[0]?.points ?? []) : drawingData(strokes), [path, strokes])
  return (
    <>
      <p>{t(path ? 'asset.pathHint' : 'asset.drawHint')}</p>
      <svg className={css.board} role="img" aria-label={t(`asset.${mode}`)} viewBox="0 0 480 320"
        onPointerDown={begin} onPointerMove={draw} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        {strokes.map((stroke, index) => (
          <polyline key={index} points={vector(stroke.points.length === 1 ? [...stroke.points, ...stroke.points] : stroke.points)}
            fill="none" stroke={path ? 'var(--wb-blue)' : stroke.color} strokeWidth={path ? 5 : stroke.width}
            strokeDasharray={path ? '7 12' : undefined} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {path && replay > 0 && valid && (
          <circle key={replay} r="12" fill="var(--wb-blue)">
            <animateMotion dur="2s" fill="freeze" path={'M' + vector(points)} />
          </circle>
        )}
      </svg>
      {!path && (
        <>
          <div className={css.palette}>
            {palette.map(([key, value]) => (
              <button key={key} type="button" aria-pressed={color === value} aria-label={t(`asset.${key}`)}
                onClick={() => { setColor(value) }}>
                <span style={{ background: value }} />
              </button>
            ))}
          </div>
          <label className={css.row}>{t('asset.width')}
            <input type="range" min={3} max={36} value={width} onChange={(event) => { setWidth(event.currentTarget.valueAsNumber) }} />
          </label>
        </>
      )}
      <div className={css.row}>
        {path ? (
          <button type="button" disabled={!valid} onClick={() => { setReplay(value => value + 1) }}>
            <IconTriangleRightFillRegular size={15} />{t('asset.replay')}
          </button>
        ) : (
          <button type="button" disabled={!valid} onClick={() => { setStrokes(strokes.slice(0, -1)) }}>{t('asset.undo')}</button>
        )}
        <button type="button" disabled={!strokes.length} onClick={() => { setStrokes([]) }}>{t('asset.clear')}</button>
      </div>
      <Save {...tools} mode={mode} available={valid} make={make} />
    </>
  )
}

function Photo(tools: Tools) {
  const { t, notice } = tools
  const files = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<File>()
  const [clear, setClear] = useState(false)
  const [data, setData] = useState('')
  const make = useCallback(() => data, [data])
  const [pending, setPending] = useState(false)
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => { job.current?.abort() }, [])
  const choose = (file: File | undefined, transparent: boolean) => {
    if (!file) return
    job.current?.abort()
    const controller = new AbortController()
    job.current = controller
    setSource(file)
    setClear(transparent)
    setPending(true)
    setData('')
    notice(undefined)
    void photoData(file, transparent).then((url) => {
      if (!controller.signal.aborted) setData(url)
    }, (error: unknown) => {
      if (!controller.signal.aborted) notice(error instanceof RangeError ? 'asset.largePhoto' : 'asset.badPhoto')
    }).finally(() => { if (!controller.signal.aborted) setPending(false) })
  }
  return (
    <>
      <p>{t('asset.photoHint')}</p>
      <div className={css.row}>
        <input hidden ref={files} type="file" accept="image/*" onChange={(event) => {
          choose(event.currentTarget.files?.[0], clear)
          event.currentTarget.value = ''
        }} />
        <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={(event) => {
          choose(event.currentTarget.files?.[0], clear)
          event.currentTarget.value = ''
        }} />
        <button type="button" onClick={() => { camera.current?.click() }}>{t('asset.camera')}</button>
        <button type="button" onClick={() => { files.current?.click() }}>{t('asset.upload')}</button>
      </div>
      {!source && <p>{t('asset.photoHelp')}</p>}
      {pending && <p role="status">{t('asset.processing')}</p>}
      {data && <img className={css.photo} alt={t('asset.photo')} src={data} />}
      <label className={css.check}>
        <input type="checkbox" checked={clear} onChange={(event) => {
          setClear(event.currentTarget.checked)
          choose(source, event.currentTarget.checked)
        }} />{t('asset.removeWhite')}
      </label>
      <Save {...tools} mode="photo" available={!!data && !pending} make={make} />
    </>
  )
}

function AudioTool(tools: Tools) {
  const { t, notice } = tools
  const [data, setData] = useState('')
  const make = useCallback(() => data, [data])
  const [phase, setPhase] = useState<'idle' | 'asking' | 'recording'>('idle')
  const [seconds, setSeconds] = useState(8)
  const active = useRef<AbortController | null>(null)
  const finish = useRef<() => void>(undefined)
  useEffect(() => () => { active.current?.abort() }, [])
  const cancel = () => {
    active.current?.abort()
    setPhase('idle')
  }
  const start = () => {
    if (!('mediaDevices' in navigator) || !('MediaRecorder' in window)) {
      notice('asset.noRecorder')
      return
    }
    const controller = new AbortController()
    active.current = controller
    setPhase('asking')
    notice(undefined)
    let clock: number | undefined
    void recordEffect(controller.signal, (stop) => {
      finish.current = stop
      setPhase('recording')
      setSeconds(8)
      clock = window.setInterval(() => { setSeconds(value => Math.max(0, value - 1)) }, 1000)
    }).then((sound) => {
      if (!controller.signal.aborted) setData(sound)
    }, (error: unknown) => {
      if (!controller.signal.aborted) notice(error instanceof RangeError ? 'asset.large' : 'asset.micError')
    }).finally(() => {
      window.clearInterval(clock)
      if (!controller.signal.aborted) setPhase('idle')
    })
  }
  return (
    <>
      <p>{t('asset.soundHint')}</p>
      {phase === 'idle' ? (
        <button type="button" className={css.record} onClick={start}>
          <IconMicrophoneOutlineRegular size={20} />{t(data ? 'asset.recordAgain' : 'asset.startRecord')}
        </button>
      ) : (
        <>
          <p role="status">{phase === 'asking' ? t('asset.wait') : t('asset.recording', { seconds })}</p>
          <div className={css.row}>
            {phase === 'recording' && (
              <button type="button" className={css.primary} onClick={() => { finish.current?.() }}>
                <IconStopFillRegular size={16} />{t('asset.stopRecord')}
              </button>
            )}
            <button type="button" onClick={cancel}>{t('asset.cancel')}</button>
          </div>
        </>
      )}
      {data && phase === 'idle' && <audio src={data} controls aria-label={t('asset.audio')} />}
      <Save {...tools} mode="audio" available={!!data && phase === 'idle'} make={make} />
    </>
  )
}

function Item({ asset, t, busy, edit, apply }: Tools & { asset: StudioAsset }) {
  const [name, setName] = useState(asset.name)
  const [action, setAction] = useState<'rename' | 'remove'>()
  const close = () => { setAction(undefined) }
  return (
    <li className={css.item}>
      <button type="button" className={css.tile} draggable aria-label={t('asset.useNamed', { title: asset.name })}
        onClick={() => { apply(asset) }} onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData('application/x-studio-asset', JSON.stringify(asset))
        }}>
        {(asset.kind === 'image' || asset.kind === 'scene') && <img src={asset.data} draggable={false} alt="" />}
        {asset.kind === 'audio' && <IconMicrophoneOutlineRegular size={24} />}
        {asset.kind === 'path' && (
          <svg viewBox="0 0 480 320" aria-hidden="true">
            <polyline points={vector(motionPoints(asset.data))} stroke="currentColor" strokeWidth="14" fill="none" />
          </svg>
        )}
        <span>{asset.name}</span>
      </button>
      {asset.kind === 'audio' && <audio controls preload="none" src={asset.data} aria-label={asset.name} />}
      {action === 'rename' && <input maxLength={30} value={name} aria-label={t('asset.name')}
        onChange={(event) => { setName(event.currentTarget.value) }} />}
      {action === 'remove' && <p>{t('asset.removeHint', { title: asset.name })}</p>}
      <div className={css.row}>
        {action ? (
          <>
            <button type="button" disabled={busy} onClick={close}>{t('asset.cancel')}</button>
            <button type="button" disabled={busy || (action === 'rename' && !name.trim())} onClick={() => {
              void edit(action === 'rename' ? { kind: action, id: asset.id, name } : { kind: action, id: asset.id })
                .then((ok) => { if (ok) close() })
            }}>{t(action === 'rename' ? 'asset.done' : 'asset.confirm')}</button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => {
              setName(asset.name)
              setAction('rename')
            }}>{t('asset.rename')}</button>
            <button type="button" disabled={busy} onClick={() => { setAction('remove') }}>{t('asset.remove')}</button>
          </>
        )}
      </div>
    </li>
  )
}

function Collection({ t, scope, onUse, onUseSet, maker }: StudioProps) {
  const ai = maker?.enabled && onUseSet
  const [mode, setMode] = useState<Tool | 'box' | 'ai'>(ai ? 'ai' : 'draw')
  const [items, setItems] = useState<StudioAsset[]>([])
  const [busy, setBusy] = useState(true)
  const [problem, setProblem] = useState(false)
  const [message, notice] = useState<Message>()
  const [retry, setRetry] = useState(0)
  const previews = maker?.assets
  const confirmSaved = maker?.confirmSaved
  const [loadedFor, setLoadedFor] = useState(previews)
  useEffect(() => {
    // The workspace owns AI writes. A new preview signals a settled transaction, never a request to write again.
    let disposed = false
    void studioCollection(scope).then((list) => {
      if (disposed) return
      setItems(list)
      confirmSaved?.(list)
      setProblem(false)
    }, () => {
      if (!disposed) setProblem(true)
    }).finally(() => {
      if (disposed) return
      setLoadedFor(previews)
      setBusy(false)
    })
    return () => { disposed = true }
  }, [scope, retry, previews, confirmSaved])
  const edit = useCallback<Tools['edit']>(async (change) => {
    setBusy(true)
    notice(undefined)
    try {
      const list = await studioCollection(scope, change)
      setItems(list)
      confirmSaved?.(list)
      setProblem(false)
      if (change?.kind === 'add') notice('asset.saved')
      if (change?.kind === 'generated' && change.assets.some(asset => !list.some(item => item.id === asset.id))) {
        notice('asset.full')
        return false
      }
      return true
    } catch (error) {
      notice(error instanceof RangeError ? 'asset.full' : 'asset.storeError')
      return false
    } finally {
      setBusy(false)
    }
  }, [scope, confirmSaved])
  const apply = useCallback((asset: StudioAsset) => {
    notice(onUse(asset) === false ? 'asset.large' : 'asset.used')
  }, [onUse])
  const applySet = useCallback(() => {
    if (maker && onUseSet) notice(onUseSet(maker.assets) ? 'asset.used' : 'asset.large')
  }, [maker, onUseSet])
  const keep = useCallback((assets: readonly StudioAsset[]) => { void edit({ kind: 'generated', assets }) }, [edit])
  const clear = useCallback(() => { notice(undefined) }, [])
  const speak = useCallback((text: string) => {
    notice(undefined)
    if (maker) void maker.start(text, maker.kind)
  }, [maker])
  const syncing = busy || loadedFor !== previews || maker?.phase === 'saving'
  const tools: Tools = { t, busy: syncing, notice, apply, edit }
  return (
    <section className={css.assets} aria-label={t('asset.tools')}>
      <div className={css.modes} data-maker={!!ai}>
        {ai && <button type="button" aria-pressed={mode === 'ai'} onClick={() => {
          setMode('ai')
          notice(undefined)
        }}>{t('ai.tab')}</button>}
        {(['draw', 'photo', 'path', 'audio', 'box'] as const).map(key => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => {
            setMode(key)
            notice(undefined)
          }}>
            {t(`asset.${key}`)}{key === 'box' && !!items.length && <span>{items.length}</span>}
          </button>
        ))}
      </div>
      {mode === 'ai' && maker && onUseSet && <StudioMaker t={t} maker={maker} onUse={apply} onUseSet={applySet}
        items={items} busy={syncing} onKeep={keep} clear={clear} voice={<VoiceInput t={t} generate onText={speak} />} />}
      {(mode === 'draw' || mode === 'path') && <Drawing key={mode} {...tools} mode={mode} />}
      {mode === 'photo' && <Photo {...tools} />}
      {mode === 'audio' && <AudioTool {...tools} />}
      {message && <p role="status" className={css.notice}>{t(message)}</p>}
      {problem && <div className={css.stack}>
        <p role="alert">{t('asset.readError')}</p>
        <button type="button" disabled={busy} onClick={() => {
          setBusy(true)
          setRetry(retry + 1)
        }}>{t('asset.retry')}</button>
      </div>}
      <p>{t('asset.local')}</p>
      {mode === 'box' && (
        <>
          {!syncing && !problem && <p>{t(items.length ? 'asset.dragHint' : 'asset.empty')}</p>}
          <ul aria-busy={syncing}>
            {items.map(asset => <Item key={asset.id} {...tools} asset={asset} />)}
          </ul>
        </>
      )}
    </section>
  )
}

/**
 * Create images, paths and sound effects, and reuse them in this workspace.
 * @param props - Workbench labels, storage scope and the stage action.
 * @returns A narrow tool panel, reset when changing workspaces.
 */
export function StudioAssets(props: StudioProps) {
  return <Collection key={props.scope} {...props} />
}
