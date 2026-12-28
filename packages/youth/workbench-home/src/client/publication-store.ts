/** Workspace-scoped publication list, confirmation and verified share result. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteFailure, RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { PublicationFailure, WorkPublication } from '@deepseek-ai/dsh-workbench-works/types'
import type { PublishDialogProps } from './PublishDialog.tsx'

type Action = PublishDialogProps['action']
type Remote = {
  list: (sessionId: SessionId) => Promise<RemoteResult<readonly WorkPublication[]>>
  publish: (sessionId: SessionId, folder: string) => Promise<RemoteResult<WorkPublication>>
  unpublish: (sessionId: SessionId, id: string) => Promise<RemoteResult<void>>
}

/** Each operation belongs to the session that started it. */
export interface PublicationState {
  readonly phase: 'idle' | 'loading' | 'ready' | 'error'
  readonly items: readonly WorkPublication[]
  readonly error: PublicationFailure | null
  readonly action: Action | null
  readonly busy: boolean
  readonly failure: PublicationFailure | null
}

/** Commands shared by the local works gallery and the published works view. */
export interface PublicationActions {
  refresh: () => void
  publish: (request: Extract<Action, { kind: 'publish' }>) => void
  show: (action: Action) => void
  dismiss: () => void
  submit: () => void
}

function empty(): PublicationState {
  return { phase: 'idle', items: [], error: null, action: null, busy: false, failure: null }
}

function failureOf(error: RemoteFailure, fallback: PublicationFailure): PublicationFailure {
  if (error.code === 'workbench-works/publish-failed') return error.details.reason
  if (error.code === 'workbench-works/no-workspace') return 'missing'
  return fallback
}

/** Session changes and writes invalidate any outstanding list response. */
export class PublicationStore {
  /** Current list and any visible confirmation or share dialog. */
  readonly state = createSnapshotStore<PublicationState>(empty())
  private sessionId: SessionId | undefined
  private sequence = 0

  /** @param remote - Host publication methods scoped to one session per request. */
  constructor(private readonly remote: Remote) {}

  /**
   * Discard stale results and dialogs on session changes.
   * @param sessionId - Active session, or undefined when no session is selected.
   */
  setSession(sessionId: SessionId | undefined): void {
    if (sessionId === this.sessionId) return
    this.sessionId = sessionId
    this.sequence++
    this.state.set(empty())
  }

  /** Stable command handlers for both workbench galleries. */
  readonly actions: PublicationActions = {
    refresh: () => { void this.refresh() },
    publish: (request) => {
      const before = this.state.getSnapshot()
      if (!this.sessionId || before.busy || before.action || before.phase !== 'ready') return
      this.actions.show(request)
      void this.submit()
    },
    show: (action) => {
      const before = this.state.getSnapshot()
      if (this.sessionId && !before.busy) this.state.set({ ...before, action, failure: null })
    },
    dismiss: () => {
      const before = this.state.getSnapshot()
      if (!before.busy) this.state.set({ ...before, action: null, failure: null })
    },
    submit: () => { void this.submit() },
  }

  /** Reload only when the user asks to view a workspace's works or publications. */
  async refresh(): Promise<void> {
    const session = this.sessionId
    const before = this.state.getSnapshot()
    if (!session || before.busy) return
    const seq = ++this.sequence
    this.state.set({ ...before, phase: 'loading', error: null })
    const result = await this.remote.list(session).catch(() => null)
    if (seq !== this.sequence) return
    const latest = this.state.getSnapshot()
    if (result?.ok) {
      this.state.set({ ...latest, phase: 'ready', items: result.value })
    } else {
      this.state.set({ ...latest, phase: 'error', items: [], error: result ? failureOf(result.error, 'failed') : 'unreachable' })
    }
  }

  /** Submit the single visible confirmation, replacing it with a QR dialog only after success. */
  async submit(): Promise<void> {
    const session = this.sessionId
    const before = this.state.getSnapshot()
    const { action } = before
    if (!session || before.busy || !action || action.kind === 'share' || before.failure === 'unverified') return
    const seq = ++this.sequence
    this.state.set({ ...before, busy: true, failure: null })
    const outcome = action.kind === 'publish'
      ? await this.remote.publish(session, action.folder).catch(() => null)
      : await this.remote.unpublish(session, action.publication.id).catch(() => null)
    if (seq !== this.sequence) return
    if (!outcome?.ok) {
      const failure = outcome ? failureOf(outcome.error, 'unverified') : 'unverified'
      this.state.set({ ...before, failure, phase: 'error', error: failure })
      return
    }
    const item = outcome.value
    const remaining = before.items.filter(row => row.id !== (action.kind === 'unpublish' ? action.publication.id : item?.id))
    const next = empty()
    this.state.set(item
      ? {
        ...next, phase: 'ready', items: [item, ...remaining],
        action: { kind: 'share', publication: item, certificate: action.kind === 'publish' ? action.certificate : undefined },
      }
      : { ...next, phase: 'ready', items: remaining })
    if (before.phase !== 'ready') await this.refresh()
  }
}
