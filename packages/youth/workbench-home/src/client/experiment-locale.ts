/** Simplified Chinese labels for the two interactive experiments. */
export const experimentZh = {
  'wave.graph': '声波图，横轴为时间，纵轴为相对振幅',
  'wave.hint': '试试缩短周期，波峰会变密吗？',
  'wave.amplitude': '振幅',
  'wave.period': '周期',
  'wave.milliseconds': '{value} 毫秒',
  'wave.reset': '重置',
  'maze.board': '迷宫',
  'maze.steps': '已走 {count} 步',
  'maze.hint': '点击箭头或按方向键，走到星星处',
  'maze.done': '到达终点！',
  'maze.restart': '重新开始',
  'maze.exit': '终点',
  'maze.up': '向上走',
  'maze.down': '向下走',
  'maze.left': '向左走',
  'maze.right': '向右走',
}

/** English labels for the two interactive experiments. */
export const experimentEn: Record<keyof typeof experimentZh, string> = {
  'wave.graph': 'Relative amplitude over time',
  'wave.hint': 'Try a shorter period. Do the peaks get closer?',
  'wave.amplitude': 'Amplitude',
  'wave.period': 'Period',
  'wave.milliseconds': '{value} ms',
  'wave.reset': 'Reset',
  'maze.board': 'Maze',
  'maze.steps': 'Moves: {count}',
  'maze.hint': 'Use the arrows or arrow keys to reach the star.',
  'maze.done': 'You reached the star!',
  'maze.restart': 'Restart',
  'maze.exit': 'Finish',
  'maze.up': 'Move up',
  'maze.down': 'Move down',
  'maze.left': 'Move left',
  'maze.right': 'Move right',
}
