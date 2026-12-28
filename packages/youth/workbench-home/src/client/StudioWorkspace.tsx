/** Child-facing local project editor. The stage only receives a packed page, never a workspace handle. */
import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconChevronLeftOutlineMedium, IconRefreshOutlineRegular, Modal, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { StudioAssets, VoiceInput } from './StudioAssets.tsx'
import { StudioBuddy, StudioIdeas } from './StudioIdeas.tsx'
import { StudioPlanet } from './StudioPlanet.tsx'
import { StudioStage } from './StudioStage.tsx'
import { StudioControls } from './StudioControls.tsx'
import { StudioDetective } from './StudioDetective.tsx'
import { guessWorkKind, starterIdea } from './studio-ideas.ts'
import { stripStudioPage } from './studio-runtime.ts'
import { parseStudioAsset } from './studio-assets.ts'
import { useStudioGeneration, type GenerateAssets } from './studio-ai.ts'
import {
  applyMaterial, characterImage, commandFor, freshSettings, loadStudioDocument, newGame, revise, savedPage,
  type History, type StudioDocument,
} from './studio-editor.ts'
import type { StudioAsset, StudioDraft, StudioIdea, StudioReport, StudioSave, StudioSelection, StudioSettings, StudioTester } from './studio-types.ts'
import type { WorkCard, WorksState } from './works-store.ts'
import { createThumbnailQueue, type ReadPreviewFile, type WatchWork } from './work-thumbnail.ts'
import type { studioZh } from './studio-locale.ts'
import css from './StudioWorkspace.module.css'

/** Navigation asks the mounted editor to protect uncommitted changes. */
export interface StudioHandle {
  leave: (next: () => void) => void
}

type Props = PropsLocale<'workbench'> & {
  ref: Ref<StudioHandle>
  works: WorksState
  initial: WorkCard | undefined
  read: ReadPreviewFile
  watchWork?: WatchWork
  save: StudioSave
  generateAssets?: GenerateAssets | undefined
  draft: StudioDraft
  interactive: boolean
  canCreate: boolean
  showChat: () => void
  showSessions: () => void
  refresh: () => void
}

const tools = ['ideas', 'controls', 'assets', 'buddy', 'detective'] as const
type Tool = typeof tools[number]
type Notice = { key: keyof typeof studioZh; name?: string; error?: boolean }
type Pair = [WorkCard, WorkCard]
const MIME = 'application/x-studio-asset'

function startHistory(project: StudioDocument): History {
  return { state: project.initial, past: [], future: [] }
}

/**
 * @param props - Session-bound actions, interaction setting and editor navigation.
 * @returns A playable editor or an atlas of the student's saved projects.
 */
