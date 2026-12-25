import type { VariableSource } from '@/core/domain/variables'
import type {
  HeaderOp,
  RequestPatch,
  ScriptInput,
  ScriptLog,
  ScriptResponseView,
  ScriptVariable,
} from '../domain/script'

export function toText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.message
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

function preview(value: unknown): string {
  const raw = toText(value)
  return raw.length > 80 ? `${raw.slice(0, 80)}…` : raw
}

function kindOf(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

type Assertion = Record<string, unknown>

const CHAIN_WORDS = [
  'to',
  'be',
  'been',
  'is',
  'that',
  'which',
  'and',
  'has',
  'have',
  'with',
  'at',
  'of',
  'does',
  'but',
  'still',
  'also',
]

function chain(node: Assertion, factory: () => Assertion) {
  for (const word of CHAIN_WORDS) {
    Object.defineProperty(node, word, { get: () => node, configurable: true })
  }
  Object.defineProperty(node, 'not', { get: factory, configurable: true })
}

function assertion(actual: unknown, negated = false): Assertion {
  const check = (pass: boolean, described: string) => {
    if (negated ? !pass : pass) return
    throw new Error(`expected ${preview(actual)} ${negated ? 'not ' : ''}to ${described}`)
  }

  const includes = (expected: unknown): boolean => {
    if (typeof actual === 'string') return actual.includes(String(expected))
    if (Array.isArray(actual)) return actual.some((item) => deepEqual(item, expected))
    if (actual && typeof actual === 'object' && expected && typeof expected === 'object') {
      return Object.entries(expected as Record<string, unknown>).every(([key, value]) =>
        deepEqual((actual as Record<string, unknown>)[key], value),
      )
    }
    return false
  }

  const sizeOf = (): number => {
    if (typeof actual === 'string' || Array.isArray(actual)) return actual.length
    if (actual && typeof actual === 'object') return Object.keys(actual).length
    return 0
  }

  const equal = (expected: unknown) => check(actual === expected, `equal ${preview(expected)}`)
  const eql = (expected: unknown) =>
    check(deepEqual(actual, expected), `deeply equal ${preview(expected)}`)
  const type = (name: unknown) =>
    check(kindOf(actual) === String(name).toLowerCase(), `be a ${String(name)}`)
  const include = (expected: unknown) => check(includes(expected), `include ${preview(expected)}`)
  const property = (...args: unknown[]) => {
    const name = String(args[0])
    const owns =
      Boolean(actual) && typeof actual === 'object' && name in (actual as Record<string, unknown>)
    check(owns, `have property ${name}`)
    if (args.length > 1) {
      const value = (actual as Record<string, unknown>)[name]
      check(deepEqual(value, args[1]), `have property ${name} equal to ${preview(args[1])}`)
    }
  }
  const lengthOf = (expected: unknown) =>
    check(sizeOf() === Number(expected), `have length ${String(expected)}`)

  const node: Assertion = {
    equal,
    equals: equal,
    eq: equal,
    eql,
    eqls: eql,
    a: type,
    an: type,
    include,
    includes: include,
    contain: include,
    contains: include,
    property,
    lengthOf,
    length: lengthOf,
    match: (expected: unknown) =>
      check(new RegExp(String(expected)).test(String(actual)), `match ${String(expected)}`),
    above: (expected: unknown) =>
      check(Number(actual) > Number(expected), `be above ${String(expected)}`),
    below: (expected: unknown) =>
      check(Number(actual) < Number(expected), `be below ${String(expected)}`),
    least: (expected: unknown) =>
      check(Number(actual) >= Number(expected), `be at least ${String(expected)}`),
    most: (expected: unknown) =>
      check(Number(actual) <= Number(expected), `be at most ${String(expected)}`),
    oneOf: (expected: unknown) =>
      check(
        Array.isArray(expected) && expected.some((item) => deepEqual(item, actual)),
        `be one of ${preview(expected)}`,
      ),
  }

  Object.defineProperty(node, 'deep', {
    get: () => ({ equal: eql, equals: eql, eql, include, property }),
    configurable: true,
  })

  const getters: Record<string, () => void> = {
    ok: () => check(Boolean(actual), 'be truthy'),
    true: () => check(actual === true, 'be true'),
    false: () => check(actual === false, 'be false'),
    null: () => check(actual === null, 'be null'),
    undefined: () => check(actual === undefined, 'be undefined'),
    exist: () => check(actual !== null && actual !== undefined, 'exist'),
    empty: () => check(sizeOf() === 0, 'be empty'),
  }

  for (const [name, run] of Object.entries(getters)) {
    Object.defineProperty(node, name, { get: run, configurable: true })
  }

  chain(node, () => assertion(actual, !negated))
  return node
}

function responseAssertion(view: ScriptResponseView, negated = false): Assertion {
  const status = view.status
  const check = (pass: boolean, described: string) => {
    if (negated ? !pass : pass) return
    throw new Error(`expected response ${negated ? 'not ' : ''}to ${described}, got ${status}`)
  }

  const headerOf = (name: unknown) =>
    Object.entries(view.headers).find(
      ([key]) => key.toLowerCase() === String(name).trim().toLowerCase(),
    )?.[1]

  const node: Assertion = {
    status: (expected: unknown) =>
      check(status === Number(expected), `have status ${String(expected)}`),
    header: (name: unknown, value?: unknown) =>
      check(
        value === undefined ? headerOf(name) !== undefined : headerOf(name) === String(value),
        value === undefined ? `have header ${String(name)}` : `have header ${String(name)} equal to ${String(value)}`,
      ),
    body: (expected: unknown) =>
      check(
        expected instanceof RegExp ? expected.test(view.body) : view.body.includes(String(expected)),
        `have body containing ${preview(expected)}`,
      ),
    jsonBody: (...args: unknown[]) => {
      let parsed: unknown
      try {
        parsed = JSON.parse(view.body)
      } catch {
        check(false, 'have a JSON body')
        return
      }
      if (args.length === 0) return
      const path = String(args[0]).split('.')
      let cursor: unknown = parsed
      for (const part of path) {
        cursor =
          cursor && typeof cursor === 'object' ? (cursor as Record<string, unknown>)[part] : undefined
      }
      if (args.length === 1) check(cursor !== undefined, `have JSON path ${String(args[0])}`)
      else check(deepEqual(cursor, args[1]), `have JSON path ${String(args[0])} equal to ${preview(args[1])}`)
    },
  }

  Object.defineProperty(node, 'ok', {
    get: () => check(status >= 200 && status < 300, 'be ok'),
    configurable: true,
  })
  Object.defineProperty(node, 'success', {
    get: () => check(status >= 200 && status < 300, 'be successful'),
    configurable: true,
  })
  Object.defineProperty(node, 'error', {
    get: () => check(status >= 400, 'be an error'),
    configurable: true,
  })

  chain(node, () => responseAssertion(view, !negated))
  return node
}

export interface ScriptSandbox {
  af: unknown
  pm: unknown
  postman: unknown
  require: unknown
  console: unknown
  logs: ScriptLog[]
  variables: () => ScriptVariable[]
  patch: () => RequestPatch
}

export function createScriptSandbox(input: ScriptInput): ScriptSandbox {
  const logs: ScriptLog[] = []
  const written = new Map<string, { value: string; target: VariableSource }>()

  const record = (level: ScriptLog['level'], values: unknown[]) =>
    logs.push({ level, text: values.map(toText).join(' ') })

  const sandboxConsole = {
    log: (...values: unknown[]) => record('log', values),
    info: (...values: unknown[]) => record('log', values),
    debug: (...values: unknown[]) => record('log', values),
    warn: (...values: unknown[]) => record('warn', values),
    error: (...values: unknown[]) => record('error', values),
  }

  const unavailable = (what: string, phase: string) => () => {
    throw new Error(`${what} is not available in ${phase} scripts`)
  }

  const response: ScriptResponseView | null = input.response
  const responseHeaders = response?.headers ?? {}

  const headerValue = (name: unknown): string | undefined => {
    const wanted = String(name).trim().toLowerCase()
    const found = Object.entries(responseHeaders).find(([key]) => key.toLowerCase() === wanted)
    return found?.[1]
  }

  const warnOnce = new Set<string>()
  const unsupported = (name: string) => () => {
    if (!warnOnce.has(name)) {
      warnOnce.add(name)
      logs.push({ level: 'warn', text: `${name} is not supported and was ignored` })
    }
    return undefined
  }

  const readVar = (key: unknown): string | undefined =>
    written.get(String(key))?.value ?? input.variables[String(key)]

  const writeVar = (target: VariableSource) => (key: unknown, value: unknown) => {
    const name = String(key).trim()
    if (!name) throw new Error('vars.set: empty variable name')
    written.set(name, {
      value: value === null || value === undefined ? '' : toText(value),
      target,
    })
  }

  const writeCollection = writeVar('collection')
  const writeEnvironment = writeVar('environment')
  const writeDefault = input.environmentActive ? writeEnvironment : writeCollection

  const parseBody = () => JSON.parse(response?.body ?? '') as unknown

  const afResponse = response
    ? {
        status: response.status,
        statusText: response.statusText,
        ok: response.status >= 200 && response.status < 300,
        durationMs: response.durationMs,
        headers: response.headers,
        body: response.body,
        header: headerValue,
        json: parseBody,
      }
    : null

  const af = {
    request: input.request,
    get response() {
      if (!afResponse) throw new Error('af.response is not available in pre-request scripts')
      return afResponse
    },
    vars: {
      get: readVar,
      set: writeDefault,
      setEnvironment: writeEnvironment,
      setCollection: writeCollection,
    },
  }

  const makeStore = (write: (key: unknown, value: unknown) => void) => ({
    get: readVar,
    set: write,
    has: (key: unknown) => readVar(key) !== undefined,
    unset: (key: unknown) => write(key, ''),
    toObject: () => ({
      ...input.variables,
      ...Object.fromEntries([...written].map(([key, entry]) => [key, entry.value])),
    }),
    replaceIn: (template: unknown) =>
      String(template).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, name: string) => {
        const value = readVar(name)
        return value === undefined ? match : value
      }),
  })

  const environmentStore = makeStore(writeEnvironment)
  const collectionStore = makeStore(writeCollection)

  const test = (name: unknown, fn: unknown) => {
    const label = String(name)
    if (typeof fn !== 'function') {
      logs.push({ level: 'error', text: `✗ ${label}: pm.test requires a function` })
      return
    }
    try {
      const result = (fn as () => unknown)()
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        logs.push({ level: 'warn', text: `${label}: async pm.test is not awaited` })
        return
      }
      logs.push({ level: 'log', text: `✓ ${label}` })
    } catch (error) {
      logs.push({ level: 'error', text: `✗ ${label}: ${toText(error)}` })
    }
  }

  const patch: RequestPatch = { headers: [], params: [] }
  const requestHeaders = new Map<string, { key: string; value: string }>(
    Object.entries(input.request.headers).map(([key, value]) => [
      key.toLowerCase(),
      { key, value },
    ]),
  )
  let currentUrl = input.request.url
  let currentBody = input.request.body

  const toHeader = (entry: unknown): { key: string; value: string } => {
    if (typeof entry === 'string') {
      const index = entry.indexOf(':')
      if (index === -1) throw new Error(`pm.request.headers: expected "Name: value", got "${entry}"`)
      return { key: entry.slice(0, index).trim(), value: entry.slice(index + 1).trim() }
    }
    const header = entry as { key?: unknown; value?: unknown } | null
    const key = String(header?.key ?? '').trim()
    if (!key) throw new Error('pm.request.headers: header name is empty')
    return { key, value: String(header?.value ?? '') }
  }

  const setHeader = (entry: unknown) => {
    const header = toHeader(entry)
    requestHeaders.set(header.key.toLowerCase(), header)
    patch.headers.push({ op: 'set', key: header.key, value: header.value } satisfies HeaderOp)
  }

  const requestUrl = {
    toString: () => currentUrl,
    update: (value: unknown) => {
      currentUrl = typeof value === 'string' ? value : String((value as { raw?: unknown })?.raw ?? '')
      patch.url = currentUrl
    },
    addQueryParams: (params: unknown) => {
      const list = Array.isArray(params)
        ? (params as { key?: unknown; value?: unknown }[])
        : String(params)
            .split('&')
            .filter(Boolean)
            .map((pair) => {
              const [key, ...rest] = pair.split('=')
              return { key, value: rest.join('=') }
            })
      for (const entry of list) {
        const key = String(entry.key ?? '').trim()
        if (key) patch.params.push({ key, value: String(entry.value ?? '') })
      }
    },
  }

  const requestBody = {
    mode: 'raw',
    get raw() {
      return currentBody
    },
    set raw(value: unknown) {
      currentBody = String(value ?? '')
      patch.body = currentBody
    },
    toString: () => currentBody,
    update: (value: unknown) => {
      const next = typeof value === 'string' ? value : (value as { raw?: unknown })?.raw
      if (typeof next !== 'string') {
        logs.push({ level: 'warn', text: 'pm.request.body.update: only raw bodies are supported' })
        return
      }
      currentBody = next
      patch.body = next
    },
  }

  const request = {
    name: input.request.name,
    get method() {
      return patch.method ?? input.request.method
    },
    set method(value: unknown) {
      const method = String(value).toUpperCase()
      if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(method)) {
        throw new Error(`pm.request.method: ${method} is not supported`)
      }
      patch.method = method as RequestPatch['method']
    },
    url: requestUrl,
    body: requestBody,
    headers: {
      get: (name: unknown) => requestHeaders.get(String(name).trim().toLowerCase())?.value,
      has: (name: unknown) => requestHeaders.has(String(name).trim().toLowerCase()),
      add: setHeader,
      upsert: setHeader,
      remove: (name: unknown) => {
        const key = String(name).trim()
        requestHeaders.delete(key.toLowerCase())
        patch.headers.push({ op: 'remove', key, value: '' })
      },
      toObject: () =>
        Object.fromEntries([...requestHeaders.values()].map((entry) => [entry.key, entry.value])),
    },
  }

  const pmResponse = response
    ? {
        code: response.status,
        status: response.statusText,
        responseTime: response.durationMs,
        responseSize: response.body.length,
        reason: () => response.statusText,
        headers: {
          get: headerValue,
          has: (name: unknown) => headerValue(name) !== undefined,
          all: () => response.headers,
        },
        text: () => response.body,
        json: parseBody,
        get to() {
          return responseAssertion(response)
        },
      }
    : null

  const phaseName = input.phase === 'prerequest' ? 'pre-request' : 'post-response'

  const pm = {
    environment: environmentStore,
    collectionVariables: collectionStore,
    globals: environmentStore,
    variables: environmentStore,
    iterationData: { get: () => undefined, has: () => false, toObject: () => ({}) },
    request,
    get response() {
      if (!pmResponse) unavailable('pm.response', phaseName)()
      return pmResponse
    },
    cookies: {
      get: unsupported('pm.cookies'),
      has: unsupported('pm.cookies'),
      set: unsupported('pm.cookies'),
    },
    visualizer: { set: unsupported('pm.visualizer') },
    execution: { setNextRequest: unsupported('pm.execution.setNextRequest') },
    setNextRequest: unsupported('pm.setNextRequest'),
    expect: (actual: unknown) => assertion(actual),
    test,
    info: {
      requestName: input.request.name,
      requestId: '',
      eventName: input.phase,
    },
    sendRequest: () => {
      throw new Error('pm.sendRequest is not available in the sandbox')
    },
  }

  const postman = {
    setEnvironmentVariable: writeEnvironment,
    getEnvironmentVariable: readVar,
    clearEnvironmentVariable: (key: unknown) => writeEnvironment(key, ''),
    setGlobalVariable: writeEnvironment,
    getGlobalVariable: readVar,
    clearGlobalVariable: (key: unknown) => writeEnvironment(key, ''),
    setNextRequest: unsupported('postman.setNextRequest'),
  }

  const requireModule = (name: unknown) => {
    throw new Error(`require('${String(name)}') is not available: scripts cannot load modules`)
  }

  return {
    af,
    pm,
    postman,
    require: requireModule,
    console: sandboxConsole,
    logs,
    variables: (): ScriptVariable[] =>
      [...written].map(([key, entry]) => ({ key, value: entry.value, target: entry.target })),
    patch: () => patch,
  }
}
