/** Editor-only selection, error reporting and test players inside the opaque-origin work. */
import type { StudioReport, StudioSelection, StudioTester } from './studio-types.ts'

/**
 * Install editor controls before the work registers its own handlers.
 * This runs only in the sandbox, with no access to the workbench document.
 * @param freeze - Pause or resume the work's own clock.
 * @param delay - Unscaled browser timer for measuring the test session.
 */
export function installStudioPreview(freeze: (value: boolean) => void, delay: typeof window.setTimeout): void {
  let paused = false
  let errors = 0
  const send = (data: object) => { parent.postMessage(data, '*') }
  const failure = (message: string) => {
    if (++errors <= 3) send({ kind: 'studio-error', message: message.slice(0, 180) })
  }
  window.addEventListener('error', (event) => { failure(event.message || 'Error') })
  window.addEventListener('unhandledrejection', (event) => {
    failure(event.reason instanceof Error ? event.reason.message : 'Promise rejected')
  })

  function selector(element: Element) {
    const parts: string[] = []
    for (let item: Element | null = element; item && item !== document.body; item = item.parentElement) {
      if (/^[a-zA-Z_][\w-]*$/u.test(item.id) && document.getElementById(item.id) === item) {
        return ['#' + item.id, ...parts].join('>')
      }
      const siblings = item.parentElement?.children
      if (!siblings) break
      const index = Array.from(siblings).indexOf(item) + 1
      parts.unshift(`:nth-child(${index})`)
    }
    return ['body', ...parts].join('>')
  }

  let down: { x: number; y: number; target: Element } | undefined
  const outline = document.createElement('div')
  outline.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border-radius:12px;'
    + 'outline:3px solid #1561ef;box-shadow:0 0 0 5px white;background:rgba(40,130,255,.14)'
  function box(rect: DOMRect) {
    const px = (n: number) => `${n}px`
    Object.assign(outline.style, { left: px(rect.x), top: px(rect.y), width: px(rect.width), height: px(rect.height) })
    if (!outline.isConnected) document.body.append(outline)
  }
  const unit = (n: number) => Math.max(0, Math.min(1, n))
  function select(event: PointerEvent, commit: boolean) {
    if (!down) return
    const { x, y, target } = down
    const w = Math.abs(x - event.clientX)
    const h = Math.abs(y - event.clientY)
    const dragged = w > 8 || h > 8
    let element = target
    let rect = target.getBoundingClientRect()
    if (dragged) {
      const left = Math.min(x, event.clientX)
      const top = Math.min(y, event.clientY)
      rect = new DOMRect(left, top, Math.max(8, w), Math.max(8, h))
      element = document.elementFromPoint(left + w / 2, top + h / 2) ?? target
    } else if (target instanceof HTMLCanvasElement) {
      rect = new DOMRect(x - 24, y - 24, 48, 48)
    }
    const item = element.closest('[data-studio-hero],#hero,[data-studio-target]') ?? element.closest('svg') ?? element
    if (!dragged && item !== target) rect = item.getBoundingClientRect()
    box(rect)
    if (!commit) return
    down = undefined
    const label = item.getAttribute('aria-label') || item.getAttribute('alt') || item.textContent.trim() || item.localName
    const selection: StudioSelection = {
      selector: selector(item).slice(0, 256), label: label.slice(0, 60),
      x: unit((rect.left + rect.width / 2) / innerWidth), y: unit((rect.top + rect.height / 2) / innerHeight),
      width: unit(rect.width / innerWidth), height: unit(rect.height / innerHeight),
    }
    send({ kind: 'studio-select', selection })
  }
  function block(event: Event) {
    event.stopImmediatePropagation()
    event.preventDefault()
  }
  window.addEventListener('pointerdown', (event) => {
    if (!paused || !(event.target instanceof Element)) return
    block(event)
    down = { x: event.clientX, y: event.clientY, target: event.target }
    select(event, false)
  }, true)
  window.addEventListener('pointermove', (event) => {
    if (paused) { block(event); select(event, false) }
  }, true)
  window.addEventListener('pointerup', (event) => {
    if (paused) { block(event); select(event, true) }
  }, true)
  window.addEventListener('pointercancel', () => { down = undefined }, true)
  for (const type of ['mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'touchstart', 'touchend']) {
    window.addEventListener(type, (event) => {
      if (paused || (event.target instanceof Element && event.target.closest('a[href]'))) block(event)
    }, { capture: true, passive: false })
  }
  window.addEventListener('submit', block, true)
  const picking = document.createElement('style')
  picking.textContent = 'html {touch-action:none!important} [data-studio-hero],#hero{pointer-events:auto!important}'
  const setPaused = (value: boolean) => {
    if (paused === value) return
    paused = value
    freeze(value)
    down = undefined
    outline.remove()
    if (value) document.head.append(picking)
    else picking.remove()
  }

  const controls = 'button,[role=button],canvas,[data-studio-start],[data-studio-target],summary,[onclick]'
  const avoid = /delete|remove|clear|reset|send|publish|login|upload|export|download|payment|购买|支付|发送|清空|删除|导出|登录|上传|发布|下载/i
  function candidates() {
    return Array.from(document.querySelectorAll<HTMLElement>(controls)).slice(0, 200).filter((element) => {
      if (element.closest('form,a,input,textarea,select,label,[contenteditable],[inert],[aria-disabled=true],[aria-hidden=true],:disabled')) {
        return false
      }
      if (avoid.test(element.textContent + (element.getAttribute('aria-label') ?? ''))) return false
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      if (rect.width <= 0 || rect.height <= 0 || style.visibility !== 'visible' || style.opacity === '0') return false
      const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return top !== null && element.contains(top)
    })
  }
  const isSmall = (target: Element) => {
    const { width, height } = target.getBoundingClientRect()
    return Math.min(width, height) < 36
  }
  function pick(tester: StudioTester, items: HTMLElement[], turn: number) {
    const start = items.find(el => el.matches('[data-studio-start],#startBtn,#againBtn') || /^(开始|play|start)/i.test(el.textContent.trim()))
    if (start) return start
    if (tester === 'curious') return items[(items.length + 1 - turn % items.length) % items.length]
    const game = items.filter(el => el.matches('[data-studio-target],canvas'))
    if (tester === 'new') {
      return items.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]
    }
    if (game.length) return game[turn % game.length]
    return items[turn % items.length]
  }
  function click(target: HTMLElement, tester: StudioTester, turn: number) {
    const r = target.getBoundingClientRect()
    let x = 0.5
    let y = 0.5
    if (target instanceof HTMLCanvasElement) {
      const hit = target.dataset.studioHit?.split(',').map(Number)
      x = hit?.[0] ?? (turn % 3 + 0.5) / 3
      y = hit?.[1] ?? (Math.floor(turn / 3) % 3 + 0.5) / 3
    }
    if (tester === 'curious') { x = turn % 2 ? 0.94 : 0.07; y = (turn % 3 + 1) / 4 }
    const at = { bubbles: true, cancelable: true, clientX: r.x + r.width * unit(x), clientY: r.y + r.height * unit(y) }
    if (typeof PointerEvent === 'function') {
      target.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1, pointerId: 1, pointerType: 'mouse' }))
      target.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerId: 1, pointerType: 'mouse' }))
    }
    target.dispatchEvent(new MouseEvent('click', at))
  }

  let active = false
  function test(tester: StudioTester) {
    if (active) return
    setPaused(false)
    const settings = { slow: [4, 800], fast: [12, 190], curious: [8, 340], new: [5, 530] } as const
    const [limit, ms] = settings[tester]
    const report: StudioReport = { tester, attempts: 0, reactions: 0, errors: 0, overflow: false, smallTargets: 0, targets: 0 }
    const seen = new Set<HTMLElement>()
    let turn = 0
    active = true
    // Record only observable content or control state changes, not continuous animation.
    function state() {
      const text = typeof document.body.innerText === 'string' ? document.body.innerText : document.body.textContent
      const buttons = Array.from(document.querySelectorAll(controls)).slice(0, 100)
      const flags = buttons.map(el => [
        el.getAttribute('class'), el.getAttribute('aria-pressed'), el.getAttribute('aria-expanded'), el.hasAttribute('disabled'),
      ])
      return text.slice(0, 4096) + JSON.stringify(flags)
    }
    function step() {
      const items = candidates()
      for (const item of items) {
        if (seen.has(item)) continue
        seen.add(item)
        report.targets++
        if (isSmall(item)) report.smallTargets++
      }
      report.overflow ||= document.documentElement.scrollWidth > innerWidth + 2
      if (turn >= limit || paused || !items.length) {
        report.errors = errors
        active = false
        send({ kind: 'studio-report', report })
        return
      }
      const target = pick(tester, items, turn++)
      if (target) {
        const before = state()
        click(target, tester, turn)
        report.attempts++
        if (state() !== before) report.reactions++
        else delay(() => { if (state() !== before) report.reactions++ }, 80)
      }
      delay(step, ms)
    }
    step()
  }
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.source !== parent || parent === window) return
    const data = event.data
    if (!data || typeof data !== 'object' || !('kind' in data)) return
    if (data.kind === 'studio-pause' && 'paused' in data && typeof data.paused === 'boolean') setPaused(data.paused)
    if (data.kind !== 'studio-test' || !('tester' in data)) return
    const player = data.tester
    if (player === 'slow' || player === 'fast' || player === 'curious' || player === 'new') test(player)
  })
}
