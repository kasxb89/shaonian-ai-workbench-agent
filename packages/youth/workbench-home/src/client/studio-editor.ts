/** Project loading, local voice commands and revision history for the creative studio. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkCard } from './works-store.ts'
import type { ReadPreviewFile } from './work-thumbnail.ts'
import type { StudioAsset, StudioIdea, StudioSelection, StudioSettings } from './studio-types.ts'
import { motionPoints } from './studio-assets.ts'
import { animalArt, ideaPage } from './studio-game.ts'
import { fusionPage } from './studio-fusion.ts'
import { drawnIdea } from './studio-ideas.ts'
import { preparePreviewSource } from './work-preview-source.ts'
import { buildStudioPage, readStudioSettings, stripStudioPage } from './studio-runtime.ts'

type Translator = PropsLocale<'workbench'>['t']

/** Separate source and in-memory preview so relative references survive a save. */
export interface StudioDocument {
  title: string
  base: string
  packed: string
  work?: WorkCard
  original?: string
  idea?: StudioIdea
  pair?: [WorkCard, WorkCard]
  initial: StudioSettings
}

/**
 * Initialize the controls without sharing mutable state across projects.
 * @returns Unmodified controls for a fresh work.
 */
export function freshSettings(): StudioSettings {
  return {
    speed: 1, scale: 1, count: 9, duration: 30, theme: 'original', background: '',
    character: '', sound: '', route: [], changes: [],
  }
}

/**
 * Start a game in memory from the capsule choices.
 * @param idea - Capsule recipe.
 * @param t - Workbench dictionary.
 * @returns A playable draft that does not touch the workspace.
 */
export function newGame(idea: StudioIdea, t: Translator): StudioDocument {
  const base = ideaPage(idea, t)
  const title = t('studio.gameTitle', { hero: idea.hero, place: idea.place, goal: idea.goal })
  return { title, idea, base, packed: base, initial: freshSettings() }
}

/**
 * Load a project or combine two local projects for the studio stage.
 * @param session - Session owning both projects.
 * @param read - Work-relative file reader.
 * @param works - One for editing, two for a playable relay.
 * @param t - Workbench dictionary.
 * @param signal - Cancel stale loads on navigation.
 * @returns A source-preserving edit or a new project independent of the originals.
 */
export async function loadStudioDocument(
  session: SessionId, read: ReadPreviewFile, works: [WorkCard] | [WorkCard, WorkCard], t: Translator, signal: AbortSignal,
): Promise<StudioDocument> {
  async function load(work: WorkCard, combine: boolean) {
    const bytes = await read(session, work.folder, 'index.html', signal)
    if (!bytes?.length) throw new Error('Empty project')
    const original = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
    const initial = readStudioSettings(original)
    if (original.includes('<!--dsh-studio-v1-->') && !initial) throw new Error('Invalid studio settings')
    const base = combine ? original : stripStudioPage(original)
    const packed = await preparePreviewSource(base, (path, abort) => read(session, work.folder, path, abort), signal)
    signal.throwIfAborted()
    return { base, packed, title: work.title, work, original, initial: initial ?? freshSettings() }
  }
  if (works.length === 1) return await load(works[0], false)
  const a = await load(works[0], true)
  const b = await load(works[1], true)
  const base = fusionPage({ html: a.packed, title: a.title }, { html: b.packed, title: b.title }, t)
  if (new TextEncoder().encode(base).length > 2 * 1024 * 1024) throw new Error('Combined work exceeds the entry limit')
  const title = t('studio.fusionTitle', { a: a.title.slice(0, 8), b: b.title.slice(0, 8) })
  return { base, packed: base, title, pair: works, initial: freshSettings() }
}

/**
 * Build an editable standalone document for the local library.
 * @param project - Current draft, retaining the original asset references.
 * @param state - Student settings.
 * @param title - Name of a newly created work.
 * @returns A static page without the editor or test player.
 */
export function savedPage(project: StudioDocument, state: StudioSettings, title: string): string {
  const escaped = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const base = project.work ? project.base : project.base
    .replace(/<title>.*?<\/title>/isu, () => `<title>${escaped}</title>`)
    .replace(/<h1 data-studio-title>[^<]*<\/h1>/u, () => `<h1 data-studio-title>${escaped}</h1>`)
  return buildStudioPage(base, state, false)
}

/** Short, in-memory undo history. No copies of the work directory are made. */
export type History = { past: StudioSettings[]; state: StudioSettings; future: StudioSettings[] }

/**
 * Record a change or move through the current project's edit history.
 * @param history - Current undo cursor.
 * @param edit - New controls or one navigation step.
 * @returns A bounded history, invalidating redo on new edits.
 */
export function revise(history: History, edit: StudioSettings | 'undo' | 'redo'): History {
  const { past, state, future } = history
  if (edit === 'undo') {
    const previous = past.at(-1)
    return previous ? { past: past.slice(0, -1), state: previous, future: [state, ...future] } : history
  }
  if (edit === 'redo') {
    const next = future[0]
    return next ? { past: [...past, state], state: next, future: future.slice(1) } : history
  }
  return { past: [...past.slice(-29), state], state: edit, future: [] }
}

/**
 * Change the entire stage without letting an earlier body paint cover the new backdrop.
 * @param state - Existing work settings.
 * @param next - A color, theme or image chosen for the stage.
 * @returns Settings that preserve character, motion and object edits.
 */
