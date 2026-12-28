/** Local DOM effects shared by the editor and a saved, standalone work. */
import type { StudioChange, StudioSettings } from './studio-types.ts'

/**
 * Apply selected edits after the original document has initialized.
 * @param settings - Student choices embedded in the work.
 * @param adapted - Whether the work supplies its own game and asset logic.
 * @param mole - Whether the painted actors have a dedicated control adapter.
 */
export function installStudioEffects(settings: StudioSettings, adapted: boolean, mole: boolean): void {
  const tints = {
    original: '',
    volcano: 'linear-gradient(#5a2451,#ef6542 68%,#ffc359)',
    ice: 'linear-gradient(#73c9ff,#ecffff 70%,#a2d4ff)',
    moon: 'radial-gradient(circle at 80% 14%,#fff7cf 6%,transparent 6.3%),linear-gradient(#161c58,#616eda)',
  }
  const filters = {
    original: '', volcano: 'sepia(.65) saturate(2) hue-rotate(-35deg)', ice: 'hue-rotate(100deg) saturate(.8)',
    moon: 'hue-rotate(160deg) brightness(.88)',
  }

  function replaceImage(item: HTMLElement | SVGElement, url: string) {
    if (item instanceof HTMLImageElement) {
      item.removeAttribute('srcset')
      item.src = url
      item.style.objectFit = 'contain'
    } else if (item instanceof SVGSVGElement) {
      const image = document.createElementNS('http://www.w3.org/2000/svg', 'image')
      const view = item.viewBox.baseVal
      image.setAttribute('x', String(view.x))
      image.setAttribute('y', String(view.y))
      image.setAttribute('width', String(view.width || item.clientWidth))
      image.setAttribute('height', String(view.height || item.clientHeight))
      image.setAttribute('href', url)
      item.replaceChildren(image)
    } else {
      const image = new Image()
      image.src = url
      image.alt = ''
      image.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none'
      item.replaceChildren(image)
    }
  }

  // A freeform canvas exposes pixels, not child DOM nodes. Edit its selected patch in place visually.
  function canvasPatch(canvas: HTMLCanvasElement, change: StudioChange) {
    const { x, y, width, height } = change.target
    const patch = document.createElement('div')
    patch.style.cssText = 'position:fixed;pointer-events:none;z-index:1000;display:grid;place-items:center;'
      + `left:${x * 100}%;top:${y * 100}%;width:${width * 100}%;height:${height * 100}%;translate:-50% -50%`
    document.body.append(patch)
    if (change.action === 'grow' || change.action === 'shrink') {
      const region = document.createElement('canvas')
      region.style.cssText = 'width:100%;height:100%'
      region.width = Math.max(1, Math.min(1024, innerWidth * width))
      region.height = Math.max(1, Math.min(1024, innerHeight * height))
      patch.append(region)
      patch.style.backgroundColor = settings.background || 'white'
      const context = region.getContext('2d')
      if (!context) {
        patch.remove()
        return
      }
      const redraw = () => {
        if (!canvas.isConnected || !patch.isConnected) return
        const rect = canvas.getBoundingClientRect()
        if (rect.width && rect.height && canvas.width && canvas.height) {
          const scaleX = canvas.width / rect.width
          const scaleY = canvas.height / rect.height
          const sx = ((x - width / 2) * innerWidth - rect.x) * scaleX
          const sy = ((y - height / 2) * innerHeight - rect.y) * scaleY
          context.clearRect(0, 0, region.width, region.height)
          context.drawImage(canvas, sx, sy, width * innerWidth * scaleX, height * innerHeight * scaleY, 0, 0, region.width, region.height)
        }
        requestAnimationFrame(redraw)
      }
      redraw()
      return region
    }
    return patch
  }

  function apply(change: StudioChange) {
    const { selector } = change.target
    if (mole && selector === '#gameCanvas') return
    if (!/^(?:body|#[a-zA-Z_][\w-]*)(?:>:nth-child\(\d+\))*$/u.test(selector)) return
    const match = document.querySelector(selector)
    if (!(match instanceof HTMLElement || match instanceof SVGElement)) return
    const canvas = match instanceof HTMLCanvasElement
    const item = canvas ? canvasPatch(match, change) : match
    if (!item || (item === document.body && change.action !== 'color')) return
    switch (change.action) {
      case 'grow':
      case 'shrink': {
        const scale = change.action === 'grow' ? 1.2 : 1 / 1.2
        if (getComputedStyle(item).display === 'inline') item.style.display = 'inline-block'
        const current = Number.parseFloat(item.style.scale) || 1
        item.style.scale = String(Math.min(4, Math.max(.25, current * scale)))
        break
      }
      case 'text': {
        if (canvas) item.style.cssText += ';font:bold 22px sans-serif;color:#101632;background:#fffc;overflow-wrap:anywhere'
        const text = Array.from(item.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
        if (text) text.textContent = change.value
        else if (item instanceof HTMLImageElement) {
          const replacement = document.createElement('span')
          replacement.textContent = change.value
          replacement.id = item.id
          item.replaceWith(replacement)
        } else item.textContent = change.value
        break
      }
      case 'image':
        replaceImage(item, change.value)
        break
      case 'color':
        if (canvas || item.matches('button,div,body,section,article,main,header,nav,footer,[role=button]')) {
          item.style.setProperty('background', change.value, 'important')
        } else {
          item.style.setProperty('color', change.value, 'important')
          if (item instanceof SVGElement) item.style.fill = change.value
        }
        break
      case 'hide':
        if (canvas) item.style.backgroundColor = settings.background || '#fff'
        else item.style.setProperty('visibility', 'hidden', 'important')
        break
    }
  }

  function generic() {
    let hero = document.querySelector<HTMLElement>('[data-studio-hero],#hero,#player,.hero,.player,#pic')
    if (!hero && (settings.character || settings.route.length)) {
      hero = document.createElement('div')
      hero.style.cssText = 'position:fixed;left:41%;top:36%;width:min(18vw,122px);aspect-ratio:1;pointer-events:none;z-index:100'
      if (!settings.character) {
        hero.style.background = 'radial-gradient(circle at 32% 25%,#ffe297,#ff762b)'
        hero.style.borderRadius = '50%'
      }
      document.body.append(hero)
    }
    if (hero) {
      if (settings.character) replaceImage(hero, settings.character)
      if (settings.scale !== 1) hero.style.scale = String(settings.scale)
      if (settings.route.length >= 2) {
        const { left, top, width, height } = hero.getBoundingClientRect()
        const frames = settings.route.map(({ x, y }) => ({
          translate: `${x * (innerWidth - width) - left}px ${y * (innerHeight - height) - top}px`,
        }))
        hero.animate(frames, { duration: 3600 / settings.speed, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' })
      }
    } else if (settings.scale !== 1) {
      const content = document.querySelector<HTMLElement>('main, article, canvas, svg') ?? document.body
      content.style.transformOrigin = 'top center'
      content.style.scale = String(settings.scale)
    }
    if (settings.sound) {
      const effect = new Audio(settings.sound)
      document.addEventListener('pointerdown', () => {
        effect.currentTime = 0
        void effect.play().catch(() => { effect.pause() })
      })
    }
  }
  function paintScene(scene: string) {
    // The painted grassland game draws its own image below the holes.
    if (mole) return
    const body = document.body
    body.style.setProperty('background-image', `url("${scene}")`, 'important')
    body.style.setProperty('background-position', 'center', 'important')
    body.style.setProperty('background-size', 'cover', 'important')
    body.style.setProperty('background-repeat', 'no-repeat', 'important')
    if (adapted) {
      document.querySelector<SVGElement>('main > .sky')?.style.setProperty('display', 'none', 'important')
      const header = document.querySelector<HTMLElement>('main > header')
      if (header) header.style.background = 'linear-gradient(#071538aa,transparent)'
    } else {
      body.style.setProperty('background-attachment', 'fixed', 'important')
      // Some works paint the entire viewport with a wrapper rather than the body.
      for (const item of body.querySelectorAll<HTMLElement>(':scope > main, :scope > div, :scope > section')) {
        const rect = item.getBoundingClientRect()
        if (rect.width >= innerWidth * .95 && rect.height >= innerHeight * .95) {
          item.style.setProperty('background', 'transparent', 'important')
        }
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const background = settings.background || tints[settings.theme]
    if (settings.scene) paintScene(settings.scene)
    else if (background) document.body.style.setProperty('background', background, 'important')
    if (mole && settings.route.length > 1) {
      const frames = settings.route.map(({ x, y }) => ({ translate: `${(x - .5) * 72}% ${(y - .5) * 32}%` }))
      for (const mascot of document.querySelectorAll('.mascot')) {
        mascot.animate(frames, { duration: 2800 / settings.speed, iterations: Infinity, direction: 'alternate' })
      }
    }
    if (mole && settings.theme !== 'original') {
      const game = document.getElementById('gameCanvas')
      if (game) game.style.filter = filters[settings.theme]
    }
    window.setTimeout(() => {
      if (!adapted) generic()
      for (const change of settings.changes) apply(change)
    }, 0)
  }, { once: true })
}
