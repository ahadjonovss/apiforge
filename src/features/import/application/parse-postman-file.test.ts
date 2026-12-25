import { describe, expect, it } from 'vitest'
import shop from '../fixtures/shop-v21.collection.json?raw'
import staging from '../fixtures/staging.environment.json?raw'
import globals from '../fixtures/globals.json?raw'
import notPostman from '../fixtures/not-postman.json?raw'
import { ImportFailure } from '../domain/import-plan'
import { detectPostmanKind, parsePostmanEnvironment, parsePostmanFile } from './parse-postman-file'

describe('detectPostmanKind', () => {
  it('tells collections and environments apart by content', () => {
    expect(detectPostmanKind(JSON.parse(shop))).toBe('collection')
    expect(detectPostmanKind(JSON.parse(staging))).toBe('environment')
    expect(detectPostmanKind(JSON.parse(globals))).toBe('environment')
  })

  it('does not rely on file names or scope markers alone', () => {
    expect(detectPostmanKind({ name: 'x', values: [{ key: 'a', value: '1' }] })).toBe('environment')
    expect(detectPostmanKind({ environment: { name: 'x', values: [] } })).toBe('environment')
    expect(detectPostmanKind({ collection: { info: { name: 'c' } } })).toBe('collection')
  })

  it('returns null for unrelated JSON', () => {
    expect(detectPostmanKind(JSON.parse(notPostman))).toBeNull()
    expect(detectPostmanKind([])).toBeNull()
    expect(detectPostmanKind(null)).toBeNull()
  })
})

describe('parsePostmanFile', () => {
  it('routes by kind', () => {
    expect(parsePostmanFile(shop).kind).toBe('collection')
    expect(parsePostmanFile(staging).kind).toBe('environment')
  })

  it('rejects unknown and non-JSON files', () => {
    expect(() => parsePostmanFile(notPostman)).toThrow(ImportFailure)
    expect(() => parsePostmanFile('<xml/>')).toThrowError('import.error.notJson')
    expect(() => parsePostmanFile(notPostman)).toThrowError('import.error.unknownFile')
  })
})

describe('parsePostmanEnvironment', () => {
  const environment = parsePostmanEnvironment(staging)

  it('keeps name, secrets and the enabled flag', () => {
    expect(environment.name).toBe('Staging')
    expect(environment.scope).toBe('environment')
    expect(environment.variables.find((item) => item.key === 'token')).toMatchObject({
      secret: true,
      value: '',
    })
    expect(environment.variables.find((item) => item.key === 'login')?.enabled).toBe(false)
  })

  it('keeps nested references as they are', () => {
    expect(environment.variables.find((item) => item.key === 'full_url')?.value).toBe(
      'https://{{domain}}/api',
    )
  })

  it('keeps the last of duplicate keys and drops empty keys', () => {
    const pages = environment.variables.filter((item) => item.key === 'page')
    expect(pages.map((item) => item.value)).toEqual(['3'])
    expect(environment.variables.some((item) => item.key === '')).toBe(false)
    expect(environment.warnings.map((item) => item.key)).toEqual(
      expect.arrayContaining(['import.warn.duplicateVariables', 'import.warn.emptyVariables']),
    )
  })

  it('imports globals as an environment with a note', () => {
    const imported = parsePostmanEnvironment(globals)
    expect(imported.scope).toBe('globals')
    expect(imported.name).toBe('Workspace Globals')
    expect(imported.variables).toHaveLength(2)
    expect(imported.warnings.map((item) => item.key)).toContain('import.warn.globals')
  })

  it('names an unnamed export and refuses an empty one', () => {
    expect(
      parsePostmanEnvironment({ values: [{ key: 'a', value: '1' }], _postman_variable_scope: 'globals' }).name,
    ).toBe('Globals')
    expect(() => parsePostmanEnvironment({ name: 'x', values: [] })).toThrowError(
      'import.error.emptyEnvironment',
    )
  })
})
