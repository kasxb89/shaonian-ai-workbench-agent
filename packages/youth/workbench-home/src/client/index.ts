/** Youth workbench registration and shared navigation for the standalone home. */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import './theme.css'
import './composer.css'
import { en, zh } from './locales.ts'
import { WorkbenchHero, WorkbenchPlaceholder, type WorkbenchHeroInjected } from './WorkbenchHero.tsx'
import {
  WorkbenchCreate, WorkbenchNavigation, WorkbenchSidebarMark, WorkbenchSidebarName,
  type WorkbenchNavigationInjected,
} from './WorkbenchBrand.tsx'
import { WORKBENCH_DIRECTIONS, type Direction, type Example } from './directions.ts'

/** Services used by workbench navigation, preset selection and draft initialization. */
export const inject = ['slots', 'locale', 'layout', 'conversation', 'sessions', 'uiWorkspace', 'remote', 'remote:agentPresets']

/**
 * Register workbench views and keep the example selection local to this client.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register('workbench', { zh, en, es: en, ja: en, fr: en, pt: en, de: en, ru: en }), 'workbench: dictionaries')
  const example = createSnapshotStore<Example>('moon')
  const directions = createSnapshotStore(false)
  const startRunning = createSnapshotStore(false)
  const favorites = createSnapshotStore<readonly Direction[]>([], { persist: { name: 'youth.workbench.favorites' } })
  const saved = favorites.getSnapshot()
  const valid = WORKBENCH_DIRECTIONS.filter(item => Array.isArray(saved) && saved.includes(item.id)).map(item => item.id)
  if (!Array.isArray(saved) || saved.length !== valid.length) favorites.set(valid)
  const showExample = (id: Example, run: boolean) => {
    startRunning.set(run)
    example.set(id)
    directions.set(false)
  }
  const main = () => Object.values(ctx.sessions.list.getSnapshot().byId)
    .find(session => (session.retainedBy.mainView ?? 0) > 0)
  const showHome = (picker: boolean) => {
    directions.set(picker)
    ctx.layout.selectPanel(null)
    if (main()?.blank !== true) ctx.uiWorkspace.startSession()
  }
  const onDirections = () => { showHome(true) }
  ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({ name: 'sidebar.brand.mark' }, WorkbenchSidebarMark))
  ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
    name: 'sidebar.brand.name', locale: 'workbench',
  }, WorkbenchSidebarName))
  ctx.slots.inject('sidebar.session.action', () => ctx.slots.register({
    name: 'sidebar.session.action', id: 'youth-new', order: 100, locale: 'workbench',
    inject: () => ({ onDirections }),
  }, WorkbenchCreate))
  ctx.slots.inject('sidebar.workbench', () => ctx.slots.register({
    name: 'sidebar.workbench', id: 'youth-navigation', order: 10, locale: 'workbench',
    inject: (): WorkbenchNavigationInjected => ({
      onHome: () => { showHome(false) },
      onDirections,
      onExample: (id) => {
        showExample(id, false)
        showHome(false)
      },
      hooks: { example, directions },
    }),
  }, WorkbenchNavigation))
  ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
    name: 'conversation.hero.frame', id: 'youth-workbench', order: 10, locale: 'workbench',
    inject: (): WorkbenchHeroInjected => ({
      hooks: { example, directions, startRunning, favorites },
      showExample,
      openDirections: onDirections,
      toggleFavorite: (id) => {
        const current = favorites.getSnapshot()
        favorites.set(current.includes(id) ? current.filter(value => value !== id) : [...current, id])
      },
      ensureSession: () => {
        if (!main()) ctx.uiWorkspace.startSession()
      },
      closeDirections: () => { directions.set(false) },
      chooseDirection: async (preset, prompt) => {
        const current = main()
        if (!current?.blank) return 'workspace'
        const binding = ctx.sessions.binding(current.id)
        if (!binding) return 'blocked'
        const result = await ctx.remote.agentPresets.select(current.id, preset)
        if (!result.ok) return 'failed'
        const latest = main()
        const actx = ctx.sessions.scope(current.id)
        if (!latest?.blank || latest.id !== current.id || !actx || ctx.sessions.binding(current.id) !== binding) return 'blocked'
        const status = ctx.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' })
        if (status !== 'applied') return 'blocked'
        ctx.conversation.input.for(actx).focus()
        return null
      },
    }),
  }, WorkbenchHero))
  ctx.slots.inject('conversation.input.placeholder', () => ctx.slots.register({
    name: 'conversation.input.placeholder', locale: 'workbench',
    select: ({ sessionId }) => ctx.sessions.list.getSnapshot().byId[sessionId]?.blank ? {} : null,
  }, WorkbenchPlaceholder))
}
