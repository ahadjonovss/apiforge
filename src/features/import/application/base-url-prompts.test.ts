import { describe, expect, it } from 'vitest'
import { createImportService } from './import-service'
import { findBaseUrlPrompts, isValidBaseUrl } from './base-url-prompts'
import { parsePostmanFile } from './parse-postman-file'
import type { ImportPlan, PlannedEnvironment } from '../domain/import-plan'
import type { ImportSink } from '../domain/import-sink'

function collection(gateway: string | null) {
  return JSON.stringify({
    info: {
      name: 'Promoter',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: gateway === null ? [] : [{ key: 'gateway', value: gateway }],
    item: [
      {
        name: 'Login',
        request: {
          method: 'POST',
          url: { raw: '{{gateway}}/auth/login', host: ['{{gateway}}'], path: ['auth', 'login'] },
        },
      },
    ],
  })
}

function plan(gateway: string | null): ImportPlan {
  const parsed = parsePostmanFile(collection(gateway))
  if (parsed.kind !== 'collection') throw new Error('expected collection')
  return parsed.plan
}

function environment(key: string, value: string, enabled = true): PlannedEnvironment {
  return {
    id: 'e1',
    name: 'Dev',
    scope: 'environment',
    variables: [{ id: 'v1', key, value, enabled, secret: false }],
    warnings: [],
  }
}

describe('findBaseUrlPrompts', () => {
  it('asks when the base URL variable is missing or empty', () => {
    expect(findBaseUrlPrompts([plan(null)], [])).toEqual([
      { index: 0, variable: 'gateway', value: '', reason: 'missing' },
    ])
    expect(findBaseUrlPrompts([plan('')], [])[0]).toMatchObject({ reason: 'missing' })
  })

  it('asks when the value is a sample host', () => {
    expect(findBaseUrlPrompts([plan('https://postman-echo.com')], [])).toEqual([
      { index: 0, variable: 'gateway', value: 'https://postman-echo.com', reason: 'placeholder' },
    ])
    expect(findBaseUrlPrompts([plan('https://api.example.com/v1')], [])).toHaveLength(1)
  })

  it('stays quiet for a real address', () => {
    expect(findBaseUrlPrompts([plan('https://gateway.dev.alifshop.pk/m/promoter')], [])).toEqual([])
  })

  it('stays quiet when an imported environment supplies the value', () => {
    const environments = [environment('gateway', 'https://gateway.dev.alifshop.pk')]
    expect(findBaseUrlPrompts([plan('https://postman-echo.com')], environments)).toEqual([])
  })

  it('still asks when the environment value is empty or disabled', () => {
    expect(findBaseUrlPrompts([plan(null)], [environment('gateway', '')])).toHaveLength(1)
    expect(findBaseUrlPrompts([plan(null)], [environment('gateway', 'https://x.uz', false)])).toHaveLength(1)
  })
})

describe('isValidBaseUrl', () => {
  it('accepts addresses and variables only', () => {
    expect(isValidBaseUrl('https://a.uz/m/promoter')).toBe(true)
    expect(isValidBaseUrl(' http://localhost:8080 ')).toBe(true)
    expect(isValidBaseUrl('{{gateway}}')).toBe(true)
    expect(isValidBaseUrl('gateway.dev')).toBe(false)
    expect(isValidBaseUrl('https://a b')).toBe(false)
  })
})

describe('apply with base URL values', () => {
  function sinkRecording() {
    const settings: { variables: { key: string; value: string }[] }[] = []
    const sink: ImportSink = {
      createCollection: async (workspaceId, name) => ({ id: 'c1', workspaceId, name }) as never,
      applySettings: async (_w, _c, value) => {
        settings.push({ variables: value.variables ?? [] })
      },
      saveFolder: async () => {},
      saveEndpoint: async () => {},
      listEnvironments: async () => [],
      saveEnvironment: async () => {},
    }
    return { sink, settings }
  }

  async function run(gateway: string | null, baseUrls: Record<number, string>) {
    const { sink, settings } = sinkRecording()
    const service = createImportService(sink)
    const bundle = await service.read([{ name: 'p.json', text: collection(gateway) }])
    await service.apply('w1', bundle, { baseUrls })
    return settings[0].variables
  }

  it('overwrites a placeholder value with the entered address', async () => {
    const variables = await run('https://postman-echo.com', { 0: ' https://gateway.dev.alifshop.pk/m/promoter ' })
    expect(variables.find((item) => item.key === 'gateway')?.value).toBe(
      'https://gateway.dev.alifshop.pk/m/promoter',
    )
    expect(variables.filter((item) => item.key === 'gateway')).toHaveLength(1)
  })

  it('adds the variable when the file had none', async () => {
    const variables = await run(null, { 0: 'https://gateway.alifshop.pk/m/promoter' })
    expect(variables).toEqual([
      expect.objectContaining({ key: 'gateway', value: 'https://gateway.alifshop.pk/m/promoter' }),
    ])
  })

  it('keeps the file value when the field was left empty', async () => {
    expect((await run('https://postman-echo.com', { 0: '  ' })).find((item) => item.key === 'gateway')?.value).toBe(
      'https://postman-echo.com',
    )
    expect((await run('https://postman-echo.com', {})).find((item) => item.key === 'gateway')?.value).toBe(
      'https://postman-echo.com',
    )
  })
})
