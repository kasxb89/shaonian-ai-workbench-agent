/** Print a single local certificate without exposing the rest of the workspace. */
import './print-certificate.css'

/**
 * Open the native print dialog with a snapshot of the current certificate.
 * @param canvas - The completed certificate, including its publication QR code.
 * @throws If printing is unavailable, another sheet is active, or the browser rejects printing.
 */
export function printCertificate(canvas: HTMLCanvasElement): void {
  const document = canvas.ownerDocument
  const view = document.defaultView
  const root = document.documentElement
  if (!view || typeof view.print !== 'function') throw new DOMException('Printing unavailable', 'NotSupportedError')
  if (!canvas.width || !canvas.height || root.hasAttribute('data-workbench-print')) {
    throw new DOMException('Certificate unavailable for printing', 'InvalidStateError')
  }

  const sheet = document.createElement('canvas')
  sheet.width = canvas.width
  sheet.height = canvas.height
  sheet.setAttribute('aria-hidden', 'true')
  sheet.setAttribute('data-certificate-sheet', '')
  const lifetime = new view.AbortController()
  const options = { signal: lifetime.signal, once: true }
  const clear = () => {
    if (lifetime.signal.aborted) return
    lifetime.abort()
    root.removeAttribute('data-workbench-print')
    sheet.remove()
    sheet.width = 0
    sheet.height = 0
  }
  const job = { started: false }
  try {
    const context = sheet.getContext('2d')
    if (!context) throw new DOMException('Canvas 2D unavailable', 'NotSupportedError')
    context.drawImage(canvas, 0, 0)
    document.body.append(sheet)
    root.setAttribute('data-workbench-print', '')
    view.addEventListener('beforeprint', () => { job.started = true }, options)
    view.addEventListener('afterprint', clear, options)
    // Non-blocking print dialogs may return before afterprint, or omit it on cancellation.
    view.addEventListener('pagehide', clear, options)
    view.addEventListener('pointerdown', clear, options)
    view.addEventListener('keydown', clear, options)
    view.print()
    if (!job.started && !lifetime.signal.aborted) throw new DOMException('Print dialog blocked', 'NotAllowedError')
  } catch (error) {
    clear()
    throw error
  }
}
