/** Creation step cards shown above the composer for each direction. */
import type { Direction } from './directions.ts'

/** One step title and the draft prompt its "add to draft" action inserts. */
export interface CreationStep {
  /** Short step title shown in the steps bar. */
  readonly title: string
  /** Prompt appended to the draft when the student picks this step. */
  readonly prompt: string
}

/** Simplified Chinese step cards for every direction. */
export const stepsZh: Record<Direction, readonly CreationStep[]> = {
  web: [
    { title: '定主题', prompt: '先帮我想三个有趣的网页主题，让我选一个。' },
    { title: '搭页面', prompt: '根据我选的主题，做出网页的第一版：标题、三个内容板块和好看的配色。' },
    { title: '加互动', prompt: '给网页加一个点击就能看到效果的小互动。' },
    { title: '运行展示', prompt: '帮我把网页检查一遍，告诉我点哪里运行能看到它。' },
  ],
  story: [
    { title: '想主角', prompt: '先和我一起想一个故事主角：它叫什么、长什么样、想去哪里。' },
    { title: '编故事', prompt: '帮我把故事分成四页，每页写一两句短文字。' },
    { title: '配插图', prompt: '给每一页配一幅用 SVG 或 Canvas 画的插图。' },
    { title: '翻页阅读', prompt: '加上上一页、下一页按钮和翻页小动画。' },
  ],
  math: [
    { title: '选知识点', prompt: '先问我想弄懂哪个数学知识点，比如分数、比例或几何。' },
    { title: '设计互动', prompt: '用可以拖动或点击的图形，做一个能动手试的数学小游戏。' },
    { title: '试试看', prompt: '给我出两道题，让我用刚做好的小游戏找出答案。' },
  ],
  game: [
    { title: '定玩法', prompt: '先问我想做什么样的游戏，再帮我确定玩法、目标和难点。' },
    { title: '搭场景', prompt: '做出游戏的地图、主角和障碍物的第一版。' },
    { title: '定规则', prompt: '加上计分、失败条件和重新开始的规则。' },
    { title: '试玩调整', prompt: '把游戏难度调得刚好：不太难也不太简单。' },
  ],
  assistant: [
    { title: '定助手', prompt: '先问我想让 AI 小助手帮谁、回答什么问题。' },
    { title: '写问答', prompt: '设计四组常见问题和预设回答按钮，并标明哪些是预设的。' },
    { title: '试试回应', prompt: '让我点几个按钮试试，再告诉我还能怎么改进回答。' },
  ],
  art: [
    { title: '画什么', prompt: '先问我想画什么画面，再帮我把画面描述得更具体。' },
    { title: '选配色', prompt: '给这幅画配三组不同的颜色，让我挑一组最喜欢的。' },
    { title: '调整画面', prompt: '加上可以调整位置或大小的小控件，让画面能变来变去。' },
  ],
  robot: [
    { title: '定任务', prompt: '先和我确定机器人要完成什么任务、场地上有哪些障碍。' },
    { title: '排指令', prompt: '做出可以用按钮编排指令、让小车一步步走的界面。' },
    { title: '调试路线', prompt: '让我把路线跑一遍，走不通时告诉我怎么改。' },
  ],
  english: [
    { title: '选场景', prompt: '先问我想在哪个场景练习英语，比如点餐、问路或购物。' },
    { title: '编对话', prompt: '帮我把这个场景写成一段英文对话，每句配中文提示。' },
    { title: '加选项', prompt: '把对话做成可以点选回答的练习，选错也告诉我原因。' },
  ],
  world3d: [
    { title: '搭什么', prompt: '先问我想搭一个什么样的立体世界。' },
    { title: '加空间', prompt: '用立体方块搭出这个世界的第一版，并让它能旋转。' },
    { title: '白天黑夜', prompt: '加上白天和黑夜的切换，再变一变灯光和颜色。' },
  ],
  slides: [
    { title: '定主题', prompt: '先和我确定演示文稿的主题和听讲的人是谁。' },
    { title: '分页面', prompt: '把主题分成四页幻灯片，每页写一个清楚的小标题。' },
    { title: '加讲解', prompt: '给每一页加上图片和一两句讲解提示。' },
  ],
  lab: [
    { title: '观察什么', prompt: '先问我想观察什么科学现象，比如声音、光或力。' },
    { title: '调参数', prompt: '做出可以拖动滑块改变参数的实验画面。' },
    { title: '记录变化', prompt: '告诉我改变参数时画面发生了什么变化，再帮我加一个记录结果的表格。' },
  ],
  miniprogram: [
    { title: '做什么', prompt: '先问我想做一个什么小程序，卖什么或提供什么服务。' },
    { title: '搭页面', prompt: '做出小程序的第一版：商品列表和加入购物车按钮。' },
    { title: '模拟下单', prompt: '加上预算和合计金额，模拟下单但不接入支付。' },
  ],
  animation: [
    { title: '定主角', prompt: '先和我一起想动画的主角是什么、它要去哪里。' },
    { title: '设计路线', prompt: '让主角动起来，沿着一条有趣的路线走。' },
    { title: '加控制', prompt: '加上速度和暂停按钮，让我能控制动画。' },
  ],
  writing: [
    { title: '写什么', prompt: '先问我想写什么场景，再告诉我可以从哪几个角度观察。' },
    { title: '找细节', prompt: '引导我从看到的、听到的和闻到的各写一句细节。' },
    { title: '润色', prompt: '帮我把写好的句子改得更有画面感，保留我自己的表达。' },
  ],
  space: [
    { title: '选天体', prompt: '先问我想了解哪颗行星或哪个天体。' },
    { title: '找特点', prompt: '告诉我它最有趣的三个特点，用我能懂的话说。' },
    { title: '做成图鉴', prompt: '把这些天体做成可以点击切换的互动图鉴。' },
  ],
  puzzle: [
    { title: '设计地图', prompt: '先和我一起设计一张藏宝地图，有几行几列。' },
    { title: '藏线索', prompt: '把宝藏藏在一个格子，再写两三条坐标线索。' },
    { title: '验证路线', prompt: '让我按线索挖一挖，看看是不是只有一条路能找到宝藏。' },
  ],
  data: [
    { title: '收集数据', prompt: '先问我想统计什么数据，比如比赛成绩或天气。' },
    { title: '选图表', prompt: '帮我把数据做成一眼就能看懂的图表。' },
    { title: '发现结论', prompt: '从图表里帮我找出一个有意思的结论。' },
  ],
  music: [
    { title: '想节奏', prompt: '先问我想做什么样的节奏：快一点还是慢一点，像什么声音。' },
    { title: '打拍子', prompt: '做出一个能跟着节拍点亮星球的互动页面。' },
    { title: '加变化', prompt: '加上速度显示和重置，让节奏练习更好玩。' },
  ],
}

