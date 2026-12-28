// @vitest-environment jsdom
/** Isolated runtime assembly, saved controls and the live stage's parent messaging. */
import { afterEach, expect, it, vi } from 'vitest'
import { buildStudioPage, readStudioSettings, stripStudioPage } from '../src/client/studio-runtime.ts'
import type { StudioSelection, StudioSettings } from '../src/client/studio-types.ts'

const places: StudioSelection = { selector: '#hero', label: 'Hero', x: .5, y: .5, width: .1, height: .1 }
const settings: StudioSettings = {
  speed: 1.5, scale: 1.25, duration: 60, count: 12, theme: 'moon', background: '#eef2ff', character: '', sound: '',
  route: [], changes: [{ target: places, action: 'text', value: 'Hello </script> <img src="x">' }],
}
const entry = '<!doctype html><html data-studio-native><head><title>Game</title></head>'
  + '<body><button id="hero" data-studio-hero>Hero</button></body></html>'

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

function mount(html: string) {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const realm = frame.contentWindow!
  const page = frame.contentDocument!
  page.documentElement.innerHTML = html
  const message = vi.spyOn(realm.parent, 'postMessage')
  for (const inert of page.querySelectorAll('script:not([type])')) {
    const script = page.createElement('script')
    script.textContent = inert.textContent
    inert.replaceWith(script)
  }
  page.dispatchEvent(new Event('DOMContentLoaded'))
  return {
    realm, page, message,
    tell: (data: object) => {
      realm.dispatchEvent(new MessageEvent('message', { source: realm.parent, data }))
    },
  }
}

it('preserves local source and student settings across saves without accumulating a bridge', () => {
  const preview = buildStudioPage(entry, settings, true)
  expect(preview.indexOf('<title>Game</title>')).toBe(entry.indexOf('<title>Game</title>'))
  expect(preview).toContain('studio-report')
  expect(preview).not.toContain('Hello </script>')
  expect(readStudioSettings(preview)).toEqual(settings)
  const saved = buildStudioPage(preview, { ...settings, speed: 1 }, false)
  expect(saved).not.toContain('studio-report')
  expect(saved).not.toContain('studio-pause')
  expect(saved).not.toContain('postMessage')
  expect(saved.match(/<!--dsh-studio-v1-->/g)).toHaveLength(1)
  expect(readStudioSettings(saved)?.speed).toBe(1)
  expect(stripStudioPage(saved)).toBe(entry)
  expect(stripStudioPage(saved.replace('Game', 'Sky'))).toContain('<title>Sky</title>')
})

it('does not import unchecked media, control ranges or selectors from a saved page', () => {
  expect(readStudioSettings(entry)).toBeUndefined()
  const result = buildStudioPage(entry, settings, false)
  expect(readStudioSettings(result.replace('"speed":1.5', '"speed":200'))).toBeUndefined()
  expect(readStudioSettings(result.replace('"character":""', '"character":"https://example.org/image"'))).toBeUndefined()
  expect(readStudioSettings(buildStudioPage(entry, { ...settings, scene: 'https://example.org/image' }, false))).toBeUndefined()
  expect(readStudioSettings(buildStudioPage(entry, { ...settings, scene: 'data:image/svg+xml;base64,YQ==' }, false))).toBeUndefined()
  expect(readStudioSettings(result.replace('"selector":"#hero"', '"selector":"body, script"'))).toBeUndefined()
  expect(readStudioSettings(result.replace('"action":"text"', '"action":"unrecognized"'))).toBeUndefined()
  expect(readStudioSettings(result.replace('"count":12', 'bad json'))).toBeUndefined()
})

it('covers the stage with an embedded scene in both ordinary and native pages', () => {
  const scene = 'data:image/jpeg;base64,YQ=='
  const state = { ...settings, scene, changes: [], speed: 1 }
  const native = entry.replace('<body>', '<body><main><svg class="sky"></svg><header>Sky</header></main>')
  const { page } = mount(buildStudioPage(native, state, true))
  expect(page.body.style.backgroundImage).toContain(scene)
  expect(page.body.style.backgroundSize).toBe('cover')
  expect(page.querySelector<SVGElement>('.sky')?.style.display).toBe('none')
  const saved = buildStudioPage('<!doctype html><body><p>Sky</p></body>', state, false)
  expect(mount(saved).page.body.style.backgroundImage).toContain(scene)
})

