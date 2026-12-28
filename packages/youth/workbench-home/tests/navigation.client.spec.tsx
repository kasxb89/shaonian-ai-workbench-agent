// @vitest-environment jsdom
/** The workbench sidebar reuses the original project browser and compact controls. */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { WorkbenchCreate, WorkbenchNavigation } from '../src/client/WorkbenchBrand.tsx'
import { zh } from '../src/client/locales.ts'
import type { PublicationState } from '../src/client/publication-store.ts'
import type { WorkCard } from '../src/client/works-store.ts'

vi.mock('../src/client/creation-certificate.ts', () => ({ drawCreationCertificate: vi.fn() }))

afterEach(cleanup)

const labels = new Map(Object.entries(zh))
const t = (key: string, params?: Record<string, unknown>) =>
  (labels.get(key) ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(params?.[name]))
const button = (name: string) => screen.getByRole('button', { name })
const projects: WorkCard[] = [
  { folder: 'map', title: '星空地图', entryPath: '/works/map/index.html', updatedAt: 1, fileCount: 2, favorite: false },
  { folder: 'story', title: '森林故事', entryPath: '/works/story/index.html', updatedAt: 2, fileCount: 3, favorite: false },
]

function mountNavigation(
  wide = true, canCreate = true, works: WorkCard[] = [], publications: Partial<PublicationState> = {}, hasSession = true,
) {
  const actions = {
    closeDrawer: vi.fn(),
    onHome: vi.fn(),
    onDirections: vi.fn(),
    refreshWorks: vi.fn(),
    readPreviewFile: vi.fn().mockResolvedValue(undefined),
    saveStudio: vi.fn().mockResolvedValue('failed'),
    studioDraft: vi.fn().mockReturnValue(true),
    watchWork: vi.fn().mockResolvedValue(undefined),
    saveCertificate: vi.fn(),
    runWork: vi.fn(),
    continueWork: vi.fn(),
    renameWork: vi.fn().mockResolvedValue(null),
    removeWork: vi.fn().mockResolvedValue(null),
    toggleWorkFavorite: vi.fn(),
    publicationActions: { publish: vi.fn(), refresh: vi.fn(), show: vi.fn(), dismiss: vi.fn(), submit: vi.fn() },
  }
  render(
    <>
      <WorkbenchNavigation
        t={t}
        wide={wide}
        {...actions}
        useRemoteAccess={() => canCreate}
        useDirections={select => select(false)}
        useInteractivePreview={select => select(false)}
        usePanelInfo={select => select({ activePanelId: null })}
        useWorks={select => select({ phase: 'ready', sessionId: hasSession ? 'session-1' as never : undefined, works })}
        usePublications={select => select({ phase: 'ready', items: [], error: null, action: null, busy: false, failure: null, ...publications })}
      >
        <button type="button">Saved project</button>
        <div role="treeitem" aria-selected="true" tabIndex={0} onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') event.preventDefault()
        }}>
          <span>Current session</span>
          <button type="button">Session menu</button>
        </div>
      </WorkbenchNavigation>
    </>,
  )
  return actions
}

it('offers a workspace before creating a draft that would be lost on session selection', () => {
  mountNavigation(true, true, [], {}, false)
  fireEvent.click(button(zh['studio.title']))
  expect(screen.getByText(zh['studio.noSession'])).toBeTruthy()
  expect(button('Saved project')).toBeTruthy()
  expect(screen.queryByTitle(zh['studio.stage'])).toBeNull()
})

