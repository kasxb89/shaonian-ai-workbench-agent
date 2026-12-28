/** The works gallery Host service lists, renames, removes works and imports starter examples under the Session workspace. */
import { link, mkdtemp, mkdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { afterEach, expect, test, vi } from 'vitest'
import WorkbenchWorks from '../src/index.ts'

const SESSION = 'session-1' as SessionId
const cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function fixture(options: { scope?: boolean } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'workbench-works-'))
  const ctx = new Context()
  const scopeOf = vi.fn(async (sessionId: SessionId) =>
    options.scope === false ? undefined : { sessionId, workspaceRoot: root })
  ctx.provide('workspaceFiles', { scopeOf } as never)
  await ctx.plugin(WorkbenchWorks).await()
  const service = ctx.get('workbenchWorks') as WorkbenchWorks
  cleanups.push(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  return { root, ctx, service, scopeOf }
}

async function seedWork(root: string, folder: string, title: string, extra: Record<string, string> = {}) {
  const directory = join(root, '作品', folder)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'index.html'), `<!doctype html><html><head><title>${title}</title></head><body></body></html>`, 'utf8')
  for (const [name, content] of Object.entries(extra)) await writeFile(join(directory, name), content, 'utf8')
  return directory
}

const signal = new AbortController().signal

test('list returns no works before the works directory exists', async () => {
  const { root, service } = await fixture()
  await expect(service.list({ sessionId: SESSION }, signal)).resolves.toEqual({
    root,
    worksRoot: join(root, '作品'),
    works: [],
  })
})

test('list reports folders with an entry page, their titles, covers and files ordered by modification time', async () => {
  const { root, service } = await fixture()
  await seedWork(root, 'older', '月球&amp;冒险', { 'b.png': 'x', 'thumb-a.png': 'y', 'notes.txt': 'z' })
  await seedWork(root, 'newer', '没有封面', { 'readme.md': 'x' })
  await mkdir(join(root, '作品', 'empty', 'nested'), { recursive: true })
  await writeFile(join(root, '作品', 'loose.html'), '<title>x</title>', 'utf8')
  const oldTime = new Date('2026-01-01T00:00:00Z')
  await utimes(join(root, '作品', 'older'), oldTime, oldTime)
  await utimes(join(root, '作品', 'older', 'index.html'), oldTime, oldTime)
  const result = await service.list({ sessionId: SESSION }, signal)
  expect(result.works.map(work => work.folder)).toEqual(['newer', 'older'])
  const older = result.works[1]
  if (older === undefined) throw new Error('missing older work')
  expect(older.title).toBe('月球&冒险')
  expect(older.entryPath).toBe(join(root, '作品', 'older', 'index.html'))
  expect(older.coverPath).toBe(join(root, '作品', 'older', 'thumb-a.png'))
  expect(older.fileCount).toBe(4)
  expect(older.updatedAt).toBe(oldTime.getTime())
  expect(result.works[0]?.coverPath).toBeUndefined()
})

test('list fails with no-workspace when the Session has no workspace root', async () => {
  const { service } = await fixture({ scope: false })
  await expect(service.list({ sessionId: SESSION }, signal)).rejects.toMatchObject({ code: 'workbench-works/no-workspace' })
})

test('list selects explicit fallback names and skips artwork and exported certificates', async () => {
  const { root, service } = await fixture()
  await seedWork(root, 'game', 'game', {
    'background.png': 'art', 'coverage.svg': 'report', 'thumbs.jpg': 'art',
    '首作纪念证书-《星空》.png': 'private', 'Certificate-of-Creation-Stars.png': 'private',
  })
  const covers = ['封面.png', '预览图-1.JPG', '截图2.webp', '缩略图.jpg', 'Preview.css.png', 'screenshot-2.png', 'thumbnail.gif']
  for (const name of covers) await seedWork(root, name, name, { [name]: 'art', 'avatar.png': 'sprite' })
  const result = await service.list({ sessionId: SESSION }, signal)
  const chosen = new Map(result.works.map(work => [work.folder, work.coverPath]))
  expect(chosen.size).toBe(covers.length + 1)
  expect(chosen.get('game')).toBeUndefined()
  for (const name of covers) expect(chosen.get(name)).toBe(join(root, '作品', name, name))
})

