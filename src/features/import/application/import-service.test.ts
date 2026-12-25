import { describe, expect, it } from 'vitest'
import shop from '../fixtures/shop-v21.collection.json?raw'
import staging from '../fixtures/staging.environment.json?raw'
import globals from '../fixtures/globals.json?raw'
import notPostman from '../fixtures/not-postman.json?raw'
import type { ApiCollection } from '@/features/collections/domain/collection'
import type { RequestDef } from '@/features/request/domain/request'
import type { EnvironmentDraft, ImportSink } from '../domain/import-sink'
import { createImportService, findConflicts, uniqueName } from './import-service'

function fakeSink(existing: { id: string; name: string }[] = []) {
  const saved = {
    collections: [] as string[],
    endpoints: [] as RequestDef[],
    folders: 0,
    environments: [] as EnvironmentDraft[],
  }
  const sink: ImportSink = {
    createCollection: async (workspaceId, name) => {
      saved.collections.push(name)
      return { id: `c${saved.collections.length}`, workspaceId, name } as ApiCollection
    },
    applySettings: async () => {},
    saveFolder: async () => {
      saved.folders += 1
    },
    saveEndpoint: async (_workspaceId, _collectionId, endpoint) => {
      saved.endpoints.push(endpoint)
    },
    listEnvironments: async () => existing,
    saveEnvironment: async (_workspaceId, draft) => {
      saved.environments.push(draft)
    },
  }
  return { sink, saved }
}

const files = [
  { name: 'a.json', text: shop },
  { name: 'b.json', text: staging },
  { name: 'c.json', text: globals },
  { name: 'd.json', text: notPostman },
]

describe('uniqueName / findConflicts', () => {
  it('numbers duplicates case-insensitively', () => {
    expect(uniqueName('Staging', [])).toBe('Staging')
    expect(uniqueName('Staging', ['staging'])).toBe('Staging (2)')
    expect(uniqueName('Staging', ['Staging', 'Staging (2)'])).toBe('Staging (3)')
  })

  it('matches planned environments with existing ones by name', () => {
    const environment = { id: 'e1', name: ' staging ', scope: 'environment' as const, variables: [], warnings: [] }
    expect(findConflicts([environment], [{ id: 'x', name: 'Staging' }])).toEqual({
      e1: { id: 'x', name: 'Staging' },
    })
  })
})

describe('read', () => {
  it('sorts several files by content and reports the one it cannot read', async () => {
    const bundle = await createImportService(fakeSink().sink).read(files)
    expect(bundle.collections).toHaveLength(1)
    expect(bundle.environments.map((item) => item.environment.name)).toEqual([
      'Staging',
      'Workspace Globals',
    ])
    expect(bundle.failures).toEqual([{ fileName: 'd.json', error: 'import.error.unknownFile' }])
  })
})

describe('apply', () => {
  it('writes scripts of both kinds onto endpoints and reports progress', async () => {
    const { sink, saved } = fakeSink()
    const service = createImportService(sink)
    const bundle = await service.read(files)
    const steps: number[] = []
    const outcome = await service.apply('w1', bundle, {
      teamId: null,
      onProgress: (progress) => steps.push(progress.done),
    })

    const otp = saved.endpoints.find((item) => item.name === 'Send OTP')!
    expect(otp.preScript).toContain("pm.variables.set('phone'")
    expect(otp.script).toContain("pm.environment.set('otp_id'")
    const list = saved.endpoints.find((item) => item.name === 'List users')!
    expect(list.preScript).toBe("pm.variables.set('stamp', Date.now().toString())")
    expect(outcome.endpoints).toBe(saved.endpoints.length)
    expect(steps.at(-1)).toBe(
      saved.endpoints.length + saved.folders + 1 + bundle.environments.length,
    )
    expect(outcome.environments).toEqual({ created: 2, overwritten: 0 })
  })

  it('keeps both on conflict by default and overwrites when asked', async () => {
    const existing = [{ id: 'old', name: 'Staging' }]
    const service = createImportService(fakeSink(existing).sink)
    const bundle = await service.read([files[1]])

    const keep = fakeSink(existing)
    await createImportService(keep.sink).apply('w1', bundle, { teamId: null })
    expect(keep.saved.environments).toHaveLength(1)
    expect(keep.saved.environments[0]).toMatchObject({ id: null, name: 'Staging (2)' })

    const overwrite = fakeSink(existing)
    const id = bundle.environments[0].environment.id
    await createImportService(overwrite.sink).apply('w1', bundle, {
      teamId: null,
      choices: { [id]: 'overwrite' },
    })
    expect(overwrite.saved.environments[0]).toMatchObject({ id: 'old', name: 'Staging' })
    expect(overwrite.saved.environments[0].variables.length).toBeGreaterThan(0)
  })

  it('imports an environment alone without touching collections', async () => {
    const { sink, saved } = fakeSink()
    const service = createImportService(sink)
    const outcome = await service.apply('w1', await service.read([files[1]]), { teamId: null })
    expect(saved.collections).toEqual([])
    expect(outcome.collectionId).toBeNull()
  })
})
