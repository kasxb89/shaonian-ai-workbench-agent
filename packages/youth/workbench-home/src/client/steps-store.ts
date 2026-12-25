/** Per-session creation step progress for the workbench wizard. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { createSnapshotStore, type ObservableSnapshot, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { WORKBENCH_DIRECTIONS, type Direction } from './directions.ts'

/** Progress of one Session's creation steps. */
export interface StepProgress {
  /** Direction preset chosen for the Session. */
  readonly direction: Direction
  /** Number of completed leading steps. */
  readonly done: number
  /** Step whose suggestion is currently shown. */
  readonly current: number
  /** Whether the student collapsed the steps bar. */
  readonly hidden?: boolean
}

/** Snapshot of the main Session and every Session's step progress. */
export interface StepsState {
  readonly mainSessionId?: SessionId | undefined
  readonly bySession: Readonly<Record<string, StepProgress>>
}

/** Options for {@link StepsStore}. */
export interface StepsStoreOptions {
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'>
  readonly storageKey?: string
}

/** LocalStorage key holding per-Session step progress. */
export const STEPS_STORAGE_KEY = 'youth.workbench.steps.v1'

const DIRECTIONS: ReadonlySet<string> = new Set(WORKBENCH_DIRECTIONS.map(item => item.id))

/** Whether a stored value is a direction id of the catalog. */
function isDirection(value: unknown): value is Direction {
  return typeof value === 'string' && DIRECTIONS.has(value)
}

/** Parse the persisted progress record, dropping malformed entries. */
function parseProgress(raw: string | null | undefined): Record<string, StepProgress> {
  if (raw === null || raw === undefined) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (_corruptStorage) {
    /* Corrupt stored steps are dropped instead of breaking the workbench. */
    return {}
  }
  if (typeof parsed !== 'object' || parsed === null) return {}
  const out: Record<string, StepProgress> = {}
  for (const [sessionId, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) continue
    const record = value as Record<string, unknown>
    if (!isDirection(record.direction)) continue
    if (typeof record.done !== 'number' || typeof record.current !== 'number') continue
    out[sessionId] = {
      direction: record.direction,
      done: Math.max(0, Math.floor(record.done)),
      current: Math.max(0, Math.floor(record.current)),
      ...(record.hidden === true ? { hidden: true } : {}),
    }
  }
  return out
}

/** Reactive store of the creation steps shown above the composer. */
export class StepsStore {
  /** Snapshot source passed to the steps components. */
  readonly state: ObservableSnapshot<StepsState>

  private readonly store: SnapshotStore<StepsState>
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined
  private readonly storageKey: string

  /** @param options - Browser storage hooks for persisted progress. */
  constructor(options: StepsStoreOptions = {}) {
    this.storage = options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
    this.storageKey = options.storageKey ?? STEPS_STORAGE_KEY
    this.store = createSnapshotStore<StepsState>({ bySession: parseProgress(this.storage?.getItem(this.storageKey)) })
    this.state = this.store
  }

  /**
   * Point the workbench home at the main Session whose steps gate the idea chips.
   * @param sessionId - main Session identity, or undefined when none is open.
   */
  setMainSession(sessionId: SessionId | undefined): void {
    const before = this.store.getSnapshot()
    if (before.mainSessionId === sessionId) return
    this.store.set({ ...before, mainSessionId: sessionId })
  }

  /**
   * Start the wizard for a Session that just picked a direction.
   * @param sessionId - target blank Session.
   * @param direction - chosen direction preset.
   */
  begin(sessionId: SessionId, direction: Direction): void {
    this.write({ direction, done: 0, current: 0 }, sessionId)
  }

  /**
   * Show the suggestion of one step without changing completion.
   * @param sessionId - Session owning the steps.
   * @param index - step index to view.
   */
  select(sessionId: SessionId, index: number): void {
    const progress = this.progressOf(sessionId)
    if (progress === undefined) return
    this.write({ ...progress, current: Math.max(0, index) }, sessionId)
  }

  /**
   * Check or uncheck the circle of one step.
   * @param sessionId - Session owning the steps.
   * @param index - step index toggled.
   * @param stepCount - number of steps the direction ships.
   */
  toggleDone(sessionId: SessionId, index: number, stepCount: number): void {
    const progress = this.progressOf(sessionId)
    if (progress === undefined || stepCount <= 0) return
    const last = stepCount - 1
    let done = progress.done
    if (index === progress.done) done = Math.min(progress.done + 1, stepCount)
    else if (index < progress.done) done = index
    const current = index === progress.done ? Math.min(done, last) : Math.min(index, last)
    this.write({ ...progress, done, current }, sessionId)
  }

  /**
   * Check the step whose suggestion was inserted into the draft and show the next step.
   * @param sessionId - Session owning the steps.
   * @param index - step index inserted into the draft.
   * @param stepCount - number of steps the direction ships.
   */
  advanceAfterInsert(sessionId: SessionId, index: number, stepCount: number): void {
    const progress = this.progressOf(sessionId)
    if (progress === undefined || stepCount <= 0) return
    const last = stepCount - 1
    const inserted = Math.min(Math.max(index, 0), last)
    const done = Math.max(progress.done, inserted + 1)
    const current = Math.min(inserted + 1, last)
    this.write({ ...progress, done, current }, sessionId)
  }

  /**
   * Collapse or expand the steps bar for one Session.
   * @param sessionId - Session owning the steps.
   * @param hidden - whether the bar is collapsed.
   */
  setHidden(sessionId: SessionId, hidden: boolean): void {
    const progress = this.progressOf(sessionId)
    if (progress === undefined) return
    if (hidden) this.write({ ...progress, hidden: true }, sessionId)
    else this.write({ direction: progress.direction, done: progress.done, current: progress.current }, sessionId)
  }

  /**
   * End the wizard for one Session.
   * @param sessionId - Session whose progress is removed.
   */
  clear(sessionId: SessionId): void {
    const before = this.store.getSnapshot()
    if (before.bySession[sessionId] === undefined) return
    const bySession: Record<string, StepProgress> = {}
    for (const [id, progress] of Object.entries(before.bySession)) {
      if (id !== sessionId) bySession[id] = progress
    }
    this.store.set({ ...before, bySession })
    this.persist(bySession)
  }

  /**
   * Read one Session's progress.
   * @param sessionId - Session identity.
   * @returns the progress, or undefined when the Session has no wizard.
   */
  progressOf(sessionId: string): StepProgress | undefined {
    return this.store.getSnapshot().bySession[sessionId]
  }

  private write(progress: StepProgress, sessionId: SessionId): void {
    const before = this.store.getSnapshot()
    const bySession = { ...before.bySession, [sessionId]: progress }
    this.store.set({ ...before, bySession })
    this.persist(bySession)
  }

  private persist(bySession: Readonly<Record<string, StepProgress>>): void {
    this.storage?.setItem(this.storageKey, JSON.stringify(bySession))
  }
}
