/** Playable, self-contained capsule games with six original animals and six settings. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { StudioIdea, StudioSettings } from './studio-types.ts'

type Translate = PropsLocale<'workbench'>['t']

function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function svg(content: string, size = 100) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none">${content}</svg>`
}

/**
 * Draw one of the built-in characters for a game or a selected object.
 * @param index - Capsule character index, with a panda as the extra costume.
 * @returns Self-contained SVG source with no external references.
 */
export function animalArt(index: number): string {
  const color = ['#65db98', '#fff4ee', '#f7b95f', '#ba754c', '#ffe05b', '#ff8544', '#fff'][index] ?? '#65db98'
  const ears = [
    '<path d="M27 43Q6 17 34 23Q34 4 50 20Q73 0 67 33" fill="#ffae47"/>',
    '<ellipse cx="32" cy="28" rx="10" ry="25"/><ellipse cx="68" cy="28" rx="10" ry="25"/>',
    '<path d="M16 53L15 16L44 31M84 53L85 16L56 31"/>',
    '<circle cx="26" cy="29" r="13"/><circle cx="74" cy="29" r="13"/>',
    '<path d="M40 31Q21 8 48 20Q56 4 60 28" fill="#ff8b36"/>',
    '<path d="M18 52L8 15L42 31M82 52L92 15L58 31"/>',
    '<g fill="#16304c"><circle cx="24" cy="31" r="14"/><circle cx="76" cy="31" r="14"/></g>',
  ]
  const face = index === 0
    ? '<rect x="22" y="52" rx="15" width="56" height="26" fill="#c3f99c"/><path d="M36 60h1m26 0h1" stroke="#246058" stroke-width="4"/>'
    : index === 6
      ? '<g fill="#263349"><ellipse cx="32" cy="48" rx="12" ry="14"/><ellipse cx="68" cy="48" rx="12" ry="14"/></g>'
      : '<ellipse cx="50" cy="62" rx="20" ry="14" fill="#fff4de"/><path d="M44 54Q50 52 56 54L50 61Z" fill="#513a37"/>'
  return svg(`<g stroke="#173955" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="${color}">
    <path d="M28 64Q2 54 14 80L36 84M72 64Q98 54 86 80L64 84"/>
    <rect x="28" y="61" width="44" height="33" rx="16" fill="#f5fbff"/>
    ${ears[index] ?? ears[0]}
    <rect x="14" y="25" width="72" height="55" rx="27"/>
    <g stroke="none">${face}<g fill="#ff9384"><ellipse cx="24" cy="58" rx="5" ry="3"/><ellipse cx="76" cy="58" rx="5" ry="3"/></g>
    <g fill="#122c49"><ellipse cx="34" cy="46" rx="4.6" ry="6"/><ellipse cx="66" cy="46" rx="4.6" ry="6"/></g>
    <g fill="white"><circle cx="35" cy="44" r="1.8"/><circle cx="67" cy="44" r="1.8"/></g></g>
    <path d="M44 64Q50 71 56 64" fill="none"/>
    <rect x="29" y="77" width="42" height="8" rx="4" fill="#ff7059"/>
    </g>`)
}

const objects = [
  `<path d="M5 35H95A45 45 0 0 1 5 35" fill="#16a86f"/><path d="M12 35H88A38 38 0 0 1 12 35" fill="#ccff8e"/>
   <path d="M17 35H83A33 33 0 0 1 17 35" fill="#ff5965"/><path d="M34 45v3m16 6v3m16-12v3" stroke="#34163a" stroke-width="5"/>`,
  '<path d="M50 6L65 33L95 40L73 62L77 93L50 78L23 93L27 62L5 40L35 33Z" fill="#ffe069" stroke="#fc9b36" stroke-width="6"/>',
  `<path d="M50 2V98" stroke="#ffbb44" stroke-width="9"/><rect x="16" y="19" width="68" height="62" rx="24" fill="#fe5654"/>
   <ellipse cx="50" cy="50" rx="18" ry="31" fill="#ffa02b"/>`,
  '<g stroke="#ffe35d" stroke-width="12"><circle cx="66" cy="32" r="21"/><path d="M52 47L15 84M22 76L35 89M33 65L46 77"/></g>',
  '<path fill="#41baf8" stroke="#cff7ff" stroke-width="6" d="M50 6Q-11 85 50 92Q111 85 50 6"/><circle fill="white" cx="38" cy="60" r="8"/>',
  `<path d="M50 32Q49-3 79 6Q74 27 50 32" fill="#78cd51"/><path fill="#ff5151"
   d="M50 29C-11 1 16 104 50 88C84 104 111 1 50 29"/><ellipse cx="32" cy="46" rx="6" ry="9" fill="#ffac9f"/>`,
] as const

