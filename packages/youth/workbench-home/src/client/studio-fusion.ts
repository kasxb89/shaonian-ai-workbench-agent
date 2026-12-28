/** Combine two packed projects as a self-contained, sandboxed two-round activity. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'

interface Level {
  html: string
  title: string
}

const policy = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data:', 'media-src data:', 'font-src data:', "connect-src 'none'",
  "form-action 'none'", "base-uri 'none'", "worker-src 'none'",
].join('; ')

function escapeText(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

// The child reports a count only. It never transmits typed text, coordinates or project state.
function trackRound(): void {
  let count = 0
  const gain = () => {
    if (count < 3) parent.postMessage({ kind: 'relay-star', step: ++count }, '*')
  }
  const link = (event: Event) => event.composedPath().some(node => node instanceof Element && node.matches('a[href],area[href]'))
  const block = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  for (const type of ['click', 'auxclick']) {
    window.addEventListener(type, (event) => { if (link(event)) block(event) }, true)
  }
  window.addEventListener('submit', block, true)
  window.addEventListener('pointerdown', (event) => {
    if (event.isTrusted && event.isPrimary && event.button === 0 && !link(event)) gain()
  }, true)
  window.addEventListener('keydown', (event) => {
    if (event.isTrusted && !event.repeat && /^Arrow(Up|Down|Left|Right)$/.test(event.key)) gain()
  }, true)
}

function unpack(data: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), ch => ch.charCodeAt(0)))
}

/** Materialize packed scripts and styles as inline text for the publisher's restrictive CSP. */
function roundSource(input: Level): string {
  const root = document.createElement('template').content.ownerDocument.createElement('html')
  root.innerHTML = input.html
  if (root.querySelector('#relay-pages')) throw new Error('Nested rounds are unsupported')
  for (const node of root.querySelectorAll('base,meta[http-equiv],iframe,frame,object,embed')) node.remove()
  for (const script of root.querySelectorAll('script[src]')) {
    const src = script.getAttribute('src') ?? ''
    if (!src.startsWith('data:text/javascript;base64,')) {
      script.remove()
      continue
    }
    script.removeAttribute('src')
    script.textContent = unpack(src).replace(/<\/script/gi, '<\\/script')
    if (script.hasAttribute('defer') && script.getAttribute('type') !== 'module') root.querySelector('body')?.append(script)
  }
  for (const link of root.querySelectorAll('link')) {
    const href = link.getAttribute('href') ?? ''
    if (!href.startsWith('data:text/css;base64,') || !link.matches('[rel~="stylesheet" i]')) {
      link.remove()
      continue
    }
    const style = root.ownerDocument.createElement('style')
    style.textContent = unpack(href).replace(/<\/style/gi, '<\\/style')
    style.media = link.getAttribute('media') ?? ''
    link.replaceWith(style)
  }
  for (const node of root.querySelectorAll('a,area,form,[formaction]')) {
    for (const attr of ['href', 'target', 'ping', 'action', 'formaction']) node.removeAttribute(attr)
  }
  const markup = root.innerHTML
  if (/file:\/+|\/(?:Users|home|private\/var|Volumes)\/|[a-z]:[\\/]+Users[\\/]+/iu.test(markup + input.title)) {
    throw new Error('Local paths cannot be shared')
  }
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}; frame-src 'none'">`
    + `<script>(${trackRound.toString()})()</script>${markup}`
}

/**
 * Run the standalone relay without workbench services. Switching removes the old frame first.
 * @param doc - The outer game document.
 * @returns A disposer for the active round and its message listener.
 */
export function mountRelay(doc: Document): () => void {
  const win = doc.defaultView
  const stage = doc.getElementById('relay-stage')
  const pages = doc.getElementById('relay-pages')
  const hint = doc.getElementById('relay-hint')
  const score = doc.getElementById('relay-score')
  const again = doc.getElementById('relay-again')
  const next = doc.getElementById('relay-next')
  const controls = doc.querySelectorAll<HTMLButtonElement>('button[data-round]')
  const first = controls[0]
  const second = controls[1]
  if (!win || !stage || !pages || !score || !hint || !again || !next || !first || !second) throw new Error('Incomplete game')
  const parsed: unknown = JSON.parse(pages.textContent)
  if (!Array.isArray(parsed) || parsed.length !== 2 || typeof parsed[0] !== 'string' || typeof parsed[1] !== 'string') {
    throw new Error('Missing round')
  }
  const sources: [string, string] = [parsed[0], parsed[1]]
  const buttons: [HTMLButtonElement, HTMLButtonElement] = [first, second]
  const earned: [number, number] = [0, 0]
  let round: 0 | 1 = 0
  let accepted = 0
  let frame: HTMLIFrameElement | undefined
  const refresh = () => {
    const total = earned[0] + earned[1]
    score.textContent = String(total)
    hint.textContent = (total === 6 ? hint.dataset.won : earned[round] === 3 ? hint.dataset.cleared : hint.dataset.hint) ?? ''
    doc.body.dataset.complete = String(total === 6)
    next.hidden = total === 6
    for (const slot of [0, 1] as const) {
      const button = buttons[slot]
      button.setAttribute('aria-pressed', String(slot === round))
      button.querySelectorAll('svg').forEach((star, index) => {
        star.classList.toggle('lit', index < earned[slot])
      })
    }
  }
  const choose = (slot: 0 | 1) => {
    frame?.remove()
    round = slot
    accepted = 0
    frame = doc.createElement('iframe')
    frame.title = buttons[round].textContent.trim()
    frame.referrerPolicy = 'no-referrer'
    frame.allow = "camera 'none'; microphone 'none'; geolocation 'none'; autoplay 'none'"
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.srcdoc = sources[round]
    stage.append(frame)
    refresh()
  }
  const receive = (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!frame?.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null' || earned[round] >= 3
      || !message || typeof message !== 'object' || !('kind' in message) || message.kind !== 'relay-star'
      || !('step' in message) || message.step !== accepted + 1 || Object.keys(message).length !== 2) return
    accepted++
    earned[round]++
    refresh()
  }
  win.addEventListener('message', receive)
  first.onclick = () => { if (round !== 0) choose(0) }
  second.onclick = () => { if (round !== 1) choose(1) }
  next.onclick = () => { choose(round === 0 ? 1 : 0) }
  again.onclick = () => {
    earned.fill(0)
    choose(0)
  }
  choose(0)
  return () => {
    win.removeEventListener('message', receive)
    frame?.remove()
    first.onclick = second.onclick = next.onclick = again.onclick = null
  }
}

