/** Host-only transport for the workbench publication service. */
import { createHash } from 'node:crypto'
import { hostname } from 'node:os'
import { resolve } from 'node:path'
import { RemoteError, remoteErrorOf } from '@deepseek-ai/dsh-typert-protocol'
import type { PublishFile } from './publish-files.ts'
import type { PublicationFailure, WorkPublication } from './types.ts'

/** Deployment endpoint, Host credential and budgets configured by the workbench plugin. */
export interface PublisherConfig {
  readonly publishOrigin: string
  readonly publishToken: string
  readonly publishTimeoutMs: number
  readonly publishMaxFiles: number
  readonly publishMaxBytes: number
}

const PUBLICATION_ID = /^[a-f0-9]{32}$/
/** Metadata responses never contain file bytes. Bound the decompressed JSON before parsing it. */
const MAX_METADATA_BYTES = 2 * 1024 * 1024
const MAX_TITLE_LENGTH = 256

function failure(reason: PublicationFailure, cause?: unknown) {
  return new RemoteError('workbench-works/publish-failed', 'The publication service could not complete this request', { reason }, { cause })
}

function originOf(origin: string, token: string): string {
  if (!origin && !token) return ''
  const url = URL.parse(origin)
  if (!url || !/^https?:\/\/[^\s\\/?#@]+\/?$/i.test(origin)
    || /[\u0000-\u001f\u007f]|:\/?$/.test(origin) || url.port === '0'
    || (url.protocol !== 'https:' && !/^http:\/\/127\.0\.0\.1:[0-9]+\/?$/.test(origin))
    || !/^[!-~]{32,}$/.test(token)) {
    throw failure('unconfigured')
  }
  return url.origin
}

function publication(value: unknown, origin: string, problem: PublicationFailure): WorkPublication {
  if (!value || typeof value !== 'object'
    || !('id' in value) || typeof value.id !== 'string' || !PUBLICATION_ID.test(value.id)
    || !('url' in value) || value.url !== origin + '/p/' + value.id + '/'
    || !('folder' in value) || typeof value.folder !== 'string' || !value.folder.isWellFormed()
    || !value.folder || Buffer.byteLength(value.folder) > 255
    || /^\.|[. ]$|[\\/:*?"<>|#%\u0000-\u001f\u007f]|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value.folder)
    || !('title' in value) || typeof value.title !== 'string' || !value.title.trim() || !value.title.isWellFormed()
    || value.title.includes('\0') || Array.from(value.title).length > MAX_TITLE_LENGTH
    || !('publishedAt' in value) || typeof value.publishedAt !== 'number' || !Number.isSafeInteger(value.publishedAt)
    || value.publishedAt <= 0 || value.publishedAt > 8.64e15
    || !('fileCount' in value) || typeof value.fileCount !== 'number' || !Number.isSafeInteger(value.fileCount) || value.fileCount < 1) {
    throw failure(problem)
  }
  const { id, folder, title, url, publishedAt, fileCount } = value
  return { id, folder, title, url, publishedAt, fileCount }
}

async function readMetadata(response: Response, invalid: PublicationFailure): Promise<unknown> {
  if (!response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
    || Number(response.headers.get('content-length')) > MAX_METADATA_BYTES) {
    await response.body?.cancel()
    throw failure(invalid)
  }
  const chunks: Uint8Array[] = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.byteLength
    if (bytes > MAX_METADATA_BYTES) throw failure(invalid)
    chunks.push(chunk)
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes))
    return JSON.parse(text)
  } catch (_invalidJson) {
    // JSON parse diagnostics may quote the server's response.
    throw failure(invalid)
  }
}

/** Administrative requests stay on one configured origin. Public verification is anonymous. */
export class Publisher {
  readonly #origin: string
  readonly #token: string
  readonly #timeoutMs: number

  /** @param config - Host settings. Omit both origin and token to keep publishing disabled. */
  constructor(config: PublisherConfig) {
    this.#origin = originOf(config.publishOrigin, config.publishToken)
    this.#token = config.publishToken
    this.#timeoutMs = config.publishTimeoutMs
  }