it('animates an ordinary page character and plays the selected WAV on interaction', async () => {
  const source = '<!doctype html><body><div id="player"></div></body>'
  const state = {
    ...settings, speed: 1, changes: [], route: [{ x: 0, y: .2 }, { x: 1, y: .7 }],
    character: 'data:image/png;base64,YQ==', sound: 'data:audio/wav;base64,YQ==',
  }
  const { page, realm } = mount(buildStudioPage(source, state, false))
  const hero = page.getElementById('player')!
  const animate = vi.fn()
  hero.animate = animate
  const play = vi.spyOn(page.defaultView!.HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  await vi.waitFor(() => { expect(animate).toHaveBeenCalledOnce() })
  expect(hero.querySelector('img')?.src).toBe(state.character)
  expect(animate).toHaveBeenCalledWith([
    { translate: `0px ${.2 * realm.innerHeight}px` },
    { translate: `${realm.innerWidth}px ${.7 * realm.innerHeight}px` },
  ], expect.objectContaining({ direction: 'alternate', iterations: Infinity }))
  expect(play).not.toHaveBeenCalled()
  hero.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  expect(play).toHaveBeenCalledOnce()
  expect(play.mock.instances[0]).toHaveProperty('src', state.sound)
})

it('executes the saved page without an editor and renders selected text as plain text', async () => {
  const { page } = mount(buildStudioPage(entry, settings, false))
  await vi.waitFor(() => { expect(page.getElementById('hero')?.textContent).toBe(settings.changes[0]?.value) })
  expect(page.querySelector('img')).toBeNull()
  expect(page.body.style.background).not.toBe('')
})

it('pauses the work clock and returns a normalized target while keeping clicks out of the game', async () => {
  const { page, realm, tell, message } = mount(buildStudioPage(entry, { ...settings, changes: [] }, true))
  const hero = page.getElementById('hero')!
  hero.getBoundingClientRect = () => new DOMRect(0, 0, realm.innerWidth / 2, realm.innerHeight / 2)
  const hit = vi.fn()
  hero.addEventListener('click', hit)
  tell({ kind: 'studio-pause', paused: true })
  const time = realm.performance.now()
  const callback = vi.fn()
  realm.setTimeout(callback, 5)
  hero.click()
  hero.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
  hero.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
  await vi.waitFor(() => {
    expect(message).toHaveBeenCalledWith({
      kind: 'studio-select',
      selection: { selector: '#hero', label: 'Hero', x: .25, y: .25, width: .5, height: .5 },
    }, '*')
  })
  expect(realm.performance.now()).toBe(time)
  expect(callback).not.toHaveBeenCalled()
  expect(hit).not.toHaveBeenCalled()
  tell({ kind: 'studio-pause', paused: false })
  hero.click()
  expect(hit).toHaveBeenCalledOnce()
  await vi.waitFor(() => { expect(callback).toHaveBeenCalledOnce() })
})

it('reports zero measured interactions when a page has no visible controls', () => {
  const { tell, message } = mount(buildStudioPage('<!doctype html><p>Sky</p>', { ...settings, changes: [] }, true))
  tell({ kind: 'studio-test', tester: 'unknown' })
  expect(message).not.toHaveBeenCalled()
  tell({ kind: 'studio-test', tester: 'slow' })
  expect(message).toHaveBeenCalledWith({
    kind: 'studio-report',
    report: { tester: 'slow', attempts: 0, reactions: 0, errors: 0, overflow: false, smallTargets: 0, targets: 0 },
  }, '*')
})

it('counts a delayed button response, skips a delete action and reports the small control', async () => {
  const source = '<!doctype html><body><button id="yes">Play</button><button id="no">Delete</button></body>'
  const { tell, message, page, realm } = mount(buildStudioPage(source, { ...settings, changes: [] }, true))
  const yes = page.getElementById('yes')!
  const no = page.getElementById('no')!
  yes.getBoundingClientRect = () => new DOMRect(10, 20, 22, 32)
  no.getBoundingClientRect = () => new DOMRect(90, 30, 80, 50)
  page.elementFromPoint = x => x < 90 ? yes : no
  const excluded = vi.fn()
  no.addEventListener('click', excluded)
  yes.addEventListener('click', () => { realm.setTimeout(() => { yes.remove() }, 10) })
  tell({ kind: 'studio-test', tester: 'fast' })
  await vi.waitFor(() => {
    expect(message).toHaveBeenCalledWith({
      kind: 'studio-report',
      report: { tester: 'fast', attempts: 1, reactions: 1, errors: 0, overflow: false, smallTargets: 1, targets: 1 },
    }, '*')
  })
  expect(excluded).not.toHaveBeenCalled()
})

it('applies the grassland adapter to matching game code while preserving the editable original', () => {
  const source = `<!doctype html><canvas id="gameCanvas"></canvas><script>
    Object.defineProperties(HTMLImageElement.prototype, { naturalWidth: { value: 100 }, naturalHeight: { value: 100 } });
    window.Audio = class {
      constructor(src) { this.src = src; }
      async play() { document.body.dataset.sound = this.src; }
    };
    const DURATION = 30;
    const HOLE_INDEXES = [0,1,2,3,4,5,6,7,8];
    function build(def) {
      const holes = [], makeRng = () => 1;
      const rng = makeRng(def.seed);
      return holes.length;
    }
    function drawMoleSprite(c, m, hole, t) { c.scale(sx, sy); }
    function sample(m, dt) { m.t += dt; return m.t; }
    function geometry() {
      const dx = (px - cx) / 58;
      const dyy = (py - cy) / 66;
    }
    function draw(t) {
      const ctx = { drawImage(image, ...rect) { document.body.dataset.scene = [image.src, ...rect].join('|'); } };
      const L = { W: 900, H: 700, holes: [{startX: 450, startY: 390}] };
      const canvas = document.getElementById('gameCanvas'), RISE_OFFSET = 100, molePop = () => 1;
      const activeMole = { hole: 0 };
      const lerp = (a, b, t) => a + (b - a) * t;
      const Sound = { muted: false, hit() { document.body.dataset.sound = 'default'; } };
      function drawBackdrop() { document.body.dataset.scene = 'default'; }
      drawBackdrop(ctx, t);
      Sound.hit();
      return [L.holes[0].x, L.holes[0].y];
    }
    function init() {
      const info = [DURATION, HOLE_INDEXES.length, build({W:900,H:700,horizon:146}), sample({t:0},1)];
      document.body.dataset.status = info.join(',');
      document.body.dataset.motion = [...draw(0), ...draw(Math.PI / 6)].join(',');
    }
    init();
  </script>`
  const state = {
    ...settings, theme: 'original', scene: 'data:image/png;base64,YQ==', sound: 'data:audio/wav;base64,YQ==',
    route: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  } satisfies StudioSettings
  const preview = buildStudioPage(source, state, true)
  expect(preview).toContain('canvas.dataset.studioHit')
  const target = mount(preview).page.getElementById('gameCanvas')?.dataset.studioHit
  expect(target).toBe([472 / 900, (406 - 40) / 700].join(','))
  const save = buildStudioPage(preview, state, false)
  expect(save).not.toContain('canvas.dataset.studioHit')
  expect(stripStudioPage(save)).toBe(source)
  const { dataset } = mount(save).page.body
  expect(dataset.status).toBe('60,12,12,1.5')
  expect(dataset.scene).toBe(state.scene + '|0|-100|900|900')
  expect(dataset.sound).toBe(state.sound)
  expect(dataset.motion).toBe('450,390,472,406')
})
