/** Session-scoped auxiliary model calls for the Youth AI Workbench. */
import { addAbortListener } from 'node:events'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-agent'
import { BlockAssembler, type LlmCallConfig, type StreamChunk } from '@deepseek-ai/dsh-llm'
import type { Session } from '@deepseek-ai/dsh-session'
import { deadline, timeoutOf } from '@deepseek-ai/dsh-timeout'
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { parseParts, studioPrompt, validateBrief, GenerationError } from './parts.ts'
import type { StudioGenerateRequest, StudioGenerateResult, StudioGenerationFailure } from './types.ts'

export type * from './types.ts'

/** Exact isolated input recorded before the studio dispatches a model request. */
export interface StudioLlmRequestEventData {
  readonly config: LlmCallConfig
  readonly system: string
  readonly messages: { role: 'user'; content: { type: 'text'; text: string }[] }[]
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /** Log-only model input for a single creative studio generation. */
    'workbench/studio-llm-request': StudioLlmRequestEventData
  }
}

declare module '@deepseek-ai/dsh-llm/types' {
  interface LlmRequestPurposeMap {
    'studio-generation': true
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Create assets with the model selected in an active Session. */
    studioGeneration: StudioGeneration
  }
}

/** Host limits shared across the studio's Remote callers. */
export interface Config {
  /** End-to-end deadline including model preparation and the Session checkpoint. */
  timeoutMs?: number
  /** Output token cap, also bounded by the adapter's preferred maximum. */
  maxTokens?: number
  /** Maximum simultaneous calls across Sessions. Only one runs per Session. */
  maxConcurrent?: number
  /** Maximum generation starts in a rolling minute across Sessions. */
  requestsPerMinute?: number
}

const TIMEOUT_CODE = 'STUDIO_GENERATION_TIMEOUT'

function failure(reason: StudioGenerationFailure): RemoteError {
  return new RemoteError('studio-generation/failed', 'Could not generate studio assets', { reason })
}

async function readResponse(stream: AsyncIterable<StreamChunk>, signal: AbortSignal): Promise<string> {
  const assembler = new BlockAssembler()
  let bytes = 0
  let finished = false
  for await (const chunk of stream) {
    signal.throwIfAborted()
    // Bound the complete stream, including reasoning, repeated blocks and metadata.
    bytes += Buffer.byteLength(JSON.stringify(chunk), 'utf8')
    if (finished || bytes > 2 * 1024 * 1024 || chunk.type === 'tool-call-delta'
      || (chunk.type === 'block-start' && chunk.blockType === 'tool-call')
      || (chunk.type === 'block-end' && chunk.block.type === 'tool-call')) throw new GenerationError('failed')
    assembler.push(chunk)
    if (chunk.type === 'finish') finished = true
  }
  signal.throwIfAborted()
  if (!finished || assembler.finish.kind !== 'stop') throw new GenerationError('failed')
  return assembler.blocks().filter(block => block.type === 'text').map(block => block.text).join('')
}

/** Host service backing the studioGeneration Remote namespace. */
export class StudioGeneration extends TypertRemoteService {
  static inject = ['agents', 'sessions', 'llm']

  static Config: z<Config, Required<Config>> = z.object({
    timeoutMs: z.natural().min(1).max(2147483647).default(90000),
    maxTokens: z.natural().min(1).max(32768).default(6144),
    maxConcurrent: z.natural().min(1).default(4),
    requestsPerMinute: z.natural().min(1).default(12),
  })

  private readonly limits: Required<Config>
  private readonly active = new Map<Session, AbortController>()
  private readonly starts: number[] = []

  /**
   * @param ctx - Host carrying the Session, Agent and LLM services.
   * @param config - Host request and resource limits.
   */
  constructor(ctx: Context, config: Config = {}) {
    super(ctx, 'studioGeneration')
    this.limits = StudioGeneration.Config(config)
    ctx.on('session/disposed', session => this.active.get(session)?.abort())
    ctx.effect(() => () => {
      for (const pending of this.active.values()) pending.abort()
    })
  }

  /**
   * Generate one complete, validated set without entering the conversation or changing the project.
   * @param request - Active Session and the child's short description.
   * @param signal - Caller cancellation.
   * @returns Requested assets and the responding model id.
   */
  @Remote({ resources: { session: (request: StudioGenerateRequest) => request.sessionId } })
  async generate(request: StudioGenerateRequest, signal: AbortSignal): Promise<StudioGenerateResult> {
    signal.throwIfAborted()
    const invalid = validateBrief(request)
    if (invalid) throw failure(invalid)
    const session = this.ctx.sessions.get(request.sessionId)
    if (!session) throw failure('unavailable')
    const now = performance.now()
    while (this.starts[0] !== undefined && now - this.starts[0] >= 60000) this.starts.shift()
    if (this.active.has(session) || this.active.size >= this.limits.maxConcurrent
      || this.starts.length >= this.limits.requestsPerMinute) throw failure('busy')

    const owner = new AbortController()
    this.active.set(session, owner)
    this.starts.push(now)
    using limit = deadline(AbortSignal.any([signal, owner.signal]), this.limits.timeoutMs, TIMEOUT_CODE)
    const cancelled = Promise.withResolvers<never>()
    using _listener = addAbortListener(limit.signal, () => { cancelled.reject(new GenerationError('unavailable')) })
    try {
      // A slow adapter may settle after cancellation. Keep its slot until it stops.
      const work = this.createParts(session, request, limit.signal).finally(() => this.active.delete(session))
      return await Promise.race([work, cancelled.promise])
    } catch (error) {
      signal.throwIfAborted()
      if (timeoutOf(limit.signal, TIMEOUT_CODE)) throw failure('timeout')
      if (owner.signal.aborted) throw failure('unavailable')
      throw failure(error instanceof GenerationError ? error.reason : 'failed')
    }
  }

  private async createParts(session: Session, request: StudioGenerateRequest, signal: AbortSignal): Promise<StudioGenerateResult> {
    const { sessionId, prompt, kind, language } = request
    const agent = this.ctx.agents.get(sessionId)
    const model = agent?.model.current()
    if (!agent || agent.session !== session || !model) throw new GenerationError('unavailable')
    const current = (): void => {
      signal.throwIfAborted()
      if (this.ctx.agents.get(sessionId) !== agent || this.ctx.sessions.get(sessionId) !== session) {
        throw new GenerationError('unavailable')
      }
    }
    const call = await this.ctx.llm.prepareCall({ provider: model.provider, model: model.model }, signal, (controls, info) => {
      const lowest = info.reasoning?.efforts[0]
      return {
        ...controls,
        maxTokens: Math.min(this.limits.maxTokens, info.defaultMaxTokens ?? this.limits.maxTokens),
        ...lowest ? { reasoningEffort: lowest.id } : {},
      }
    })
    current()
    const { data } = session.append('workbench/studio-llm-request', {
      config: call.config,
      system: studioPrompt(kind, language),
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt.trim() }] }],
    })
    await this.ctx.sessions.flush(session)
    current()
    const response = await readResponse(call.stream({
      ...data.config, system: data.system, messages: data.messages, sessionId, purpose: 'studio-generation', signal,
    }), signal)
    current()
    return { model: call.config.model, parts: parseParts(response, kind, language) }
  }
}

export default StudioGeneration