/** English step cards for every direction. */
export const stepsEn: Record<Direction, readonly CreationStep[]> = {
  web: [
    { title: 'Pick a topic', prompt: 'Give me three fun website topics to choose from.' },
    { title: 'Build the page', prompt: 'Build the first version for my topic: a title, three sections and a nice color theme.' },
    { title: 'Add interaction', prompt: 'Add one clickable interaction so I can see something happen.' },
    { title: 'Run and show', prompt: 'Check the page and tell me where to click to run it.' },
  ],
  story: [
    { title: 'Meet the hero', prompt: 'Let us create a story hero: name, look and where they want to go.' },
    { title: 'Tell the story', prompt: 'Split the story into four pages with one or two short sentences each.' },
    { title: 'Add pictures', prompt: 'Draw one SVG or Canvas picture for each page.' },
    { title: 'Turn the pages', prompt: 'Add previous and next buttons with a small page-turn animation.' },
  ],
  math: [
    { title: 'Pick a topic', prompt: 'Ask me which math idea I want to understand, like fractions, ratios or shapes.' },
    { title: 'Design interaction', prompt: 'Make a hands-on math game with shapes I can click or drag.' },
    { title: 'Try it out', prompt: 'Give me two questions to solve with the game we just made.' },
  ],
  game: [
    { title: 'Pick the genre', prompt: 'Ask what kind of game I want, then shape the goal and challenge.' },
    { title: 'Build the scene', prompt: 'Create the first version of the map, hero and obstacles.' },
    { title: 'Set the rules', prompt: 'Add scoring, losing conditions and a restart button.' },
    { title: 'Play and tune', prompt: 'Tune the difficulty so it is fun but not too hard.' },
  ],
  assistant: [
    { title: 'Pick a helper', prompt: 'Ask who my helper is for and what questions it should answer.' },
    { title: 'Write answers', prompt: 'Design four preset question buttons and mark which answers are preset.' },
    { title: 'Try it out', prompt: 'Let me click a few buttons and suggest improvements.' },
  ],
  art: [
    { title: 'Pick a scene', prompt: 'Ask what I want to draw, then help me describe it in detail.' },
    { title: 'Choose colors', prompt: 'Offer three color palettes for the picture and let me pick one.' },
    { title: 'Adjust the picture', prompt: 'Add sliders to move or resize parts of the picture.' },
  ],
  robot: [
    { title: 'Set the mission', prompt: 'Let us decide what the robot should do and what obstacles are on the field.' },
    { title: 'Plan commands', prompt: 'Make a screen where buttons queue commands for the robot to follow.' },
    { title: 'Debug the path', prompt: 'Let me run the path and tell me how to fix it when it gets stuck.' },
  ],
  english: [
    { title: 'Pick a scene', prompt: 'Ask which scene I want to practice English in, like ordering food or asking the way.' },
    { title: 'Write the dialogue', prompt: 'Write the scene as an English dialogue with a Chinese hint for each line.' },
    { title: 'Add choices', prompt: 'Turn the dialogue into a choice exercise that explains wrong answers.' },
  ],
  world3d: [
    { title: 'Choose a world', prompt: 'Ask what kind of 3D world I want to build.' },
    { title: 'Build in 3D', prompt: 'Build the first version of the world with 3D blocks that can rotate.' },
    { title: 'Day and night', prompt: 'Add a day and night switch with different lights and colors.' },
  ],
  slides: [
    { title: 'Pick a topic', prompt: 'Let us decide the presentation topic and who will listen.' },
    { title: 'Split the slides', prompt: 'Split the topic into four slides with a clear title each.' },
    { title: 'Add speaker notes', prompt: 'Add a picture and one or two speaking tips to each slide.' },
  ],
  lab: [
    { title: 'What to watch', prompt: 'Ask which science idea I want to explore, like sound, light or force.' },
    { title: 'Change settings', prompt: 'Build a simulation with sliders that change its settings.' },
    { title: 'Record results', prompt: 'Explain how the simulation changes and add a small results table.' },
  ],
  miniprogram: [
    { title: 'Pick a shop', prompt: 'Ask what kind of mini program I want to make.' },
    { title: 'Build the pages', prompt: 'Build the first version: an item list and add-to-cart buttons.' },
    { title: 'Mock checkout', prompt: 'Add a budget and total, with a mock order and no real payments.' },
  ],
  animation: [
    { title: 'Pick the hero', prompt: 'Let us choose the animation hero and where it is heading.' },
    { title: 'Design the path', prompt: 'Animate the hero along a fun path.' },
    { title: 'Add controls', prompt: 'Add speed and pause controls to the animation.' },
  ],
  writing: [
    { title: 'Pick a scene', prompt: 'Ask what scene I want to write about and which senses to notice.' },
    { title: 'Find details', prompt: 'Guide me to write one detail each for sight, sound and smell.' },
    { title: 'Polish', prompt: 'Polish my sentences for stronger images while keeping my voice.' },
  ],
  space: [
    { title: 'Pick a body', prompt: 'Ask which planet or object in space I want to learn about.' },
    { title: 'Find facts', prompt: 'Tell me its three most interesting facts in words I understand.' },
    { title: 'Build a guide', prompt: 'Turn these objects into a clickable interactive guide.' },
  ],
  puzzle: [
    { title: 'Draw the map', prompt: 'Let us design a treasure map with rows and columns.' },
    { title: 'Hide clues', prompt: 'Hide the treasure in one cell and write two or three coordinate clues.' },
    { title: 'Check the path', prompt: 'Let me dig following the clues and check there is only one good path.' },
  ],
  data: [
    { title: 'Collect data', prompt: 'Ask what data I want to look at, like sports scores or weather.' },
    { title: 'Pick a chart', prompt: 'Turn the data into a chart that is easy to read at a glance.' },
    { title: 'Find a finding', prompt: 'Help me find one interesting conclusion from the chart.' },
  ],
  music: [
    { title: 'Pick a beat', prompt: 'Ask what kind of beat I want: fast or slow, and what it sounds like.' },
    { title: 'Tap the beat', prompt: 'Make an interactive page where tapping lights up a planet.' },
    { title: 'Add variation', prompt: 'Add a tempo readout and a reset button to the beat practice.' },
  ],
}
