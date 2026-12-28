/** Static assets accepted by local previews and the works publisher. */
import { constants } from 'node:fs'
import { lstat, mkdir, open, opendir, realpath, rmdir } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import type { WorkStudioRequest } from './types.ts'

/** One static asset. Paths use forward slashes relative to the published index page. */
export interface PublishFile {
  readonly path: string
  readonly base64: string
}

/** The file count and decoded size of one deployment. */
export interface PublishLimits {
  readonly maxFiles: number
  readonly maxBytes: number
}

/** A rejected snapshot. Diagnostics never include source contents or local paths. */
export class PublishFilesError extends RemoteError<'workbench-works/publish-failed'> {
  /**
   * @param reason - What prevented the work from being published.
   * @param options - Local filesystem cause, when available.
   */
  constructor(readonly reason: 'unsafe' | 'too-large' | 'missing', options?: ErrorOptions) {
    super('workbench-works/publish-failed', 'Work cannot be published', { reason }, options)
  }
}

const TYPES = new Map(Object.entries({
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  json: 'application/json', webmanifest: 'application/manifest+json', txt: 'text/plain', csv: 'text/csv',
  svg: 'image/svg+xml', png: 'image/png', apng: 'image/apng', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/vnd.microsoft.icon', bmp: 'image/bmp',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4',
  flac: 'audio/flac', aac: 'audio/aac', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm',
  ogv: 'video/ogg', vtt: 'text/vtt', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream',
}))
const DEVELOPMENT_FILE = /^(?:package(?:-lock)?|npm-shrinkwrap|[tj]sconfig.*|composer|secrets?|credentials|service-account.*)\.json$/i
const BUILD_CONFIG = /\.config\.(?:js|mjs|json)$/i
// Local certificates can contain a child's name. Include numbered downloads and Finder copies.
const CERTIFICATE_PNG = /^(?:首作纪念证书-《.+》(?: ?\(\d+\)| ?（\d+）| \d+|(?: -)? (?:copy|副本))*|Certificate-of-Creation-.+)\.png$/is
const EXCLUDED_DIRECTORY = /^(?:node_modules|bower_components|__pycache__)$/i
const INVALID_NAME = /[\\/:*?"<>|#%\u0000-\u001f\u007f]|[. ]$|^\.|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
const PRIVATE_VALUE = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\bsk-[a-zA-Z0-9_-]{20,}/
const INLINE_TOKEN = /\b(?:api[_-]?key|secret[_-]?key|client[_-]?secret|access[_-]?token)["']?\s*[:=]\s*["'\x60][\w+/.=-]{16,}["'\x60]/i
const OPEN_FLAGS = process.platform === 'win32'
  ? constants.O_RDONLY
  : constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
const MAX_PREVIEW_BYTES = 2 * 1024 * 1024

function safeName(name: string): boolean {
  return name.length > 0 && name.length <= 255 && !INVALID_NAME.test(name) && name.isWellFormed() && Buffer.byteLength(name) <= 255
}

function permittedPath(path: string): boolean {
  if (path.length > 1024 || Buffer.byteLength(path) > 1024) return false
  const parts = path.split('/')
  return parts.length <= 16 && parts.every(part => safeName(part) && !EXCLUDED_DIRECTORY.test(part))
}

function rejectPrivateContent(data: Buffer): void {
  const content = data.toString('latin1')
  if (PRIVATE_VALUE.test(content) || INLINE_TOKEN.test(content)) throw new PublishFilesError('unsafe')
}

/**
 * Resolve a permitted static asset path to its public media type.
 * @param path - Decoded relative URL path.
 * @returns The static media type or undefined for an excluded path.
 */
export function mimeForPublishPath(path: string): string | undefined {
  if (!permittedPath(path)) return undefined
  const name = path.slice(path.lastIndexOf('/') + 1)
  if (DEVELOPMENT_FILE.test(name) || BUILD_CONFIG.test(name) || CERTIFICATE_PNG.test(name)) return undefined
  const dot = name.lastIndexOf('.')
  if (dot < 1) return undefined
  return TYPES.get(name.slice(dot + 1).toLowerCase())
}

/** Tracks case-insensitive file and directory names before any server writes occur. */
class Snapshot {
  private readonly files: PublishFile[] = []
  private readonly entries = new Map<string, string>()
  private bytes = 0

  constructor(private readonly limits: PublishLimits) {}

  get remainingBytes(): number {
    if (this.files.length >= this.limits.maxFiles) throw new PublishFilesError('too-large')
    return this.limits.maxBytes - this.bytes
  }

  checkCapacity(size: number): void {
    if (size > this.remainingBytes) throw new PublishFilesError('too-large')
  }

  add(path: string, data: Buffer, encoded?: string): void {
    this.checkCapacity(data.length)
    const base64 = data.toString('base64')
    if (encoded !== undefined && encoded !== base64) throw new PublishFilesError('unsafe')
    rejectPrivateContent(data)
    const parts = path.split('/')
    let prefix = ''
    for (const part of parts) {
      prefix += part
      const key = prefix.normalize('NFC').toLowerCase()
      const previous = this.entries.get(key)
      const file = prefix === path
      if (previous !== undefined && (file || previous !== prefix + '/')) throw new PublishFilesError('unsafe')
      if (!file) prefix += '/'
      this.entries.set(key, prefix)
    }
    this.bytes += data.length
    this.files.push({ path, base64 })
  }

  finish(): readonly PublishFile[] {
    if (!this.files.some(file => file.path === 'index.html' && file.base64 !== '')) throw new PublishFilesError('missing')
    return this.files
  }
}

/**
 * Validate the encoded file set against the same rules used during collection.
 * @param input - Parsed file array from a publish request.
 * @param limits - Maximum file count and total decoded size.
 * @returns Canonical upload entries or a typed failure for the entire snapshot.
 */
export function validatePublishFiles(input: unknown, limits: PublishLimits): readonly PublishFile[] {
  if (!Array.isArray(input)) throw new PublishFilesError('unsafe')
  if (input.length > limits.maxFiles) throw new PublishFilesError('too-large')
  const snapshot = new Snapshot(limits)
  const entries: readonly unknown[] = input
  for (const item of entries) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).length !== 2
      || !('path' in item) || typeof item.path !== 'string' || !('base64' in item) || typeof item.base64 !== 'string'
      || !mimeForPublishPath(item.path) || item.base64.length % 4 !== 0) {
      throw new PublishFilesError('unsafe')
    }
    snapshot.checkCapacity(Buffer.byteLength(item.base64, 'base64'))
    snapshot.add(item.path, Buffer.from(item.base64, 'base64'), item.base64)
  }
  return snapshot.finish()
}