test('previewFile returns current bytes of the selected work and accepts files up to 2 MiB', async () => {
  const { root, service, scopeOf } = await fixture()
  const work = await seedWork(root, 'alpha', '星空', { 'game.js': 'start()', 'score.mjs': 'export {}', 'style.css': 'body {}' })
  const read = (path: string) => service.previewFile({ sessionId: SESSION, folder: 'alpha', path }, signal)
  for (const path of ['index.html', 'game.js', 'score.mjs', 'style.css']) {
    const { data } = await read(path)
    expect(data).toBeInstanceOf(Uint8Array)
    expect(Buffer.from(data)).toEqual(await readFile(join(work, path)))
  }
  expect(scopeOf).toHaveBeenCalledWith(SESSION, signal)
  await writeFile(join(work, 'game.js'), 'again()')
  expect(new TextDecoder().decode((await read('game.js')).data)).toBe('again()')
  await mkdir(join(work, '素材'))
  const image = '素材/星 空.PNG'
  const limit = 2 * 1024 * 1024
  await writeFile(join(work, image), Buffer.alloc(limit, 255))
  const { data } = await read(image)
  expect(data.byteLength).toBe(limit)
  expect(data[limit - 1]).toBe(255)
  await writeFile(join(work, image), Buffer.alloc(limit + 1))
  await expect(read(image)).rejects.toMatchObject({ code: 'workbench-works/preview-failed', details: { reason: 'too-large' } })
})

test('previewFile excludes non-works, indirect paths, other pages and private files', async () => {
  const { root, service } = await fixture()
  await seedWork(root, 'alpha', 'alpha', {
    'notes.html': 'notes', 'data.json': '{}', '首作纪念证书-《星空》.png': 'private', 'vite.config.js': 'config',
    'private.js': 'const apiKey = "' + 'x'.repeat(20) + '"',
  })
  await seedWork(root, 'beta', 'beta', { 'other.js': 'b' })
  await mkdir(join(root, '作品', 'no-entry'))
  await writeFile(join(root, '作品', 'no-entry', 'game.js'), 'script')
  const read = (path: string, folder = 'alpha') => service.previewFile({ sessionId: SESSION, folder, path }, signal)
  const unsafe = { code: 'workbench-works/preview-failed', details: { reason: 'unsafe' } }
  for (const path of [
    '../beta/other.js', '/index.html', './index.html', '..\\beta\\other.js', '%2e%2e/beta/other.js', 'C:/index.html',
    'notes.html', 'data.json', '首作纪念证书-《星空》.png', 'vite.config.js', 'private.js', 'node_modules/lib/index.js',
  ]) await expect(read(path)).rejects.toMatchObject(unsafe)
  await expect(read('index.html', '../alpha')).rejects.toMatchObject(unsafe)
  await expect(read('game.js', 'no-entry')).rejects.toMatchObject({ details: { reason: 'missing' } })
  await expect(read('missing.png')).rejects.toMatchObject({ details: { reason: 'missing' } })
})

test('previewFile rejects linked works, directories and files', async () => {
  const { root, service } = await fixture()
  const work = await seedWork(root, 'alpha', 'alpha')
  const outside = await seedWork(root, 'other', 'other', { 'sprite.png': 'unrelated' })
  const read = (folder: string, path: string) => service.previewFile({ sessionId: SESSION, folder, path }, signal)
  const unsafe = { code: 'workbench-works/preview-failed', details: { reason: 'unsafe' } }
  const kind = process.platform === 'win32' ? 'junction' : 'dir'
  await symlink(outside, join(root, '作品', 'alias'), kind)
  await symlink(outside, join(work, 'linked'), kind)
  await expect(read('alias', 'index.html')).rejects.toMatchObject(unsafe)
  await expect(read('alpha', 'linked/sprite.png')).rejects.toMatchObject(unsafe)
  await link(join(outside, 'sprite.png'), join(work, 'hard.png'))
  await expect(read('alpha', 'hard.png')).rejects.toMatchObject(unsafe)
  if (process.platform !== 'win32') {
    await symlink(join(outside, 'index.html'), join(work, 'linked.js'))
    await expect(read('alpha', 'linked.js')).rejects.toMatchObject(unsafe)
  }
})