it('distinguishes examples from projects and retains the workspace browser while navigating', () => {
  const actions = mountNavigation()
  expect(screen.getByText('少年 AI 工作台')).toBeTruthy()
  expect(button('工作台').getAttribute('aria-current')).toBe('page')
  expect(screen.queryByRole('region', { name: '示例作品' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Saved project' })).toBeNull()
  fireEvent.click(button('我的作品'))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(1)
  expect(actions.closeDrawer).not.toHaveBeenCalled()
  expect(screen.getByRole('tablist', { name: '我的作品视图' })).toBeTruthy()
  expect(screen.getByRole('tab', { name: '作品' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.queryByRole('button', { name: 'Saved project' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  const project = button('Saved project')
  fireEvent.click(screen.getByRole('tab', { name: '作品' }))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  expect(screen.queryByRole('region', { name: '示例作品' })).toBeNull()
  fireEvent.click(button('工作台'))
  expect(actions.onHome).toHaveBeenCalledOnce()
  expect(actions.closeDrawer).toHaveBeenCalledOnce()
  fireEvent.click(button('我的作品'))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(3)
  fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  expect(button('Saved project')).toBe(project)
  fireEvent.click(button('全部方向'))
  expect(actions.onDirections).toHaveBeenCalledOnce()
  expect(actions.closeDrawer).toHaveBeenCalledTimes(2)
})

it('leaves projects inactive when the interactive preview preference is off', async () => {
  const actions = mountNavigation(true, true, projects)
  fireEvent.click(button('我的作品'))
  await Promise.resolve()
  expect(document.querySelector('canvas,iframe')).toBeNull()
  expect(actions.readPreviewFile).not.toHaveBeenCalled()
  expect(actions.watchWork).not.toHaveBeenCalled()
  fireEvent.click(button('运行作品 星空地图'))
  expect(actions.runWork).toHaveBeenCalledWith(projects[0])
})

it('switches between the publication list and local works without leaving the workspace', () => {
  const actions = mountNavigation()
  fireEvent.click(button('我的发布'))
  expect(button('我的发布').getAttribute('aria-current')).toBe('page')
  expect(actions.publicationActions.refresh).toHaveBeenCalledOnce()
  expect(screen.getByText('还没发布过作品')).toBeTruthy()
  expect(screen.getByText(zh['certificate.noProject'])).toBeTruthy()
  expect(button('发布并生成证书').hasAttribute('disabled')).toBe(true)
  expect(screen.queryByRole('tablist')).toBeNull()
  fireEvent.click(button('刷新发布列表'))
  expect(actions.publicationActions.refresh).toHaveBeenCalledTimes(2)
  fireEvent.click(button('去我的作品'))
  expect(actions.refreshWorks).toHaveBeenCalledTimes(3)
  expect(button('我的发布').getAttribute('aria-expanded')).toBe('false')
  expect(button('我的作品').getAttribute('aria-current')).toBe('page')
  fireEvent.click(button('我的发布'))
  fireEvent.click(button('我的作品'))
  expect(screen.getByRole('tablist')).toBeTruthy()
})

it('preselects the chosen local project and requires both fields and starts publishing in one click', () => {
  const { publicationActions } = mountNavigation(true, true, projects)
  fireEvent.click(button('我的作品'))
  fireEvent.click(button('发布作品 森林故事'))
  expect(button('我的发布').getAttribute('aria-current')).toBe('page')
  const project = screen.getByRole<HTMLSelectElement>('combobox', { name: '要发布的作品' })
  const student = screen.getByRole<HTMLInputElement>('textbox', { name: '孩子姓名' })
  const title = screen.getByRole<HTMLInputElement>('textbox', { name: '作品名称' })
  const publish = button('发布并生成证书')
  expect(project.value).toBe('story')
  expect(title.value).toBe('森林故事')
  expect(student.value).toBe('')
  expect(publish.hasAttribute('disabled')).toBe(true)
  fireEvent.change(student, { target: { value: '   ' } })
  expect(publish.hasAttribute('disabled')).toBe(true)
  fireEvent.change(student, { target: { value: ' 小禾 ' } })
  fireEvent.change(title, { target: { value: '   ' } })
  expect(publish.hasAttribute('disabled')).toBe(true)
  fireEvent.change(title, { target: { value: ' 云朵旅行 ' } })
  expect(publicationActions.publish).not.toHaveBeenCalled()
  expect(publish.hasAttribute('disabled')).toBe(true)
  fireEvent.load(screen.getByAltText(''))
  fireEvent.click(publish)
  expect(publicationActions.publish).toHaveBeenCalledWith({
    kind: 'publish', folder: 'story', title: '森林故事', updating: false,
    certificate: { student: '小禾', title: '云朵旅行' },
  })
  expect(publicationActions.publish).toHaveBeenCalledOnce()
  expect(screen.getByText(/任何人都能扫码打开作品/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: '保存高清证书' })).toBeNull()
  fireEvent.change(project, { target: { value: 'map' } })
  expect(student.value).toBe('')
  expect(title.value).toBe('星空地图')
  expect(publish.hasAttribute('disabled')).toBe(true)
})

it('distinguishes a replacement by folder and can reopen a published certificate without a new upload', () => {
  const publication = {
    id: 'a'.repeat(32), folder: 'map', title: '旧地图', publishedAt: 1, fileCount: 2,
    url: 'https://projects.example.org/p/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/',
  }
  const { publicationActions } = mountNavigation(true, true, projects, { items: [publication] })
  fireEvent.click(button('我的发布'))
  fireEvent.load(screen.getByAltText(''))
  fireEvent.change(screen.getByRole('textbox', { name: '孩子姓名' }), { target: { value: '小米' } })
  fireEvent.click(button('发布并生成证书'))
  expect(publicationActions.publish).toHaveBeenCalledWith({
    kind: 'publish', folder: 'map', title: '星空地图', updating: true,
    certificate: { student: '小米', title: '星空地图' },
  })
  fireEvent.click(button('证书与二维码'))
  expect(publicationActions.show).toHaveBeenLastCalledWith({ kind: 'share', publication })
  expect(publicationActions.submit).not.toHaveBeenCalled()
})

it('keeps the form visible without offering a public link when the server is not configured', () => {
  const { publicationActions } = mountNavigation(true, true, projects, { phase: 'error', error: 'unconfigured' })
  fireEvent.click(button('我的发布'))
  fireEvent.change(screen.getByRole('textbox', { name: '孩子姓名' }), { target: { value: '小禾' } })
  expect(screen.getByRole('alert').textContent).toBe(zh['publication.error.unconfigured'])
  expect(button('发布并生成证书').hasAttribute('disabled')).toBe(true)
  expect(screen.queryByRole('link', { name: '打开作品' })).toBeNull()
  expect(publicationActions.publish).not.toHaveBeenCalled()
})

it('leaves the library when starting a new project', () => {
  const actions = mountNavigation()
  fireEvent.click(button('我的作品'))
  fireEvent.click(button('新创作'))
  expect(actions.onHome).toHaveBeenCalledOnce()
  expect(button('我的作品').getAttribute('aria-expanded')).toBe('false')
})

it('returns to the current session on click and keyboard activation but leaves its menu open', () => {
  mountNavigation()
  for (const key of ['click', 'Enter', ' ']) {
    fireEvent.click(button('我的作品'))
    fireEvent.click(screen.getByRole('tab', { name: '会话' }))
    fireEvent.click(button('Session menu'))
    fireEvent.keyDown(screen.getByRole('treeitem'), { key: 'ArrowDown' })
    expect(button('我的作品').getAttribute('aria-expanded')).toBe('true')
    if (key === 'click') fireEvent.click(screen.getByText('Current session'))
    else fireEvent.keyDown(screen.getByRole('treeitem'), { key })
    expect(button('我的作品').getAttribute('aria-expanded')).toBe('false')
  }
})

it.each([[false, true], [true, false]])('keeps projects reachable for wide=%s and create access=%s', (wide, allowed) => {
  mountNavigation(wide, allowed)
  if (wide) {
    expect(screen.queryByRole('button', { name: '工作台' })).toBeNull()
    fireEvent.click(button('我的作品'))
    fireEvent.click(screen.getByRole('tab', { name: '会话' }))
  }
  expect(button('Saved project')).toBeTruthy()
  if (!wide) expect(screen.queryByRole('navigation')).toBeNull()
})

it('opens the conversation home for a new creation and keeps the original rail shortcut', () => {
  const onHome = vi.fn()
  const row = (wide: boolean) => (
    <WorkbenchCreate wide={wide} t={t} onHome={onHome}>
      <button type="button">New session</button>
    </WorkbenchCreate>
  )
  const view = render(row(true))
  fireEvent.click(button('新创作'))
  expect(onHome).toHaveBeenCalledOnce()
  view.rerender(row(false))
  expect(button('New session')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '新创作' })).toBeNull()
})
