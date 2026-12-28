/** Local studio saves are explicit and cannot replace an unseen work. */
import { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import WorkbenchWorks from '../src/index.ts'

const sessionId = 'student' as SessionId
const signal = new AbortController().signal
const html = '<!doctype html><html><head><!--dsh-studio-v1--><title>小兔</title></head><body>Hi!</body></html>'
const request = { sessionId, folder: '小兔', html }

function studioPage(bytes: number) {
  const page = '<!doctype html><html><head><title>小兔</title><!--dsh-studio-v1-->'
    + '<script type="application/json" id="dsh-studio-settings">{"sound":""}</script>'
    + '<!--/dsh-studio-v1--></head><body><h1 data-studio-title>小兔</h1>'
    + '<h1>原文</h1><h1 data-studio-title-extra>副标题</h1><h1 data-studio-title="">说明</h1></body></html>'
  return page.replace('"sound":""', () => '"sound":"' + 'a'.repeat(bytes - Buffer.byteLength(page)) + '"')
}

async function exercise(run: (root: string, service: WorkbenchWorks) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'youth-studio-'))
  const ctx = new Context()
  try {
    ctx.provide('workspaceFiles', { scopeOf: async () => ({ sessionId, workspaceRoot: root }) } as never)
    await ctx.plugin(WorkbenchWorks).await()
    await run(root, ctx.get('workbenchWorks') as WorkbenchWorks)
  } finally {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  }
}

test('saves to My projects and updates only the opened version, preserving other files', async () => {
  await exercise(async (root, service) => {
    const card = await service.saveStudio(request, signal)
    expect(card.title).toBe('小兔')
    const work = join(root, '作品', '小兔')
    expect(await readFile(card.entryPath, 'utf8')).toBe(html)
    await writeFile(join(work, 'game.js'), 'start()')
    const conflict = { code: 'workbench-works/studio-failed', details: { reason: 'conflict' } }
    await expect(service.saveStudio(request, signal)).rejects.toMatchObject(conflict)
    const edited = { ...request, original: html, html: html.replace('Hi!', 'Welcome!') }
    const results = await Promise.allSettled([service.saveStudio(edited, signal), service.saveStudio(edited, signal)])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    await expect(service.saveStudio(edited, signal)).rejects.toMatchObject(conflict)
    expect(await readFile(card.entryPath, 'utf8')).toBe(edited.html)
    expect((await readdir(work)).sort()).toEqual(['game.js', 'index.html'])
    expect(await readFile(join(work, 'game.js'), 'utf8')).toBe('start()')
  })
})

test('renames both titles of a large saved studio work, preserving its media and other headings', async () => {
  await exercise(async (_root, service) => {
    const page = studioPage(1536 * 1024)
    const first = await service.saveStudio({ ...request, html: page }, signal)
    const name = '小兔 $& 森林'
    const renamed = await service.rename({ sessionId, folder: first.folder, name }, signal)
    expect(renamed).toMatchObject({ folder: name, title: name })
    const written = await readFile(renamed.entryPath, 'utf8')
    expect(written).toBe(page.replaceAll('小兔', () => '小兔 $&amp; 森林'))
    expect((await service.list({ sessionId }, signal)).works[0]?.title).toBe(name)
    const update = { sessionId, folder: name, original: written, html: written.replace('原文', '新的原文') }
    expect((await service.saveStudio(update, signal)).title).toBe(name)
  })
})

test('keeps a full 2 MiB studio page editable and refuses an oversized name before moving anything', async () => {
  await exercise(async (_root, service) => {
    const page = studioPage(2 * 1024 * 1024)
    const first = await service.saveStudio({ ...request, html: page }, signal)
    await expect(service.rename({ sessionId, folder: first.folder, name: '更长的名字' }, signal))
      .rejects.toMatchObject({ code: 'workbench-works/invalid-name' })
    expect(await readFile(first.entryPath, 'utf8')).toBe(page)
    const renamed = await service.rename({ sessionId, folder: first.folder, name: '小猫' }, signal)
    expect(renamed.title).toBe('小猫')
    expect(await readFile(renamed.entryPath, 'utf8')).toBe(page.replaceAll('小兔', '小猫'))
  })
})

test('keeps ordinary headings and the existing ordinary title rewrite limit', async () => {
  await exercise(async (root, service) => {
    for (const folder of ['small', 'large']) {
      const work = join(root, '作品', folder)
      await mkdir(work, { recursive: true })
      const content = '<title>原标题</title><h1 data-studio-title>正文</h1>' + (folder === 'large' ? ' '.repeat(1024 * 1024) : '')
      await writeFile(join(work, 'index.html'), content)
      const renamed = await service.rename({ sessionId, folder, name: folder + '-updated' }, signal)
      expect(await readFile(renamed.entryPath, 'utf8')).toBe(folder === 'large' ? content : content.replace('原标题', renamed.folder))
    }
  })
})

test('rejects an unsafe folder, an oversized page and a linked entry before replacing anything', async () => {
  await exercise(async (root, service) => {
    const work = join(root, '作品', '小兔')
    await mkdir(work, { recursive: true })
    const outside = join(root, 'keep.html')
    await writeFile(outside, html)
    await symlink(outside, join(work, 'index.html'))
    const invalid = { code: 'workbench-works/studio-failed', details: { reason: 'invalid' } }
    for (const folder of ['../x', 'a/b', '.hidden', 'node_modules', ' ', 'x'.repeat(33)]) {
      await expect(service.saveStudio({ ...request, folder }, signal)).rejects.toMatchObject(invalid)
    }
    for (const content of ['', '<html>other</html>', html + '大'.repeat(700_000)]) {
      await expect(service.saveStudio({ ...request, html: content }, signal)).rejects.toMatchObject(invalid)
    }
    await expect(service.saveStudio({ ...request, original: html, html: html + 'x' }, signal)).rejects.toMatchObject(invalid)
    expect(await readFile(outside, 'utf8')).toBe(html)
  })
})
