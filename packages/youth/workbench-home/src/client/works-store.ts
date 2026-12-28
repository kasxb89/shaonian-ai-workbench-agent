/** Client state and Remote calls behind the Youth AI Workbench works gallery. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { WorkbenchWorkEntry, WorksList } from '@deepseek-ai/dsh-workbench-works/types'
import { createSnapshotStore, type ObservableSnapshot, type SnapshotStore } from '@deepseek-ai/dsh-client-store'

/** Failure codes the gallery shows above its list. */
export type WorksFailure = 'invalid-name' | 'name-taken' | 'not-found' | 'failed'

/** One gallery card: a listed work with its loaded cover and favorite flag. */
export interface WorkCard extends WorkbenchWorkEntry {
  /** Optional fallback image. The store releases its URL when it replaces this list. */
  readonly coverUrl?: string
  /** Whether the student starred this work. */
  readonly favorite: boolean
}

/** Snapshot rendered by the works gallery. */
export interface WorksState {
  readonly phase: 'idle' | 'loading' | 'ready' | 'error'
  readonly sessionId?: SessionId | undefined
  /** Keep this device's material library separate for each workspace. */
  readonly workspaceRoot?: string
  /** New value on each successful reload, including edits to nested assets. */
  readonly revision?: number
  readonly works: readonly WorkCard[]
  /** Folder whose rename or removal is in flight. */
  readonly busyFolder?: string | undefined
}

/** Remote surface the works store consumes, injectable for tests. */
export interface WorksRemote {
  list: (sessionId: SessionId) => Promise<RemoteResult<WorksList>>
  rename: (sessionId: SessionId, folder: string, name: string) => Promise<RemoteResult<WorkbenchWorkEntry>>
  remove: (sessionId: SessionId, folder: string) => Promise<RemoteResult<void>>
  /** Read one work-relative cover image. Missing bytes leave the card without a fallback. */
  readCover: (sessionId: SessionId, folder: string, path: string) => Promise<Uint8Array<ArrayBuffer> | undefined>
}

/** Options for {@link WorksStore}. */
export interface WorksStoreOptions {
  readonly remote: WorksRemote
  readonly favoritesKey?: string
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'>
  readonly createObjectUrl?: (data: Uint8Array<ArrayBuffer>, type: string) => string
  readonly revokeObjectUrl?: (url: string) => void
}

/** LocalStorage key holding the starred work folder names. */
export const WORKS_FAVORITES_KEY = 'youth.workbench.workFavorites'

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  avif: 'image/avif',
}

/** Media type of a cover image path, defaulting to PNG for unknown extensions. */
function coverType(path: string): string {
  const dot = path.lastIndexOf('.')
  const extension = dot < 0 ? '' : path.slice(dot + 1).toLowerCase()
  return MIME_BY_EXTENSION[extension] ?? 'image/png'
}

/** Map a Remote failure code of this namespace to a gallery failure. */
function failureOf(code: string): WorksFailure {
  if (code === 'workbench-works/invalid-name') return 'invalid-name'
  if (code === 'workbench-works/name-taken') return 'name-taken'
  if (code === 'workbench-works/not-found') return 'not-found'
  return 'failed'
}

/** Reactive store owning the list of works, cover URLs, favorites and mutations. */
export class WorksStore {
  /** Snapshot source passed to the gallery component. */
  readonly state: ObservableSnapshot<WorksState>

  private readonly store: SnapshotStore<WorksState>
  private readonly remote: WorksRemote
  private readonly favoritesKey: string
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined
  private readonly createObjectUrl: (data: Uint8Array<ArrayBuffer>, type: string) => string
  private readonly revokeObjectUrl: (url: string) => void
  private pending: WorkCard[] | undefined
  private favorites: Set<string>
  private sessionId: SessionId | undefined
  private revision = 0
  private disposed = false

  /** @param options - Remote calls and browser storage hooks. */
  constructor(options: WorksStoreOptions) {
    this.remote = options.remote
    this.favoritesKey = options.favoritesKey ?? WORKS_FAVORITES_KEY
    this.storage = options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
    this.createObjectUrl = options.createObjectUrl ?? ((data, type) => URL.createObjectURL(new Blob([data], { type })))
    this.revokeObjectUrl = options.revokeObjectUrl ?? ((url) => { URL.revokeObjectURL(url) })
    this.favorites = this.readFavorites()
    this.store = createSnapshotStore<WorksState>({ phase: 'idle', works: [] })
    this.state = this.store
  }

  /**
   * Point the gallery at the Session whose workspace holds the works.
   * @param sessionId - main Session identity, or undefined when no Session is open.
   */
  setSession(sessionId: SessionId | undefined): void {
    if (this.disposed || sessionId === this.sessionId) return
    this.sessionId = sessionId
    this.cancelRefresh()
    this.releaseCovers(this.store.getSnapshot().works)
    if (sessionId === undefined) {
      this.store.set({ phase: 'idle', works: [] })
      return
    }
    this.store.set({ phase: 'loading', sessionId, works: [] })
    void this.refresh()
  }