export function withBackdrop(
  state: StudioSettings,
  next: { background: string; theme?: StudioSettings['theme']; scene?: string },
): StudioSettings {
  return {
    ...state,
    ...(state.scene && { scene: '' }),
    ...next,
    changes: state.changes.filter(edit => edit.target.selector !== 'body' || edit.action !== 'color'),
  }
}

/**
 * Apply a picture, scene, sound or route to the selected object or the stage.
 * @param state - Current effects.
 * @param asset - Validated item from this workspace's collection.
 * @param selection - Optional selected object.
 * @returns A new state to preview or undo.
 */
export function applyMaterial(state: StudioSettings, asset: StudioAsset, selection?: StudioSelection): StudioSettings {
  if (asset.kind === 'scene') return withBackdrop(state, { scene: asset.data, theme: 'original', background: '' })
  if (asset.kind === 'audio') return { ...state, sound: asset.data }
  if (asset.kind === 'path') return { ...state, route: motionPoints(asset.data) }
  if (!selection || selection.selector === '#hero' || selection.selector === '#gameCanvas') {
    return { ...state, character: asset.data }
  }
  return { ...state, changes: [...state.changes, { target: selection, action: 'image', value: asset.data }] }
}

/**
 * Rasterize the chosen character for use in the project.
 * @param index - Selected character.
 * @returns A PNG using the same bounded image format as a drawing.
 */
export async function characterImage(index: number): Promise<string> {
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(animalArt(index))
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 320
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No drawing context')
  context.drawImage(image, 0, 0, 320, 320)
  return canvas.toDataURL('image/png')
}

const actors = [/恐龙|dino/i, /兔|bunny|rabbit/i, /猫|cat/i, /熊|bear/i, /小鸡|chick/i, /狐狸|fox/i, /熊猫|panda/i]
const places = [/太空|宇宙|space/i, /海底|海洋|ocean/i, /森林|forest/i, /雪山|snow/i, /沙漠|desert/i, /云端|天空|sky/i]
const goals = [/西瓜|melon/i, /星星|star/i, /灯笼|lantern/i, /钥匙|key/i, /水滴|drop/i, /苹果|apple/i]

/** Local commands are explicit and limited. Free-form requests are reviewed in chat. */
export type StudioCommand = { animal: number } | { settings: StudioSettings } | { idea: StudioIdea } | 'undo' | 'redo' | 'pause' | 'resume'

/**
 * Interpret a short editing instruction without sending it to a model.
 * @param text - Typed or dictated instruction.
 * @param state - Current controls.
 * @param selection - Object picked by the child.
 * @param t - Workbench dictionary.
 * @returns A supported local edit, or undefined for a free-form AI request.
 */
export function commandFor(
  text: string, state: StudioSettings, selection: StudioSelection | undefined, t: Translator,
): StudioCommand | undefined {
  const words = text.trim().replace(/[。！!.]$/u, '')
  if (!words) return
  const hero = /熊猫|panda/i.test(words) ? 6 : actors.findIndex(re => re.test(words))
  const place = places.findIndex(re => re.test(words))
  const goal = goals.findIndex(re => re.test(words))
  if ((place >= 0 || goal >= 0) && hero >= 0 && hero < 6) {
    return { idea: drawnIdea(t, { hero, place: Math.max(0, place), goal: Math.max(0, goal) }) }
  }
  if (/撤销|退回|undo/i.test(words)) return 'undo'
  if (/重做|redo/i.test(words)) return 'redo'
  if (/暂停|pause/i.test(words)) return 'pause'
  if (/继续玩|resume/i.test(words)) return 'resume'
  const label = /(?:文字改成|写上|改为文字|set text to)\s*(.+)/i.exec(words)?.[1]
  if (selection && label) {
    return { settings: { ...state, changes: [...state.changes, { target: selection, action: 'text', value: label.slice(0, 256) }] } }
  }
  if (hero >= 0) return { animal: hero }
  for (const [pattern, theme] of [[/火山|volcano/i, 'volcano'], [/冰雪|ice/i, 'ice'], [/月球|moon/i, 'moon']] as const) {
    if (pattern.test(words)) return { settings: withBackdrop(state, { theme, background: '' }) }
  }
  const smaller = /小一点|缩小|smaller/i.test(words)
  if (smaller || /大一点|放大|bigger|larger/i.test(words)) {
    if (selection) {
      const action = smaller ? 'shrink' : 'grow'
      return { settings: { ...state, changes: [...state.changes, { target: selection, action, value: '' }] } }
    }
    return { settings: { ...state, scale: Math.max(.5, Math.min(2, state.scale + (smaller ? -.2 : .2))) } }
  }
  const slower = /慢|slower/i.test(words)
  if (slower || /快一点|快点|加速|faster/i.test(words)) {
    return { settings: { ...state, speed: Math.max(.5, Math.min(2, state.speed + (slower ? -.25 : .25))) } }
  }
  const seconds = Number(/(\d{1,3})\s*(?:秒|seconds?)/i.exec(words)?.[1])
  if (seconds >= 15 && seconds <= 90) return { settings: { ...state, duration: seconds } }
  for (const [pattern, value] of [[/红色|red/i, '#ff5e65'], [/蓝色|blue/i, '#3069f2'], [/绿色|green/i, '#2a9f76'], [/黄色|yellow/i, '#ffd148']] as const) {
    if (!pattern.test(words)) continue
    if (!selection || selection.selector === 'body') return { settings: withBackdrop(state, { background: value }) }
    return { settings: { ...state, changes: [...state.changes, { target: selection, action: 'color', value }] } }
  }
}
