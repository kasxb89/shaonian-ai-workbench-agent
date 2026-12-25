/** Each workbench activity selects its own published teaching prompt. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import type { Config as Persona } from '@deepseek-ai/dsh-persona'
import { WORKBENCH_DIRECTIONS } from '@deepseek-ai/dsh-workbench-home/src/client/directions.ts'
import { directionZh } from '@deepseek-ai/dsh-workbench-home/src/client/direction-locale.ts'
import { expect, it } from 'vitest'

it('ships a distinct complete teaching prompt for each activity in the workbench', () => {
  const root = new URL('../', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as {
    files: string[]
    dsh: { bundle: { patch: string[] } }
  }
  const files = WORKBENCH_DIRECTIONS.map(({ id }) => `presets/youth-${id}.patch.yml`)
  expect(manifest.files.filter(file => file.startsWith('presets/youth-')).sort()).toEqual([...files].sort())
  expect(manifest.dsh.bundle.patch.filter(file => file.startsWith('./presets/youth-')).sort())
    .toEqual(files.map(file => `./${file}`).sort())

  const prompts = new Set<string>()
  for (const { id } of WORKBENCH_DIRECTIONS) {
    const file = fileURLToPath(new URL(`presets/youth-${id}.patch.yml`, root))
    const declarations = loadOverlayPatches(id, file).flatMap(patch => patch.insert ?? [])
    expect(declarations).toMatchObject([{
      id: `preset-youth-${id}`,
      name: '@deepseek-ai/dsh-agent-preset',
      config: { id, name: directionZh[`${id}.title`] },
    }])
    const { plugins } = declarations[0]!.config as PresetDefinition
    const persona = plugins.find(row => row.name === '@deepseek-ai/dsh-persona')?.config as Persona
    expect(persona).toMatchObject({ complete: true, includeRuntimeContext: false })
    expect(persona.prefix).toContain('./作品/')
    prompts.add(persona.prefix)
  }
  expect(prompts.size).toBe(WORKBENCH_DIRECTIONS.length)
})
