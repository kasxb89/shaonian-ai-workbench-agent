/**
 * Host owner of the Youth AI Workbench works gallery Remote namespace. It
 * lists work folders under the Session workspace's `作品/` directory, imports
 * editable starter example pages under `示例/`, and renames or removes works.
 * @module @deepseek-ai/dsh-workbench-works
 */
import { readFileSync, type Dirent } from 'node:fs'
import { mkdir, open, readdir, readFile, rename as renameEntry, rm, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { Remote, RemoteError, remoteErrorOf, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-api-workspace-files'
import { EXAMPLE_TEMPLATES } from './templates.ts'
import { collectPublishFiles, type PublishLimits } from './publish-files.ts'
import { Publisher } from './publisher.ts'
import type {
  WorkExampleRequest, WorkExampleResult, WorkRenameRequest, WorkRemoveRequest, WorkbenchWorkEntry, WorksList, WorksListRequest,
  WorkPublication, WorkPublishRequest, WorkUnpublishRequest,
} from './types.ts'

export type * from './types.ts'

/** The Host reads the publishing credential once. Only the file path belongs in the profile. */
export interface Config {
  /** Dedicated HTTPS origin serving public pages and the publishing API. Leave both connection settings empty to disable publishing. */
  publishOrigin?: string
  /** Absolute path to a private file containing the Host's publishing token. */
  publishTokenFile?: string
  /** Total time in milliseconds for a request and any anonymous page check. */
  publishTimeoutMs?: number
  /** Maximum number of static files in a single publication. */
  publishMaxFiles?: number
  /** Maximum combined size of the original files in bytes before base64 encoding. */
  publishMaxBytes?: number
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Host works gallery service for the Youth AI Workbench. */
    workbenchWorks: WorkbenchWorks
  }
}

/** Directory under the Session workspace that holds one folder per work. */
const WORKS_DIRECTORY = '作品'
/** Directory under the Session workspace that receives editable example copies. */
const EXAMPLES_DIRECTORY = '示例'
/** Entry page opened for every work folder. */
const ENTRY_FILE = 'index.html'
/** Bytes read from an entry page when looking for its title. */
const TITLE_READ_LIMIT = 32 * 1024
/** Largest entry page whose `<title>` is rewritten on rename. */
const TITLE_REWRITE_LIMIT = 1024 * 1024
/** Longest accepted work name. */
const NAME_LIMIT = 32
/** Characters no folder name may carry on the supported desktop filesystems. */
const RESERVED_NAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]/
/** File-name prefixes that mark a cover image ahead of other images in the folder. */
const COVER_HINTS = ['cover', 'preview', 'screenshot', 'thumb', 'thumbnail']
/** Extensions treated as a work cover image. */
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif'])

/** Whether a filesystem failure means the path does not exist. */
function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/** Wrap a filesystem failure in the domain's Remote error. */
function ioFailure(operation: string, error: unknown): RemoteError {
  const detail = error instanceof Error ? error.message : String(error)
  return new RemoteError('workbench-works/io-failed', `workbench works ${operation} failed: ${detail}`, { operation }, { cause: error })
}

/** Whether a path exists, treating any stat failure as absence. */
async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch (_absent) {
    return false
  }
}

/** Decode the HTML entities a page title is likely to carry. */
function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

/** Extract the first `<title>` text of an HTML document, when present. */
function parseTitle(html: string): string | undefined {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  const captured = match?.[1]
  if (captured === undefined) return undefined
  const title = decodeEntities(captured).replace(/\s+/g, ' ').trim()
  return title === '' ? undefined : title
}

/** Read the leading bytes of an entry page and return its title. */
async function readEntryTitle(entryPath: string): Promise<string | undefined> {
  let handle
  try {
    handle = await open(entryPath, 'r')
  } catch (_missing) {
    return undefined
  }
  try {
    const buffer = Buffer.alloc(TITLE_READ_LIMIT)
    const { bytesRead } = await handle.read(buffer, 0, TITLE_READ_LIMIT, 0)
    return parseTitle(buffer.toString('utf8', 0, bytesRead))
  } finally {
    await handle.close()
  }
}

