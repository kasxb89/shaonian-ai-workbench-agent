/** The workbench direction roster: each card opens a blank session preset and seeds its opener. */
import type { ComponentType } from 'react'
import type { DirectionIconProps } from './icons.tsx'
import { AnimationIcon, ArtIcon, AssistantIcon, DataIcon, GameIcon, LabIcon, MiniProgramIcon, MusicIcon, PuzzleIcon, StoryIcon, WebIcon, World3dIcon } from './icons.tsx'

/** One selectable direction on the workbench home. */
export interface WorkbenchDirection {
  /** Stable card key. */
  readonly id: string
  /** Agent preset id selected for the session when the card is chosen. */
  readonly preset: string
  /** Card title. */
  readonly title: string
  /** One-line card description. */
  readonly subtitle: string
  /** Draft text seeded into the composer after the preset is selected. */
  readonly opener: string
  /** Accent color used by the card artwork. */
  readonly accent: string
  /** The card icon. */
  readonly Icon: ComponentType<DirectionIconProps>
}

/** Every direction shown on the workbench home, in grid order. */
export const WORKBENCH_DIRECTIONS: readonly WorkbenchDirection[] = [
  {
    id: 'game',
    preset: 'game',
    title: '做游戏',
    subtitle: '说个想法，变成能玩的小游戏',
    opener: '我想做一个游戏：',
    accent: '#FF7A59',
    Icon: GameIcon,
  },
  {
    id: 'web',
    preset: 'web',
    title: '做网页',
    subtitle: '做一个属于自己的网页',
    opener: '我想做一个网页：',
    accent: '#3B82F6',
    Icon: WebIcon,
  },
  {
    id: 'miniprogram',
    preset: 'miniprogram',
    title: '做小程序',
    subtitle: '做一个手机上的微信小程序',
    opener: '我想做一个小程序：',
    accent: '#22C55E',
    Icon: MiniProgramIcon,
  },
  {
    id: 'story',
    preset: 'story',
    title: '做绘本',
    subtitle: '做一个会翻页的绘本故事',
    opener: '我想做一个绘本故事：',
    accent: '#F59E0B',
    Icon: StoryIcon,
  },
  {
    id: 'assistant',
    preset: 'assistant',
    title: 'AI 小助手',
    subtitle: '做一个会聊天的机器人',
    opener: '我想做一个 AI 小助手：',
    accent: '#8B5CF6',
    Icon: AssistantIcon,
  },
  {
    id: 'animation',
    preset: 'animation',
    title: '做动画',
    subtitle: '做一个会动的动画小剧场',
    opener: '我想做一个动画：',
    accent: '#EC4899',
    Icon: AnimationIcon,
  },
  {
    id: 'art',
    preset: 'art',
    title: '画图',
    subtitle: '画一张图或一套表情包',
    opener: '我想画：',
    accent: '#F97316',
    Icon: ArtIcon,
  },
  {
    id: 'music',
    preset: 'music',
    title: '做音乐',
    subtitle: '做一个能弹会唱的乐器',
    opener: '我想做音乐：',
    accent: '#14B8A6',
    Icon: MusicIcon,
  },
  {
    id: 'world3d',
    preset: 'world3d',
    title: '3D 世界',
    subtitle: '做一个能转动的小宇宙',
    opener: '我想做一个 3D 世界：',
    accent: '#6366F1',
    Icon: World3dIcon,
  },
  {
    id: 'data',
    preset: 'data',
    title: '数据报告',
    subtitle: '做一张会动的图表报告',
    opener: '我想做一个数据小报告：',
    accent: '#0EA5E9',
    Icon: DataIcon,
  },
  {
    id: 'puzzle',
    preset: 'puzzle',
    title: '编程闯关',
    subtitle: '做一个动脑筋的闯关游戏',
    opener: '我想做一个闯关游戏：',
    accent: '#84CC16',
    Icon: PuzzleIcon,
  },
  {
    id: 'lab',
    preset: 'lab',
    title: '模拟实验室',
    subtitle: '做一个会动的科学小实验',
    opener: '我想做一个科学模拟实验：',
    accent: '#D946EF',
    Icon: LabIcon,
  },
]
