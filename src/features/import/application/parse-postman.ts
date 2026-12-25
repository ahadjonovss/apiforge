import { HTTP_METHODS, type HttpMethod, type KeyValue } from '@/core/domain/http'
import { newId } from '@/core/lib/id'
import type {
  AuthConfig,
  FormField,
  RequestBody,
  ResponseDoc,
} from '@/features/request/domain/request'
import {
  ImportFailure,
  type ImportPlan,
  type PlannedEndpoint,
  type PlannedFolder,
} from '../domain/import-plan'
import type {
  PostmanAuth,
  PostmanBody,
  PostmanCollection,
  PostmanItem,
  PostmanKeyValue,
  PostmanParams,
  PostmanRequest,
  PostmanResponse,
  PostmanUrl,
} from '../domain/postman'
import {
  eventCode,
  findUnsupportedApis,
  joinSegments,
  segmentLabel,
  type ScriptSegment,
} from './postman-scripts'
import { toVariables } from './postman-variables'
import { WarningBag, summarize } from './warnings'

const UNSUPPORTED_AUTH = ['awsv4', 'digest', 'ntlm', 'hawk', 'edgegrid', 'oauth1', 'jwt', 'akamai']
const DYNAMIC_VARIABLE = /\{\{\s*\$[\w.-]+\s*\}\}/g
const LEADING_VARIABLE = /^\{\{\s*([\w.-]+)\s*\}\}/

function str(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : String(value)
}

function text(value: string | { content?: string } | undefined): string {
  if (!value) return ''
  return typeof value === 'string' ? value : str(value.content)
}

function pairs(entries: PostmanKeyValue[] | undefined): KeyValue[] {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && str(entry.key).trim() !== '')
    .map((entry) => {
      const description = text(entry.description as string | { content?: string } | undefined)
      return {
        id: newId(),
        key: str(entry.key),
        value: str(entry.value),
        enabled: entry.disabled !== true,
        ...(description ? { description } : {}),
      }
    })
}

function lookup(params: PostmanParams | undefined, key: string): string {
  if (!params) return ''
  if (Array.isArray(params)) return str(params.find((entry) => entry?.key === key)?.value)
  return str(params[key])
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    return value
  }
}

function parseQuery(query: string): KeyValue[] {
  return query
    .split('&')
    .filter((part) => part !== '')
    .map((part) => {
      const index = part.indexOf('=')
      const key = index === -1 ? part : part.slice(0, index)
      const value = index === -1 ? '' : part.slice(index + 1)
      return { id: newId(), key: decode(key), value: decode(value), enabled: true }
    })
    .filter((entry) => entry.key.trim() !== '')
}

function splitRaw(raw: string): { base: string; query: string } {
  const withoutHash = raw.split('#')[0]
  const index = withoutHash.indexOf('?')
  if (index === -1) return { base: withoutHash, query: '' }
  return { base: withoutHash.slice(0, index), query: withoutHash.slice(index + 1) }
}

function pathParts(path: PostmanUrl['path']): string {
  if (!path) return ''
  if (typeof path === 'string') return path
  return path.map((part) => (typeof part === 'string' ? part : str(part?.value))).join('/')
}

function buildRaw(url: PostmanUrl): string {
  const host = Array.isArray(url.host) ? url.host.join('.') : str(url.host)
  const port = url.port ? `:${url.port}` : ''
  const path = pathParts(url.path)
  const protocol = url.protocol ? `${url.protocol}://` : ''
  return path ? `${protocol}${host}${port}/${path}` : `${protocol}${host}${port}`
}

function applyPathVariables(
  raw: string,
  variables: PostmanKeyValue[] | undefined,
  name: string,
  warnings: WarningBag,
): string {
  let result = raw
  for (const variable of Array.isArray(variables) ? variables : []) {
    const key = str(variable?.key)
    const value = str(variable?.value)
    if (!key || value === '') continue
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    result = result.replace(new RegExp(`(?<=/):${escaped}(?=/|$)`, 'g'), value)
  }

  if (/(?<=\/):[A-Za-z_][\w-]*(?=\/|$)/.test(result.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, ''))) {
    warnings.addFor('import.warn.pathVariable', name)
  }

  return result
}

function toUrl(
  url: PostmanUrl | string | undefined,
  name: string,
  warnings: WarningBag,
): { raw: string; params: KeyValue[] } {
  if (!url) return { raw: '', params: [] }

  if (typeof url === 'string') {
    const { base, query } = splitRaw(url)
    return { raw: applyPathVariables(base, undefined, name, warnings), params: parseQuery(query) }
  }

  const source = url.raw ? url.raw : buildRaw(url)
  const { base, query } = splitRaw(source)
  const params = Array.isArray(url.query) ? pairs(url.query) : parseQuery(query)

  return { raw: applyPathVariables(base, url.variable, name, warnings), params }
}

