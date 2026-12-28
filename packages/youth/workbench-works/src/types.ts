/** Inputs and results of the workbench works gallery Remote namespace. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-typert-protocol'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** The Session holds no resolvable workspace root. */
    'workbench-works/no-workspace': { readonly sessionId: string }
    /** The requested work folder is not a direct child of the works directory. */
    'workbench-works/not-found': { readonly folder: string }
    /** The proposed name is blank, too long, or carries a path separator or reserved character. */
    'workbench-works/invalid-name': { readonly name: string }
    /** Another work folder already uses the proposed name. */
    'workbench-works/name-taken': { readonly name: string }
    /** The example id is not one of the shipped starter examples. */
    'workbench-works/unknown-example': { readonly example: string }
    /** The Host filesystem refused a works gallery operation. */
    'workbench-works/io-failed': { readonly operation: string }
    /** A local preview file was unavailable or excluded. */
    'workbench-works/preview-failed': { readonly reason: 'unsafe' | 'too-large' | 'missing' | 'failed' }
    /** A work was modified elsewhere or its proposed contents could not be saved. */
    'workbench-works/studio-failed': { readonly reason: 'conflict' | 'invalid' | 'failed' }
    /** A snapshot, deployment or withdrawal could not be completed. */
    'workbench-works/publish-failed': { readonly reason: PublicationFailure }
  }
}

/** Failure shown at the publication action, without disclosing server credentials. */
export type PublicationFailure = 'unconfigured' | 'unsafe' | 'too-large' | 'missing' | 'unauthorized' | 'unreachable' | 'failed' | 'unverified'

/** Public snapshot metadata. The link stays valid until withdrawal. */
export interface WorkPublication {
  readonly id: string
  readonly folder: string
  readonly title: string
  readonly url: string
  readonly publishedAt: number
  readonly fileCount: number
}

/** Withdraw one published work in the session's workspace. */
export interface WorkUnpublishRequest {
  readonly sessionId: SessionId
  readonly id: string
}

/** Select a single gallery entry to publish. */
export interface WorkPublishRequest {
  readonly sessionId: SessionId
  readonly folder: string
}

/** One work folder under the Session workspace's `作品/` directory. */
export interface WorkbenchWorkEntry {
  /** Direct child folder name inside `作品/`. */
  readonly folder: string
  /** Display title from the entry page's `<title>`, falling back to the folder name. */
  readonly title: string
  /** Absolute path of the entry HTML page. */
  readonly entryPath: string
  /** Absolute path of an explicitly named fallback cover, when present. */
  readonly coverPath?: string
  /** Latest modification time of the folder and its entry page, in epoch milliseconds. */
  readonly updatedAt: number
  /** Number of regular files directly inside the folder. */
  readonly fileCount: number
}

/** Input of `workbenchWorks.list`. */
export interface WorksListRequest {
  readonly sessionId: SessionId
}

/** Read one local gallery asset without publishing the work. */
export interface WorkPreviewRequest {
  readonly sessionId: SessionId
  /** Direct child of the workspace's works directory. */
  readonly folder: string
  /** Decoded, slash-separated path relative to the work's index.html. */
  readonly path: string
}

/** Native bytes of a preview file, up to 2 MiB. */
export interface WorkPreviewFile {
  readonly data: Uint8Array
}

/** Create a new work or update the same entry the child opened in the editor. */
export interface WorkStudioRequest {
  readonly sessionId: SessionId
  readonly folder: string
  readonly html: string
  /** Exact original content. Omission only permits creating a new folder. */
  readonly original?: string
}

/** Result of `workbenchWorks.list`. */
export interface WorksList {
  /** Workspace root the Session resolves to. */
  readonly root: string
  /** Absolute path of the `作品/` directory. */
  readonly worksRoot: string
  /** Works ordered by latest modification first. */
  readonly works: readonly WorkbenchWorkEntry[]
}

/** Input of `workbenchWorks.rename`. */
export interface WorkRenameRequest {
  readonly sessionId: SessionId
  /** Current folder name inside `作品/`. */
  readonly folder: string
  /** New display name, also used as the new folder name. */
  readonly name: string
}

/** Input of `workbenchWorks.delete`. */
export interface WorkRemoveRequest {
  readonly sessionId: SessionId
  /** Folder name inside `作品/` to delete. */
  readonly folder: string
}

/** Input of `workbenchWorks.importExample`. */
export interface WorkExampleRequest {
  readonly sessionId: SessionId
  /** Example id from the workbench direction catalog, such as `moon` or `story`. */
  readonly example: string
}

/** Result of `workbenchWorks.importExample`. */
export interface WorkExampleResult {
  /** Workspace-relative path of the starter page, such as `示例/moon/index.html`. */
  readonly path: string
}