/** Escape text for insertion into a `<title>` element. */
function escapeTitle(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Rewrite the first `<title>` of an entry page to the new name. */
async function rewriteTitle(entryPath: string, name: string): Promise<void> {
  const info = await stat(entryPath)
  if (info.size > TITLE_REWRITE_LIMIT) return
  const html = await readFile(entryPath, 'utf8')
  if (!/<title[^>]*>[\s\S]*?<\/title>/i.test(html)) return
  const next = html.replace(/(<title[^>]*>)[\s\S]*?(<\/title>)/i, (_match, opening: string, closing: string) => `${opening}${escapeTitle(name)}${closing}`)
  await writeFile(entryPath, next, 'utf8')
}

/** Pick the cover image of a work folder: a hinted name first, then the first image name. */
function pickCover(names: readonly string[]): string | undefined {
  const images = names
    .filter(name => IMAGE_EXTENSIONS.has(extnameLower(name)))
    .sort((a, b) => a.localeCompare(b))
  if (images.length === 0) return undefined
  for (const hint of COVER_HINTS) {
    const match = images.find(name => basenameWithoutExtension(name).toLowerCase().startsWith(hint))
    if (match !== undefined) return match
  }
  return images[0]
}

/** Lowercased extension of a file name, including the dot. */
function extnameLower(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? '' : name.slice(dot).toLowerCase()
}

/** File name without its extension. */
function basenameWithoutExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? name : name.slice(0, dot)
}

/** Whether a wire value is a plain direct-child folder name. */
function isPlainFolderName(folder: string): boolean {
  return folder !== '' && folder !== '.' && folder !== '..' && !folder.includes('/') && !folder.includes('\\') && !folder.includes('\u0000')
}

/** Validate and trim a proposed work name. */
function cleanName(raw: string): string {
  const name = raw.trim()
  if (name === '' || name === '.' || name === '..' || name.length > NAME_LIMIT || RESERVED_NAME_CHARS.test(name)) {
    throw new RemoteError('workbench-works/invalid-name', `work name "${raw}" is not allowed`, { name: raw })
  }
  return name
}

/** Build the gallery entry of one work folder, or undefined when it holds no entry page. */
async function entryOf(worksRoot: string, folder: string): Promise<WorkbenchWorkEntry | undefined> {
  const directory = join(worksRoot, folder)
  let folderStat
  try {
    folderStat = await stat(directory)
  } catch (_absent) {
    return undefined
  }
  if (!folderStat.isDirectory()) return undefined
  const entryPath = join(directory, ENTRY_FILE)
  let entryStat
  try {
    entryStat = await stat(entryPath)
  } catch (_absent) {
    return undefined
  }
  if (!entryStat.isFile()) return undefined
  let entries: Dirent[]
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (_unreadable) {
    return undefined
  }
  const files = entries.filter(entry => entry.isFile()).map(entry => entry.name)
  const cover = pickCover(files)
  const title = await readEntryTitle(entryPath)
  return {
    folder,
    title: title ?? folder,
    entryPath,
    ...(cover === undefined ? {} : { coverPath: join(directory, cover) }),
    updatedAt: Math.round(Math.max(folderStat.mtimeMs, entryStat.mtimeMs)),
    fileCount: files.length,
  }
}

/** Host `workbenchWorks` Remote service. */
export default class WorkbenchWorks extends TypertRemoteService {
  static inject = ['workspaceFiles']

  static Config: z<Config, Required<Config>> = z.object({
    publishOrigin: z.string().default(''),
    publishTokenFile: z.string().default(''),
    publishTimeoutMs: z.natural().min(1).max(2147483647).default(45000),
    publishMaxFiles: z.natural().min(1).default(300),
    publishMaxBytes: z.natural().min(1).default(20 * 1024 * 1024),
  })

  private readonly publisher: Publisher
  private readonly limits: PublishLimits

