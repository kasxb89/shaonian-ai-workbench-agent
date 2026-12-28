/** Isolate student pages from the application and accept only bounded visual feedback. */
import { useEffect, useMemo, useRef } from 'react'
import type { StudioReport, StudioSelection, StudioSettings, StudioTester } from './studio-types.ts'
import { buildStudioPage } from './studio-runtime.ts'

type Props = {
  html: string
  title: string
  settings: StudioSettings
  paused: boolean
  testing: StudioTester | undefined
  onSelect: (item: StudioSelection) => void
  onReport: (result: StudioReport) => void
  onProblem: () => void
}

const policy = [
  "default-src 'none'", "script-src 'unsafe-inline' data:", "style-src 'unsafe-inline' data:", 'img-src data:',
  'media-src data:', 'font-src data:', "base-uri 'none'", "form-action 'none'", "worker-src 'none'",
].join('; ')

function numberIn(value: unknown, upper: number): value is number {
  return typeof value === 'number' && value >= 0 && value <= upper
}

function selection(value: unknown): value is StudioSelection {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<StudioSelection>
  return typeof v.selector === 'string' && v.selector.length <= 256 && /^(?:body|#[a-zA-Z_][\w-]*)(?:>:nth-child\(\d+\))*$/u.test(v.selector)
    && typeof v.label === 'string' && v.label.length <= 60 && numberIn(v.x, 1) && numberIn(v.y, 1)
    && numberIn(v.width, 1) && numberIn(v.height, 1)
}

function report(value: unknown, tester: StudioTester | undefined): value is StudioReport {
  if (!tester || !value || typeof value !== 'object') return false
  const v = value as Partial<StudioReport>
  return v.tester === tester && typeof v.overflow === 'boolean' && numberIn(v.attempts, 12) && numberIn(v.reactions, v.attempts)
    && [v.attempts, v.reactions, v.errors, v.targets, v.smallTargets].every(n => numberIn(n, 100000) && Number.isInteger(n))
}

/**
 * @param props - One preview generation and callbacks for its disposable frame.
 * @returns A local stage without host file or device access.
 */
export function StudioStage({ html, title, settings, paused, testing, onSelect, onReport, onProblem }: Props) {
  const ref = useRef<HTMLIFrameElement>(null)
  const source = useMemo(() => {
    const frames = html.includes('id="relay-next"') ? "; frame-src 'self' about:" : ''
    return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}${frames}">`
      + buildStudioPage(html, settings, true)
  }, [html, settings])
  const started = useRef(false)
  const freeze = () => { ref.current?.contentWindow?.postMessage({ kind: 'studio-pause', paused }, '*') }
  useEffect(() => {
    ref.current?.contentWindow?.postMessage({ kind: 'studio-pause', paused }, '*')
  }, [paused])
  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      if (!ref.current?.contentWindow || event.source !== ref.current.contentWindow || event.origin !== 'null') return
      const data = event.data
      if (!data || typeof data !== 'object' || !('kind' in data)) return
      if (data.kind === 'studio-error') onProblem()
      if (data.kind === 'studio-select' && paused && 'selection' in data && selection(data.selection)) {
        const { selector, label, x, y, width, height } = data.selection
        onSelect({ selector, label, x, y, width, height })
      }
      if (data.kind === 'studio-report' && 'report' in data && report(data.report, testing)) {
        const { tester, attempts, reactions, errors, overflow, smallTargets, targets } = data.report
        onReport({ tester, attempts, reactions, errors, overflow, smallTargets, targets })
      }
    }
    window.addEventListener('message', receive)
    return () => { window.removeEventListener('message', receive) }
  }, [paused, testing, onSelect, onReport, onProblem])
  return (
    <iframe ref={ref} title={title} sandbox="allow-scripts" referrerPolicy="no-referrer"
      allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'"
      srcDoc={source} onLoad={() => {
        if (started.current) {
          if (ref.current) ref.current.hidden = true
          onProblem()
          return
        }
        started.current = true
        freeze()
        if (testing) ref.current?.contentWindow?.postMessage({ kind: 'studio-test', tester: testing }, '*')
      }}
    />
  )
}
