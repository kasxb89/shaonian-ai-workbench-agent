/** The same ordered catalog drives examples, filters, and preset selection. */
export const WORKBENCH_DIRECTIONS = [
  { id: 'web', example: 'moon', category: 'code' },
  { id: 'story', example: 'story', category: 'arts' },
  { id: 'math', example: 'math', category: 'study' },
  { id: 'game', example: 'maze', category: 'play' },
  { id: 'assistant', example: 'assistant', category: 'code' },
  { id: 'art', example: 'art', category: 'arts' },
  { id: 'robot', example: 'robot', category: 'code' },
  { id: 'english', example: 'english', category: 'study' },
  { id: 'world3d', example: 'world3d', category: 'play' },
  { id: 'slides', example: 'slides', category: 'study' },
  { id: 'lab', example: 'wave', category: 'science' },
  { id: 'miniprogram', example: 'miniprogram', category: 'code' },
  { id: 'animation', example: 'animation', category: 'arts' },
  { id: 'writing', example: 'writing', category: 'study' },
  { id: 'space', example: 'space', category: 'science' },
  { id: 'puzzle', example: 'puzzle', category: 'play' },
  { id: 'data', example: 'data', category: 'science' },
  { id: 'music', example: 'music', category: 'arts' },
] as const

/** One example and its editable project type. */
export type Activity = typeof WORKBENCH_DIRECTIONS[number]

/** Preset id shared by the web and SDK bundles. */
export type Direction = Activity['id']

/** A local playable example. */
export type Example = Activity['example']
