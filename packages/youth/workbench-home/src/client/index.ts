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
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { fileAddressFor } from '@deepseek-ai/dsh-util-workspace-path'
import type {} from '@deepseek-ai/dsh-workbench-works/remote'
import workbenchWorksRemote from '@deepseek-ai/dsh-workbench-works/remote'
import './theme.css'
import './shell.css'
import './composer.css'
import { CreationSteps, type CreationStepsInjected } from './CreationSteps.tsx'
import { en, zh } from './locales.ts'
import { StepsStore } from './steps-store.ts'
import { OwnedDrafts } from './draft-ownership.ts'
import { WorkbenchAssistant, WorkbenchHero, WorkbenchPlaceholder, type WorkbenchHeroInjected } from './WorkbenchHero.tsx'
import {
  WorkbenchCreate, WorkbenchNavigation, WorkbenchSidebarMark, WorkbenchSidebarName,
  type WorkbenchNavigationInjected,
} from './WorkbenchBrand.tsx'
import { WORKBENCH_DIRECTIONS, type Direction, type Example } from './directions.ts'
import { WorksStore, type WorkCard } from './works-store.ts'
import { PublicationStore } from './publication-store.ts'

/** Services used by workbench navigation, preset selection and draft initialization. */
export const inject = [
  'slots', 'locale', 'layout', 'conversation', 'sessions', 'uiWorkspace', 'remote', 'remote:agentPresets', 'sidebarRight',
]

/**
 * Register workbench views and keep the example selection local to this client.
 * @param ctx - Client root context.
 * @returns disposer joining the browser UI and the mounted works Remote.
 */
export async function apply(ctx: ClientContext): Promise<() => Promise<void>> {
  const disposeRemote = await ctx.remote.$mount(workbenchWorksRemote)
  const ui = ctx.inject(['remote:workbenchWorks'], (scope: ClientContext) => { registerWorkbench(scope) })
  try {
    await ui
  } catch (error) {
    await ui.dispose()
    await disposeRemote()
    throw error
  }
  return async () => {
    await ui.dispose()
    await disposeRemote()
  }
}

