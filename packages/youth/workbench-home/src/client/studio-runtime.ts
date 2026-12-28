/** Build a standalone local page and recover only the student's editable controls. */
import { parseStudioAsset } from './studio-assets.ts'
import { installStudioClock } from './studio-runtime-clock.ts'
import { installStudioEffects } from './studio-runtime-effects.ts'
import { addMoleAdapter, removeMoleAdapter } from './studio-runtime-mole.ts'
import { installStudioPreview } from './studio-runtime-preview.ts'
import type { StudioChange, StudioPoint, StudioSettings } from './studio-types.ts'

const OPEN = '<!--dsh-studio-v1--><script type="application/json" id="dsh-studio-settings">'
const MIDDLE = '</script><script>'
const CLOSE = '</script><!--/dsh-studio-v1-->'

function block(html: string) {
  const start = html.indexOf(OPEN)
  if (start < 0) return undefined
  const first = start + OPEN.length
  const middle = html.indexOf(MIDDLE, first)
  if (middle < first) return undefined
  const end = html.indexOf(CLOSE, middle + MIDDLE.length)
  if (end < 0) return undefined
  return { start, end: end + CLOSE.length, json: html.slice(first, middle) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fraction(v: unknown): v is number {
  return typeof v === 'number' && v >= 0 && v <= 1
}

function point(v: unknown): v is StudioPoint {
  return isRecord(v) && fraction(v.x) && fraction(v.y)
}

function color(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/iu.test(v)
}

function media(data: unknown, kind: 'image' | 'audio'): data is string {
  return parseStudioAsset({ id: 'work', name: 'work', kind, data }) !== undefined
}

function change(v: unknown): v is StudioChange {
  if (!isRecord(v) || !isRecord(v.target) || typeof v.value !== 'string') return false
  const target = v.target
  if (!point(target) || !fraction(target.width) || !fraction(target.height)
    || typeof target.label !== 'string' || target.label.length > 256
    || typeof target.selector !== 'string' || target.selector.length > 256
    || !/^(?:body|#[a-zA-Z_][\w-]*)(?:>:nth-child\(\d+\))*$/u.test(target.selector)) return false
  if (v.action === 'image') return media(v.value, 'image')
  if (v.action === 'color') return color(v.value)
  return typeof v.action === 'string' && v.value.length <= 256 && ['text', 'grow', 'shrink', 'hide'].includes(v.action)
}

/**
 * Validate local project data before exposing it to the studio controls.
 * @param html - Untrusted work entry read from the Host.
 * @returns Its stored choices, or undefined for unedited or incompatible metadata.
 */
export function readStudioSettings(html: string): StudioSettings | undefined {
  const data = block(html)
  if (!data || data.json.length > 2 * 1024 * 1024) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(data.json)
  } catch (_invalidSettings) {
    return undefined
  }
  if (!isRecord(parsed)) return undefined
  const { speed, scale, duration, count, theme, background, scene, character, sound, route, changes } = parsed
  if (typeof speed !== 'number' || speed < .5 || speed > 2 || typeof scale !== 'number' || scale < .5 || scale > 2
    || typeof duration !== 'number' || !Number.isInteger(duration) || duration < 15 || duration > 90
    || (count !== 6 && count !== 9 && count !== 12)
    || (theme !== 'original' && theme !== 'volcano' && theme !== 'ice' && theme !== 'moon')
    || (background !== '' && !color(background)) || (character !== '' && !media(character, 'image'))
    || (scene !== undefined && scene !== '' && !media(scene, 'image'))
    || (sound !== '' && !media(sound, 'audio'))
    || !Array.isArray(route) || route.length > 256 || !route.every(point)
    || !Array.isArray(changes) || changes.length > 256 || !changes.every(change)) return undefined
  return { speed, scale, duration, count, background, ...(scene !== undefined && { scene }), theme, character, sound, route, changes }
}

/**
 * Remove one generated script block and its reversible local game adapter.
 * @param html - A saved or preview entry page.
 * @returns User-authored source without compiled studio controls.
 */
export function stripStudioPage(html: string): string {
  const data = block(html)
  if (!data) return html
  return removeMoleAdapter(html.slice(0, data.start) + html.slice(data.end))
}

/**
 * Assemble the standalone page. Only deliberate edits are included in saved pages.
 * @param html - The local entry, optionally packed with relative assets for the editor.
 * @param settings - Current panel values.
 * @param preview - Include the isolated editor bridge, selection and measured trial players.
 * @returns A document with a single self-contained controls block.
 */
export function buildStudioPage(html: string, settings: StudioSettings, preview: boolean): string {
  const original = stripStudioPage(html)
  const native = /<html\b[^>]*\bdata-studio-native\b/iu.test(original)
  const source = native ? original : addMoleAdapter(original, preview)
  const mole = source !== original
  const adapted = native || mole
  const rate = adapted ? 1 : settings.speed
  const scripts = [
    'const settings = JSON.parse(document.getElementById("dsh-studio-settings").textContent);',
    'window.studioSettings = settings;',
  ]
  if (preview) scripts.push('const delay = window.setTimeout.bind(window);')
  if (preview || rate !== 1) scripts.push(`const pause = (${installStudioClock.toString()})(${rate});`)
  if (preview) scripts.push(`(${installStudioPreview.toString()})(pause, delay);`)
  scripts.push(`(${installStudioEffects.toString()})(settings, ${adapted}, ${mole});`)
  const json = JSON.stringify(settings).replaceAll('<', '\\u003c')
  const code = OPEN + json + MIDDLE + '(() => {' + scripts.join('\n') + '})();' + CLOSE
  // Keep the charset declaration and title near the beginning even for a large recorded sound.
  const head = /<head(?:\s+[^>]*)?>/iu.exec(source)
  const tag = head ?? /<html(?:\s+[^>]*)?>/iu.exec(source) ?? /<!doctype\s+[^>]*>/iu.exec(source)
  const before = /<script\b|<\/head\s*>|<body\b/iu.exec(source)
  let offset = tag ? tag.index + tag[0].length : 0
  if (before && (head || before.index < offset)) offset = before.index
  return source.slice(0, offset) + code + source.slice(offset)
}
