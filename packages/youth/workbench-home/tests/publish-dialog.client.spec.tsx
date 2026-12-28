// @vitest-environment jsdom
/** Public changes require confirmation, and a successful result shares one URL. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QRCodeSVG } from 'qrcode.react'
import type { WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import { PublishDialog, type PublishDialogProps } from '../src/client/PublishDialog.tsx'
import { drawCreationCertificate } from '../src/client/creation-certificate.ts'
import { printCertificate } from '../src/client/print-certificate.ts'
import { zh } from '../src/client/locales.ts'

vi.mock('../src/client/creation-certificate.ts', () => ({ drawCreationCertificate: vi.fn() }))
vi.mock('../src/client/print-certificate.ts', () => ({ printCertificate: vi.fn() }))

beforeEach(() => {
  // jsdom has no native 2D context for the hidden QR canvas.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  vi.mocked(drawCreationCertificate).mockReset()
  vi.mocked(printCertificate).mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const labels = new Map(Object.entries(zh))
const t: PublishDialogProps['t'] = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const publication: WorkPublication = {
  id: 'affb9560602b40079a7f1c6eae689295',
  folder: 'map',
  title: '星空地图',
  url: 'https://projects.example.org/p/affb9560602b40079a7f1c6eae689295/',
  publishedAt: 1,
  fileCount: 3,
}
const certificate = { student: '小禾', title: '星空漫游' }
const publish = { kind: 'publish', title: publication.title, folder: publication.folder, updating: false, certificate } as const
const button = (name: string) => screen.getByRole('button', { name })

function mount(action: PublishDialogProps['action']) {
  const saveCertificate = vi.fn<PublishDialogProps['saveCertificate']>().mockResolvedValue('saved')
  const props = { action, t, busy: false, failure: null, submit: vi.fn(), dismiss: vi.fn(), saveCertificate }
  const view = render(<PublishDialog {...props} />)
  return {
    ...props,
    update: (next: Partial<PublishDialogProps>) => { view.rerender(<PublishDialog {...props} {...next} />) },
  }
}

it('explains public access and file scope before confirming and blocks repeated actions while pending', () => {
  const view = mount(publish)
  expect(screen.getByRole('dialog', { name: '发布作品' })).toBeTruthy()
  expect(screen.getByText(/《星空地图》将发布到公网/)).toBeTruthy()
  expect(screen.getByText(/只上传.*静态网页.*真实姓名、学校、照片/)).toBeTruthy()
  expect(document.activeElement).toBe(button('取消'))
  expect(view.submit).not.toHaveBeenCalled()
  fireEvent.click(button('确认发布'))
  view.update({ busy: true })
  fireEvent.click(button('正在发布…'))
  fireEvent.click(button('关闭'))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(view.dismiss).not.toHaveBeenCalled()
  expect(view.submit).toHaveBeenCalledOnce()
})

it('explains replacements and shows an actionable error without losing the update action', () => {
  const view = mount({ ...publish, updating: true })
  expect(screen.getByText(/替换线上内容/)).toBeTruthy()
  view.update({ failure: 'too-large' })
  expect(screen.getByRole('alert').textContent).toBe(zh['publication.error.too-large'])
  expect(screen.queryByRole('img', { name: zh['certificate.preview'] })).toBeNull()
  expect(screen.queryByRole('button', { name: '保存高清证书' })).toBeNull()
  expect(drawCreationCertificate).not.toHaveBeenCalled()
  fireEvent.click(button('确认更新'))
  expect(view.submit).toHaveBeenCalledOnce()
})

it('prints the local names and verified publication date and saves edited PNGs without republishing', async () => {
  const view = mount(publish)
  view.update({ action: { kind: 'share', publication, certificate } })
  const student = screen.getByRole<HTMLInputElement>('textbox', { name: '孩子姓名' })
  const title = screen.getByRole<HTMLInputElement>('textbox', { name: '作品名称' })
  const preview = screen.getByRole<HTMLCanvasElement>('img', { name: zh['certificate.preview'] })
  const output = new Blob(['png'], { type: 'image/png' })
  const encode = vi.spyOn(preview, 'toBlob').mockImplementation((callback) => { callback(output) })
  expect(student.value).toBe(certificate.student)
  expect(title.value).toBe(certificate.title)
  expect(button('保存高清证书').hasAttribute('disabled')).toBe(true)
  const template = screen.getByAltText('')
  fireEvent.load(template)
  const fields = { ...certificate, publishedAt: publication.publishedAt, qr: document.querySelector('canvas[hidden]') }
  expect(drawCreationCertificate).toHaveBeenLastCalledWith(preview, template, fields)
  fireEvent.click(button('保存高清证书'))
  expect(button('正在保存…').hasAttribute('disabled')).toBe(true)
  expect((await screen.findByRole('status')).textContent).toBe(zh['certificate.saved'])
  expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/png')
  expect(view.saveCertificate).toHaveBeenCalledWith(output, '首作纪念证书-《星空漫游》.png')
  fireEvent.change(student, { target: { value: '小晴' } })
  fireEvent.change(title, { target: { value: '蓝天/星河' } })
  expect(screen.queryByRole('status')).toBeNull()
  expect(drawCreationCertificate).toHaveBeenLastCalledWith(preview, template, { ...fields, student: '小晴', title: '蓝天/星河' })
  fireEvent.click(button('打印证书'))
  expect(printCertificate).toHaveBeenCalledExactlyOnceWith(preview)
  view.saveCertificate.mockResolvedValueOnce('requested')
  fireEvent.click(button('保存高清证书'))
  expect((await screen.findByRole('status')).textContent).toBe(zh['certificate.requested'])
  expect(view.saveCertificate).toHaveBeenLastCalledWith(output, '首作纪念证书-《蓝天-星河》.png')
  expect(screen.getByRole('link', { name: '打开作品' }).getAttribute('href')).toBe(publication.url)
  expect(view.submit).not.toHaveBeenCalled()
})

it('requires a name when reopening a link and lets the user retry a failed template or PNG', async () => {
  const view = mount({ kind: 'share', publication })
  fireEvent.error(screen.getByAltText(''))
  expect(screen.getByRole('alert').textContent).toBe(zh['certificate.previewFailed'])
  expect(screen.getByText(publication.url)).toBeTruthy()
  fireEvent.click(button(zh['works.retry']))
  fireEvent.load(screen.getByAltText(''))
  const student = screen.getByRole<HTMLInputElement>('textbox', { name: '孩子姓名' })
  expect(student.value).toBe('')
  expect(screen.getByDisplayValue(publication.title)).toBeTruthy()
  expect(button('保存高清证书').hasAttribute('disabled')).toBe(true)
  fireEvent.change(student, { target: { value: '小星' } })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementationOnce((callback) => { callback(null) })
    .mockImplementationOnce((callback) => { callback(new Blob(['png'], { type: 'image/png' })) })
  fireEvent.click(button('保存高清证书'))
  expect((await screen.findByRole('alert')).textContent).toBe(zh['certificate.saveFailed'])
  expect(view.saveCertificate).not.toHaveBeenCalled()
  view.saveCertificate.mockResolvedValueOnce('cancelled')
  fireEvent.click(button('保存高清证书'))
  expect(await screen.findByRole('button', { name: '保存高清证书' })).toBeTruthy()
  expect(view.saveCertificate).toHaveBeenCalledOnce()
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(student.value).toBe('小星')
  expect(view.submit).not.toHaveBeenCalled()
})

it('shares the same verified URL in the QR code, external link and clipboard without another request', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const view = mount(publish)
  view.update({ action: { kind: 'share', publication } })
  expect(document.activeElement).toBe(button('复制链接'))
  const link = screen.getByRole('link', { name: '打开作品' })
  expect(link.getAttribute('href')).toBe(publication.url)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  const qr = screen.getByRole('img', { name: '《星空地图》的作品二维码' })
  const reference = render(<QRCodeSVG value={publication.url} level="M" marginSize={4} />)
  const pattern = reference.container.querySelector('path:last-of-type')?.getAttribute('d')
  expect(pattern).toBeTruthy()
  expect(qr.querySelector('path:last-of-type')?.getAttribute('d')).toBe(pattern)
  fireEvent.click(button('复制链接'))
  expect(await screen.findByText('链接已复制')).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(publication.url)
  expect(view.submit).not.toHaveBeenCalled()
})

it('keeps the URL available for manual copying if clipboard access fails', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
  mount({ kind: 'share', publication })
  fireEvent.click(button('复制链接'))
  expect((await screen.findByRole('alert')).textContent).toBe(zh['publishDialog.copyFailed'])
  expect(screen.getByText(publication.url)).toBeTruthy()
})

it('explains local retention and directs users to refresh after an uncertain removal', () => {
  const view = mount({ kind: 'unpublish', publication })
  expect(screen.getByText(/无法打开《星空地图》。本地作品会保留/)).toBeTruthy()
  fireEvent.click(button('确认撤销'))
  expect(view.submit).toHaveBeenCalledOnce()
  view.update({ failure: 'unverified' })
  expect(screen.getByRole('alert').textContent).toContain('刷新「我的发布」')
  expect(screen.queryByRole('button', { name: '确认撤销' })).toBeNull()
  fireEvent.click(button('知道了'))
  expect(view.dismiss).toHaveBeenCalledOnce()
})