const scenes = [
  ['#372584', '#5064e5', '#b984fc'], ['#055398', '#009fd5', '#52dcc3'], ['#145756', '#249d85', '#b4ec87'],
  ['#115da1', '#72bce6', '#cdffff'], ['#9d4370', '#fc9853', '#ffe2a0'], ['#485dce', '#729eff', '#9ef5ff'],
] as const

function backdrop(index: number): string {
  const dots = Array.from({ length: 46 }, (_, i) =>
    `<circle cx="${(i * 211) % 810}" cy="${(i * i * 79 + 93) % 501}" r="${1 + i % 3}" fill="#fff" opacity=".6"/>`).join('')
  const landscape = [
    `<g transform="translate(640 136) rotate(-24)"><circle r="52" fill="#ffb05e"/>
      <path d="M-40 -32Q0 -4 45 -23M-40 26Q-10 47 41 22" stroke="#ff8c66" stroke-width="11"/>
      <ellipse rx="90" ry="14" stroke="#ffe6ae" stroke-width="6" fill="none"/></g>
      <circle cx="94" cy="350" r="26" fill="#71ecff"/><circle cx="86" cy="345" r="9" fill="#57c8f5"/>`,
    `<path d="M0 55Q260 5 400 54T800 50V0H0" fill="#a1efff" opacity=".3"/>
      <path d="M83 153Q120 115 164 153Q120 187 83 153L55 178V128Z" fill="#f8c354"/><circle cx="141" cy="150" r="4"/>`,
    '<g fill="#6ed595"><path d="M-20 320L80 105L180 320M590 330L715 75L840 330Z"/></g>',
    `<path d="M-20 330L148 123L361 360L625 116L820 319V500H0Z" fill="#c3eef7"/>
      <path d="M85 200L148 123L224 208L150 181L143 213ZM535 200L625 116L700 195L644 181L610 209L590 184Z" fill="#fff"/>`,
    '<circle cx="639" cy="145" r="58" fill="#ffef99"/><path d="M0 317Q143 185 390 349T800 265V500H0" fill="#f9b05b"/>',
    '<path d="M-20 200Q0 145 36 156Q77 62 130 140Q205 129 219 193ZM572 265Q614 190 673 225Q727 113 819 207V265Z" fill="white" opacity=".63"/>',
  ]
  return `<svg class="sky" aria-hidden="true" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">
    ${dots}${landscape[index] ?? landscape[0]}
    <path d="M0 405Q150 335 369 409T800 370V510H0" fill="#172469" opacity=".15"/>
    <path d="M0 454Q250 357 445 432T800 405V510H0" fill="#fff" opacity=".18"/></svg>`
}