  /**
   * @param ctx - Host context carrying the workspace-files service.
   * @param config - Optional publication service endpoint, credential path and snapshot limits.
   */
  constructor(ctx: Context, config: Config = {}) {
    super(ctx, 'workbenchWorks')
    const options = WorkbenchWorks.Config(config)
    const path = options.publishTokenFile
    if (path && !isAbsolute(path)) throw new Error('workbench-works: publishTokenFile must be an absolute path')
    const publishToken = path ? readFileSync(path, 'utf8').trim() : ''
    if (path && !publishToken) throw new Error('workbench-works: the publishing credential file is empty')
    this.publisher = new Publisher({ ...options, publishToken })
    this.limits = { maxBytes: options.publishMaxBytes, maxFiles: options.publishMaxFiles }
  }

  /**
   * List the published snapshots for the active workspace, newest first.
   * @param request - Session whose workspace owns the publication list.
   * @param signal - Caller cancellation.
   * @returns Server snapshots including works no longer on this machine.
   */
  @Remote({ resources: { session: (request: WorksListRequest) => request.sessionId } })
  async publications(request: WorksListRequest, signal: AbortSignal): Promise<WorkPublication[]> {
    const { root } = await this.locationOf(request.sessionId, signal)
    return this.publisher.list(root, signal)
  }

  /**
   * Upload one static work and verify its public URL before returning the share link.
   * @param request - Session and selected work folder. Content comes from the Host filesystem.
   * @param signal - Caller cancellation.
   * @returns The publication after the public entry page responds.
   */
  @Remote({ resources: { session: (request: WorkPublishRequest) => request.sessionId } })
  async publish(request: WorkPublishRequest, signal: AbortSignal): Promise<WorkPublication> {
    const { root, worksRoot } = await this.locationOf(request.sessionId, signal)
    const { folder } = request
    try {
      const files = await collectPublishFiles(worksRoot, folder, this.limits, signal)
      const entry = files.find(file => file.path === ENTRY_FILE)
      if (!entry) throw new RemoteError('workbench-works/publish-failed', 'No entry page', { reason: 'missing' })
      const title = parseTitle(Buffer.from(entry.base64.slice(0, Math.ceil(TITLE_READ_LIMIT / 3) * 4), 'base64').toString('utf8')) ?? folder
      return await this.publisher.publish(root, folder, title, files, signal)
    } catch (error) {
      signal.throwIfAborted()
      if (remoteErrorOf(error)) throw error
      throw new RemoteError('workbench-works/publish-failed', 'Could not prepare this work', { reason: 'failed' }, { cause: error })
    }
  }

  /**
   * Withdraw a public snapshot without deleting the local project.
   * @param request - Session and server publication to withdraw.
   * @param signal - Caller cancellation.
   * @returns Completion after the server removes the snapshot. The local work stays intact.
   */
  @Remote({ resources: { session: (request: WorkUnpublishRequest) => request.sessionId } })
  async unpublish(request: WorkUnpublishRequest, signal: AbortSignal): Promise<void> {
    const { root } = await this.locationOf(request.sessionId, signal)
    await this.publisher.unpublish(root, request.id, signal)
  }

  /** Resolve the workspace root and its `作品/` directory for a Session identity. */
  private async locationOf(sessionId: SessionId, signal: AbortSignal): Promise<{ root: string; worksRoot: string }> {
    const scope = await this.ctx.workspaceFiles.scopeOf(sessionId, signal)
    if (scope === undefined) {
      throw new RemoteError('workbench-works/no-workspace', `Session ${sessionId} has no workspace root`, { sessionId })
    }
    return { root: scope.workspaceRoot, worksRoot: join(scope.workspaceRoot, WORKS_DIRECTORY) }
  }

  /** Require that a folder is an existing work under the works directory. */
  private async requireWork(worksRoot: string, folder: string): Promise<WorkbenchWorkEntry> {
    if (!isPlainFolderName(folder)) {
      throw new RemoteError('workbench-works/not-found', `work folder "${folder}" was not found`, { folder })
    }
    const work = await entryOf(worksRoot, folder)
    if (work === undefined) {
      throw new RemoteError('workbench-works/not-found', `work folder "${folder}" was not found`, { folder })
    }
    return work
  }

