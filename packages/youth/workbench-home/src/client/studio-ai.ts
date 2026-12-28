/** Keep a generation alive while exploring the same work, without editing the stage automatically. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  StudioGenerateRequest, StudioGenerateResult, StudioGenerationFailure,
} from '@deepseek-ai/dsh-studio-generation/types'
import type { StudioAsset } from './studio-types.ts'
import { renderGeneratedAsset } from './studio-ai-render.ts'
import { studioCollection } from './studio-assets.ts'

/** Session-checked host action. The request includes no project files or chat history. */
export type GenerateAssets = (
  request: StudioGenerateRequest, signal: AbortSignal,
) => Promise<StudioGenerateResult | StudioGenerationFailure>

type Kind = StudioGenerateRequest['kind']
type Phase = 'making' | 'rendering' | 'saving'
type SaveIssue = 'full' | 'storage'
const order: Kind[] = ['all', 'image', 'scene', 'path', 'audio']

/** Draft and previews belong to the current edit session, separate from applied project settings. */
export interface StudioGenerationState {
  enabled: boolean
  prompt: string
  setPrompt: (text: string) => void
  kind: Kind
  setKind: (kind: Kind) => void
  phase: Phase | undefined
  assets: readonly StudioAsset[]
  unsaved: ReadonlyMap<string, SaveIssue>
  confirmSaved: (items: readonly StudioAsset[]) => void
  model: string
  error: StudioGenerationFailure | 'partial' | undefined
  start: (input: string, target: Kind) => Promise<void>
  cancel: () => void
  reset: () => void
}

/**
 * Own a cancellable prompt and persist newly rendered assets even when the tools panel is closed.
 * @param sessionId - Current workbench session.
 * @param generate - Host action when supported by this workbench.
 * @param language - Language for short AI-generated asset names.
 * @param workspace - Stable workspace root used as the collection key across sessions.
 * @returns Form and preview state, cancellation and a reset for changing projects.
 */
export function useStudioGeneration(
  sessionId: StudioGenerateRequest['sessionId'] | undefined, generate: GenerateAssets | undefined,
  language: StudioGenerateRequest['language'], workspace: string | undefined,
): StudioGenerationState {
  const pending = useRef<AbortController | undefined>(undefined)
  const [prompt, setPrompt] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [assets, setAssets] = useState<StudioAsset[]>([])
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, SaveIssue>>(new Map())
  const [phase, setPhase] = useState<Phase>()
  const [model, setModel] = useState('')
  const [error, setError] = useState<StudioGenerationFailure | 'partial'>()
  const confirmSaved = useCallback((items: readonly StudioAsset[]) => {
    setUnsaved((previous) => {
      if (!previous.size) return previous
      const next = new Map(previous)
      for (const item of items) next.delete(item.id)
      return next.size === previous.size ? previous : next
    })
  }, [])
  const cancel = useCallback(() => {
    pending.current?.abort()
    pending.current = undefined
    setPhase(undefined)
  }, [])
  const reset = useCallback(() => {
    cancel()
    setPrompt('')
    setKind('all')
    setError(undefined)
    setAssets([])
    setUnsaved(new Map())
    setModel('')
  }, [cancel])
  useEffect(() => {
    reset()
    return () => {
      pending.current?.abort()
      pending.current = undefined
    }
  }, [sessionId, workspace, reset])
  async function start(input: string, target: Kind) {
    if (!generate || !sessionId || !workspace || pending.current) return
    const text = input.trim()
    setPrompt(text)
    if (!text || Array.from(text).length > 300) {
      setError('invalid')
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    pending.current = controller
    setError(undefined)
    setPhase('making')
    try {
      const result = await generate({ sessionId, prompt: text, kind: target, language }, signal)
      signal.throwIfAborted()
      if (typeof result === 'string') {
        setError(result)
        return
      }
      setPhase('rendering')
      const previews = await Promise.allSettled(result.parts.map(part => renderGeneratedAsset(part.kind, part.name, part.source)))
      signal.throwIfAborted()
      const valid = previews.flatMap(item => item.status === 'fulfilled' ? [item.value] : [])
      if (!valid.length) {
        setError('failed')
        return
      }
      const retained = target === 'all' ? [] : assets.filter(asset => asset.kind !== target)
      const issues = new Map<string, SaveIssue>()
      for (const asset of retained) {
        const issue = unsaved.get(asset.id)
        if (issue) issues.set(asset.id, issue)
      }
      // The panel can unmount mid-request. Save once here, before presenting a completed preview.
      setPhase('saving')
      let stored: StudioAsset[] | undefined
      try {
        stored = await studioCollection(workspace, { kind: 'generated', assets: valid })
      } catch (_storageUnavailable) {
        // Keep the rendered assets usable and offer a local retry without another model call.
      }
      signal.throwIfAborted()
      for (const asset of valid) {
        if (!stored?.some(item => item.id === asset.id)) issues.set(asset.id, stored ? 'full' : 'storage')
      }
      if (target === 'all' && valid.length !== 4) setError('partial')
      setUnsaved(issues)
      setModel(result.model)
      setAssets([
        ...retained,
        ...valid,
      ].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)))
    } catch (_networkError) {
      if (!signal.aborted) setError('failed')
    } finally {
      if (pending.current === controller) {
        pending.current = undefined
        setPhase(undefined)
      }
    }
  }
  return {
    enabled: !!generate && !!sessionId && !!workspace, prompt, setPrompt, kind, setKind, phase, assets,
    unsaved, confirmSaved, model, error, start, cancel, reset,
  }
}