  /**
   * Fetch the workspace's current publications from the configured origin.
   * @param root - Workspace directory, hashed locally with the machine name.
   * @param signal - Caller cancellation.
   * @returns Validated publications for this workspace in server order.
   */
  async list(root: string, signal: AbortSignal): Promise<WorkPublication[]> {
    return this.request(root, { method: 'GET' }, signal, async (response) => {
      const result = await readMetadata(response, 'failed')
      if (!result || typeof result !== 'object' || !('items' in result) || !Array.isArray(result.items)) throw failure('failed')
      const items = result.items.map((item: unknown) => publication(item, this.#origin, 'failed'))
      if (new Set(items.map(item => item.id)).size !== items.length
        || new Set(items.map(item => item.folder)).size !== items.length) throw failure('failed')
      return items
    })
  }

  /**
   * Replace or create a snapshot and check its public page without credentials.
   * @param root - Workspace owning the selected work.
   * @param folder - Name of the work to replace or create on the server.
   * @param title - Page title for the public listing.
   * @param files - Static assets collected from this work alone.
   * @param signal - Caller cancellation.
   * @returns Publication after the public HTML entry responds. Unknown write outcomes require a list refresh.
   */
  async publish(root: string, folder: string, title: string, files: readonly PublishFile[], signal: AbortSignal): Promise<WorkPublication> {
    const label = Array.from(title).slice(0, MAX_TITLE_LENGTH).join('')
    const body = JSON.stringify({ folder, title: label, files })
    return this.request(root, { method: 'POST', body }, signal, async (response, deadline) => {
      const item = publication(await readMetadata(response, 'unverified'), this.#origin, 'unverified')
      if (item.folder !== folder || item.title !== label || item.fileCount !== files.length) throw failure('unverified')
      const page = await fetch(item.url, { method: 'HEAD', redirect: 'manual', credentials: 'omit', signal: deadline })
      if (page.status !== 200 || !/^text\/html(?:\s*;|$)/i.test(page.headers.get('content-type') ?? '')) throw failure('unverified')
      return item
    })
  }

  /**
   * Request removal of a single publication by its server identifier.
   * @param root - Workspace owning the publication.
   * @param id - Server-issued identifier of the work to withdraw.
   * @param signal - Caller cancellation.
   * @returns Resolves only after the server acknowledges the withdrawal.
   */
  async unpublish(root: string, id: string, signal: AbortSignal): Promise<void> {
    if (!PUBLICATION_ID.test(id)) throw failure('missing')
    await this.request(root, { method: 'DELETE', id }, signal, () => undefined)
  }

  private async request<T>(
    root: string,
    operation: { method: 'GET' } | { method: 'DELETE'; id: string } | { method: 'POST'; body: string },
    caller: AbortSignal,
    receive: (response: Response, signal: AbortSignal) => Promise<T> | T,
  ): Promise<T> {
    caller.throwIfAborted()
    if (!this.#origin) throw failure('unconfigured')
    const scope = createHash('sha256').update(hostname()).update('\0').update(resolve(root)).digest('hex')
    const endpoint = this.#origin + '/v1/workspaces/' + scope + '/publications'
    const target = operation.method === 'DELETE' ? endpoint + '/' + operation.id : endpoint
    const signal = AbortSignal.any([caller, AbortSignal.timeout(this.#timeoutMs)])
    const headers = new Headers({ Authorization: 'Bearer ' + this.#token })
    const request: RequestInit = { method: operation.method, headers, redirect: 'manual', signal }
    if (operation.method === 'POST') {
      headers.set('Content-Type', 'application/json')
      request.body = operation.body
    }
    const invalid = operation.method === 'GET' ? 'failed' : 'unverified'
    try {
      const response = await fetch(target, request)
      if (!response.ok) {
        await response.body?.cancel()
        if (response.status === 401 || response.status === 403) throw failure('unauthorized')
        if (response.status === 413) throw failure('too-large')
        if (response.status === 422) throw failure('unsafe')
        if (response.status >= 400 && response.status < 500 && response.status !== 408) throw failure('failed')
        throw failure(invalid)
      }
      const expected = operation.method === 'DELETE' ? 204 : 200
      if (response.status !== expected && !(operation.method === 'POST' && response.status === 201)) {
        await response.body?.cancel()
        throw failure(invalid)
      }
      return await receive(response, signal)
    } catch (error) {
      caller.throwIfAborted()
      if (remoteErrorOf(error)) throw error
      throw failure(operation.method === 'GET' ? 'unreachable' : 'unverified', error)
    }
  }
}
