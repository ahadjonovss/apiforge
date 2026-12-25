import { describe, expect, it } from 'vitest'
import shop from '../fixtures/shop-v21.collection.json?raw'
import legacy from '../fixtures/legacy-v20.collection.json?raw'
import { ImportFailure } from '../domain/import-plan'
import { parsePostmanCollection } from './parse-postman'

const plan = parsePostmanCollection(shop)
const byName = (name: string) => {
  const found = plan.endpoints.find((endpoint) => endpoint.name === name)
  if (!found) throw new Error(`no endpoint ${name}`)
  return found
}
const folder = (name: string) => plan.folders.find((item) => item.name === name)!
const warning = (key: string) => plan.warnings.find((item) => item.key === key)

describe('structure', () => {
  it('keeps folder nesting deeper than three levels', () => {
    const depth = (id: string | null): number =>
      id === null ? 0 : 1 + depth(plan.folders.find((item) => item.id === id)!.parentId)
    expect(depth(byName('Deep request').folderId)).toBe(3)
    expect(folder('Admin').parentId).toBe(folder('Profiles').id)
  })

  it('numbers folders and endpoints separately inside a parent', () => {
    expect(folder('Auth').order).toBe(0)
    expect(folder('Users').order).toBe(1)
    expect(byName('Send OTP').order).toBe(0)
    expect(folder('Profiles').order).toBe(0)
  })

  it('names unnamed requests after their address', () => {
    expect(plan.endpoints.some((endpoint) => endpoint.name === 'api.example.com/trace')).toBe(true)
  })

  it('falls back to GET for an unknown method and says so', () => {
    expect(byName('api.example.com/trace').method).toBe('GET')
    expect(warning('import.warn.method')?.params?.count).toBe(1)
  })

  it('carries collection name, docs and description', () => {
    expect(plan.collection.name).toBe('Shop API')
    expect(plan.collection.docs).toContain('Second line')
    expect(plan.collection.description).toBe('Internal shop backend.')
  })
})

describe('variables', () => {
  const variables = plan.collection.variables

  it('keeps empty secret variables and flags them', () => {
    const token = variables.find((item) => item.key === 'token')
    expect(token).toMatchObject({ value: '', secret: true, enabled: true })
    expect(warning('import.warn.emptyVariables')?.params?.names).toContain('token')
  })

  it('keeps nested references untouched', () => {
    expect(variables.find((item) => item.key === 'api_root')?.value).toBe('{{base_url}}/api')
  })

  it('collapses duplicate keys preferring the enabled one and ignores empty keys', () => {
    const legacyVariables = variables.filter((item) => item.key === 'legacy')
    expect(legacyVariables).toHaveLength(1)
    expect(legacyVariables[0]).toMatchObject({ value: 'new', enabled: true })
    expect(variables.some((item) => item.key === '')).toBe(false)
    expect(warning('import.warn.duplicateVariables')?.params?.count).toBe(1)
  })
})

describe('requests', () => {
  it('keeps disabled headers and query params as disabled', () => {
    const otp = byName('Send OTP')
    expect(otp.headers.find((item) => item.key === 'X-Debug')).toMatchObject({
      enabled: false,
      description: 'debug only',
    })
    expect(otp.params.map((item) => [item.key, item.enabled])).toEqual([
      ['lang', true],
      ['debug', false],
    ])
    expect(otp.url).toBe('{{base_url}}/auth/send-otp')
  })

  it('reads the query from a string url', () => {
    const list = byName('List users')
    expect(list.url).toBe('{{base_url}}/users')
    expect(list.params.map((item) => [item.key, item.value])).toEqual([
      ['page', '{{page}}'],
      ['size', '10'],
    ])
  })

  it('imports docs and response examples', () => {
    const otp = byName('Send OTP')
    expect(otp.docs).toBe('Sends an OTP code')
    expect(otp.responseDocs.map((item) => [item.status, item.title])).toEqual([
      ['200', 'Sent'],
      ['429', 'Too many'],
    ])
  })

  it('substitutes path variables that have a value', () => {
    expect(byName('Deep request').url).toBe('{{base_url}}/profiles/42/admin')
  })

  it('reads a string header block', () => {
    expect(byName('Signed').headers.map((item) => item.key)).toEqual(['X-Legacy', 'X-Other'])
  })

  it('warns about dynamic variables', () => {
    expect(warning('import.warn.dynamicVariables')?.params?.names).toBe('{{$guid}}')
  })
})

