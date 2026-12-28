/** Selection and local preferences for the studio's idea tools. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { StudioIdea, StudioKind } from './studio-types.ts'

type Translator = PropsLocale<'workbench'>['t']

/** The order of each collection matches the playable starter's illustration indices. */
export const capsules = {
  hero: ['dino', 'bunny', 'cat', 'bear', 'chick', 'fox'],
  place: ['space', 'ocean', 'woods', 'snow', 'desert', 'sky'],
  goal: ['melon', 'star', 'light', 'key', 'drop', 'apple'],
} as const

/** A capsule draw stores identities separately from translated copy. */
export type Draw = Record<keyof typeof capsules, number>

/**
 * Match a project's title to the most useful default controls and atlas category.
 * @param title - Project title as shown in the gallery.
 * @returns The broad category, defaulting to a plain website.
 */
export function guessWorkKind(title: string): StudioKind {
  if (/打地鼠|大作战|闯关|冒险|竞速|挑战|游戏|迷宫|跑酷|拼图|赛车|消消乐|俄罗斯方块|寻宝|贪吃蛇|game|maze|puzzle|whack|arcade|quest/iu.test(title)) return 'game'
  if (/收集西瓜|寻找星星|点亮灯笼|找回钥匙|收集水滴|摘下苹果|collect melons|find stars|light lanterns|find keys|collect drops|pick apples/iu.test(title)) return 'game'
  if (/故事|绘本|童话|漫画|小说|日记|动画|story|stories|comic|tale|book/iu.test(title)) return 'story'
  if (/实验|科学|数据|星系|行星|太阳系|模拟|天文|物理|化学|数学|声波|science|data|experiment|solar|\blab\b/iu.test(title)) return 'science'
  return 'web'
}

/**
 * Reroll one or all capsules, always skipping the immediately previous value.
 * @param draw - The three current choices.
 * @param part - The one capsule to change, or none to change them all.
 * @returns The next drawing.
 */
export function shuffleCapsules(draw: Draw, part?: keyof Draw): Draw {
  const next = { ...draw }
  const keys: readonly (keyof Draw)[] = part ? [part] : ['hero', 'place', 'goal']
  for (const key of keys) {
    const count = capsules[key].length
    next[key] = (draw[key] + 1 + Math.floor(Math.random() * (count - 1))) % count
  }
  return next
}

/**
 * Resolve a capsule draw into both a playable activity and an editable request.
 * @param t - Workbench translation function.
 * @param draw - Zero-based indices for this scene.
 * @returns The selected ingredients and the student's starting prompt.
 */
export function drawnIdea(t: Translator, draw: Draw): StudioIdea {
  const hero = t(`capsule.${capsules.hero[draw.hero] ?? 'dino'}`)
  const place = t(`capsule.${capsules.place[draw.place] ?? 'space'}`)
  const goal = t(`capsule.${capsules.goal[draw.goal] ?? 'melon'}`)
  const prompt = t('capsule.prompt', { hero, place, goal })
  return { hero, place, goal, prompt, heroIndex: draw.hero, placeIndex: draw.place, goalIndex: draw.goal }
}

/**
 * Start with a consistent scene in both the game and the idea panel.
 * @param t - Workbench translation function.
 * @returns A dinosaur collecting melons in space.
 */
export function starterIdea(t: Translator): StudioIdea {
  return drawnIdea(t, { hero: 0, place: 0, goal: 0 })
}

/** Only the companion appearance, voice preset and nickname persist. */
export interface BuddyProfile {
  name: string
  look: 'pilot' | 'sprout' | 'kitty'
  voice: 'gentle' | 'bright' | 'deep'
}

/**
 * Read a workspace's optional buddy profile, excluding invalid values and old data.
 * @param key - Workspace-specific browser storage key.
 * @param name - Localized default nickname.
 * @returns A validated set of cosmetic options.
 */
export function loadBuddy(key: string, name: string): BuddyProfile {
  const initial: BuddyProfile = { name, look: 'pilot', voice: 'gentle' }
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return initial
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== 'object' || !('name' in data) || !('look' in data) || !('voice' in data)) return initial
    const { name: nickname, look, voice } = data
    if (typeof nickname !== 'string' || !nickname.trim() || nickname.length > 16) return initial
    if (look !== 'pilot' && look !== 'sprout' && look !== 'kitty') return initial
    if (voice !== 'gentle' && voice !== 'bright' && voice !== 'deep') return initial
    return { name: nickname.trim(), look, voice }
  } catch (_unreadable) {
    // A missing profile or a browser with storage blocked can still use the default buddy.
    return initial
  }
}
