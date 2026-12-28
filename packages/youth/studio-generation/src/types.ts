/** Public data exchanged with the creative studio. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-typert-protocol'

/** One of the four editable asset formats. */
export type StudioPartKind = 'image' | 'scene' | 'path' | 'audio'

/** One short creative brief for an active Session. */
export interface StudioGenerateRequest {
  readonly sessionId: SessionId
  readonly prompt: string
  readonly kind: StudioPartKind | 'all'
  readonly language: 'zh' | 'en'
}

/** Validated static SVG or JSON containing motion points or sound-effect voices. */
export interface StudioGeneratePart {
  readonly kind: StudioPartKind
  readonly name: string
  readonly source: string
}

/** Supported parts from a single completed model call. */
export interface StudioGenerateResult {
  readonly parts: StudioGeneratePart[]
  readonly model: string
}

/** Safe failure categories shown by the studio. */
export type StudioGenerationFailure = 'invalid' | 'unsafe' | 'busy' | 'unavailable' | 'timeout' | 'failed'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** Generation was declined or the requested assets were unavailable. */
    'studio-generation/failed': { readonly reason: StudioGenerationFailure }
  }
}