// Runs inside the child's standalone exported HTML, independent of workbench services.
function playCapsule(): void {
  const settings = (window as Window & { studioSettings?: StudioSettings }).studioSettings
  const theme = settings?.theme ?? 'original'
  const speed = (settings?.speed ?? 1) * ({ original: 1, volcano: 1.2, moon: .75, ice: 1.05 }[theme])
  const route = settings?.route ?? []
  const duration = settings?.duration ?? 30
  function required<T extends HTMLElement>(item: T | null): T {
    if (!item) throw new Error('Missing game control')
    return item
  }
  const surface = required(document.querySelector<HTMLElement>('#field'))
  const hero = required(document.querySelector<HTMLElement>('#hero'))
  const start = required(document.querySelector<HTMLButtonElement>('#start'))
  const score = required(document.querySelector<HTMLElement>('#score'))
  const clock = required(document.querySelector<HTMLElement>('#clock'))
  const hint = required(document.querySelector<HTMLElement>('#hint'))
  const piece = required(document.querySelector<HTMLTemplateElement>('#piece'))
  surface.dataset.theme = theme
  if (settings?.character) {
    const image = new Image()
    image.src = settings.character
    image.alt = ''
    hero.replaceChildren(image)
  }
  const sound = settings?.sound ? new Audio(settings.sound) : undefined
  hero.style.setProperty('--size', String(settings?.scale ?? 1))
  const buttons: HTMLButtonElement[] = []
  let playing = false
  let time = 0
  let nextShift = 0
  let points = 0
  let last = 0
  let jump = 0
  let index = 0
  function move(x: number, y: number) {
    hero.style.left = String((10 + x * 80)) + '%'
    hero.style.top = String((12 + y * 76)) + '%'
  }
  function place(button: HTMLButtonElement, i: number) {
    const rows = (settings?.count ?? 9) / 3
    const x = (i % 3 + 0.19 + Math.random() * 0.62) / 3
    const y = (Math.floor(i / 3) + 0.18 + Math.random() * 0.64) / rows
    button.style.left = String((6 + x * 88)) + '%'
    button.style.top = String((7 + y * 86)) + '%'
    button.style.rotate = String(Math.round(Math.random() * 52 - 26)) + 'deg'
  }
  function tick(now: number) {
    const dt = last ? Math.min(100, now - last) / 1000 : 0
    last = now
    time += dt
    jump -= dt
    if (route.length > 1 && jump <= 0) {
      // Reverse at the ends so an open path doesn't teleport back to its start.
      const f = (1 - Math.cos(time * speed * Math.PI / 3)) * .5 * (route.length - 1)
      const p = route[Math.floor(f)]
      const q = route[Math.ceil(f)]
      const ratio = f % 1
      if (p && q) move(p.x + (q.x - p.x) * ratio, (p.y + (q.y - p.y) * ratio) * (playing ? 1 : .55))
    }
    if (playing) {
      clock.textContent = String(Math.max(0, Math.ceil(duration - time)))
      if (time >= nextShift) {
        nextShift = time + 1.35 / speed
        const slot = index++ % buttons.length
        const target = buttons[slot]
        if (target) place(target, slot)
      }
      if (time >= duration) {
        playing = false
        surface.dataset.play = 'no'
        hint.textContent = (hint.dataset.finish ?? '') + String(points)
        start.textContent = start.dataset.again ?? ''
        start.hidden = false
        for (const button of buttons) button.disabled = true
      }
    }
    requestAnimationFrame(tick)
  }
  for (let i = 0; i < (settings?.count ?? 9); i++) {
    const button = document.createElement('button')
    button.dataset.studioTarget = ''
    button.setAttribute('aria-label', piece.dataset.label ?? '')
    button.append(piece.content.cloneNode(true))
    button.disabled = true
    place(button, i)
    button.onclick = () => {
      if (!playing) return
      points += theme === 'volcano' ? 2 : 1
      score.textContent = String(points)
      move((parseFloat(button.style.left) - 10) / 80, (parseFloat(button.style.top) - 12) / 76)
      jump = 0.38
      if (sound) {
        sound.currentTime = 0
        void sound.play().catch(() => undefined)
      }
      button.animate([{ scale: '1.45' }, { scale: '0.15' }, { scale: '1' }], { duration: 320 })
      place(button, i)
    }
    surface.append(button)
    buttons.push(button)
  }
  start.onclick = () => {
    time = points = nextShift = jump = 0
    playing = true
    score.textContent = '0'
    start.hidden = true
    surface.dataset.play = 'yes'
    for (const button of buttons) button.disabled = false
  }
  clock.textContent = String(duration)
  requestAnimationFrame(tick)
}