const styles = `
*{box-sizing:border-box}
body{margin:0;height:100vh;height:100dvh;display:grid;grid-template-rows:auto minmax(120px,1fr) auto;
 font:500 15px/1.4 system-ui,sans-serif;color:#f9fbff;background:#152454}
header,footer{display:flex;gap:12px;align-items:center;padding:9px 16px}
h1{font-size:18px;line-height:1.25;margin:0;white-space:nowrap}
button{cursor:pointer;border:none;border-radius:14px;font:inherit;color:inherit;min-height:44px;
 background:#324478;padding:7px 15px;touch-action:manipulation}
button:focus-visible{outline:3px solid #ffdb7b;outline-offset:2px}
button:hover{background:#46669a}
nav{flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0}
nav button{display:flex;gap:8px;align-items:center;min-width:0}
nav strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
nav button[aria-pressed=true]{background:#fff;color:#162b65}
nav span{display:flex;gap:2px;margin-inline-start:auto}
svg{width:16px;height:16px;fill:#99aace}
.lit{fill:#ffc540;filter:drop-shadow(0 1px 0 #da851d)}
aside{display:flex;align-items:center;gap:6px;color:#ffdd80;font-weight:700}
main{position:relative;isolation:isolate;display:grid;place-items:center;border-radius:18px;overflow:hidden;
 margin-inline:12px;background:radial-gradient(ellipse at 50% 130%,#76cbff 0 45%,#5265c5 46%,#142454 90%)}
main strong{font-weight:700;font-size:clamp(18px,5vw,46px);max-width:85%;overflow-wrap:anywhere;text-align:center}
iframe{position:absolute;inset:0;border:0;display:block;width:100%;height:100%;background:white}
footer p{flex:1;margin:0}
footer button{flex-shrink:0}
#relay-next,body[data-complete=true] #relay-again{background:#ffdb7b;color:#182557}
body[data-complete=true] #relay-hint{color:#ffdb7b}
@media(max-width:640px){
 header,footer{padding:8px;gap:6px}
 h1{display:none}nav button{padding:6px;flex-direction:column;gap:3px}
 nav strong{max-width:100%;font-size:13px}nav span{margin:auto}
 main{margin-inline:6px}footer{flex-wrap:wrap}footer p{flex-basis:100%;font-size:14px}
 footer button{flex:1}
}
@media(max-height:430px){
 header,footer{padding-block:5px}footer p{flex-basis:0;font-size:12px}footer button{flex:0 0 auto;padding-inline:8px}
}
`

/**
 * Embed exactly two packed projects, preserving isolated gameplay and a shared collection goal.
 * @param first - Page and title of the first project.
 * @param second - Page and title of the second project.
 * @param t - Current workbench translator.
 * @returns A standalone page that has no Host or account dependency.
 */
export function fusionPage(first: Level, second: Level, t: PropsLocale<'workbench'>['t']): string {
  const title = escapeText(t('relay.title'))
  const pages = JSON.stringify([roundSource(first), roundSource(second)]).replaceAll('<', '\\u003c')
  const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1 15.4 8 23 9 17.5 14.5 19 22 12 18 5 22 6.5 14.5 1 9 8.6 8Z"/></svg>'
  const tabs = [first, second].map((work, i) => {
    const stage = escapeText(t('relay.stage', { index: i + 1 }))
    return `<button type="button" data-round="${i}" title="${stage} · ${escapeText(work.title)}">`
      + `<strong>${i + 1} · ${escapeText(work.title)}</strong><span>${star.repeat(3)}</span></button>`
  }).join('')
  return `<!doctype html><html lang="${t('relay.lang')}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta http-equiv="Content-Security-Policy" content="${policy}; frame-src about:">
<style>${styles}</style></head><body>
<header><h1 data-studio-title>${title}</h1><nav aria-label="${title}">${tabs}</nav>
<aside>${star.replace('<svg ', '<svg class="lit" ')}<b id="relay-score">0</b> / 6</aside></header>
<main id="relay-stage"><strong>${escapeText(first.title)} × ${escapeText(second.title)}</strong></main>
<footer><p id="relay-hint" role="status" data-hint="${escapeText(t('relay.hint'))}"
 data-cleared="${escapeText(t('relay.cleared'))}" data-won="${escapeText(t('relay.won'))}">${escapeText(t('relay.hint'))}</p>
<button type="button" id="relay-next" title="${escapeText(t('relay.switch'))}">${escapeText(t('relay.next'))}</button>
<button type="button" id="relay-again">${escapeText(t('relay.reset'))}</button></footer>
<script type="application/json" id="relay-pages">${pages}</script>
<script>(${mountRelay.toString()})(document)</script></body></html>`
}
