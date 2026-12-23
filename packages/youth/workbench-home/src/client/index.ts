/**
 * Youth AI Workbench home client plugin: the direction cards in the
 * blank-session dock, the workbench headline and mark, the sidebar brand,
 * the blank-home backdrop, and the global shell scene stylesheet.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import './theme.css'
import type { DirectionsDockInjected } from './WorkbenchHome.tsx'
import { DirectionsDock, WorkbenchBrandMark, WorkbenchHeadline } from './WorkbenchHome.tsx'
import { WorkbenchHero, type WorkbenchHeroInjected } from './WorkbenchHero.tsx'
import { WorkbenchSidebarMark, WorkbenchSidebarName } from './WorkbenchBrand.tsx'

/** Required browser services: slot registry, conversation input facade, sessions, workspace flow, and the agent-preset Remote. */
export const inject = ['slots', 'conversation', 'sessions', 'uiWorkspace', 'remote', 'remote:agentPresets']

/**
 * Mount the workbench home occupants and sidebar brand.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.inject('sidebar.brand.name', function* () {
    yield ctx.slots.register({ name: 'sidebar.brand.mark' }, WorkbenchSidebarMark)
    yield ctx.slots.register({ name: 'sidebar.brand.name' }, WorkbenchSidebarName)
  }))
  ctx.slots.inject('conversation.hero.headline', () => ctx.slots.register({
    name: 'conversation.hero.headline', id: 'youth-workbench-headline', order: 40,
  }, WorkbenchHeadline))
  ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
    name: 'conversation.hero.brand.mark', priority: -1,
  }, WorkbenchBrandMark))
  ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
    name: 'conversation.hero.frame',
    id: 'youth-workbench-backdrop',
    order: 10,
    inject: (): WorkbenchHeroInjected => ({
      ensureSession: () => {
        const mainShown = Object.values(ctx.sessions.list.getSnapshot().byId)
          .some(session => (session.retainedBy.mainView ?? 0) > 0)
        if (!mainShown) ctx.uiWorkspace.startSession()
      },
    }),
  }, WorkbenchHero))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'youth-workbench-directions',
    order: 10,
    inject: (sessionId: SessionId): DirectionsDockInjected => ({
      chooseDirection: async (preset, opener) => {
        const result = await ctx.remote.agentPresets.select(sessionId, preset)
        if (!result.ok) return '没能切换到这个方向，请稍后再试'
        const actx = ctx.sessions.scope(sessionId)
        if (actx !== undefined) {
          const input = ctx.conversation.input.for(actx)
          input.setDraft(opener)
          input.focus()
        }
        return null
      },
    }),
  }, DirectionsDock))
}
