/** A clock local to a work's own document. The gallery and tester keep real time. */

/**
 * Route a page's animation and timer calls through a pausable timeline.
 * The function body is serialized directly into the work and has no module dependencies.
 * @param rate - Application time per second of real time.
 * @returns Pause control retained only by the editor.
 */
export function installStudioClock(rate: number): (paused: boolean) => void {
  const now = performance.now.bind(performance)
  const next = window.requestAnimationFrame.bind(window)
  const cancel = window.cancelAnimationFrame.bind(window)
  const delay = window.setTimeout.bind(window)
  const clear = window.clearTimeout.bind(window)
  let origin = now()
  let elapsed = origin
  const epoch = Date.now() - elapsed
  let paused = false
  const time = () => paused ? elapsed : elapsed + (now() - origin) * rate
  Object.defineProperty(performance, 'now', { value: time, configurable: true })
  Date.now = () => Math.floor(epoch + time())

  let serial = 0
  type Pending = { start: () => void; stop: () => void }
  const tasks = new Map<number, Pending>()
  function discard(id?: number) {
    if (id === undefined) return
    tasks.get(id)?.stop()
    tasks.delete(id)
  }
  window.cancelAnimationFrame = discard
  window.requestAnimationFrame = (cb) => {
    const id = ++serial
    let frame = 0
    const start = () => {
      frame = next(() => {
        if (!paused && tasks.delete(id)) cb(time())
      })
    }
    tasks.set(id, { start, stop: () => { cancel(frame) } })
    if (!paused) start()
    return id
  }

  function timer(repeat: boolean) {
    return (handler: TimerHandler, ms = 0, ...args: unknown[]) => {
      const id = ++serial
      // Studio pages only schedule callable handlers.
      if (typeof handler !== 'function') return id
      let due = time() + ms
      let handle = 0
      const start = () => {
        handle = delay(() => {
          if (paused || !tasks.has(id)) return
          if (repeat) {
            due = time() + ms
            start()
          } else tasks.delete(id)
          Reflect.apply(handler, window, args)
        }, Math.max(0, (due - time()) / rate))
      }
      tasks.set(id, { start, stop: () => { clear(handle) } })
      if (!paused) start()
      return id
    }
  }
  window.setTimeout = timer(false)
  window.setInterval = timer(true)
  window.clearTimeout = discard
  window.clearInterval = discard

  const animations = new Set<Animation>()
  const media = new Set<HTMLMediaElement>()
  if (rate !== 1) {
    document.addEventListener('animationstart', (event) => {
      if (!(event.target instanceof Element)) return
      for (const animation of event.target.getAnimations()) animation.updatePlaybackRate(rate)
    })
  }
  return (value) => {
    if (value === paused) return
    elapsed = time()
    origin = now()
    paused = value
    for (const task of tasks.values()) {
      if (paused) task.stop()
      else task.start()
    }
    if (paused) {
      const playing = typeof document.getAnimations === 'function' ? document.getAnimations() : []
      for (const animation of playing) {
        if (animation.playState !== 'running') continue
        animations.add(animation)
        animation.pause()
      }
      for (const player of document.querySelectorAll<HTMLMediaElement>('audio,video')) {
        if (player.paused) continue
        player.pause()
        media.add(player)
      }
    } else {
      for (const animation of animations) animation.play()
      for (const player of media) void player.play().catch(() => { media.delete(player) })
      animations.clear()
      media.clear()
    }
  }
}