  /**
   * List the work folders under the Session workspace's `作品/` directory.
   * @param request - Session identity whose workspace holds the works.
   * @param signal - caller cancellation.
   * @returns the workspace root, works directory and entries ordered by latest modification.
   */
  @Remote({ resources: { session: (request: WorksListRequest) => request.sessionId } })
  async list(request: WorksListRequest, signal: AbortSignal): Promise<WorksList> {
    signal.throwIfAborted()
    const location = await this.locationOf(request.sessionId, signal)
    let entries: Dirent[]
    try {
      entries = await readdir(location.worksRoot, { withFileTypes: true })
    } catch (error) {
      if (isMissing(error)) return { root: location.root, worksRoot: location.worksRoot, works: [] }
      throw ioFailure('list', error)
    }
    const works: WorkbenchWorkEntry[] = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const work = await entryOf(location.worksRoot, entry.name)
      if (work !== undefined) works.push(work)
    }
    works.sort((a, b) => b.updatedAt - a.updatedAt || a.folder.localeCompare(b.folder))
    return { root: location.root, worksRoot: location.worksRoot, works }
  }

  /**
   * Rename a work folder and update its entry page title.
   * @param request - Session identity, current folder name and proposed name.
   * @param signal - caller cancellation.
   * @returns the renamed work entry.
   */
  @Remote({ resources: { session: (request: WorkRenameRequest) => request.sessionId } })
  async rename(request: WorkRenameRequest, signal: AbortSignal): Promise<WorkbenchWorkEntry> {
    signal.throwIfAborted()
    const location = await this.locationOf(request.sessionId, signal)
    await this.requireWork(location.worksRoot, request.folder)
    const name = cleanName(request.name)
    if (name !== request.folder) {
      const target = join(location.worksRoot, name)
      const caseOnly = name.toLowerCase() === request.folder.toLowerCase()
      if (!caseOnly) {
        const taken = await pathExists(target)
        if (taken) throw new RemoteError('workbench-works/name-taken', `a work named "${name}" already exists`, { name })
      }
      try {
        await renameEntry(join(location.worksRoot, request.folder), target)
      } catch (error) {
        throw ioFailure('rename', error)
      }
    }
    try {
      await rewriteTitle(join(location.worksRoot, name, ENTRY_FILE), name)
    } catch (error) {
      throw ioFailure('rename', error)
    }
    return await this.requireWork(location.worksRoot, name)
  }

  /**
   * Delete a work folder and its contents.
   * @param request - Session identity and folder name to delete.
   * @param signal - caller cancellation.
   * @returns completes after the folder is gone.
   */
  @Remote({ resources: { session: (request: WorkRemoveRequest) => request.sessionId } })
  async delete(request: WorkRemoveRequest, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted()
    const location = await this.locationOf(request.sessionId, signal)
    await this.requireWork(location.worksRoot, request.folder)
    try {
      await rm(join(location.worksRoot, request.folder), { recursive: true, force: false })
    } catch (error) {
      throw ioFailure('remove', error)
    }
  }

  /**
   * Write a shipped starter example page into `示例/<example>/index.html` when absent.
   * @param request - Session identity and example id.
   * @param signal - caller cancellation.
   * @returns the workspace-relative path of the starter page.
   */
  @Remote({ resources: { session: (request: WorkExampleRequest) => request.sessionId } })
  async importExample(request: WorkExampleRequest, signal: AbortSignal): Promise<WorkExampleResult> {
    signal.throwIfAborted()
    const template = Object.hasOwn(EXAMPLE_TEMPLATES, request.example) ? EXAMPLE_TEMPLATES[request.example] : undefined
    if (template === undefined) {
      throw new RemoteError('workbench-works/unknown-example', `unknown example "${request.example}"`, { example: request.example })
    }
    const location = await this.locationOf(request.sessionId, signal)
    const directory = join(location.root, EXAMPLES_DIRECTORY, request.example)
    const entry = join(directory, ENTRY_FILE)
    try {
      await mkdir(directory, { recursive: true })
      if (!(await pathExists(entry))) await writeFile(entry, template, 'utf8')
    } catch (error) {
      throw ioFailure('importExample', error)
    }
    return { path: `${EXAMPLES_DIRECTORY}/${request.example}/${ENTRY_FILE}` }
  }
}