async function requireDirectory(path: string): Promise<void> {
  const info = await lstat(path)
  if (info.isSymbolicLink() || relative(path, await realpath(path)) !== '') throw new PublishFilesError('unsafe')
  if (!info.isDirectory()) throw new PublishFilesError('missing')
}

async function requireAsset(path: string) {
  const before = await lstat(path)
  if (!before.isFile() || before.nlink !== 1 || relative(path, await realpath(path)) !== '') throw new PublishFilesError('unsafe')
  return before
}

/** Bound reads even if a file grows after its size was checked. */
async function readAsset(path: string, maxBytes: number, signal: AbortSignal): Promise<Buffer> {
  const before = await requireAsset(path)
  if (before.size > maxBytes) throw new PublishFilesError('too-large')
  const file = await open(path, OPEN_FLAGS)
  try {
    const opened = await file.stat()
    if (before.dev !== opened.dev || before.ino !== opened.ino || before.size !== opened.size) throw new PublishFilesError('unsafe')
    const bytes = Buffer.alloc(before.size)
    let offset = 0
    while (offset < bytes.length) {
      signal.throwIfAborted()
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset)
      if (bytesRead === 0) throw new PublishFilesError('unsafe')
      offset += bytesRead
    }
    const after = await file.stat()
    if (before.size !== after.size || before.ctimeMs !== after.ctimeMs) throw new PublishFilesError('unsafe')
    return bytes
  } finally {
    await file.close()
  }
}

/**
 * Read one local preview asset using the same file checks as a publication.
 * @param worksRoot - The Session workspace's works directory.
 * @param folder - Selected direct child of that directory.
 * @param path - Decoded work-relative path using forward slashes.
 * @param signal - Caller cancellation.
 * @returns Complete file bytes, up to 2 MiB per request.
 */