  /** Keep the current cards visible until the newest refresh replaces them. */
  async refresh(): Promise<void> {
    const sessionId = this.sessionId
    if (this.disposed || sessionId === undefined) return
    this.cancelRefresh()
    const cards: WorkCard[] = []
    this.pending = cards
    const before = this.store.getSnapshot()
    this.store.set({ ...before, phase: 'loading', sessionId })
    const result = await this.remote.list(sessionId).catch(() => null)
    if (this.pending !== cards) return
    if (!result?.ok) {
      this.pending = undefined
      this.releaseCovers(before.works)
      this.store.set({ ...before, phase: 'error', sessionId, works: [] })
      return
    }
    for (const entry of result.value.works) {
      let coverUrl: string | undefined
      if (entry.coverPath !== undefined) {
        const path = entry.coverPath.slice(Math.max(entry.coverPath.lastIndexOf('/'), entry.coverPath.lastIndexOf('\\')) + 1)
        try {
          const data = await this.remote.readCover(sessionId, entry.folder, path)
          if (this.pending !== cards) return
          if (data !== undefined) coverUrl = this.createObjectUrl(data, coverType(path))
        } catch (_coverUnavailable) {
          // A missing fallback image does not prevent the work itself from opening.
          if (this.pending !== cards) return
        }
      }
      cards.push({ ...entry, favorite: this.favorites.has(entry.folder), ...(coverUrl === undefined ? {} : { coverUrl }) })
    }
    this.pending = undefined
    this.releaseCovers(before.works)
    this.store.set({ phase: 'ready', sessionId, workspaceRoot: result.value.root, works: cards, revision: ++this.revision })
  }

  /**
   * Star or unstar one work in browser storage.
   * @param folder - folder name of the work.
   */
  toggleFavorite(folder: string): void {
    if (this.favorites.has(folder)) this.favorites.delete(folder)
    else this.favorites.add(folder)
    this.persistFavorites()
    const before = this.store.getSnapshot()
    this.store.set({
      ...before,
      works: before.works.map(work => work.folder === folder ? { ...work, favorite: this.favorites.has(folder) } : work),
    })
  }

  /**
   * Rename one work folder and its entry page title on the Host.
   * @param folder - current folder name.
   * @param name - proposed display name.
   * @returns the failure shown to the student, or null after success.
   */
  async rename(folder: string, name: string): Promise<WorksFailure | null> {
    const sessionId = this.sessionId
    if (this.disposed || sessionId === undefined) return 'failed'
    this.store.set({ ...this.store.getSnapshot(), busyFolder: folder })
    const result = await this.remote.rename(sessionId, folder, name)
    if (this.isDisposed()) return null
    if (!result.ok) {
      const failure = failureOf(result.error.code)
      this.store.set({ ...this.store.getSnapshot(), busyFolder: undefined })
      return failure
    }
    if (this.favorites.delete(folder)) {
      this.favorites.add(result.value.folder)
      this.persistFavorites()
    }
    await this.refresh()
    this.store.set({ ...this.store.getSnapshot(), busyFolder: undefined })
    return null
  }

  /**
   * Delete one work folder on the Host.
   * @param folder - folder name to remove.
   * @returns the failure shown to the student, or null after success.
   */
  async remove(folder: string): Promise<WorksFailure | null> {
    const sessionId = this.sessionId
    if (this.disposed || sessionId === undefined) return 'failed'
    this.store.set({ ...this.store.getSnapshot(), busyFolder: folder })
    const result = await this.remote.remove(sessionId, folder)
    if (this.isDisposed()) return null
    if (!result.ok) {
      const failure = failureOf(result.error.code)
      this.store.set({ ...this.store.getSnapshot(), busyFolder: undefined })
      return failure
    }
    if (this.favorites.delete(folder)) this.persistFavorites()
    await this.refresh()
    this.store.set({ ...this.store.getSnapshot(), busyFolder: undefined })
    return null
  }

  /** Whether the store has been disposed; reads the field without narrowing across awaits. */
  private isDisposed(): boolean {
    return this.disposed
  }

  /** Stop accepting results and release cover object URLs. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.cancelRefresh()
    this.releaseCovers(this.store.getSnapshot().works)
  }

  private cancelRefresh(): void {
    if (this.pending !== undefined) this.releaseCovers(this.pending)
    this.pending = undefined
  }

  private releaseCovers(works: readonly WorkCard[]): void {
    for (const work of works) {
      if (work.coverUrl !== undefined) this.revokeObjectUrl(work.coverUrl)
    }
  }

  private readFavorites(): Set<string> {
    const raw = this.storage?.getItem(this.favoritesKey)
    if (raw === null || raw === undefined) return new Set()
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return new Set()
      return new Set(parsed.filter((item): item is string => typeof item === 'string'))
    } catch (_corruptStorage) {
      /* Corrupt stored favorites are dropped instead of breaking the gallery. */
      return new Set()
    }
  }

  private persistFavorites(): void {
    this.storage?.setItem(this.favoritesKey, JSON.stringify([...this.favorites]))
  }
}
