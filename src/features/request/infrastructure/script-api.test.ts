import { describe, expect, it } from 'vitest'
import { createRequest } from '../application/request-factory'
import { applyRequestPatch } from '../application/apply-request-patch'
import { interpolate } from '../application/interpolate'
import type { ScriptInput, ScriptOutcome } from '../domain/script'
import { createScriptSandbox } from './script-api'

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>

const response = {
  status: 200,
  statusText: 'OK',
  headers: { 'Content-Type': 'application/json' },
  body: '{"token":"abc","user":{"id":7}}',
  durationMs: 12,
}

async function run(code: string, overrides: Partial<ScriptInput> = {}): Promise<ScriptOutcome> {
  const input: ScriptInput = {
    code,
    phase: 'prerequest',
    request: {
      name: 'Login',
      method: 'POST',
      url: 'https://api.test/login',
      headers: { Accept: 'text/plain' },
      body: '{"a":1}',
    },
    response: null,
    variables: { base: 'https://api.test' },
    environmentActive: true,
    ...overrides,
  }
  const sandbox = createScriptSandbox(input)
  let error: string | null = null
  try {
    const fn = new AsyncFunction('af', 'pm', 'postman', 'require', 'console', code)
    await fn(sandbox.af, sandbox.pm, sandbox.postman, sandbox.require, sandbox.console)
  } catch (failure) {
    error = failure instanceof Error ? failure.message : String(failure)
  }
  return {
    logs: sandbox.logs,
    variables: sandbox.variables(),
    error,
    timedOut: false,
    request: sandbox.patch(),
  }
}

describe('pre-request scripts', () => {
  it('records variables written with pm and af', async () => {
    const outcome = await run(`pm.variables.set('a', '1'); pm.collectionVariables.set('b', 2); af.vars.set('c', 'x')`)
    expect(outcome.variables).toEqual([
      { key: 'a', value: '1', target: 'environment' },
      { key: 'b', value: '2', target: 'collection' },
      { key: 'c', value: 'x', target: 'environment' },
    ])
  })

  it('makes a script variable visible when the request is interpolated', async () => {
    const outcome = await run(`pm.variables.set('page', '5')`)
    const scope = Object.fromEntries(outcome.variables.map((item) => [item.key, item.value]))
    const request = createRequest({ url: '{{base}}/users?page={{page}}' })
    expect(interpolate(request.url, { base: 'https://api.test', ...scope })).toBe(
      'https://api.test/users?page=5',
    )
  })

  it('collects header changes and applies them to the request', async () => {
    const outcome = await run(`
      pm.request.headers.add({ key: 'X-Trace', value: 'abc' })
      pm.request.headers.upsert({ key: 'accept', value: 'application/json' })
      pm.request.headers.remove('X-Gone')
      console.log(pm.request.headers.get('Accept'))
    `)
    expect(outcome.error).toBeNull()
    expect(outcome.logs[0].text).toBe('application/json')

    const request = createRequest({
      headers: [
        { id: '1', key: 'Accept', value: 'text/plain', enabled: true },
        { id: '2', key: 'X-Gone', value: '1', enabled: true },
      ],
    })
    const patched = applyRequestPatch(request, outcome.request)
    expect(patched.headers.map((item) => [item.key, item.value])).toEqual([
      ['Accept', 'application/json'],
      ['X-Trace', 'abc'],
    ])
    expect(request.headers).toHaveLength(2)
  })

  it('changes url, query params, method and body', async () => {
    const outcome = await run(`
      pm.request.url.addQueryParams([{ key: 'v', value: '2' }])
      pm.request.url.update('https://other.test/x')
      pm.request.method = 'put'
      pm.request.body.update(JSON.stringify({ n: 1 }))
    `)
    const patched = applyRequestPatch(createRequest({ url: '/old' }), outcome.request)
    expect(patched.url).toBe('https://other.test/x')
    expect(patched.method).toBe('PUT')
    expect(patched.params.map((item) => [item.key, item.value])).toEqual([['v', '2']])
    expect(patched.body).toMatchObject({ mode: 'raw', raw: '{"n":1}' })
  })

  it('exposes the request and refuses an unsupported method', async () => {
    const outcome = await run(`console.log(pm.request.method, String(pm.request.url), pm.info.eventName); pm.request.method = 'TRACE'`)
    expect(outcome.logs[0].text).toBe('POST https://api.test/login prerequest')
    expect(outcome.error).toContain('TRACE')
  })

  it('refuses to read the response and says why', async () => {
    const outcome = await run(`pm.response.json()`)
    expect(outcome.error).toBe('pm.response is not available in pre-request scripts')
    const af = await run(`af.response.status`)
    expect(af.error).toContain('pre-request')
  })

  it('keeps variables written before an error', async () => {
    const outcome = await run(`pm.variables.set('kept', '1'); throw new Error('boom')`)
    expect(outcome.error).toBe('boom')
    expect(outcome.variables).toHaveLength(1)
  })

  it('reports unsupported APIs instead of failing silently', async () => {
    const outcome = await run(`
      postman.setNextRequest('x')
      pm.cookies.get('a')
      pm.cookies.set('b', '1')
    `)
    expect(outcome.error).toBeNull()
    expect(outcome.logs.map((item) => item.text)).toEqual([
      'postman.setNextRequest is not supported and was ignored',
      'pm.cookies is not supported and was ignored',
    ])

    expect((await run(`pm.sendRequest('https://x')`)).error).toContain('pm.sendRequest')
    expect((await run(`require('lodash')`)).error).toContain('not available')
  })

  it('supports the legacy postman object', async () => {
    const outcome = await run(`postman.setEnvironmentVariable('k', 'v')`)
    expect(outcome.variables).toEqual([{ key: 'k', value: 'v', target: 'environment' }])
  })
})

describe('post-response scripts', () => {
  const post = { phase: 'test' as const, response }

  it('keeps working with the response API', async () => {
    const outcome = await run(
      `
      const body = pm.response.json()
      pm.environment.set('token', body.token)
      pm.test('ok', () => pm.response.to.have.status(200))
      pm.test('shape', () => pm.response.to.have.jsonBody('user.id', 7))
      pm.test('header', () => pm.response.to.have.header('content-type'))
      pm.test('wrong', () => pm.response.to.have.jsonBody('user.id', 8))
    `,
      post,
    )
    expect(outcome.variables).toEqual([{ key: 'token', value: 'abc', target: 'environment' }])
    expect(outcome.logs.map((item) => item.text.split(':')[0])).toEqual(['✓ ok', '✓ shape', '✓ header', '✗ wrong'])
  })

  it('can read the request that was sent', async () => {
    const outcome = await run(`console.log(pm.request.headers.get('accept'), pm.info.eventName)`, post)
    expect(outcome.logs[0].text).toBe('text/plain test')
  })
})