test('previewFile requires a session workspace and honors cancellation before accessing it', async () => {
  const { service, scopeOf } = await fixture({ scope: false })
  const request = { sessionId: SESSION, folder: 'alpha', path: 'index.html' }
  const stopped = AbortSignal.abort()
  await expect(service.previewFile(request, stopped)).rejects.toBe(stopped.reason)
  expect(scopeOf).not.toHaveBeenCalled()
  await expect(service.previewFile(request, signal)).rejects.toMatchObject({ code: 'workbench-works/no-workspace' })
})

test('rename moves the folder and rewrites the page title', async () => {
  const { root, service } = await fixture()
  const directory = await seedWork(root, 'alpha', '旧标题', { 'cover.png': 'x' })
  const renamed = await service.rename({ sessionId: SESSION, folder: 'alpha', name: '  火星 & 冒险  ' }, signal)
  expect(renamed.folder).toBe('火星 & 冒险')
  expect(renamed.title).toBe('火星 & 冒险')
  expect(renamed.coverPath).toBe(join(root, '作品', '火星 & 冒险', 'cover.png'))
  const html = await readFile(join(root, '作品', '火星 & 冒险', 'index.html'), 'utf8')
  expect(html).toContain('<title>火星 &amp; 冒险</title>')
  await expect(stat(directory)).rejects.toMatchObject({ code: 'ENOENT' })
})

test('rename allows a case-only change and rejects invalid, taken or missing names', async () => {
  const { root, service } = await fixture()
  await seedWork(root, 'Alpha', 'Alpha')
  await seedWork(root, 'beta', 'Beta')
  const cased = await service.rename({ sessionId: SESSION, folder: 'Alpha', name: 'alpha' }, signal)
  expect(cased.folder).toBe('alpha')
  await expect(service.rename({ sessionId: SESSION, folder: 'alpha', name: 'beta' }, signal))
    .rejects.toMatchObject({ code: 'workbench-works/name-taken' })
  for (const name of ['', '..', 'a/b', 'a:b', 'a<b', 'x'.repeat(33)]) {
    await expect(service.rename({ sessionId: SESSION, folder: 'alpha', name }, signal))
      .rejects.toMatchObject({ code: 'workbench-works/invalid-name' })
  }
  await expect(service.rename({ sessionId: SESSION, folder: 'missing', name: 'gamma' }, signal))
    .rejects.toMatchObject({ code: 'workbench-works/not-found' })
  await expect(service.rename({ sessionId: SESSION, folder: '../alpha', name: 'gamma' }, signal))
    .rejects.toMatchObject({ code: 'workbench-works/not-found' })
})

test('delete removes a work folder and refuses non-works', async () => {
  const { root, service } = await fixture()
  const directory = await seedWork(root, 'doomed', 'Doomed', { 'app.js': 'x' })
  await service.delete({ sessionId: SESSION, folder: 'doomed' }, signal)
  await expect(stat(directory)).rejects.toMatchObject({ code: 'ENOENT' })
  await expect(service.delete({ sessionId: SESSION, folder: 'doomed' }, signal))
    .rejects.toMatchObject({ code: 'workbench-works/not-found' })
})

test('importExample writes a starter copy once and rejects unknown examples', async () => {
  const { root, service } = await fixture()
  const result = await service.importExample({ sessionId: SESSION, example: 'moon' }, signal)
  expect(result).toEqual({ path: '示例/moon/index.html' })
  const entry = join(root, '示例', 'moon', 'index.html')
  const written = await readFile(entry, 'utf8')
  expect(written).toContain('<title>')
  await writeFile(entry, 'modified by student', 'utf8')
  await service.importExample({ sessionId: SESSION, example: 'moon' }, signal)
  await expect(readFile(entry, 'utf8')).resolves.toBe('modified by student')
  await expect(service.importExample({ sessionId: SESSION, example: 'toString' }, signal))
    .rejects.toMatchObject({ code: 'workbench-works/unknown-example' })
})