const gameStyle = `
*{box-sizing:border-box}
body{margin:0;color:white;font-family:system-ui,sans-serif;overflow:hidden;background:linear-gradient(150deg,var(--sky),var(--sea) 65%,var(--land))}
main{height:100svh;position:relative;overflow:hidden;isolation:isolate}
.sky{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
header{display:flex;gap:8px;align-items:center;padding:clamp(8px,2.5vw,24px);text-shadow:0 2px 6px #10287766}
h1{margin:0 auto 0 0;font-size:clamp(16px,3.2vw,28px);font-weight:850;line-height:1.2}
header span{padding:7px 14px;white-space:nowrap;font-size:clamp(13px,2.3vw,18px);background:#0a215343;border-radius:24px}
#field{position:absolute;inset:15% 2% 4%}
button{border:none;font:inherit;cursor:pointer;touch-action:manipulation;color:inherit}
button:focus-visible{outline:3px solid #fff}
#field>button{position:absolute;translate:-50% -50%;width:clamp(44px,12vmin,90px);aspect-ratio:1;padding:0;
  background:transparent;transition:left .28s,top .28s;filter:drop-shadow(0 5px 2px #13225b42)}
#field>button:disabled{cursor:default;opacity:.88}
#field[data-play=no]>button:nth-of-type(3n+2){visibility:hidden}
#field[data-play=yes][data-theme=ice]>button{animation:glide 3s ease-in-out infinite alternate}
#field[data-play=yes][data-theme=moon]>button{animation:drift 4s ease-in-out infinite alternate}
#field[data-play=yes]>button:nth-of-type(even){animation-delay:-1.5s}
#field[data-theme=volcano]>button{filter:drop-shadow(0 0 8px #ffcf44)}
@keyframes glide{from{margin-left:-4%}to{margin-left:4%}}
@keyframes drift{from{margin-top:-3vmin}to{margin-top:3vmin}}
svg,img{display:block;width:100%;height:100%;object-fit:contain}
#hero{position:absolute;z-index:2;pointer-events:none;left:50%;top:32%;translate:-50% -50%;
  width:calc(37vmin * var(--size));max-width:56%;aspect-ratio:1;transition:left .21s,top .21s,width .22s;
  filter:drop-shadow(0 11px 12px #10124850)}
#hero>*{animation:float 3s ease-in-out infinite}
#field[data-play=yes] #hero{width:calc(16vmin * var(--size))}
@keyframes float{50%{transform:translateY(-6%) rotate(-4deg)}}
#intro{position:absolute;inset:60% 4% auto;text-align:center;z-index:3;pointer-events:none}
#field[data-play=yes] #intro{display:none}
p{font-weight:bold;text-shadow:0 2px 6px #102877bb;margin:0 0 2.4vmin;font-size:clamp(14px,3.3vmin,20px)}
#start{background:#ffdf66;color:#41290b;box-shadow:0 5px 0 #ee9943,0 7px 18px #152c7850;border-radius:100px;
  font-size:clamp(17px,3.7vmin,23px);font-weight:800;padding:10px 32px;min-height:44px;pointer-events:auto}
#start:active{transform:translateY(3px)}
@media(prefers-reduced-motion:reduce){#hero>*,#field[data-play][data-theme]>button{animation:none}#field>button,#hero{transition:none}}
@media(max-height:330px){#intro{inset:58% 2% auto}#intro p{display:none}}
`

/**
 * Build a playable starter. The editing runtime injects the current settings separately.
 * @param idea - The child's chosen character, scene and goal.
 * @param t - Current language.
 * @returns HTML suitable for saving or previewing.
 */
export function ideaPage(idea: StudioIdea, t: Translate): string {
  const { heroIndex = 0, placeIndex = 0, goalIndex = 0 } = idea
  const colors = scenes[placeIndex] ?? scenes[0]
  const title = escapeText(t('studio.gameTitle', { hero: idea.hero, place: idea.place, goal: idea.goal }))
  return `<!doctype html><html data-studio-native translate="no" lang="${t('buddy.lang')}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
    <style>:root{--sky:${colors[0]};--sea:${colors[1]};--land:${colors[2]}}${gameStyle}</style></head>
    <body><main>${backdrop(placeIndex)}<header><h1 data-studio-title>${title}</h1>
    <span>${t('studio.score')} <b id="score" data-studio-score>0</b></span>
    <span><b id="clock"></b> ${t('studio.sec')}</span></header>
    <div id="field" data-play="no"><div data-studio-hero id="hero" aria-label="${escapeText(idea.hero)}">${animalArt(heroIndex)}</div>
    <div id="intro"><p id="hint" data-finish="${escapeText(t('studio.finish'))}">${escapeText(t('studio.hint', { goal: idea.goal }))}</p>
    <button type="button" id="start" data-studio-start data-again="${escapeText(t('studio.again'))}">${t('studio.start')}</button></div></div>
    <template id="piece" data-label="${escapeText(idea.goal)}">${svg(objects[goalIndex] ?? objects[0])}</template>
    </main><script>(${playCapsule.toString()})()</script></body></html>`
}
