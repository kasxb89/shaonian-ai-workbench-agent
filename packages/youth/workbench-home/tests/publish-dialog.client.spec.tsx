// @vitest-environment jsdom
/** Public changes require confirmation, and a successful result shares one URL. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QRCodeSVG } from 'qrcode.react'
import type { WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import { PublishDialog, type PublishDialogProps } from '../src/client/PublishDialog.tsx'
import { zh } from '../src/client/locales.ts'

afterEach(() => {
  cleanup()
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
const publish = { kind: 'publish', title: publication.title, folder: publication.folder, updating: false } as const
const button = (name: string) => screen.getByRole('button', { name })

function mount(action: PublishDialogProps['action']) {
  const props = { action, t, busy: false, failure: null, submit: vi.fn(), dismiss: vi.fn() }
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
  fireEvent.click(button('确认更新'))
  expect(view.submit).toHaveBeenCalledOnce()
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