export async function readPreviewFile(
  worksRoot: string, folder: string, path: string, signal: AbortSignal,
): Promise<Uint8Array> {
  signal.throwIfAborted()
  const mime = mimeForPublishPath(path)
  if (!safeName(folder) || !(path === 'index.html' || mime === 'text/javascript' || mime === 'text/css' || mime?.startsWith('image/'))) {
    throw new PublishFilesError('unsafe')
  }
  const root = join(await realpath(dirname(worksRoot)), basename(worksRoot))
  await requireDirectory(root)
  const work = join(root, folder)
  await requireDirectory(work)
  if (path !== 'index.html') await requireAsset(join(work, 'index.html'))
  let directory = work
  for (const part of path.split('/').slice(0, -1)) {
    signal.throwIfAborted()
    directory = join(directory, part)
    await requireDirectory(directory)
  }
  const data = await readAsset(join(work, path), MAX_PREVIEW_BYTES, signal)
  signal.throwIfAborted()
  rejectPrivateContent(data)
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

function studioFailure(reason: 'conflict' | 'invalid' | 'failed') {
  return new RemoteError('workbench-works/studio-failed', 'Cannot save this local work', { reason })
}

/**
 * Commit a user-approved studio edit. New projects need an unused directory.
 * Existing projects must still have the exact entry the editor started from.
 * @param worksRoot - The session's works directory.
 * @param request - Local page with embedded controls and the original text on update.
 * @param signal - Caller cancellation before commit.
 */
export async function saveStudioEntry(worksRoot: string, request: WorkStudioRequest, signal: AbortSignal): Promise<void> {
  const { folder, html, original } = request
  signal.throwIfAborted()
  if (!safeName(folder) || !permittedPath(folder) || folder !== folder.trim()
    || !html.isWellFormed() || !html.includes('<!--dsh-studio-v1-->') || html.includes('\0')
    || Buffer.byteLength(html) > MAX_PREVIEW_BYTES || (original !== undefined && Buffer.byteLength(original) > MAX_PREVIEW_BYTES)) {
    throw studioFailure('invalid')
  }
  rejectPrivateContent(Buffer.from(html))
  const root = join(await realpath(dirname(worksRoot)), basename(worksRoot))
  const work = join(root, folder)
  const entry = join(work, 'index.html')
  if (original === undefined) {
    if (folder.length > 32) throw studioFailure('invalid')
    await mkdir(root, { recursive: true })
    await requireDirectory(root)
    try {
      await mkdir(work)
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST') throw studioFailure('conflict')
      throw error
    }
    try {
      await requireDirectory(work)
      signal.throwIfAborted()
      await writeFileAtomic(entry, html, { mode: 0o600 })
    } catch (error) {
      // Only remove the directory this call just created if it is still empty.
      await rmdir(work).catch(() => undefined)
      throw error
    }
    return
  }
  await requireDirectory(root)
  await requireDirectory(work)
  await withFileLock(entry, async () => {
    const before = await readPreviewFile(root, folder, 'index.html', signal)
    if (!Buffer.from(original).equals(before)) throw studioFailure('conflict')
    const info = await requireAsset(entry)
    signal.throwIfAborted()
    await writeFileAtomic(entry, html, { mode: info.mode & 0o777 })
  }, { signal })
}

/**
 * Collect an upload from the selected local folder without following links.
 * @param worksRoot - Session workspace's works directory.
 * @param folder - Single selected child of that directory.
 * @param limits - Maximum file count and total decoded size.
 * @param signal - Cancels collection before deployment begins.
 * @returns A self-contained set of static files without local path metadata.
 */
export async function collectPublishFiles(
  worksRoot: string, folder: string, limits: PublishLimits, signal: AbortSignal,
): Promise<readonly PublishFile[]> {
  signal.throwIfAborted()
  if (!safeName(folder)) throw new PublishFilesError('unsafe')
  const snapshot = new Snapshot(limits)
  async function walk(directory: string, prefix: string): Promise<void> {
    signal.throwIfAborted()
    await requireDirectory(directory)
    for await (const item of await opendir(directory)) {
      signal.throwIfAborted()
      if (item.isSymbolicLink()) throw new PublishFilesError('unsafe')
      if (item.name.startsWith('.') || EXCLUDED_DIRECTORY.test(item.name)) continue
      // A certificate title can contain # or %, which are invalid in a public path.
      if (item.isFile() && CERTIFICATE_PNG.test(item.name)) continue
      const path = prefix + item.name
      if (!permittedPath(path)) throw new PublishFilesError('unsafe')
      const source = join(directory, item.name)
      if (item.isDirectory()) await walk(source, path + '/')
      else if (item.isFile() && mimeForPublishPath(path)) snapshot.add(path, await readAsset(source, snapshot.remainingBytes, signal))
    }
  }
  try {
    const parent = await realpath(dirname(worksRoot))
    const root = join(parent, basename(worksRoot))
    await requireDirectory(root)
    await walk(join(root, folder), '')
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
      throw new PublishFilesError('missing', { cause: error })
    }
    throw error
  }
  signal.throwIfAborted()
  return snapshot.finish()
}