function toHeaders(header: PostmanKeyValue[] | string | undefined): KeyValue[] {
  if (typeof header === 'string') {
    return header
      .split(/\r?\n/)
      .map((line): KeyValue | null => {
        const index = line.indexOf(':')
        if (index === -1) return null
        return {
          id: newId(),
          key: line.slice(0, index).trim(),
          value: line.slice(index + 1).trim(),
          enabled: true,
        }
      })
      .filter((entry): entry is KeyValue => entry !== null && entry.key !== '')
  }
  return pairs(header)
}

function toMethod(raw: string | undefined, name: string, warnings: WarningBag): HttpMethod {
  const method = (raw ?? 'GET').toUpperCase() as HttpMethod
  if (HTTP_METHODS.includes(method)) return method
  warnings.addFor('import.warn.method', name, { method: raw ?? '' })
  return 'GET'
}

function toAuth(
  auth: PostmanAuth | undefined,
  name: string,
  warnings: WarningBag,
  fallback: AuthConfig,
): AuthConfig {
  if (!auth?.type || auth.type === 'inherit') return fallback

  switch (auth.type) {
    case 'noauth':
      return { mode: 'none' }

    case 'bearer':
      return { mode: 'bearer', bearer: { token: lookup(auth.bearer, 'token') } }

    case 'basic':
      return {
        mode: 'basic',
        basic: {
          username: lookup(auth.basic, 'username'),
          password: lookup(auth.basic, 'password'),
        },
      }

    case 'apikey': {
      const addTo = lookup(auth.apikey, 'in') === 'query' ? 'query' : 'header'
      return {
        mode: 'apiKey',
        apiKey: {
          key: lookup(auth.apikey, 'key'),
          value: lookup(auth.apikey, 'value'),
          addTo,
        },
      }
    }

    case 'oauth2': {
      const token = lookup(auth.oauth2, 'accessToken')
      if (token) {
        warnings.addFor('import.warn.oauth2Token', name)
        return { mode: 'bearer', bearer: { token } }
      }
      warnings.addFor('import.warn.authUnsupported', name, { type: 'oauth2' })
      return { mode: 'none' }
    }

    default:
      if (UNSUPPORTED_AUTH.includes(auth.type)) {
        warnings.addFor('import.warn.authUnsupported', name, { type: auth.type })
      } else {
        warnings.addFor('import.warn.authUnknown', name, { type: auth.type })
      }
      return { mode: 'none' }
  }
}

function fileName(src: unknown): string {
  const value = Array.isArray(src) ? str(src[0]) : str(src)
  return value.split(/[\\/]/).pop() ?? ''
}

function toBody(body: PostmanBody | undefined, name: string, warnings: WarningBag): RequestBody {
  const empty: RequestBody = {
    mode: 'none',
    raw: '',
    rawLanguage: 'json',
    formData: [],
    urlencoded: [],
  }

  if (!body?.mode) return empty

  switch (body.mode) {
    case 'raw': {
      const language = body.options?.raw?.language ?? 'text'
      const known = ['json', 'xml', 'html', 'text'].includes(language)
      return {
        ...empty,
        mode: language === 'json' ? 'json' : 'raw',
        raw: str(body.raw),
        rawLanguage: known ? (language as 'json' | 'xml' | 'html' | 'text') : 'text',
      }
    }

    case 'urlencoded':
      return { ...empty, mode: 'urlencoded', urlencoded: pairs(body.urlencoded) }

    case 'formdata': {
      const fields: FormField[] = (Array.isArray(body.formdata) ? body.formdata : [])
        .filter((entry) => entry && str(entry.key).trim() !== '')
        .map((entry) => {
          const description = text(entry.description as string | { content?: string } | undefined)
          const base = {
            id: newId(),
            key: str(entry.key),
            enabled: entry.disabled !== true,
            ...(description ? { description } : {}),
          }
          if (entry.type === 'file') {
            const picked = fileName(entry.src)
            return { ...base, value: '', type: 'file' as const, ...(picked ? { fileName: picked } : {}) }
          }
          return { ...base, value: str(entry.value), type: 'text' as const }
        })

      if (fields.some((field) => field.type === 'file')) {
        warnings.addFor('import.warn.formDataFiles', name)
      }

      return { ...empty, mode: 'form-data', formData: fields }
    }

    case 'graphql': {
      warnings.addFor('import.warn.graphql', name)
      let variables: unknown = {}
      if (body.graphql?.variables?.trim()) {
        try {
          variables = JSON.parse(body.graphql.variables)
        } catch {
          warnings.addFor('import.warn.graphqlVariables', name)
        }
      }
      return {
        ...empty,
        mode: 'json',
        raw: JSON.stringify({ query: str(body.graphql?.query), variables }, null, 2),
      }
    }

    case 'file': {
      warnings.addFor('import.warn.fileBody', name)
      const picked = fileName(body.file?.src)
      return { ...empty, mode: 'binary', ...(picked ? { binaryName: picked } : {}) }
    }

    default:
      warnings.addFor('import.warn.bodyMode', name, { mode: body.mode ?? '' })
      return empty
  }
}

