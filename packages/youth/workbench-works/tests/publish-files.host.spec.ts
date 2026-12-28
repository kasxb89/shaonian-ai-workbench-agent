/** Work snapshots exclude local configuration and cannot leave the selected work. */
import { link, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import {
  collectPublishFiles, mimeForPublishPath, PublishFilesError, validatePublishFiles, type PublishLimits,
} from '../src/publish-files.ts'

const limits = { maxBytes: 4096, maxFiles: 10 }
const signal = new AbortController().signal
const folder = '校园地图'
const page = '<title>校园地图</title>'

function asset(path: string, data: string | Buffer = 'demo') {
  return { path, base64: Buffer.from(data).toString('base64') }
}

const index = asset('index.html', page)

async function fixture() {
  const workspace = await mkdtemp(join(tmpdir(), 'publish-files-'))
  const root = join(workspace, '作品')
  const current = join(root, folder)
  const seed = async (path: string, content: string | Buffer) => {
    await mkdir(join(current, path, '..'), { recursive: true })
    await writeFile(join(current, path), content)
  }
  const collect = (bounds: PublishLimits = limits) => collectPublishFiles(root, folder, bounds, signal)
  const close = () => rm(workspace, { recursive: true, force: true })
  return { workspace, root, current, seed, collect, close }
}

test('collects only supported files in the selected work, including nested binary and multilingual paths', async ({ onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  const image = Buffer.from([0, 255, 0, 254])
  await work.seed('index.html', page)
  await work.seed('插图/教学楼 1.PNG', image)
  await work.seed('vendor/player.mjs', 'play()')
  for (const path of [
    '.env', '.git/config.json', 'node_modules/abc/index.js', '.site.json', 'private.pem', 'vite.config.js',
    'package.json', 'package-lock.json', 'tsconfig.node.json', 'app.js.map', 'service-account.json', 'credentials.json',
  ]) await work.seed(path, 'ignored')
  await mkdir(join(work.root, '另一个作品'))
  await writeFile(join(work.root, '另一个作品', 'index.html'), 'unrelated')
  const files = await work.collect({ maxFiles: 3, maxBytes: Buffer.byteLength(page) + image.length + 6 })
  expect(files).toHaveLength(3)
  expect(files).toEqual(expect.arrayContaining([index, asset('插图/教学楼 1.PNG', image), asset('vendor/player.mjs', 'play()')]))
  expect(validatePublishFiles(JSON.parse(JSON.stringify(files)), limits)).toEqual(files)
  expect(mimeForPublishPath('插图/教学楼 1.PNG')).toBe('image/png')
  expect(mimeForPublishPath('vendor/player.mjs')).toBe('text/javascript')
  expect(mimeForPublishPath('data.json')).toBe('application/json')
})

test('omits exported certificates and numbered copies without excluding ordinary artwork', async ({ onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  await work.seed('index.html', page)
  for (const path of [
    '首作纪念证书-《星空地图》.png', '首作纪念证书-《星空地图》 (1).PNG', '证书/首作纪念证书-《星空地图》(2).png',
    '首作纪念证书-《任务 #1》.png', '首作纪念证书-《星空地图》 2.png', '首作纪念证书-《星空地图》 copy 2.png',
    '首作纪念证书-《星空地图》 - 副本.png', 'Certificate-of-Creation-My map.png', 'assets/Certificate-of-Creation-My map (12).png',
  ]) {
    await work.seed(path, 'private')
    expect(mimeForPublishPath(path)).toBeUndefined()
    expect(() => validatePublishFiles([index, asset(path)], limits)).toThrow(PublishFilesError)
  }
  const artwork = ['首作纪念证书.png', '首作纪念证书-《星空地图》-背景.png', 'Certificate-Map.png', 'assets/Map (1).png']
  for (const path of artwork) await work.seed(path, 'picture')
  const files = await work.collect({ ...limits, maxFiles: artwork.length + 1 })
  expect(files.map(file => file.path).sort()).toEqual(['index.html', ...artwork].sort())
})

test('propagates cancellation before touching the filesystem', async () => {
  const stopped = new AbortController()
  stopped.abort()
  await expect(collectPublishFiles('unused', folder, limits, stopped.signal)).rejects.toBe(stopped.signal.reason)
})

test('requires a non-empty entry file at the root', async ({ onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  await expect(work.collect()).rejects.toMatchObject({ reason: 'missing' })
  await work.seed('more/index.html', page)
  await work.seed('index.html', '')
  await expect(work.collect()).rejects.toMatchObject({ reason: 'missing' })
  expect(() => validatePublishFiles([], limits)).toThrow(expect.objectContaining({ reason: 'missing' }))
})

test('limits the sum of byte lengths, counting raw Unicode bytes and empty files', async ({ onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  await work.seed('index.html', '图')
  await work.seed('app.js', '1')
  await work.seed('empty.css', '')
  const files = await work.collect({ maxFiles: 3, maxBytes: 4 })
  expect(validatePublishFiles(files, { maxFiles: 3, maxBytes: 4 })).toEqual(files)
  for (const bounds of [{ maxBytes: 3, maxFiles: 3 }, { maxBytes: 4, maxFiles: 2 }]) {
    await expect(work.collect(bounds)).rejects.toMatchObject({ reason: 'too-large' })
    expect(() => validatePublishFiles(files, bounds)).toThrow(expect.objectContaining({ reason: 'too-large' }))
  }
})

test.each(['../another', '..', '.', 'a\\b', '/another', 'C:another', 'NUL', 'folder.', 'folder '])(
  'refuses nonportable and indirect work folder %s', async (name) => {
    await expect(collectPublishFiles('unused', name, limits, signal)).rejects.toMatchObject({ reason: 'unsafe' })
  },
)

test.for(['works', 'work', 'nested'] as const)('rejects a directory link at %s', async (where, { onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  const external = join(work.workspace, 'other')
  const positions = { works: work.root, work: work.current, nested: join(work.current, 'linked') }
  const destination = positions[where]
  await mkdir(external)
  await writeFile(join(external, 'index.html'), page)
  await mkdir(join(destination, '..'), { recursive: true })
  if (where === 'nested') await work.seed('index.html', page)
  await symlink(external, destination, process.platform === 'win32' ? 'junction' : 'dir')
  await expect(work.collect()).rejects.toMatchObject({ reason: 'unsafe' })
})

test('rejects hard links and excessive nesting', async ({ onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  await work.seed('index.html', page)
  await link(join(work.current, 'index.html'), join(work.current, 'linked.txt'))
  await expect(work.collect()).rejects.toMatchObject({ reason: 'unsafe' })
  await rm(join(work.current, 'linked.txt'))
  await work.seed('a/'.repeat(16) + 'app.js', 'demo')
  await expect(work.collect()).rejects.toMatchObject({ reason: 'unsafe' })
})

test.each([
  '../page.js', '/image.png', 'asset//icon.ico', 'asset/./icon.png', '.hidden/photo.jpg', 'C:\\windows\\a.js',
  'index.html:stream.css', 'bad%2fpath.js', 'NUL.json', 'CON/file.js', 'node_modules/pkg/index.js',
  'dev.config.mjs', 'tsconfig.json', 'secret.json', 'public.pem', 'a/'.repeat(16) + 'app.js',
  '山'.repeat(85) + '.png', '12345678/'.repeat(12) + 'a'.repeat(256) + '.css',
])('refuses excluded upload path %s', (path) => {
  expect(mimeForPublishPath(path)).toBeUndefined()
  expect(() => validatePublishFiles([index, asset(path)], limits)).toThrow(PublishFilesError)
})

test('rejects duplicates, aliases, file-directory conflicts and malformed base64', () => {
  const malformed: unknown[] = [
    2, null, {}, [index, null], [index, index], [index, asset('INDEX.HTML')], [{ ...index, mode: 755 }],
    [index, asset('app.js'), asset('app.js/data.json')], [index, asset('app.js/data.json'), asset('app.js')],
    [index, asset('Résumé.jpg'), asset('Re\u0301sume\u0301.jpg')], [index, asset('A/x.js'), asset('a/y.js')],
    [{ path: 'index.html', base64: 'YQ' }], [{ path: 'index.html', base64: 'YQ=!' }],
    [{ path: 'index.html', base64: 'YR==' }], [{ path: 'index.html', base64: 123 }],
  ]
  for (const value of malformed) {
    expect(() => validatePublishFiles(value, limits)).toThrow(expect.objectContaining({ reason: 'unsafe' }))
  }
})

test('rejects obvious private material without displaying source bytes', async ({ onTestFinished }) => {
  const work = await fixture()
  onTestFinished(work.close)
  await work.seed('index.html', page)
  for (const content of [
    '-----BEGIN ' + 'RSA PRIVATE KEY-----',
    'sk-' + '0'.repeat(32),
    'const apiKey = "' + 'x'.repeat(19) + '"',
    JSON.stringify({ access_token: 'y'.repeat(24) }),
  ]) {
    await work.seed('main.js', content)
    await expect(work.collect()).rejects.toMatchObject({
      code: 'workbench-works/publish-failed', details: { reason: 'unsafe' }, reason: 'unsafe',
    })
    expect(() => validatePublishFiles([index, asset('main.js', content)], limits)).toThrow('Work cannot be published')
  }
})
