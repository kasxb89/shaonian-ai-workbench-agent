// @vitest-environment jsdom
/** Native print handling, including cancelled and non-blocking dialogs. */
import { afterEach, expect, it, vi } from 'vitest'
import { printCertificate } from '../src/client/print-certificate.ts'

const sheet = () => document.querySelector<HTMLCanvasElement>('body > canvas[data-certificate-sheet]')
const printing = () => document.documentElement.hasAttribute('data-workbench-print')

function setup() {
  const canvas = document.createElement('canvas')
  canvas.width = 2560
  canvas.height = 3624
  const dialog = document.createElement('dialog')
  document.body.append(dialog)
  dialog.append(canvas)
  const drawImage = vi.fn()
  const context: Partial<CanvasRenderingContext2D> = { drawImage }
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as CanvasRenderingContext2D)
  return { canvas, dialog, drawImage, getContext, print: vi.spyOn(window, 'print') }
}

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'))
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

it('prints an isolated full-resolution sheet, releases its pixels and leaves the original in the dialog', () => {
  const { canvas, dialog, drawImage, print } = setup()
  print.mockImplementation(() => {
    window.dispatchEvent(new Event('beforeprint'))
    const page = sheet()
    expect(printing()).toBe(true)
    expect(page?.getAttribute('aria-hidden')).toBe('true')
    expect([page?.width, page?.height]).toEqual([2560, 3624])
    expect(drawImage).toHaveBeenCalledWith(canvas, 0, 0)
    window.dispatchEvent(new Event('afterprint'))
    expect([page?.width, page?.height]).toEqual([0, 0])
  })
  printCertificate(canvas)
  expect(print).toHaveBeenCalledOnce()
  expect(sheet()).toBeNull()
  expect(printing()).toBe(false)
  expect(canvas.parentNode).toBe(dialog)
  expect([canvas.width, canvas.height]).toEqual([2560, 3624])
})

it.each(['afterprint', 'pagehide', 'pointerdown', 'keydown'])('releases a non-blocking print on %s', (event) => {
  const { canvas, print } = setup()
  print.mockImplementation(() => { window.dispatchEvent(new Event('beforeprint')) })
  printCertificate(canvas)
  const page = sheet()
  expect(page).toBeTruthy()
  expect(() => { printCertificate(canvas) }).toThrow(DOMException)
  expect(sheet()).toBe(page)
  window.dispatchEvent(new Event(event))
  expect(sheet()).toBeNull()
  expect(printing()).toBe(false)
  expect(page?.width).toBe(0)
})

it('reports a rejected or ignored request without leaving personal information in the document', () => {
  const { canvas, print } = setup()
  const denied = new DOMException('Blocked', 'NotAllowedError')
  print.mockImplementationOnce(() => { throw denied }).mockImplementationOnce(() => {})
  expect(() => { printCertificate(canvas) }).toThrow(denied)
  expect(sheet()).toBeNull()
  expect(printing()).toBe(false)
  expect(() => { printCertificate(canvas) }).toThrow(DOMException)
  expect(sheet()).toBeNull()
  expect(printing()).toBe(false)
})

it('never prints the workspace if the certificate cannot be copied', () => {
  const { canvas, print, getContext } = setup()
  getContext.mockReturnValue(null)
  expect(() => { printCertificate(canvas) }).toThrow(DOMException)
  expect(print).not.toHaveBeenCalled()
  expect(sheet()).toBeNull()
  expect(printing()).toBe(false)
})
