/** Local adapters for the editable grassland game. Insertions round-trip without a source copy. */

const START = '/*dsh-studio-mole-v1*/'
const END = '/*/dsh-studio-mole-v1*/'

/**
 * Strip just the adapter snippets from a previously enhanced entry page.
 * @param source - A page containing a recognized studio settings block.
 * @returns Original code including any subsequent edits to the work.
 */
export function removeMoleAdapter(source: string): string {
  return source.split(START).map((part, index) => {
    if (!index) return part
    const end = part.indexOf(END)
    return end < 0 ? START + part : part.slice(end + END.length)
  }).join('')
}

const setup = `
const studio = window.studioSettings;
let studioScale = studio.scale, studioText = '', studioColor = '', studioImage = studio.character, studioHidden = false;
for (const edit of studio.changes) {
  if (edit.target.selector !== '#gameCanvas') continue;
  if (edit.action === 'image') { studioImage = edit.value; studioText = ''; }
  if (edit.action === 'text') studioText = edit.value;
  if (edit.action === 'color') studioColor = edit.value;
  if (edit.action === 'hide') studioHidden = true;
  if (edit.action === 'grow') studioScale *= 1.2;
  if (edit.action === 'shrink') studioScale /= 1.2;
}
studioScale = Math.max(0.4, Math.min(2, studioScale));
const studioSprite = new Image();
if (studioImage) studioSprite.src = studioImage;
const studioScene = new Image();
if (studio.scene) studioScene.src = studio.scene;
const studioAudio = studio.sound ? new Audio(studio.sound) : null;
const studioThemeSpeed = {original:1, volcano:1.2, ice:1.05, moon:0.75}[studio.theme];
const studioSpeed = studio.speed * studioThemeSpeed;
`

const layout = `
if (studio.count !== 9) {
  const rows = def.W > def.H ? 3 : studio.count / 3;
  const cols = studio.count / rows;
  holes.length = 0;
  for (let r = 0; r < rows; r++) {
    for (let column = 0; column < cols; column++) {
      holes.push({ x: (column + .5) * def.W / cols, y: def.horizon + (r + .68) * (def.H - def.horizon - 20) / rows });
    }
  }
}
for (const h of holes) { h.startX = h.x; h.startY = h.y; }
`

// A CSS background would be hidden behind the canvas. Replace only the backdrop draw.
const backdrop = `
if (studioScene.naturalWidth && studioScene.naturalHeight) {
  const w = studioScene.naturalWidth, h = studioScene.naturalHeight;
  const scale = Math.max(L.W / w, L.H / h);
  ctx.drawImage(studioScene, (L.W - w * scale) / 2, (L.H - h * scale) / 2, w * scale, h * scale);
} else if (studio.background) {
  ctx.save();
  ctx.fillStyle = studio.background;
  ctx.fillRect(0, 0, L.W, L.H);
  ctx.restore();
} else `

// Use the same coordinates for drawing, hit detection and the practice player's target.
// Keep each motion near its randomly chosen hole so neighboring mounds never hide the actor.
const movement = `
const path = studio.route;
const movingHole = activeMole ? activeMole.hole : gameState === 'ready' ? 0 : gameState === 'over' ? 2 : -1;
for (const [i, h] of L.holes.entries()) {
  h.x = h.startX;
  h.y = h.startY;
  if (studio.theme === 'ice') h.x += Math.sin(t * 2.6 + i) * 21;
  if (i === movingHole && path.length > 1) {
    const pos = (Math.sin(t * studio.speed * 2) + 1) * .5 * (path.length - 1);
    const from = path[Math.floor(pos)], to = path[Math.ceil(pos)];
    h.x += (lerp(from.x, to.x, pos % 1) - .5) * 44;
    h.y += (lerp(from.y, to.y, pos % 1) - .5) * 32;
  }
}
`

const actor = `
if (studioHidden) { c.restore(); return; }
c.translate(0,-40);
c.scale(studioScale,studioScale);
c.translate(0,40);
if (studioText) {
  c.fillStyle = studioColor || '#fff';
  c.strokeStyle = '#14223d';
  c.font = 'bold 48px sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 5;
  c.strokeText(studioText,0,-28,116);
  c.fillText(studioText,0,-28,116);
  c.restore();
  return;
}
if (studioSprite.naturalWidth > 0) {
  c.drawImage(studioSprite,-60,-102,120,120);
  c.restore();
  return;
}
`

const reportHit = `
if (activeMole && activeMole.state !== 'hit' && molePop(activeMole) > .3) {
  const h = L.holes[activeMole.hole];
  canvas.dataset.studioHit = [h.x / L.W, (h.y + (1 - molePop(activeMole)) * RISE_OFFSET - 40) / L.H].join(',');
} else if (canvas.hasAttribute('data-studio-hit')) canvas.removeAttribute('data-studio-hit');
`

/**
 * Apply gameplay controls only to the matching implementation, with all edits reversible.
 * @param html - Unmodified local game.
 * @param preview - Include the target for the practice players.
 * @returns The adapted game, or the untouched page when its implementation differs.
 */
export function addMoleAdapter(html: string, preview: boolean): string {
  const edits: [string, string, string?][] = [
    ['const DURATION = ', 'studio.duration || '],
    ['const HOLE_INDEXES = ', 'Array.from({length:studio.count}, (_,i) => i) || '],
    ['const rng = makeRng(def.seed);', layout],
    ['m.t += ', 'studioSpeed * '],
    ['const dx = (px - cx) / ', 'studioScale / '],
    ['const dyy = (py - cy) / ', 'studioScale / '],
    ['c.scale(sx, sy);', actor],
    ['drawBackdrop(ctx, t);', movement + (preview ? reportHit : ''), backdrop],
    ['Sound.hit();', '', 'if(studioAudio && !Sound.muted){studioAudio.currentTime=0;studioAudio.play().catch(()=>{});}else '],
    ['function init() {', `
      const chip = document.querySelector('.chip');
      if (chip) chip.textContent = chip.textContent.replace(/30/, String(studio.duration));
      if (studioSprite.src) document.querySelectorAll('.mascot').forEach(node => {
        const img = studioSprite.cloneNode();
        img.className = 'mascot';
        img.alt = '';
        node.replaceWith(img);
      });
    `],
  ]
  if (!html.includes('function drawMoleSprite(c, m, hole, t)') || !html.includes('id="gameCanvas"')
    || !edits.every(([needle]) => html.includes(needle))) return html
  let page = html
  const wrap = (code: string) => code ? START + code + END : ''
  for (const [needle, after, before = ''] of edits) page = page.replace(needle, () => wrap(before) + needle + wrap(after))
  page = page.replace('const DURATION = ', () => START + setup + END + 'const DURATION = ')
  return page.replace(/c\.fillStyle = (?:'#bc7847'|bg);/gu, value => value + START + 'if(studioColor)c.fillStyle=studioColor;' + END)
}