function toResponseDocs(responses: PostmanResponse[] | undefined): ResponseDoc[] {
  return (Array.isArray(responses) ? responses : [])
    .filter((response) => response && (response.code || response.name))
    .map((response) => ({
      id: newId(),
      status: response.code ? String(response.code) : '200',
      title: str(response.name).trim(),
      body: str(response.body).trim(),
    }))
}

function leadingVariable(url: string): string | null {
  return LEADING_VARIABLE.exec(url.trim())?.[1] ?? null
}

function promotable(url: string): boolean {
  const rest = url.trim().replace(LEADING_VARIABLE, '')
  return rest === '' || rest.startsWith('/') || rest.startsWith('?')
}

function promoteBaseUrl(endpoints: PlannedEndpoint[], warnings: WarningBag): string {
  if (endpoints.length === 0) return ''

  const candidate = leadingVariable(endpoints[0].url)
  if (!candidate) return ''
  if (
    !endpoints.every(
      (endpoint) => leadingVariable(endpoint.url) === candidate && promotable(endpoint.url),
    )
  ) {
    return ''
  }

  for (const endpoint of endpoints) {
    endpoint.url = endpoint.url.trim().replace(LEADING_VARIABLE, '')
  }

  warnings.add('import.warn.baseUrl', { variable: candidate })

  return `{{${candidate}}}`
}

function countDynamic(endpoint: PlannedEndpoint, found: Set<string>) {
  const chunks = [
    endpoint.url,
    endpoint.body.raw ?? '',
    ...endpoint.params.flatMap((entry) => [entry.key, entry.value]),
    ...endpoint.headers.flatMap((entry) => [entry.key, entry.value]),
    ...(endpoint.body.urlencoded ?? []).flatMap((entry) => [entry.key, entry.value]),
    ...(endpoint.body.formData ?? []).flatMap((entry) => [entry.key, entry.value]),
  ]
  for (const chunk of chunks) {
    for (const match of chunk.matchAll(DYNAMIC_VARIABLE)) found.add(match[0].replace(/\s+/g, ''))
  }
}

function unwrapCollection(parsed: unknown): PostmanCollection {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ImportFailure('import.error.notCollection')
  }
  const candidate = parsed as Record<string, unknown>
  if (!candidate.info && candidate.collection && typeof candidate.collection === 'object') {
    return candidate.collection as PostmanCollection
  }
  if (!candidate.info && Array.isArray(candidate.requests)) {
    throw new ImportFailure('import.error.v1')
  }
  return candidate as PostmanCollection
}

interface WalkContext {
  parentId: string | null
  folderAuth: AuthConfig | null
  preChain: ScriptSegment[]
  testChain: ScriptSegment[]
}