/** Register dictionaries, navigation, slots and the stores they share. */
function registerWorkbench(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register('workbench', { zh, en, es: en, ja: en, fr: en, pt: en, de: en, ru: en }), 'workbench: dictionaries')
  ctx.effect(() => ctx.layout.mountTopNavigation(), 'workbench: top navigation')
  const t = ctx.locale.bind('workbench')
  const example = createSnapshotStore<Example>('moon')
  const directions = createSnapshotStore(false)
  const greeting = createSnapshotStore(true)
  const startRunning = createSnapshotStore(false)
  const favorites = createSnapshotStore<readonly Direction[]>([], { persist: { name: 'youth.workbench.favorites' } })
  const saved = favorites.getSnapshot()
  const valid = WORKBENCH_DIRECTIONS.filter(item => Array.isArray(saved) && saved.includes(item.id)).map(item => item.id)
  if (!Array.isArray(saved) || saved.length !== valid.length) favorites.set(valid)

  const worksStore = new WorksStore({
    remote: {
      list: sessionId => ctx.remote.workbenchWorks.list({ sessionId }),
      rename: (sessionId, folder, name) => ctx.remote.workbenchWorks.rename({ sessionId, folder, name }),
      remove: (sessionId, folder) => ctx.remote.workbenchWorks.delete({ sessionId, folder }),
      readCover: async (sessionId, path) => {
        const result = await ctx.remote.workspaceFiles.readBytes(sessionId, path, {})
        return result.ok ? result.value.data : undefined
      },
    },
  })
  ctx.effect(() => () => { worksStore.dispose() }, 'workbench: works covers')
  const publications = new PublicationStore({
    list: sessionId => ctx.remote.workbenchWorks.publications({ sessionId }),
    publish: (sessionId, folder) => ctx.remote.workbenchWorks.publish({ sessionId, folder }),
    unpublish: (sessionId, id) => ctx.remote.workbenchWorks.unpublish({ sessionId, id }),
  })
  ctx.effect(() => () => { publications.setSession(undefined) }, 'workbench: publications')
  const steps = new StepsStore()
  /** Draft text last written wholly by the workbench, per Session, so switching direction replaces it instead of stacking. */
  const drafts = new OwnedDrafts()

  const main = () => Object.values(ctx.sessions.list.getSnapshot().byId)
    .find(session => (session.retainedBy.mainView ?? 0) > 0)
  const directionOfExample = (id: Example): Direction | undefined =>
    WORKBENCH_DIRECTIONS.find(item => item.example === id)?.id
  const resetStartedDirection = (next: Example): void => {
    const current = main()
    if (current === undefined || !current.blank) return
    const progress = steps.progressOf(current.id)
    if (progress === undefined || progress.direction === directionOfExample(next)) return
    const actx = ctx.sessions.scope(current.id)
    if (actx !== undefined) {
      const input = ctx.conversation.input.for(actx)
      if (drafts.owns(current.id, input.state.getSnapshot().draft)) input.setDraft('')
    }
    drafts.forget(current.id)
    steps.clear(current.id)
  }
  const showExample = (id: Example, run: boolean) => {
    resetStartedDirection(id)
    startRunning.set(run)
    example.set(id)
    directions.set(false)
    greeting.set(false)
  }
  ctx.effect(() => {
    const sync = (): void => {
      const id = main()?.id
      steps.setMainSession(id)
      worksStore.setSession(id)
      publications.setSession(id)
    }
    sync()
    return ctx.sessions.list.subscribe(sync)
  }, 'workbench: session sync')
  const showHome = (picker: boolean) => {
    directions.set(picker)
    if (picker) greeting.set(false)
    ctx.layout.selectPanel(null)
    if (main()?.blank !== true) ctx.uiWorkspace.startSession()
  }
  const onHome = () => {
    greeting.set(true)
    showHome(false)
  }
  const onDirections = () => { showHome(true) }
  const insertDraft = (sessionId: SessionId, prompt: string): boolean => {
    const binding = ctx.sessions.binding(sessionId)
    const actx = ctx.sessions.scope(sessionId)
    if (!binding || !actx) return false
    const input = ctx.conversation.input.for(actx)
    const before = input.state.getSnapshot().draft
    const status = ctx.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' })
    if (status !== 'applied') return false
    drafts.appended(sessionId, before, input.state.getSnapshot().draft)
    input.focus()
    return true
  }
  const continueWork = (work: WorkCard): void => {
    ctx.layout.selectPanel(null)
    directions.set(false)
    greeting.set(true)
    const prompt = t('works.continueDraft', { title: work.title, path: work.entryPath })
    const current = main()
    if (current?.blank === true && insertDraft(current.id, prompt)) return
    ctx.uiWorkspace.startSession(undefined, { prompt, whenDraftExists: 'append' })
  }
  const runWork = (work: WorkCard): void => {
    const sessionId = main()?.id
    if (sessionId === undefined) return
    const address = fileAddressFor(sessionId, undefined, work.entryPath)
    const openMounted = (): boolean => {
      try {
        ctx.sidebarRight.openResource(address)
      } catch (_surfaceNotReady) {
        /* The dock surface can miss the first frame; the per-Session opener below still opens the preview. */
        return false
      }
      return true
    }
    if (ctx.sidebarRight.mounted.getSnapshot() === sessionId && openMounted()) {
      ctx.sidebarRight.enterFullscreen()
      return
    }
    try {
      ctx.sidebarRight.openResourceIn(sessionId, address)
    } catch (_noSurface) {
      /* A Session without an adopted dock surface cannot show the preview. */
    }
  }
  ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({ name: 'sidebar.brand.mark' }, WorkbenchSidebarMark))
  ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
    name: 'sidebar.brand.name', locale: 'workbench',
  }, WorkbenchSidebarName))
  ctx.slots.inject('sidebar.session.action', () => ctx.slots.register({
    name: 'sidebar.session.action', id: 'youth-new', order: 100, locale: 'workbench',
    inject: () => ({ onHome }),
  }, WorkbenchCreate))
  ctx.slots.inject('sidebar.workbench', () => ctx.slots.register({
    name: 'sidebar.workbench', id: 'youth-navigation', order: 10, locale: 'workbench',
    inject: (): WorkbenchNavigationInjected => ({
      onHome,
      onDirections,
      refreshWorks: () => { void worksStore.refresh() },
      runWork,
      continueWork,
      renameWork: (folder, name) => worksStore.rename(folder, name),
      removeWork: folder => worksStore.remove(folder),
      toggleWorkFavorite: (folder) => { worksStore.toggleFavorite(folder) },
      publicationActions: publications.actions,
      hooks: { directions, works: worksStore.state, publications: publications.state },
    }),
  }, WorkbenchNavigation))
  ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
    name: 'conversation.hero.frame', id: 'youth-workbench', order: 10, locale: 'workbench',
    inject: (): WorkbenchHeroInjected => ({
      hooks: { example, directions, greeting, startRunning, favorites, steps: steps.state },
      showExample,
      openDirections: onDirections,
      toggleFavorite: (id) => {
        const current = favorites.getSnapshot()
        favorites.set(current.includes(id) ? current.filter(value => value !== id) : [...current, id])
      },
      ensureSession: () => {
        if (!main()) ctx.uiWorkspace.startSession()
      },
      closeDirections: () => { directions.set(false); greeting.set(true) },
      prepareExample: async (id) => {
        const current = main()
        if (!current) return null
        const result = await ctx.remote.workbenchWorks.importExample({ sessionId: current.id, example: id })
        return result.ok ? result.value.path : null
      },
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
        const input = ctx.conversation.input.for(actx)
        const replacesOwned = drafts.replaces(current.id, input.state.getSnapshot().draft)
        const status = ctx.conversation.input.requestDraftInitialization(binding, {
          prompt,
          whenDraftExists: replacesOwned ? 'replace' : 'append',
        })
        if (status !== 'applied') return 'blocked'
        if (replacesOwned) drafts.replaced(current.id, input.state.getSnapshot().draft)
        else drafts.forget(current.id)
        steps.begin(current.id, preset)
        input.focus()
        return null
      },
    }),
  }, WorkbenchHero))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'youth-steps', order: 4, locale: 'workbench',
    inject: (): CreationStepsInjected => ({
      hooks: { steps: steps.state, locale: ctx.locale },
      select: (id, index) => { steps.select(id, index) },
      toggleDone: (id, index, stepCount) => { steps.toggleDone(id, index, stepCount) },
      setHidden: (id, hidden) => { steps.setHidden(id, hidden) },
      clear: (id) => { steps.clear(id) },
      insertSuggestion: (id, text) => insertDraft(id, text),
      advanceStep: (id, index, stepCount) => { steps.advanceAfterInsert(id, index, stepCount) },
    }),
  }, CreationSteps))
  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left', id: 'workbench-assistant', order: 0, locale: 'workbench',
  }, WorkbenchAssistant))
  ctx.slots.inject('conversation.input.placeholder', () => ctx.slots.register({
    name: 'conversation.input.placeholder', locale: 'workbench',
    select: ({ sessionId }) => ctx.sessions.list.getSnapshot().byId[sessionId]?.blank ? {} : null,
  }, WorkbenchPlaceholder))
}