describe('bodies', () => {
  it('maps raw json', () => {
    const body = byName('Send OTP').body
    expect(body.mode).toBe('json')
    expect(body.raw).toContain('{{phone}}')
  })

  it('keeps urlencoded rows including disabled', () => {
    const rows = byName('Form login').body.urlencoded!
    expect(rows.map((item) => [item.key, item.enabled])).toEqual([
      ['grant_type', true],
      ['scope', false],
    ])
  })

  it('keeps form-data files as file fields to reselect', () => {
    const fields = byName('Create user').body.formData!
    expect(fields.map((item) => [item.key, item.type, item.enabled])).toEqual([
      ['name', 'text', true],
      ['avatar', 'file', true],
      ['skipped', 'text', false],
    ])
    expect(fields[1].fileName).toBe('me.png')
    expect(warning('import.warn.formDataFiles')?.params?.count).toBe(1)
  })

  it('survives invalid graphql variables', () => {
    const body = byName('Search').body
    expect(body.mode).toBe('json')
    expect(JSON.parse(body.raw!)).toEqual({ query: 'query { users { id } }', variables: {} })
    expect(warning('import.warn.graphqlVariables')).toBeDefined()
  })

  it('turns a file body into a binary body', () => {
    expect(byName('Upload binary').body).toMatchObject({ mode: 'binary', binaryName: 'payload.bin' })
  })
})

describe('auth', () => {
  it('leaves collection auth on the collection', () => {
    expect(plan.collection.auth).toEqual({ mode: 'bearer', bearer: { token: '{{token}}' } })
  })

  it('copies folder auth into the requests of that folder, at any depth', () => {
    const expected = { mode: 'basic', basic: { username: '{{login}}', password: '{{password}}' } }
    expect(byName('Send OTP').auth).toEqual(expected)
    expect(byName('Deep request').auth).toEqual(expected)
    expect(warning('import.warn.folderAuth')?.params?.count).toBe(1)
  })

  it('keeps inheritance where nothing is overridden', () => {
    expect(byName('Create user').auth).toEqual({ mode: 'inherit' })
  })

  it('honours noauth on a request', () => {
    expect(byName('List users').auth).toEqual({ mode: 'none' })
  })

  it('uses an oauth2 access token as bearer and warns', () => {
    expect(byName('Form login').auth).toEqual({ mode: 'bearer', bearer: { token: 'ya29.token' } })
    expect(warning('import.warn.oauth2Token')).toBeDefined()
  })

  it('reports unsupported schemes', () => {
    expect(byName('Signed').auth).toEqual({ mode: 'none' })
    expect(warning('import.warn.authUnsupported')?.params).toMatchObject({ type: 'awsv4' })
  })
})

