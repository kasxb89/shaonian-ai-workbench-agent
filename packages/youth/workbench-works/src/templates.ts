/**
 * Starter pages for the eighteen workbench directions. Each template is a
 * small self-contained HTML page written into the student's workspace under
 * `示例/<example>/index.html` when the student asks to build from an example,
 * so the agent edits a real starting point instead of writing from scratch.
 */

/** Wrap one template body in the shared page shell. */
function page(title: string, style: string, body: string, script: string): string {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    '<style>',
    '  * { box-sizing: border-box; }',
    '  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #12142a; color: #f5f6ff; font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }',
    '  main { width: min(92vw, 640px); padding: 24px; border-radius: 20px; background: #1d2140; box-shadow: 0 18px 50px rgb(0 0 0 / 35%); }',
    '  h1 { margin: 0 0 12px; font-size: 24px; }',
    '  p { line-height: 1.6; }',
    '  button { font: inherit; cursor: pointer; border: 0; border-radius: 10px; padding: 8px 14px; background: #d9ff35; color: #12142a; font-weight: 700; }',
    '  button.ghost { background: #31365c; color: #f5f6ff; }',
    `  ${style}`,
    '</style>',
    '</head>',
    '<body>',
    '<main>',
    body,
    '</main>',
    '<script>',
    script,
    '</script>',
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

/** Starter page for each example id, in direction catalog order. */
export const EXAMPLE_TEMPLATES: Readonly<Record<string, string>> = {
  // 月球漫游 — clickable hotspots on a lunar surface.
  moon: page(
    '月球漫游',
    '.moon { position: relative; aspect-ratio: 16 / 9; border-radius: 16px; overflow: hidden; background: radial-gradient(circle at 30% 25%, #d6d9ee, #8d92b5 55%, #4f5374); } .spot { position: absolute; width: 26px; height: 26px; padding: 0; border-radius: 50%; background: #fff; box-shadow: 0 0 0 6px rgb(255 255 255 / 25%); transform: translate(-50%, -50%); } .card { margin: 14px 0 0; padding: 12px 14px; border-radius: 12px; background: #272c52; min-height: 52px; }',
    '<h1>月球漫游</h1><p>点击月面上的亮点，发现月球的小秘密。</p><div class="moon" id="moon"><button class="spot" style="left: 24%; top: 60%" data-info="环形山：太空岩石高速撞上月面留下的大坑，月球几乎没有大气，坑的轮廓能保留很久。" aria-label="环形山"></button><button class="spot" style="left: 66%; top: 38%" data-info="月球基地：厚厚的月壤能帮航天员挡住辐射，太阳能板为基地供电。" aria-label="月球基地"></button></div><p class="card" id="info">👆 点一个亮点开始探索</p>',
    "var info = document.getElementById('info'); document.querySelectorAll('.spot').forEach(function (spot) { spot.addEventListener('click', function () { info.textContent = spot.dataset.info; }); });",
  ),

  // 森林邮差 — a three-page flipbook.
  story: page(
    '森林邮差',
    '.book { display: grid; gap: 12px; padding: 20px; border-radius: 16px; background: #fff7e8; color: #40321f; min-height: 190px; } .book .pic { font-size: 64px; text-align: center; } .book p { margin: 0; font-size: 18px; } .row { display: flex; gap: 10px; align-items: center; margin-top: 14px; }',
    '<h1>森林邮差</h1><div class="book"><div class="pic" id="pic"></div><p id="text"></p></div><div class="row"><button class="ghost" id="prev">上一页</button><button id="next">下一页</button><span id="page"></span></div>',
    "var pages = [{ pic: '🦊', text: '小狐狸背着邮包出发了，它要把一封信送到月亮上。' }, { pic: '🌲', text: '它穿过安静的森林，萤火虫为它照亮了小路。' }, { pic: '🌙', text: '小船碰了碰月亮，金色的回信一圈圈漾到了岸边。' }]; var at = 0; var pic = document.getElementById('pic'); var text = document.getElementById('text'); var page = document.getElementById('page'); function show() { pic.textContent = pages[at].pic; text.textContent = pages[at].text; page.textContent = (at + 1) + ' / ' + pages.length; } document.getElementById('prev').onclick = function () { at = (at + pages.length - 1) % pages.length; show(); }; document.getElementById('next').onclick = function () { at = (at + 1) % pages.length; show(); }; show();",
  ),

  // 分数披萨店 — slice a pizza into equal parts and compare fractions.
  math: page(
    '分数披萨店',
    '.pizza { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; } .slice { aspect-ratio: 1; padding: 0; border-radius: 50%; background: #ffb24d; border: 3px solid #ffd98f; } .slice.on { background: #e2543e; border-color: #ff8a6b; } .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }',
    '<h1>分数披萨店</h1><p>把披萨平均切成几块？点一点，看看吃掉了多少。</p><div class="row"><button class="ghost" data-parts="4">切成 4 块</button><button class="ghost" data-parts="8">切成 8 块</button></div><div class="pizza" id="pizza"></div><p id="read">吃掉 0/4，也就是 0 个披萨</p>',
    "var parts = 4; var eaten = 0; var pizza = document.getElementById('pizza'); var read = document.getElementById('read'); function draw() { pizza.innerHTML = ''; for (var i = 0; i < parts; i++) { var b = document.createElement('button'); b.className = 'slice' + (i < eaten ? ' on' : ''); b.setAttribute('aria-label', '第 ' + (i + 1) + ' 块'); (function (index) { b.onclick = function () { eaten = eaten === index + 1 ? index : index + 1; draw(); }; })(i); pizza.appendChild(b); } read.textContent = '吃掉 ' + eaten + '/' + parts + '，也就是 ' + eaten + ' 个 1/' + parts; } document.querySelectorAll('[data-parts]').forEach(function (b) { b.onclick = function () { parts = Number(b.dataset.parts); eaten = 0; draw(); }; }); draw();",
  ),

  // 迷宫挑战 — arrow keys walk through a grid maze to the star.
  maze: page(
    '迷宫挑战',
    '.grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin: 12px 0; } .cell { aspect-ratio: 1; display: grid; place-items: center; border-radius: 8px; background: #2c3160; font-size: 20px; } .cell.wall { background: #141732; } .pad { display: flex; gap: 8px; justify-content: center; }',
    '<h1>迷宫挑战</h1><p id="msg">用方向键或下面的按钮，把 🐰 带到 ⭐ 那里。</p><div class="grid" id="grid"></div><div class="pad"><button class="ghost" data-move="up">↑</button><button class="ghost" data-move="left">←</button><button class="ghost" data-move="down">↓</button><button class="ghost" data-move="right">→</button></div>',
    "var walls = ['1,0', '1,1', '1,2', '3,1', '3,2']; var x = 0; var y = 0; var steps = 0; var won = false; var grid = document.getElementById('grid'); var msg = document.getElementById('msg'); function draw() { grid.innerHTML = ''; for (var r = 0; r < 5; r++) { for (var c = 0; c < 5; c++) { var cell = document.createElement('div'); cell.className = 'cell' + (walls.indexOf(c + ',' + r) >= 0 ? ' wall' : ''); if (c === x && r === y) cell.textContent = '🐰'; else if (c === 4 && r === 4) cell.textContent = '⭐'; grid.appendChild(cell); } } } function move(dx, dy) { if (won) return; var nx = x + dx; var ny = y + dy; if (nx < 0 || ny < 0 || nx > 4 || ny > 4 || walls.indexOf(nx + ',' + ny) >= 0) { msg.textContent = '前面是墙，换条路试试。'; return; } x = nx; y = ny; steps += 1; if (x === 4 && y === 4) { won = true; msg.textContent = '🎉 到达终点！你用了 ' + steps + ' 步。'; } else { msg.textContent = '已经走了 ' + steps + ' 步。'; } draw(); } document.querySelectorAll('[data-move]').forEach(function (b) { b.onclick = function () { var m = b.dataset.move; move(m === 'left' ? -1 : m === 'right' ? 1 : 0, m === 'up' ? -1 : m === 'down' ? 1 : 0); }; }); document.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') move(-1, 0); if (e.key === 'ArrowRight') move(1, 0); if (e.key === 'ArrowUp') move(0, -1); if (e.key === 'ArrowDown') move(0, 1); }); draw();",
  ),

  // 萌宠小助手 — preset question and answer buttons, no model calls.
  assistant: page(
    '萌宠小助手',
    '.ask { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0; } .bubble { padding: 12px 14px; border-radius: 14px; background: #272c52; min-height: 48px; } .note { font-size: 12px; color: #a2a7c1; margin-top: 10px; }',
    '<h1>🐱 萌宠小助手</h1><div class="ask"><button class="ghost" data-i="0">爱钻纸箱？</button><button class="ghost" data-i="1">为什么爱踩奶？</button><button class="ghost" data-i="2">想玩游戏吗？</button></div><div class="bubble" id="reply">点一个问题，小猫会回答你。</div><p class="note">本地预设问答 · 不调用 AI 模型</p>',
    "var answers = ['试试在箱子侧面开一扇小窗，我会从那里探出爪子！', '小时候我会用小爪子推一推妈妈的肚子，帮助喝到奶。', '我会扑向拐弯的那颗球，它像一只想溜走的小老鼠！']; var reply = document.getElementById('reply'); document.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { reply.textContent = answers[Number(b.dataset.i)]; }; });",
  ),

  // 海边落日 — sliders for sun height and sky color.
  art: page(
    '海边落日',
    '.scene { position: relative; aspect-ratio: 16 / 10; border-radius: 16px; overflow: hidden; background: linear-gradient(#1b2a5e, hsl(var(--hue, 25) 80% 62%)); } .sun { position: absolute; left: 50%; width: 70px; height: 70px; border-radius: 50%; background: #ffe08a; box-shadow: 0 0 50px 18px rgb(255 200 100 / 55%); transform: translate(-50%, 50%); } .sea { position: absolute; inset: auto 0 0; height: 26%; background: hsl(var(--hue, 25) 60% 30%); } label { display: flex; gap: 10px; align-items: center; margin-top: 12px; } input { flex: 1; }',
    '<h1>海边落日</h1><div class="scene" id="scene"><div class="sun" id="sun"></div><div class="sea"></div></div><label>太阳高度<input id="height" type="range" min="8" max="80" value="30"></label><label>天空色调<input id="hue" type="range" min="0" max="330" value="25"></label>',
    "var scene = document.getElementById('scene'); var sun = document.getElementById('sun'); function paint() { var h = document.getElementById('height').value; scene.style.setProperty('--hue', document.getElementById('hue').value); sun.style.bottom = h + '%'; } document.getElementById('height').oninput = paint; document.getElementById('hue').oninput = paint; paint();",
  ),

  // 火星探测车 — queue commands, then run the rover around rocks.
  robot: page(
    '火星探测车',
    '.grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin: 12px 0; } .cell { aspect-ratio: 1; display: grid; place-items: center; border-radius: 8px; background: #2c3160; font-size: 20px; } .rock { background: #4a3a35; } .pad { display: flex; gap: 8px; flex-wrap: wrap; }',
    '<h1>火星探测车</h1><p id="msg">点箭头编排路线，让 🚙 绕开石头到达 🚩。</p><div class="grid" id="grid"></div><div class="pad"><button class="ghost" data-dir="up">↑</button><button class="ghost" data-dir="right">→</button><button class="ghost" data-dir="down">↓</button><button class="ghost" data-dir="left">←</button><button id="run">运行</button><button class="ghost" id="clear">清空</button></div><p id="prog"></p>',
    "var rocks = ['1,1', '3,2', '2,3']; var x = 0; var y = 1; var queue = []; var timer = null; var grid = document.getElementById('grid'); var msg = document.getElementById('msg'); var prog = document.getElementById('prog'); function draw() { grid.innerHTML = ''; for (var r = 0; r < 4; r++) { for (var c = 0; c < 5; c++) { var cell = document.createElement('div'); cell.className = 'cell' + (rocks.indexOf(c + ',' + r) >= 0 ? ' rock' : ''); if (c === x && r === y) cell.textContent = '🚙'; else if (c === 4 && r === 1) cell.textContent = '🚩'; grid.appendChild(cell); } } prog.textContent = '指令 ' + queue.length + ' 步'; } function step() { if (queue.length === 0) { msg.textContent = (x === 4 && y === 1) ? '到达红旗，任务完成！' : '还没到红旗，再加几步试试。'; return; } var d = queue.shift(); var nx = x + (d === 'left' ? -1 : d === 'right' ? 1 : 0); var ny = y + (d === 'up' ? -1 : d === 'down' ? 1 : 0); if (nx < 0 || ny < 0 || nx > 4 || ny > 3 || rocks.indexOf(nx + ',' + ny) >= 0) { msg.textContent = '前面走不通，探测车停下来了。'; queue = []; draw(); return; } x = nx; y = ny; draw(); timer = setTimeout(step, 260); } document.querySelectorAll('[data-dir]').forEach(function (b) { b.onclick = function () { queue.push(b.dataset.dir); draw(); }; }); document.getElementById('clear').onclick = function () { clearTimeout(timer); queue = []; x = 0; y = 1; msg.textContent = '重新开始，再排一次路线吧。'; draw(); }; document.getElementById('run').onclick = function () { clearTimeout(timer); msg.textContent = '出发！'; step(); }; draw();",
  ),

  // 伦敦咖啡馆 — branch a short English ordering conversation.
  english: page(
    '伦敦咖啡馆',
    '.line { padding: 10px 12px; border-radius: 12px; background: #272c52; margin: 8px 0; } .line.me { background: #2f4a2f; } .choices { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }',
    '<h1>☕ London Café</h1><div id="log"></div><div class="choices" id="choices"></div>',
    "var log = document.getElementById('log'); var choices = document.getElementById('choices'); var drink = ''; function say(who, text) { var d = document.createElement('div'); d.className = 'line' + (who === 'me' ? ' me' : ''); d.textContent = (who === 'me' ? 'You: ' : 'Barista: ') + text; log.appendChild(d); } function ask(prompt, options, pick) { say('barista', prompt); choices.innerHTML = ''; options.forEach(function (o) { var b = document.createElement('button'); b.className = 'ghost'; b.textContent = o.label; b.onclick = function () { say('me', o.label); choices.innerHTML = ''; pick(o.value); }; choices.appendChild(b); }); } ask('Good afternoon! What would you like to drink?', [{ label: 'Tea, please.', value: 'tea' }, { label: 'Coffee, please.', value: 'coffee' }], function (v) { drink = v; ask('Great, ' + v + '. Small or large?', [{ label: 'Small, please.', value: 'small' }, { label: 'Large, please.', value: 'large' }], function (size) { ask('For here or to take away?', [{ label: 'For here, please.', value: 'here' }, { label: 'To take away, please.', value: 'away' }], function () { say('barista', 'Here is your ' + size + ' ' + drink + '. Enjoy!'); }); }); });",
  ),

  // 立方城 — rotate a CSS 3D city and switch day and night.
  world3d: page(
    '立方城',
    'body.night { background: #07081a; } .stage { perspective: 700px; height: 240px; display: grid; place-items: center; } .cube { position: relative; width: 120px; height: 120px; transform-style: preserve-3d; } .face { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 10px; background: #5b6cff; color: #fff; font-weight: 700; opacity: 0.92; } body.night .face { background: #2b2f6b; box-shadow: 0 0 24px #ffd76a inset; color: #ffd76a; } label { display: flex; gap: 10px; align-items: center; margin-top: 12px; } input { flex: 1; }',
    '<h1>立方城</h1><div class="stage"><div class="cube" id="cube"><div class="face" style="transform: translateZ(60px)">北</div><div class="face" style="transform: rotateY(180deg) translateZ(60px)">南</div><div class="face" style="transform: rotateY(90deg) translateZ(60px)">东</div><div class="face" style="transform: rotateY(-90deg) translateZ(60px)">西</div><div class="face" style="transform: rotateX(90deg) translateZ(60px)">顶</div><div class="face" style="transform: rotateX(-90deg) translateZ(60px)">底</div></div></div><label>旋转<input id="angle" type="range" min="0" max="360" value="30"></label><button class="ghost" id="light">切到夜晚</button>',
    "var cube = document.getElementById('cube'); var angle = document.getElementById('angle'); function paint() { cube.style.transform = 'rotateX(-22deg) rotateY(' + angle.value + 'deg)'; } angle.oninput = paint; document.getElementById('light').onclick = function () { document.body.classList.toggle('night'); this.textContent = document.body.classList.contains('night') ? '切到白天' : '切到夜晚'; }; paint();",
  ),

  // 恐龙博物馆 — a small slide deck with speaker notes.
  slides: page(
    '恐龙博物馆',
    '.slide { padding: 22px; border-radius: 16px; background: #fff7e8; color: #40321f; min-height: 180px; } .slide h2 { margin: 0 0 8px; } .row { display: flex; gap: 10px; align-items: center; margin-top: 14px; }',
    '<h1>恐龙博物馆</h1><div class="slide"><h2 id="title"></h2><p id="body"></p></div><div class="row"><button class="ghost" id="prev">上一页</button><button id="next">下一页</button><span id="page"></span></div>',
    "var slides = [{ title: '霸王龙', body: '牙齿像香蕉一样粗，是最有名的肉食恐龙。' }, { title: '三角龙', body: '头上有三只角，还有一面大大的颈盾。' }, { title: '剑龙', body: '背上一排骨板，尾巴上有尖尖的刺。' }]; var at = 0; function show() { document.getElementById('title').textContent = slides[at].title; document.getElementById('body').textContent = slides[at].body; document.getElementById('page').textContent = '第 ' + (at + 1) + ' / ' + slides.length + ' 页'; } document.getElementById('prev').onclick = function () { at = (at + slides.length - 1) % slides.length; show(); }; document.getElementById('next').onclick = function () { at = (at + 1) % slides.length; show(); }; show();",
  ),

  // 声波实验 — canvas wave redrawn from amplitude and period sliders.
  wave: page(
    '声波实验',
    'canvas { width: 100%; height: 220px; border-radius: 16px; background: #0f1230; } label { display: flex; gap: 10px; align-items: center; margin-top: 12px; } input { flex: 1; }',
    '<h1>声波实验</h1><canvas id="cv" width="640" height="220"></canvas><label>振幅<input id="amp" type="range" min="10" max="95" value="50"></label><label>周期<input id="period" type="range" min="20" max="200" value="90"></label>',
    "var cv = document.getElementById('cv'); var g = cv.getContext('2d'); var phase = 0; function draw() { var amp = Number(document.getElementById('amp').value); var period = Number(document.getElementById('period').value); g.clearRect(0, 0, cv.width, cv.height); g.strokeStyle = '#4a4f7a'; g.beginPath(); g.moveTo(0, cv.height / 2); g.lineTo(cv.width, cv.height / 2); g.stroke(); g.strokeStyle = '#d9ff35'; g.lineWidth = 3; g.beginPath(); for (var x = 0; x <= cv.width; x += 3) { var y = cv.height / 2 - Math.sin((x / period) * Math.PI * 2 + phase) * amp; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); phase += 0.08; requestAnimationFrame(draw); } draw();",
  ),

  // 校园小卖部 — add items to a budgeted cart; no real payments.
  miniprogram: page(
    '校园小卖部',
    '.items { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 12px 0; } .cart { padding: 12px; border-radius: 12px; background: #272c52; min-height: 54px; } .note { font-size: 12px; color: #a2a7c1; }',
    '<h1>🏫 校园小卖部</h1><p>预算 20 元，点点看能买些什么。</p><div class="items" id="items"></div><div class="cart" id="cart">购物车还是空的</div><p class="note">模拟下单 · 不接入支付</p>',
    "var goods = [{ name: '牛奶', price: 3 }, { name: '饭团', price: 5 }, { name: '铅笔', price: 2 }, { name: '苹果', price: 4 }, { name: '面包', price: 6 }]; var cart = []; var items = document.getElementById('items'); var box = document.getElementById('cart'); goods.forEach(function (g) { var b = document.createElement('button'); b.className = 'ghost'; b.textContent = g.name + ' ' + g.price + '元'; b.onclick = function () { var total = cart.reduce(function (s, i) { return s + i.price; }, 0); if (total + g.price > 20) { box.textContent = '预算不够啦！合计 ' + total + ' 元，最多还剩 ' + (20 - total) + ' 元。'; return; } cart.push(g); paint(); }; items.appendChild(b); }); function paint() { var total = cart.reduce(function (s, i) { return s + i.price; }, 0); box.textContent = '购物车：' + cart.map(function (i) { return i.name; }).join('、') + ' ｜ 合计 ' + total + ' 元，剩 ' + (20 - total) + ' 元'; }",
  ),

  // 纸飞机的旅程 — animate a paper plane with height and pause controls.
  animation: page(
    '纸飞机的旅程',
    '.sky { position: relative; height: 220px; border-radius: 16px; overflow: hidden; background: linear-gradient(#1b2a5e, #f08a5d); } .plane { position: absolute; left: -10%; font-size: 40px; animation: fly 6s linear infinite; } @keyframes fly { from { left: -10%; } to { left: 105%; } } label { display: flex; gap: 10px; align-items: center; margin-top: 12px; } input { flex: 1; }',
    '<h1>纸飞机的旅程</h1><div class="sky"><div class="plane" id="plane">✈️</div></div><label>飞行高度<input id="height" type="range" min="10" max="80" value="50"></label><label>飞行速度<input id="speed" type="range" min="2" max="10" value="6"></label><button class="ghost" id="pause">暂停</button>',
    "var plane = document.getElementById('plane'); function paint() { plane.style.bottom = document.getElementById('height').value + '%'; plane.style.animationDuration = document.getElementById('speed').value + 's'; } document.getElementById('height').oninput = paint; document.getElementById('speed').oninput = paint; document.getElementById('pause').onclick = function () { var paused = plane.style.animationPlayState === 'paused'; plane.style.animationPlayState = paused ? 'running' : 'paused'; this.textContent = paused ? '暂停' : '继续'; }; paint();",
  ),

  // 雨天的校园 — finish simile sentences from sight, sound and smell.
  writing: page(
    '雨天的校园',
    'label { display: block; margin-top: 12px; color: #b4b8d0; } input { width: 100%; margin-top: 6px; padding: 10px 12px; border-radius: 10px; border: 1px solid #3a3f66; background: #14172e; color: #f5f6ff; font: inherit; } .out { padding: 12px 14px; border-radius: 12px; background: #272c52; margin-top: 14px; white-space: pre-line; }',
    '<h1>雨天的校园</h1><p>雨点落在玻璃上，像什么？试着写一写。</p><label>看到<input id="see" placeholder="操场上的水洼像……"></label><label>听到<input id="hear" placeholder="雨点敲在玻璃上，像……"></label><label>闻到<input id="smell" placeholder="雨后的草地闻起来像……"></label><button id="make">连成一段话</button><div class="out" id="out">写完后点「连成一段话」。</div>',
    "document.getElementById('make').onclick = function () { var s = document.getElementById('see').value.trim() || '操场上的水洼像一面面小镜子'; var h = document.getElementById('hear').value.trim() || '雨点敲在玻璃上，像轻快的鼓点'; var m = document.getElementById('smell').value.trim() || '雨后的草地闻起来像刚剥开的橘子皮'; document.getElementById('out').textContent = '下雨了，' + s + '。仔细听，' + h + '。雨停了，' + m + '。'; };",
  ),

  // 太阳系旅行 — pick a planet and read its card.
  space: page(
    '太阳系旅行',
    '.planets { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; } .info { padding: 16px; border-radius: 14px; background: #272c52; min-height: 84px; } .info strong { display: block; font-size: 20px; margin-bottom: 4px; }',
    '<h1>太阳系旅行</h1><div class="planets" id="planets"></div><div class="info" id="info"><strong>八大行星</strong>点一颗行星，看看它的特别之处。</div>',
    "var planets = [{ name: '水星', dot: '🩶', info: '离太阳最近，白天很热，夜晚很冷。' }, { name: '金星', dot: '🟡', info: '被厚厚的云层包住，是夜空中最亮的行星。' }, { name: '地球', dot: '🌍', info: '我们的家园，有水和空气。' }, { name: '火星', dot: '🔴', info: '红色的星球，有太阳系最高的火山。' }, { name: '木星', dot: '🟠', info: '最大的行星，有一场刮了几百年的大风暴。' }, { name: '土星', dot: '🪐', info: '美丽的光环由冰块和石头组成。' }, { name: '天王星', dot: '🔵', info: '躺着自转的冰巨星。' }, { name: '海王星', dot: '🔷', info: '离太阳最远，风刮得特别快。' }]; var box = document.getElementById('planets'); var info = document.getElementById('info'); planets.forEach(function (p) { var b = document.createElement('button'); b.className = 'ghost'; b.textContent = p.dot + ' ' + p.name; b.onclick = function () { info.innerHTML = ''; var t = document.createElement('strong'); t.textContent = p.name; info.appendChild(t); info.appendChild(document.createTextNode(p.info)); }; box.appendChild(b); });",
  ),

  // 海盗藏宝图 — dig cells using coordinate clues.
  puzzle: page(
    '海盗藏宝图',
    '.map { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 12px 0; } .cell { aspect-ratio: 1; padding: 0; border-radius: 10px; background: #33507a; color: #fff; font-weight: 700; } .cell.dig { background: #6b4b2a; } .cell.hit { background: #d9ff35; color: #12142a; } p { margin: 6px 0; }',
    '<h1>海盗藏宝图</h1><p>线索：宝藏在第 3 行、第 3 列（从 1 开始数），它不在角落里。</p><div class="map" id="map"></div><p id="msg">点一格挖一挖吧！</p>',
    "var map = document.getElementById('map'); var msg = document.getElementById('msg'); var found = false; var rows = ['A', 'B', 'C', 'D']; for (var r = 0; r < 4; r++) { for (var c = 0; c < 4; c++) { var b = document.createElement('button'); b.className = 'cell'; b.textContent = rows[r] + (c + 1); (function (rr, cc, btn) { btn.onclick = function () { if (found) return; if (rr === 2 && cc === 2) { found = true; btn.className = 'cell hit'; btn.textContent = '💎'; msg.textContent = '找到宝藏了！在 C3 格。'; } else { btn.className = 'cell dig'; msg.textContent = '这里没有宝藏，再看看线索。'; } }; })(r, c, b); map.appendChild(b); } }",
  ),

  // 班级运动会 — switch events and compare class scores as bars.
  data: page(
    '班级运动会',
    '.bars { display: flex; align-items: flex-end; gap: 14px; height: 180px; padding: 12px; border-radius: 14px; background: #272c52; margin: 12px 0; } .col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; } .bar { width: 70%; border-radius: 8px 8px 0 0; background: #d9ff35; } .row { display: flex; gap: 8px; }',
    '<h1>班级运动会</h1><div class="row"><button class="ghost" data-event="rope">跳绳</button><button class="ghost" data-event="run">50 米</button><button class="ghost" data-event="pull">拔河</button></div><div class="bars" id="bars"></div><p id="win"></p>',
    "var data = { rope: [18, 22, 15, 20], run: [12, 10, 14, 9], pull: [16, 21, 19, 13] }; var labels = { rope: '跳绳', run: '50 米', pull: '拔河' }; var bars = document.getElementById('bars'); var win = document.getElementById('win'); function show(key) { var scores = data[key]; bars.innerHTML = ''; scores.forEach(function (s, i) { var col = document.createElement('div'); col.className = 'col'; var bar = document.createElement('div'); bar.className = 'bar'; bar.style.height = (s * 6) + 'px'; bar.title = (i + 1) + ' 班 ' + s + ' 分'; var name = document.createElement('span'); name.textContent = (i + 1) + ' 班'; col.appendChild(bar); col.appendChild(name); bars.appendChild(col); }); var best = Math.max.apply(null, scores); var who = scores.indexOf(best) + 1; win.textContent = labels[key] + '第一名是 ' + who + ' 班，得了 ' + best + ' 分。'; } document.querySelectorAll('[data-event]').forEach(function (b) { b.onclick = function () { show(b.dataset.event); }; }); show('rope');",
  ),

  // 节奏星球 — tap the planet to measure beats per minute.
  music: page(
    '节奏星球',
    '.planet { display: grid; place-items: center; width: 180px; height: 180px; margin: 10px auto; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #9bffb0, #2f9e6b 60%, #14503a); box-shadow: 0 0 30px rgb(70 220 140 / 45%); font-size: 52px; padding: 0; transition: transform 80ms ease; } .planet.tap { transform: scale(1.08); } .read { text-align: center; font-size: 18px; }',
    '<h1>节奏星球</h1><button class="planet" id="planet" aria-label="跟着节拍点击星球">🪐</button><p class="read" id="bpm">点按星球打拍子</p><button class="ghost" id="reset" style="display: block; margin: 6px auto 0">重置</button>',
    "var taps = []; var planet = document.getElementById('planet'); var bpm = document.getElementById('bpm'); planet.onclick = function () { var now = performance.now(); taps.push(now); planet.classList.add('tap'); setTimeout(function () { planet.classList.remove('tap'); }, 90); if (taps.length > 8) taps.shift(); if (taps.length >= 2) { var avg = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); bpm.textContent = '每分钟 ' + Math.round(60000 / avg) + ' 拍'; } else { bpm.textContent = '再点一下，测测速度'; } }; document.getElementById('reset').onclick = function () { taps = []; bpm.textContent = '点按星球打拍子'; };",
  ),
}
