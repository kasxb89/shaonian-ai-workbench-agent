/** Labels embedded in the two-stage standalone game. */
export const fusionZh = {
  'relay.title': '星光接力',
  'relay.stage': '第 {index} 关',
  'relay.hint': '在每关点三下或按三次方向键，点亮六颗星。',
  'relay.switch': '切换关卡会重新打开作品，星星会保留。',
  'relay.cleared': '这一关的星星集齐了！去另一关试试吧。',
  'relay.won': '六星集齐，两关挑战成功！',
  'relay.next': '去另一关',
  'relay.reset': '重新挑战',
  'relay.lang': 'zh-CN',
}

/** English game labels. */
export const fusionEn: Record<keyof typeof fusionZh, string> = {
  'relay.title': 'Star relay',
  'relay.stage': 'Round {index}',
  'relay.hint': 'Tap or press an arrow key three times in each round to light all six stars.',
  'relay.switch': 'Switching rounds reloads the project and keeps your stars.',
  'relay.cleared': 'You found all three stars here! Try the other round.',
  'relay.won': 'You lit all six stars and cleared both rounds!',
  'relay.next': 'Other round',
  'relay.reset': 'Play again',
  'relay.lang': 'en',
}