describe('scripts', () => {
  it('wraps the whole chain for a request, outermost first', () => {
    const script = byName('Send OTP').preScript
    const order = ['collection "Shop API"', 'folder "Auth"', 'request "Send OTP"'].map((label) =>
      script.indexOf(label),
    )
    expect(order.every((index) => index >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(script).toContain("pm.variables.set('phone', '998901234567')")
  })

  it('keeps nested folder scripts in the chain', () => {
    const script = byName('Deep request').preScript
    expect(script).toContain('folder "Auth"')
    expect(script).toContain("console.log('deep pre')")
    expect(script).not.toContain('folder "Profiles"')
  })

  it('builds the post-response chain the same way', () => {
    const script = byName('Send OTP').script
    expect(script.indexOf('collection "Shop API"')).toBeLessThan(script.indexOf('folder "Auth"'))
    expect(script).toContain("pm.environment.set('otp_id'")
  })

  it('does not wrap a lone request script', () => {
    const solo = parsePostmanCollection({
      info: { name: 'x', schema: 'v2.1' },
      item: [
        {
          name: 'a',
          event: [{ listen: 'test', script: { exec: ['pm.test("a", () => {})'] } }],
          request: { url: 'https://x.test' },
        },
      ],
    })
    expect(solo.endpoints[0].script).toBe('pm.test("a", () => {})')
    expect(solo.endpoints[0].preScript).toBe('')
  })

  it('counts imported scripts', () => {
    expect(plan.stats).toEqual({ preScripts: 4, postScripts: 3, endpointsWithScripts: plan.endpoints.length })
  })

  it('lists unsupported APIs with where they were used', () => {
    const entry = plan.warnings.find(
      (item) => item.key === 'import.warn.scriptApi' && item.params?.api === 'pm.sendRequest',
    )
    expect(entry?.params?.names).toContain('Send OTP')
  })

  it('ignores disabled events', () => {
    const result = parsePostmanCollection({
      info: { name: 'x' },
      item: [
        {
          name: 'a',
          event: [{ listen: 'test', disabled: true, script: { exec: ['x()'] } }],
          request: { url: 'https://x.test' },
        },
      ],
    })
    expect(result.endpoints[0].script).toBe('')
  })

  it('accepts exec as a single string', () => {
    const result = parsePostmanCollection({
      info: { name: 'x' },
      item: [
        {
          name: 'a',
          event: [{ listen: 'prerequest', script: { exec: 'one()' } }],
          request: { url: 'https://x.test' },
        },
      ],
    })
    expect(result.endpoints[0].preScript).toBe('one()')
  })
})

describe('base url promotion', () => {
  const make = (urls: string[]) =>
    parsePostmanCollection({
      info: { name: 'x' },
      item: urls.map((url, index) => ({ name: `r${index}`, request: { url } })),
    })

  it('promotes a shared leading variable', () => {
    const result = make(['{{host}}/a', '{{host}}/b/c', '{{host}}'])
    expect(result.collection.baseUrl).toBe('{{host}}')
    expect(result.endpoints.map((item) => item.url)).toEqual(['/a', '/b/c', ''])
  })

  it('does not promote when the variable is followed by a port', () => {
    const result = make(['{{host}}:{{port}}/a', '{{host}}:{{port}}/b'])
    expect(result.collection.baseUrl).toBe('')
    expect(result.endpoints[0].url).toBe('{{host}}:{{port}}/a')
  })

  it('does not promote when the variable is glued to the path', () => {
    expect(make(['{{host}}a', '{{host}}b']).collection.baseUrl).toBe('')
  })

  it('does not promote across different variables', () => {
    expect(make(['{{a}}/x', '{{b}}/x']).collection.baseUrl).toBe('')
  })
})

describe('v2.0 and robustness', () => {
  it('reads a v2.0 collection with host, port and path arrays', () => {
    const result = parsePostmanCollection(legacy)
    expect(result.collection.description).toBe('Old collection')
    expect(result.endpoints[0].url).toBe('http://localhost:8099/v1/health')
    expect(result.endpoints[0].headers[0]).toMatchObject({ key: 'Accept', enabled: true })
    expect(result.endpoints[1].url).toBe('{{host}}:{{port}}/status')
    expect(result.collection.baseUrl).toBe('')
  })

  it('unwraps the API envelope', () => {
    const result = parsePostmanCollection({
      collection: { info: { name: 'wrapped' }, item: [{ name: 'a', request: { url: 'https://x.test' } }] },
    })
    expect(result.collection.name).toBe('wrapped')
  })

  it('rejects broken input with explicit errors', () => {
    const code = (source: string) => {
      try {
        parsePostmanCollection(source)
      } catch (failure) {
        return failure instanceof ImportFailure ? failure.message : 'other'
      }
      return 'none'
    }
    expect(code('{nope')).toBe('import.error.notJson')
    expect(code('{"hello":1}')).toBe('import.error.notCollection')
    expect(code('[]')).toBe('import.error.notCollection')
    expect(code('{"info":{"name":"x"},"item":[]}')).toBe('import.error.empty')
    expect(code('{"requests":[],"order":[]}')).toBe('import.error.v1')
  })

  it('tolerates garbage inside items', () => {
    const result = parsePostmanCollection({
      info: { name: 'x' },
      item: [null, 5, { name: 'ok', request: { url: 'https://x.test', header: null, body: { mode: 'weird' } } }, { name: 'empty' }],
    })
    expect(result.endpoints).toHaveLength(1)
    expect(result.warnings.map((item) => item.key)).toEqual(
      expect.arrayContaining(['import.warn.bodyMode', 'import.warn.skipped']),
    )
  })

  it('parses a very large collection quickly', () => {
    const items = Array.from({ length: 200 }, (_, folderIndex) => ({
      name: `Folder ${folderIndex}`,
      item: Array.from({ length: 50 }, (_, index) => ({
        name: `Request ${index}`,
        event: [{ listen: 'test', script: { exec: ['pm.test("x", () => {})'] } }],
        request: {
          method: 'POST',
          url: { raw: `{{base}}/f${folderIndex}/r${index}?a=1`, query: [{ key: 'a', value: '1' }] },
          body: { mode: 'raw', raw: '{"a":1}', options: { raw: { language: 'json' } } },
        },
      })),
    }))
    const started = performance.now()
    const result = parsePostmanCollection(JSON.stringify({ info: { name: 'big' }, item: items }))
    expect(result.endpoints).toHaveLength(10_000)
    expect(result.collection.baseUrl).toBe('{{base}}')
    expect(performance.now() - started).toBeLessThan(3_000)
  })
})