export function StudioWorkspace({
  ref, works, initial, read, watchWork, save, draft, generateAssets, interactive, canCreate, showChat, showSessions, refresh, t,
}: Props) {
  const session = works.sessionId
  const thumbnail = useMemo(() => interactive && session
    ? createThumbnailQueue(read, session, watchWork)
    : undefined, [interactive, session, read, watchWork])
  const maker = useStudioGeneration(session, generateAssets, t('asset.language') === 'zh-CN' ? 'zh' : 'en', works.workspaceRoot)
  const resetMaker = maker.reset
  const [project, setProject] = useState(() => newGame(starterIdea(t), t))
  const [history, setHistory] = useState(() => startHistory(project))
  const settings = history.state
  const [tool, setTool] = useState<Tool>(initial ? 'controls' : 'ideas')
  const [planet, setPlanet] = useState(false)
  const [request, setRequest] = useState<[WorkCard] | Pair | null>(initial ? [initial] : null)
  const [failedPair, setFailedPair] = useState<Pair>()
  const [notice, setNotice] = useState<Notice>()
  const [title, setTitle] = useState('')
  const [afterSave, setAfterSave] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const saveForm = useId()
  const [saveError, setSaveError] = useState<Notice>()
  const [pending, setPending] = useState<() => void>()
  const [paused, setPaused] = useState(false)
  const [selection, setSelection] = useState<StudioSelection>()
  const [report, setReport] = useState<StudioReport>()
  const [testing, setTesting] = useState<StudioTester>()
  const [hasError, setHasError] = useState(false)
  const [generation, setGeneration] = useState(0)
  const [instruction, setInstruction] = useState('')
  const [dragging, setDragging] = useState(false)
  const [created, setCreated] = useState(false)
  const [painting, setPainting] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const attached = useRef(false)
  const waiting = saving || painting || request !== null
  const dirty = created || history.state !== project.initial
  const needsProtection = dirty || maker.unsaved.size > 0
  const game = project.base.includes('id="relay-pages"') ? 'generic'
    : /<html\b[^>]*\bdata-studio-native\b/iu.test(project.base) ? 'native'
      : project.base.includes('function drawMoleSprite(c, m, hole, t)') && project.base.includes('id="gameCanvas"') ? 'mole' : 'generic'
  const scope = works.workspaceRoot ?? session ?? ''
  useEffect(() => {
    attached.current = true
    return () => { attached.current = false }
  }, [])
  useEffect(() => {
    if (!needsProtection && maker.phase !== 'saving') return
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', protect)
    return () => { window.removeEventListener('beforeunload', protect) }
  }, [needsProtection, maker.phase])
  const leave = useCallback((next: () => void) => {
    if (saving || painting) return
    if (needsProtection) setPending(() => next)
    else next()
  }, [saving, painting, needsProtection])
  useImperativeHandle(ref, () => ({ leave }))

  const restart = useCallback(() => {
    setGeneration(value => value + 1)
    setPaused(false)
    setSelection(undefined)
    setReport(undefined)
    setTesting(undefined)
    setHasError(false)
  }, [])
  const install = useCallback((next: StudioDocument) => {
    resetMaker()
    restart()
    setProject(next)
    setHistory(startHistory(next))
    setCreated(!next.work)
    setInstruction('')
    setNotice(undefined)
    setFailedPair(undefined)
    setPlanet(false)
    setTool('controls')
  }, [restart, resetMaker])

  useEffect(() => {
    if (!session || !request) return
    const controller = new AbortController()
    const pair = request.length === 2 ? request : undefined
    void loadStudioDocument(session, read, request, t, controller.signal).then((value) => {
      if (!controller.signal.aborted) {
        install(value)
        setRequest(null)
      }
    }, () => {
      if (controller.signal.aborted) return
      setRequest(null)
      setNotice({ key: pair ? 'studio.fusionFailed' : 'studio.unavailable', error: true })
      setFailedPair(pair)
    })
    return () => { controller.abort() }
  }, [session, request, read, t, install])
  useEffect(() => {
    if (!testing) return
    const timeout = window.setTimeout(() => {
      setTesting(undefined)
      setNotice({ key: 'studio.testError', error: true })
    }, 7500)
    return () => { window.clearTimeout(timeout) }
  }, [testing])
  useEffect(() => {
    if (!interactive) restart()
  }, [interactive, restart])

  const change = useCallback((value: StudioSettings | 'undo' | 'redo', feedback?: Notice) => {
    if (typeof value !== 'string' && (value.changes.length > 100 || JSON.stringify(value).length > 1_950_000)) {
      setNotice({ key: 'studio.tooMany', error: true })
      return false
    }
    setHistory(before => revise(before, value))
    restart()
    setNotice(feedback)
    return true
  }, [restart])
  const useItem = useCallback((asset: StudioAsset) => {
    return change(applyMaterial(settings, asset, selection), { key: 'studio.used', name: asset.name })
  }, [settings, selection, change])
  const useSet = useCallback((assets: readonly StudioAsset[]) => {
    const next = assets.reduce((current, asset) => applyMaterial(current, asset), settings)
    if (new TextEncoder().encode(savedPage(project, next, project.title)).length > 2 * 1024 * 1024) {
      setNotice({ key: 'studio.tooMany', error: true })
      return false
    }
    return change(next, { key: 'studio.changed' })
  }, [settings, project, change])
  const costume = useCallback(async (index: number) => {
    setPainting(true)
    try {
      const data = await characterImage(index)
      if (attached.current) {
        const asset: StudioAsset = { id: 'actor', data, name: 'actor', kind: 'image' }
        change(applyMaterial(settings, asset, selection), { key: 'studio.changed' })
      }
    } catch (_unavailable) {
      setNotice({ key: 'studio.badAsset', error: true })
    } finally {
      setPainting(false)
    }
  }, [change, selection, settings])
  const pick = useCallback(() => {
    setPaused(true)
    setTesting(undefined)
    setSelection(undefined)
    setTool('controls')
    setNotice(undefined)
  }, [])
  const resume = useCallback(() => {
    setSelection(undefined)
    setPaused(false)
    setNotice(undefined)
  }, [])
  function previewInstruction() {
    const edit = commandFor(instruction, settings, selection, t)
    if (!edit) {
      setNotice({ key: 'studio.unknown' })
      return
    }
    if (typeof edit === 'string') {
      if (edit === 'pause') pick()
      else if (edit === 'resume') resume()
      else change(edit)
    } else if ('idea' in edit) {
      leave(() => { install(newGame(edit.idea, t)) })
      return
    } else if ('animal' in edit) void costume(edit.animal)
    else change(edit.settings, { key: 'studio.changed' })
    setInstruction('')
  }
  const openSave = useCallback((followup?: string) => {
    setAfterSave(followup)
    setSaveError(undefined)
    setTitle(project.work?.title ?? project.title.replace(/[\\/:*?"<>|#%]/gu, '').trim().slice(0, 32))
    setSaveOpen(true)
  }, [project])
  const sendDraft = useCallback((text: string, current: StudioDocument, pair?: Pair) => {
    if (!canCreate || !session) {
      setNotice({ key: 'studio.noDraft', error: true })
      return
    }
    const context = pair
      ? [t('studio.fusionPrompt', { idea: text }), pair[0].entryPath, pair[1].entryPath]
      : [
        current.work ? t('studio.aiEdit', { path: current.work.entryPath }) : t('studio.aiNew'),
        current.idea?.prompt, text,
        t('studio.aiContext', { speed: settings.speed, scale: settings.scale, theme: t(`studio.${settings.theme}`) }),
      ]
    if (selection) context.push(t('studio.aiSelect', {
      name: selection.label, x: Math.round(selection.x * 100), y: Math.round(selection.y * 100),
    }))
    const prompt = context.filter(Boolean).join('\n')
    if (draft(session, prompt)) showChat()
    else setNotice({ key: 'studio.noDraft', error: true })
  }, [canCreate, session, t, settings, selection, draft, showChat])
  const ask = useCallback((text: string) => {
    if (!text.trim()) return
    if (dirty) openSave(text)
    else sendDraft(text, project)
  }, [dirty, openSave, project, sendDraft])
  async function commit() {
    if (!session || saving || !title.trim()) return
    setSaving(true)
    setSaveError(undefined)
    try {
      const html = savedPage(project, settings, title.trim())
      const result = await save(session, project.work?.folder ?? title.trim(), html, project.original)
      if (!attached.current) return
      if (typeof result === 'string') {
        setSaveError({ key: result === 'failed' ? 'studio.fail' : `studio.${result}`, error: true })
        return
      }
      const base = stripStudioPage(html)
      const packed = project.work ? project.packed : base
      const saved = { ...project, work: result, title: result.title, original: html, initial: settings, base, packed }
      if (packed !== project.packed) restart()
      setProject(saved)
      setCreated(false)
      setSaveOpen(false)
      setNotice({ key: 'studio.saved' })
      if (afterSave) sendDraft(afterSave, saved)
    } catch (_failed) {
      setSaveError({ key: 'studio.fail', error: true })
    } finally {
      setSaving(false)
    }
  }
  function fusionDraft(pair: Pair) {
    leave(() => { sendDraft(instruction.trim() || t('studio.fusionIdea'), project, pair) })
  }
  const setPrompt = useCallback((text: string) => {
    setInstruction(text.slice(0, 1200))
    input.current?.focus()
  }, [])
  const choose = useCallback((work: WorkCard) => {
    if (project.work?.folder === work.folder && (needsProtection || planet)) {
      setPlanet(false)
      setNotice(undefined)
      return
    }
    leave(() => { setRequest([work]) })
  }, [needsProtection, leave, planet, project.work?.folder])
  const fuse = useCallback((a: WorkCard, b: WorkCard) => { leave(() => { setRequest([a, b]) }) }, [leave])
  const startProject = useCallback(() => {
    leave(() => {
      install(newGame(starterIdea(t), t))
      setCreated(false)
      setTool('ideas')
    })
  }, [leave, install, t])
  const problem = useCallback(() => { setHasError(true) }, [])
  const select = useCallback((item: StudioSelection) => { setSelection(item); setTool('controls') }, [])
  const measured = useCallback((result: StudioReport) => { setReport(result); setTesting(undefined) }, [])
  const generate = useCallback((idea: StudioIdea) => { leave(() => { install(newGame(idea, t)) }) }, [leave, install, t])
  const animal = useCallback((index: number) => { void costume(index) }, [costume])
  const test = useCallback((tester: StudioTester) => { restart(); setTesting(tester); setNotice(undefined) }, [restart])
  const dismissSave = useCallback(() => { if (!saving) setSaveOpen(false) }, [saving])
  const dismissLeave = useCallback(() => { setPending(undefined) }, [])
  const back = useCallback(() => { setNotice(undefined); setPlanet(false) }, [])
  const showAtlas = planet && !request && (works.works.length > 0 || works.phase === 'ready' || !session)
  const talk = notice && (
    <span className={notice.error ? css.error : css.message} role={notice.error ? 'alert' : 'status'}>
      {notice.name === undefined ? t(notice.key) : t('studio.used', { name: notice.name })}
    </span>
  )
  return (
    <section className={css.studio} aria-label={t('studio.title')} translate="no">
      <div className={css.desk} data-atlas={showAtlas}>
        {!showAtlas && <header className={css.top}>
          <h2>{planet ? t('studio.planet') : project.title}</h2>
          {planet && works.phase === 'ready' && works.works.length > 0 && (
            <span className={css.dirty}>{t('works.count', { count: works.works.length })}</span>
          )}
          {dirty && !planet && <span className={css.dirty}>{t('studio.unsaved')}</span>}
          {maker.unsaved.size > 0 && <span role="status" className={css.error}>{t('ai.unsaved')}</span>}
          <div className={css.row}>
            {!planet && session && (
              <select aria-label={t('studio.open')} value="" className={css.picker} disabled={waiting || !works.works.length}
                onChange={(event) => {
                  const work = works.works.find(w => w.folder === event.currentTarget.value)
                  if (work) choose(work)
                }}>
                <option value="" disabled>{t('studio.open')}</option>
                {works.works.map(work => <option key={work.folder} value={work.folder}>{work.title}</option>)}
              </select>
            )}
            <button type="button" className={css.ghost} disabled={waiting} onClick={() => {
              if (!planet) { restart(); refresh() }
              setNotice(undefined)
              setPlanet(!planet)
            }}>{planet && <IconChevronLeftOutlineMedium size={16} />}{t(planet ? 'studio.back' : 'studio.planet')}</button>
            {!planet && (
              <button type="button" disabled={waiting} className={css.primary}
                onClick={() => { if (session) openSave(); else showSessions() }}>
                {t(session ? 'studio.save' : 'works.chooseWorkspace')}
              </button>
            )}
          </div>
        </header>}
        {!session && <p className={css.note}>{t('studio.noSession')}</p>}
        {request ? (
          <div className={css.loading} role="status"><TextShimmer>{t('studio.loading')}</TextShimmer></div>
        ) : planet ? (
          <div className={css.map}>
            {showAtlas && maker.unsaved.size > 0 && <span role="status" className={css.error}>{t('ai.unsaved')}</span>}
            {talk}
            {failedPair && <button type="button" className={css.primary} onClick={() => { fusionDraft(failedPair) }}>{t('studio.toAI')}</button>}
            {works.phase === 'error' && <span className={css.error} role="alert">{t('works.loadFailed')}</span>}
            {works.phase === 'error' && <button type="button" onClick={refresh}>{t('works.retry')}</button>}
            {works.phase === 'loading' && !works.works.length ? (
              <span role="status">{t('works.loading')}</span>
            ) : (works.phase !== 'error' || works.works.length > 0) && (
              <StudioPlanet key={scope} scope={scope} onBack={back} t={t} works={works.works}
                revision={works.revision} thumbnail={thumbnail}
                onOpen={choose} onFuse={fuse} onNew={startProject} />
            )}
          </div>
        ) : (
          <div className={css.layout}>
            <div className={css.playArea}>
              <div className={css.stage} data-paused={paused} data-dragging={dragging}
                onDragOver={(event) => {
                  if (event.dataTransfer.types.includes(MIME)) {
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'copy'
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  let data: unknown
                  try {
                    data = JSON.parse(event.dataTransfer.getData(MIME))
                  } catch (_invalidDrop) {
                    setNotice({ key: 'studio.badAsset', error: true })
                    return
                  }
                  const asset = parseStudioAsset(data)
                  if (asset) useItem(asset)
                  else setNotice({ key: 'studio.badAsset', error: true })
                }}>
                {interactive ? (
                  <StudioStage key={generation} title={t('studio.stage')} html={project.packed} settings={settings}
                    paused={paused} testing={testing} onProblem={problem}
                    onSelect={select}
                    onReport={measured}
                  />
                ) : <p className={css.note}>{t('studio.disabled')}</p>}
                {dragging && <strong className={css.drop}>{t('studio.tips')}</strong>}
              </div>
              <div className={css.actions}>
                <button type="button" className={css.emphasis} disabled={!interactive || !!testing} aria-pressed={paused}
                  onClick={paused ? resume : pick}>{t(paused ? 'studio.resume' : 'studio.pause')}</button>
                <button type="button" disabled={!interactive} onClick={restart}>
                  <IconRefreshOutlineRegular size={17} />{t('studio.restart')}
                </button>
                <span />
                <button type="button" disabled={!history.past.length} onClick={() => { change('undo') }}>{t('studio.undo')}</button>
                <button type="button" disabled={!history.future.length} onClick={() => { change('redo') }}>{t('studio.redo')}</button>
              </div>
              <div className={css.speak}>
                <form className={css.compose} onSubmit={(event) => { event.preventDefault(); previewInstruction() }}>
                  <input ref={input} aria-label={t('studio.type')} placeholder={t('studio.example')} maxLength={1200}
                    value={instruction} onChange={(event) => { setInstruction(event.target.value) }} />
                  <VoiceInput t={t} onText={setPrompt} />
                  <button type="submit" className={css.emphasis} disabled={waiting || !instruction.trim()}>{t('studio.apply')}</button>
                  {canCreate && <button type="button" className={css.primary} disabled={!instruction.trim() || waiting || !session}
                    onClick={() => { ask(instruction) }}>{t('studio.send')}</button>}
                </form>
                <div className={css.status}>
                  {talk ?? (paused ? t('studio.paused') : t('studio.review'))}
                  {project.pair && <button type="button" onClick={() => { if (project.pair) fusionDraft(project.pair) }}>{t('studio.toAI')}</button>}
                  {hasError && <button type="button" className={css.error}
                    onClick={() => { setTool('detective') }}>{t('studio.problem')}</button>}
                </div>
              </div>
            </div>
            <aside className={css.sidebar} aria-label={t('studio.tools')}
              onDragStart={(event) => { if (event.dataTransfer.types.includes(MIME)) setDragging(true) }}
              onDragEnd={() => { setDragging(false) }}>
              <div className={css.tabs} role="group" aria-label={t('studio.tools')}>
                {tools.map(id => (
                  <button type="button" key={id} aria-pressed={tool === id} onClick={() => { setTool(id) }}>
                    {id === 'assets' && session && generateAssets ? t('ai.entry') : t(`studio.${id}`)}
                  </button>
                ))}
              </div>
              <div className={css.panel} key={tool}>
                {tool === 'ideas' && <StudioIdeas t={t} onIdea={generate} />}
                {tool === 'assets' && (session && !works.workspaceRoot && generateAssets ? (
                  works.phase === 'error' ? (
                    <div className={css.actions}>
                      <span role="alert">{t('works.loadFailed')}</span>
                      <button type="button" onClick={refresh}>{t('works.retry')}</button>
                    </div>
                  ) : <span role="status">{t('works.loading')}</span>
                ) : <StudioAssets t={t} scope={scope} onUse={useItem} onUseSet={useSet} maker={maker} />)}
                {tool === 'controls' && <>
                  <StudioControls t={t} settings={settings} selection={selection} game={game}
                    onChange={change} onAnimal={animal} onClear={resume} />
                  <button type="button" className={css.reset} onClick={() => {
                    change(freshSettings(), { key: 'studio.resetDone' })
                  }}>{t('studio.reset')}</button>
                </>}
                {tool === 'buddy' && <StudioBuddy t={t} title={project.title} scope={scope}
                  kind={game === 'generic' ? guessWorkKind(project.title) : 'game'} onSuggest={setPrompt} onAsk={ask} />}
                {tool === 'detective' && <StudioDetective t={t} settings={settings} onChange={change} onSelect={pick} onAsk={ask}
                  disabled={!interactive || waiting} testing={testing} report={report} hasError={hasError}
                  onTest={test} />}
              </div>
            </aside>
          </div>
        )}
      </div>
      {saveOpen && <Modal open title={t('studio.saveTitle')} closeLabel={t('close')} onClose={dismissSave}
        className={css.modal ?? ''} contentClassName={css.modalContent ?? ''}
        footer={(
          <div className={css.dialog} translate="no">
            <div className={css.row}>
              <button type="button" disabled={saving} onClick={dismissSave}>{t('works.cancel')}</button>
              <button type="submit" form={saveForm} className={css.primary} disabled={saving || !title.trim()}>
                {t(saving ? 'studio.saving' : 'studio.confirm')}
              </button>
            </div>
          </div>
        )}>
        <form id={saveForm} className={css.dialog} translate="no" onSubmit={(event) => { event.preventDefault(); void commit() }}>
          {project.work ? <strong>{t('studio.overwrite', { title: project.work.title })}</strong> : (
            <label>{t('works.renameLabel')}
              <input value={title} disabled={saving} maxLength={32} data-modal-autofocus
                onChange={(event) => { setTitle(event.target.value); setSaveError(undefined) }} />
            </label>
          )}
          {afterSave && <p>{t('studio.saveFirst')}</p>}
          <p>{t('studio.saveInfo')}</p>
          {saveError && <p role="alert" className={css.error}
            ref={(node) => { node?.scrollIntoView({ block: 'nearest' }) }}>{t(saveError.key)}</p>}
        </form>
      </Modal>}
      {pending && <Modal open title={t('studio.leave')} closeLabel={t('close')} onClose={dismissLeave}
        className={css.modal ?? ''} contentClassName={css.modalContent ?? ''}
        footer={(
          <div className={css.dialog} translate="no">
            <div className={css.row}>
              <button type="button" className={css.danger} onClick={() => { dismissLeave(); pending() }}>{t('studio.discard')}</button>
              <button type="button" className={css.primary} data-modal-autofocus onClick={() => {
                dismissLeave()
                setPlanet(false)
              }}>{t('studio.stay')}</button>
            </div>
          </div>
        )} />}
    </section>
  )
}
