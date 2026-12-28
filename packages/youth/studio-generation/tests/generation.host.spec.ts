import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, { LlmAdapter, type GenerateOptions, type ReasoningEffortId, type StreamChunk } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import SessionStore from '@deepseek-ai/dsh-session-store'
import { expect, onTestFinished, test, vi } from 'vitest'
import StudioGeneration, { type Config, type StudioGenerateRequest, type StudioLlmRequestEventData } from '../src/index.ts'

const request: StudioGenerateRequest = {
  sessionId: 'creative-session' as SessionId, prompt: '星星沿着弧线升起来', kind: 'path', language: 'zh',
}
const reply = '@@PATH 星光\n[[20,80],[40,35],[75,20]]'
const signal = new AbortController().signal

async function fixture(options: Config = {}) {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(SessionStore)
  await ctx.plugin(LlmRuntime)
  const events: string[] = []
  const append = vi.fn((type: string, data: StudioLlmRequestEventData) => {
    events.push(type)
    return { type, data: structuredClone(data) }
  })
  const session = { id: request.sessionId, append }
  const agent = { session, model: { current: () => ({ provider: 'studio-test', model: 'chosen-model' }) } }
  ctx.provide('agents', { get: (id: SessionId) => id === session.id ? agent : undefined } as never)
  vi.spyOn(ctx.sessions, 'get').mockImplementation(id => id === session.id ? session as never : undefined)
  const flush = vi.spyOn(ctx.sessions, 'flush').mockImplementation(async () => {
    events.push('flush')
    return true
  })
  const requests: GenerateOptions[] = []
  const script: StreamChunk[] = [
    { type: 'reasoning-delta', index: 0, text: 'hidden' },
    { type: 'text-delta', index: 1, text: reply },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const dispatched = Promise.withResolvers<GenerateOptions>()
  const beforeReply = vi.fn(async (_options: GenerateOptions): Promise<void> => {})
  class RecordingAdapter extends LlmAdapter {
    override async resolveModel(provider: string, id: string) {
      return { provider, id, name: id, defaultMaxTokens: 4096, reasoning: {
        efforts: ['off', 'high'].map(value => ({ id: value as ReasoningEffortId, name: value })),
      } }
    }

    override async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
      events.push('stream')
      requests.push(options)
      dispatched.resolve(options)
      await beforeReply(options)
      yield * script
    }
  }
  ctx.llm.registerAdapter(['studio-test'], new RecordingAdapter())
  await ctx.plugin(StudioGeneration, options).await()
  return { service: ctx.studioGeneration, requests, script, events, append, flush, beforeReply, dispatched }
}

test('dispatches the exact logged brief once on the selected route, without tools or conversation context', async () => {
  const { service, requests, events, append } = await fixture()
  await expect(service.generate(request, signal)).resolves.toEqual({
    model: 'chosen-model', parts: [{ kind: 'path', name: '星光', source: '[[20,80],[40,35],[75,20]]' }],
  })
  expect(events).toEqual(['workbench/studio-llm-request', 'flush', 'stream'])
  const data = append.mock.calls[0]?.[1]
  if (!data) throw new Error('Missing generation log')
  expect(data.config).toEqual({ provider: 'studio-test', model: 'chosen-model', reasoningEffort: 'off', maxTokens: 4096 })
  expect(data.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: request.prompt }] }])
  expect(data.system).toContain('Simplified Chinese')
  expect(data.system).toContain('@@PATH')
  expect(data.system).not.toContain('@@IMAGE')
  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({
    ...data.config, messages: data.messages, system: data.system, sessionId: request.sessionId, purpose: 'studio-generation',
  })
  expect(requests[0]?.tools).toBeUndefined()
})

test('declines invalid briefs, obvious contact information and unavailable Sessions before logging or dispatch', async () => {
  const { service, events } = await fixture()
  for (const [prompt, reason] of [[' ', 'invalid'], ['星'.repeat(301), 'invalid'], ['我家电话是 138 0000 1234', 'unsafe']] as const) {
    await expect(service.generate({ ...request, prompt }, signal)).rejects.toMatchObject({
      code: 'studio-generation/failed', details: { reason },
    })
  }
  await expect(service.generate({ ...request, sessionId: 'missing' as SessionId }, signal))
    .rejects.toMatchObject({ details: { reason: 'unavailable' } })
  expect(events).toEqual([])
})

test('refuses to dispatch on checkpoint failure and hides raw failure details', async () => {
  const { service, flush, requests } = await fixture()
  flush.mockRejectedValueOnce(new Error('untrusted provider detail'))
  await expect(service.generate(request, signal)).rejects.toMatchObject({
    message: 'Could not generate studio assets', details: { reason: 'failed' },
  })
  expect(requests).toHaveLength(0)
})

test('rejects partial results even when the text is parseable', async () => {
  const { service, script } = await fixture()
  script.pop()
  await expect(service.generate(request, signal)).rejects.toMatchObject({ details: { reason: 'failed' } })
  script.push({ type: 'finish', reason: { kind: 'max-tokens' } })
  await expect(service.generate(request, signal)).rejects.toMatchObject({ details: { reason: 'failed' } })
})

test('cancels a pending stream, propagates the caller reason and prevents duplicate generation', async () => {
  const { service, beforeReply, dispatched, requests } = await fixture()
  const release = Promise.withResolvers<undefined>()
  beforeReply.mockImplementationOnce(async () => { await release.promise })
  const controller = new AbortController()
  const caller = service.generate(request, controller.signal)
  const options = await dispatched.promise
  await expect(service.generate(request, signal)).rejects.toMatchObject({ details: { reason: 'busy' } })
  const reason = new Error('stopped')
  controller.abort(reason)
  await expect(caller).rejects.toBe(reason)
  expect(options.signal?.aborted).toBe(true)
  release.resolve(undefined)
  expect(requests).toHaveLength(1)
})

test('enforces the deadline even for a late adapter, and counts starts across failed calls', async () => {
  const { service, beforeReply, requests } = await fixture({ timeoutMs: 40, requestsPerMinute: 1 })
  const release = Promise.withResolvers<undefined>()
  beforeReply.mockImplementationOnce(async () => { await release.promise })
  await expect(service.generate(request, signal)).rejects.toMatchObject({ details: { reason: 'timeout' } })
  expect(requests[0]?.signal?.aborted).toBe(true)
  release.resolve(undefined)
  await expect(service.generate(request, signal)).rejects.toMatchObject({ details: { reason: 'busy' } })
})