export function parsePostmanCollection(source: string | unknown): ImportPlan {
  let raw: unknown = source
  if (typeof source === 'string') {
    try {
      raw = JSON.parse(source)
    } catch {
      throw new ImportFailure('import.error.notJson')
    }
  }

  const parsed = unwrapCollection(raw)
  if (!parsed.info || typeof parsed.info !== 'object') {
    throw new ImportFailure('import.error.notCollection')
  }

  const warnings = new WarningBag()
  const collectionName = str(parsed.info.name).trim() || 'Imported collection'
  const schema = str(parsed.info.schema)
  if (schema && !schema.includes('v2.1') && !schema.includes('v2.0')) {
    warnings.add('import.warn.schema')
  }

  const collectionAuth = toAuth(parsed.auth, collectionName, warnings, { mode: 'none' })
  const variables = toVariables(parsed.variable, warnings, collectionName)

  const folders: PlannedFolder[] = []
  const endpoints: PlannedEndpoint[] = []
  const stats = { preScripts: 0, postScripts: 0, endpointsWithScripts: 0 }
  const apiUsage = new Map<string, Set<string>>()
  const folderAuthNames: string[] = []
  const droppedDescriptions: string[] = []

  const noteScript = (code: string, owner: string) => {
    for (const api of findUnsupportedApis(code)) {
      const owners = apiUsage.get(api) ?? new Set<string>()
      owners.add(owner)
      apiUsage.set(api, owners)
    }
  }

  const segment = (
    events: PostmanItem['event'],
    listen: 'prerequest' | 'test',
    label: string,
    owner: string,
  ): ScriptSegment => {
    const code = eventCode(events, listen)
    if (code) {
      if (listen === 'prerequest') stats.preScripts += 1
      else stats.postScripts += 1
      noteScript(code, owner)
    }
    return { label, code }
  }

  const rootChain = (listen: 'prerequest' | 'test'): ScriptSegment[] => [
    segment(parsed.event, listen, segmentLabel('collection', collectionName), collectionName),
  ]

  const walk = (items: PostmanItem[], context: WalkContext) => {
    let folderOrder = 0
    let endpointOrder = 0

    for (const item of items) {
      if (!item || typeof item !== 'object') continue
      const name = str(item.name).trim()

      if (Array.isArray(item.item)) {
        const folderName = name || 'Nomsiz'
        const id = newId()
        folders.push({ id, parentId: context.parentId, name: folderName, order: folderOrder++ })

        if (text(item.description)) droppedDescriptions.push(folderName)

        let folderAuth = context.folderAuth
        if (item.auth?.type) {
          folderAuth = toAuth(item.auth, folderName, warnings, context.folderAuth ?? { mode: 'inherit' })
          folderAuthNames.push(folderName)
        }

        walk(item.item, {
          parentId: id,
          folderAuth,
          preChain: [
            ...context.preChain,
            segment(item.event, 'prerequest', segmentLabel('folder', folderName), folderName),
          ],
          testChain: [
            ...context.testChain,
            segment(item.event, 'test', segmentLabel('folder', folderName), folderName),
          ],
        })
        continue
      }

      if (!item.request) {
        warnings.addFor('import.warn.skipped', name || 'Nomsiz')
        continue
      }

      const request: PostmanRequest =
        typeof item.request === 'string' ? { url: item.request } : item.request

      const method = toMethod(request.method, name || 'Nomsiz', warnings)
      const label = name || 'Nomsiz'
      const { raw: urlRaw, params } = toUrl(request.url, label, warnings)
      const displayName = name || urlRaw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '') || 'Nomsiz'

      const preChain = [
        ...context.preChain,
        segment(item.event, 'prerequest', segmentLabel('request', displayName), displayName),
      ]
      const testChain = [
        ...context.testChain,
        segment(item.event, 'test', segmentLabel('request', displayName), displayName),
      ]
      const preScript = joinSegments(preChain)
      const script = joinSegments(testChain)
      if (preScript || script) stats.endpointsWithScripts += 1

      endpoints.push({
        id: newId(),
        folderId: context.parentId,
        order: endpointOrder++,
        name: displayName,
        docs: text(item.description) || text(request.description),
        responseDocs: toResponseDocs(item.response),
        method,
        url: urlRaw,
        params,
        headers: toHeaders(request.header),
        body: toBody(request.body, displayName, warnings),
        auth: toAuth(request.auth, displayName, warnings, context.folderAuth ?? { mode: 'inherit' }),
        preScript,
        script,
      })
    }
  }

  walk(Array.isArray(parsed.item) ? parsed.item : [], {
    parentId: null,
    folderAuth: null,
    preChain: rootChain('prerequest'),
    testChain: rootChain('test'),
  })

  if (endpoints.length === 0 && folders.length === 0) {
    throw new ImportFailure('import.error.empty')
  }

  if (folderAuthNames.length > 0) {
    warnings.add('import.warn.folderAuth', {
      count: folderAuthNames.length,
      names: summarize(folderAuthNames),
    })
  }

  if (droppedDescriptions.length > 0) {
    warnings.add('import.warn.folderDescriptions', {
      count: droppedDescriptions.length,
      names: summarize(droppedDescriptions),
    })
  }

  for (const [api, owners] of apiUsage) {
    warnings.add('import.warn.scriptApi', {
      api,
      count: owners.size,
      names: summarize([...owners]),
    })
  }

  const dynamic = new Set<string>()
  for (const endpoint of endpoints) countDynamic(endpoint, dynamic)
  if (dynamic.size > 0) {
    warnings.add('import.warn.dynamicVariables', { names: [...dynamic].slice(0, 5).join(', ') })
  }

  const baseUrl = promoteBaseUrl(endpoints, warnings)

  const description = text(parsed.info.description)

  return {
    collection: {
      name: collectionName,
      description: description.split('\n')[0].slice(0, 200),
      docs: description,
      baseUrl,
      headers: [],
      auth: collectionAuth,
      variables,
    },
    folders,
    endpoints,
    warnings: warnings.toList(),
    stats,
  }
}
