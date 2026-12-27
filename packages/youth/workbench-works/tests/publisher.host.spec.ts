/** Exercise the Host's publication protocol against a temporary loopback server. */
import { once } from 'node:events'
import { createServer, type ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { Publisher, type PublisherConfig } from '../src/publisher.ts'
import type { PublicationFailure, WorkPublication } from '../src/types.ts'

const config: PublisherConfig = {
  publishOrigin: 'https://publish.example.invalid',
  publishToken: 't'.repeat(48),
  publishTimeoutMs: 3_000,
  publishMaxFiles: 8,
  publishMaxBytes: 4096,
}
const root = resolve('private-workspace')
const files = [{ path: 'index.html', base64: Buffer.from('<title>星图</title>').toString('base64') }]
const id = 'a123'.repeat(8)
const folder = '星图'
const title = '🌟'.repeat(256)
const signal = new AbortController().signal

function failed(reason: PublicationFailure) {
  return { code: 'workbench-works/publish-failed', details: { reason } }
}

function json(response: ServerResponse, value: unknown) {
  response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value))
}

async function fixture(respond: (response: ServerResponse, item: WorkPublication) => void, timeout = config.publishTimeoutMs) {
  const requests: { method: string; path: string; auth: string | undefined; body: string }[] = []
  const server = createServer((request, response) => {
    let body = ''
    request.setEncoding('utf8')
    request.on('data', (chunk: string) => { body += chunk })
    request.on('end', () => {
      requests.push({ method: request.method ?? '', path: request.url ?? '', auth: request.headers.authorization, body })
      respond(response, item)
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected a loopback listener')
  const publishOrigin = 'http://127.0.0.1:' + String(address.port)
  const item = { id, folder, title, url: publishOrigin + '/p/' + id + '/', publishedAt: 1720000000000, fileCount: 1 }
  const publisher = new Publisher({ ...config, publishOrigin, publishTimeoutMs: timeout })
  const publish = () => publisher.publish(root, folder, title + 'truncated', files, signal)
  const close = async () => {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
  return { requests, item, publisher, publish, close }
}

test('rejects incomplete settings, credentials in URLs and non-HTTPS remote origins without disclosing tokens', () => {
  for (const publishOrigin of [
    '', 'http://publish.example.invalid', 'http://localhost:1234', 'http://127.0.0.1', 'http://127.0.0.1:0',
    'https://example.invalid/path/..', 'https://example.invalid?', 'https://example.invalid#',
    'https://' + config.publishToken + '@example.invalid', 'https://example.invalid:' + config.publishToken,
  ]) {
    const create = () => new Publisher({ ...config, publishOrigin })
    expect(create).toThrow(expect.objectContaining(failed('unconfigured')))
    expect(create).not.toThrow(config.publishToken)
  }
  for (const publishToken of ['', 'x'.repeat(31), config.publishToken + '\n', config.publishToken + ' ', '🌟'.repeat(40)]) {
    expect(() => new Publisher({ ...config, publishToken })).toThrow(expect.objectContaining(failed('unconfigured')))
  }
  expect(JSON.stringify(new Publisher(config))).not.toContain(config.publishToken)
})

test('allows the workbench to load without credentials and reports disabled actions', async () => {
  const publisher = new Publisher({ ...config, publishOrigin: '', publishToken: '' })
  await expect(publisher.list(root, signal)).rejects.toMatchObject(failed('unconfigured'))
  await expect(publisher.publish(root, folder, title, files, signal)).rejects.toMatchObject(failed('unconfigured'))
  await expect(publisher.unpublish(root, id, signal)).rejects.toMatchObject(failed('unconfigured'))
})

test('scopes admin calls to one workspace, verifies public HTML anonymously and confirms withdrawal', async ({ onTestFinished }) => {
  const api = await fixture((response, item) => {
    if (response.req.method === 'POST') json(response, item)
    else if (response.req.method === 'GET') json(response, { items: [item] })
    else if (response.req.method === 'HEAD') response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end()
    else response.writeHead(204).end()
  })
  onTestFinished(api.close)
  await expect(api.publish()).resolves.toEqual(api.item)
  await expect(api.publisher.list(resolve(root, '.'), signal)).resolves.toEqual([api.item])
  await api.publisher.unpublish(root, id, signal)
  await api.publisher.list(resolve(root, 'other'), signal)
  const [post, head, get, remove, other] = api.requests
  expect.assert(post && head && get && remove && other)
  const auth = 'Bearer ' + config.publishToken
  const path = post.path
  expect(path).toMatch(/^\/v1\/workspaces\/[a-f0-9]{64}\/publications$/)
  expect(post).toMatchObject({ method: 'POST', auth })
  expect(JSON.parse(post.body)).toEqual({ folder, title, files })
  expect(head).toEqual({ method: 'HEAD', path: '/p/' + id + '/', auth: undefined, body: '' })
  expect(get).toEqual({ method: 'GET', path, auth, body: '' })
  expect(remove).toEqual({ method: 'DELETE', path: path + '/' + id, auth, body: '' })
  expect(other.path).not.toBe(path)
  expect(JSON.stringify(api.requests)).not.toContain('private-workspace')
})

test('rejects invalid metadata, duplicate records, and mismatched upload acknowledgements before following URLs', async ({ onTestFinished }) => {
  let patch: Partial<WorkPublication> = {}
  let duplicate = false
  const api = await fixture((response, item) => {
    const row = { ...item, ...patch }
    json(response, response.req.method === 'GET' ? { items: duplicate ? [row, row] : [row] } : row)
  })
  onTestFinished(api.close)
  for (patch of [
    { id: id.toUpperCase() }, { url: 'https://other.invalid/p/' + id + '/' }, { url: api.item.url + '?preview' },
    { folder: '../other' }, { folder: 'CON' }, { title: '' }, { title: title + 'x' }, { fileCount: 0 }, { publishedAt: 1.5 },
  ]) {
    await expect(api.publisher.list(root, signal)).rejects.toMatchObject(failed('failed'))
    await expect(api.publish()).rejects.toMatchObject(failed('unverified'))
  }
  for (patch of [{ title: 'other' }, { folder: 'other' }, { fileCount: 2 }]) {
    await expect(api.publish()).rejects.toMatchObject(failed('unverified'))
  }
  duplicate = true
  await expect(api.publisher.list(root, signal)).rejects.toMatchObject(failed('failed'))
  await expect(api.publisher.unpublish(root, '../other', signal)).rejects.toMatchObject(failed('missing'))
  expect(api.requests.every(request => request.method === 'GET' || request.method === 'POST')).toBe(true)
})

test('refuses redirects, reports explicit service rejections and preserves uncertainty after writes', async ({ onTestFinished }) => {
  let status = 302
  const api = await fixture((response) => {
    response.writeHead(status, { Location: '/other' }).end('private diagnostic')
  })
  onTestFinished(api.close)
  await expect(api.publisher.list(root, signal)).rejects.toMatchObject(failed('failed'))
  await expect(api.publish()).rejects.toMatchObject(failed('unverified'))
  expect(api.requests).toHaveLength(2)
  for (const [code, reason] of [[401, 'unauthorized'], [403, 'unauthorized'], [413, 'too-large'], [422, 'unsafe'], [500, 'unverified']] as const) {
    status = code
    await expect(api.publish()).rejects.toMatchObject(failed(reason))
  }
  status = 200
  await expect(api.publisher.unpublish(root, id, signal)).rejects.toMatchObject(failed('unverified'))
})

test('bounds streamed metadata and rejects malformed JSON', async ({ onTestFinished }) => {
  let content = 'not json'
  const api = await fixture((response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.write(content)
    response.end()
  })
  onTestFinished(api.close)
  await expect(api.publisher.list(root, signal)).rejects.toMatchObject(failed('failed'))
  content = ' '.repeat(2 * 1024 * 1024) + '{"items":[]}'
  await expect(api.publisher.list(root, signal)).rejects.toMatchObject(failed('failed'))
})

test('withholds a link when the public page is missing, redirects or serves another format', async ({ onTestFinished }) => {
  let status = 404
  const api = await fixture((response, item) => {
    if (response.req.method === 'POST') json(response, item)
    else response.writeHead(status, { 'Content-Type': status === 200 ? 'application/json' : 'text/html', Location: '/other' }).end()
  })
  onTestFinished(api.close)
  for (status of [404, 302, 200]) await expect(api.publish()).rejects.toMatchObject(failed('unverified'))
  expect(api.requests).toHaveLength(6)
})

test('distinguishes cancelled reads from deadlines and uncertain write outcomes', async ({ onTestFinished }) => {
  const controller = new AbortController()
  const api = await fixture((response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' }).write('{')
    controller.abort()
  }, 150)
  onTestFinished(api.close)
  await expect(api.publisher.list(root, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  await expect(api.publisher.list(root, signal)).rejects.toMatchObject(failed('unreachable'))
  await expect(api.publish()).rejects.toMatchObject(failed('unverified'))
})
