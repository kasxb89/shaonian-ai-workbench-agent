/** The works gallery Host service lists, renames, removes works and imports starter examples under the Session workspace. */
import { mkdtemp, mkdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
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
