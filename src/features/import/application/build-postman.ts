import type { KeyValue } from '@/core/domain/http'
import type { EnvVariable } from '@/features/environments/domain/environment'
import type { AuthConfig, RequestBody, RequestDef, ResponseDoc } from '@/features/request/domain/request'
import type {
  PostmanAuth,
  PostmanBody,
  PostmanCollection,
  PostmanItem,
  PostmanKeyValue,
  PostmanResponse,
  PostmanUrl,
} from '../domain/postman'

const SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
const BASE_URL_VARIABLE = 'baseUrl'
const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:\/\//i

export interface PostmanExportFolder {
  id: string
  parentId: string | null
  name: string
  order: number
}

export interface PostmanExportInput {
  name: string
  docs: string
  baseUrl: string
  headers: KeyValue[]
  auth: AuthConfig
  variables: EnvVariable[]
  folders: PostmanExportFolder[]
  endpoints: RequestDef[]
}

function pairs(rows: KeyValue[]): PostmanKeyValue[] {
  return rows
    .filter((row) => row.key.trim() !== '')
    .map((row) => ({
      key: row.key,
      value: row.value,
      ...(row.enabled ? {} : { disabled: true }),
    }))
}

function mergeHeaders(collection: KeyValue[], endpoint: KeyValue[]): PostmanKeyValue[] {
  const taken = new Set(endpoint.map((row) => row.key.trim().toLowerCase()))
  const inherited = collection.filter((row) => !taken.has(row.key.trim().toLowerCase()))
  return pairs([...inherited, ...endpoint])
}

function toAuth(auth: AuthConfig): PostmanAuth | undefined {
  switch (auth.mode) {
    case 'inherit':
      return undefined

    case 'bearer':
      return { type: 'bearer', bearer: [{ key: 'token', value: auth.bearer?.token ?? '' }] }

    case 'basic':
      return {
        type: 'basic',
        basic: [
          { key: 'username', value: auth.basic?.username ?? '' },
          { key: 'password', value: auth.basic?.password ?? '' },
        ],
      }

    case 'apiKey':
      return {
        type: 'apikey',
        apikey: [
          { key: 'key', value: auth.apiKey?.key ?? '' },
          { key: 'value', value: auth.apiKey?.value ?? '' },
          { key: 'in', value: auth.apiKey?.addTo ?? 'header' },
        ],
      }

    default:
      return { type: 'noauth' }
  }
}

function toBody(body: RequestBody): PostmanBody | undefined {
  switch (body.mode) {
    case 'json':
    case 'raw':
      return {
        mode: 'raw',
        raw: body.raw ?? '',
        options: { raw: { language: body.mode === 'json' ? 'json' : (body.rawLanguage ?? 'text') } },
      }

    case 'urlencoded':
      return { mode: 'urlencoded', urlencoded: pairs(body.urlencoded ?? []) }

    case 'form-data':
      return {
        mode: 'formdata',
        formdata: (body.formData ?? [])
          .filter((field) => field.key.trim() !== '')
          .map((field) => ({
            key: field.key,
            type: field.type,
            ...(field.type === 'file' ? { src: '' } : { value: field.value }),
            ...(field.enabled ? {} : { disabled: true }),
          })),
      }

    default:
      return undefined
  }
}

function toUrl(url: string, params: KeyValue[], hasBase: boolean): PostmanUrl {
  const path = url.trim()
  const absolute = ABSOLUTE_URL.test(path)

  let raw: string
  if (absolute || !hasBase) {
    raw = path
  } else if (!path || path === '/') {
    raw = `{{${BASE_URL_VARIABLE}}}`
  } else {
    raw = `{{${BASE_URL_VARIABLE}}}${path.startsWith('/') ? '' : '/'}${path}`
  }

  const query = pairs(params)
  const enabled = query.filter((entry) => entry.disabled !== true)
  const search = enabled
    .map((entry) => `${entry.key}=${entry.value ?? ''}`)
    .join('&')

  return {
    raw: search ? `${raw}${raw.includes('?') ? '&' : '?'}${search}` : raw,
    ...(query.length > 0 ? { query } : {}),
  }
}

function statusCode(status: string): number {
  const exact = /^(\d{3})$/.exec(status.trim())
  if (exact) return Number(exact[1])

  const group = /^(\d)xx$/i.exec(status.trim())
  if (group) return Number(group[1]) * 100

  return 200
}

function toResponses(docs: ResponseDoc[]): PostmanResponse[] {
  return docs.map((doc) => ({
    name: doc.title.trim() || doc.status,
    code: statusCode(doc.status),
    status: doc.status,
    body: doc.body,
  }))
}

function toItem(endpoint: RequestDef, input: PostmanExportInput, hasBase: boolean): PostmanItem {
  const auth = toAuth(endpoint.auth)
  const body = toBody(endpoint.body)
  const responses = toResponses(endpoint.responseDocs ?? [])

  return {
    name: endpoint.name,
    request: {
      method: endpoint.method,
      header: mergeHeaders(input.headers, endpoint.headers),
      url: toUrl(endpoint.url, endpoint.params, hasBase),
      ...(endpoint.docs ? { description: endpoint.docs } : {}),
      ...(auth ? { auth } : {}),
      ...(body ? { body } : {}),
    },
    ...(responses.length > 0 ? { response: responses } : {}),
  }
}

export function buildPostmanCollection(input: PostmanExportInput): PostmanCollection {
  const hasBase = input.baseUrl.trim() !== ''

  const children = new Map<string | null, PostmanExportFolder[]>()
  for (const folder of input.folders) {
    const parentId = folder.parentId && input.folders.some((item) => item.id === folder.parentId)
      ? folder.parentId
      : null
    children.set(parentId, [...(children.get(parentId) ?? []), folder])
  }

  const requests = new Map<string | null, RequestDef[]>()
  for (const endpoint of input.endpoints) {
    const folderId = endpoint.folderId && input.folders.some((item) => item.id === endpoint.folderId)
      ? endpoint.folderId
      : null
    requests.set(folderId, [...(requests.get(folderId) ?? []), endpoint])
  }

  const byOrder = <T extends { order: number; name: string }>(rows: T[]) =>
    rows.slice().sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))

  const build = (parentId: string | null): PostmanItem[] => [
    ...byOrder(children.get(parentId) ?? []).map<PostmanItem>((folder) => ({
      name: folder.name,
      item: build(folder.id),
    })),
    ...byOrder(requests.get(parentId) ?? []).map((endpoint) =>
      toItem(endpoint, input, hasBase),
    ),
  ]

  const variables: PostmanKeyValue[] = input.variables
    .filter((variable) => variable.key.trim() !== '' && variable.key.trim() !== BASE_URL_VARIABLE)
    .map((variable) => ({
      key: variable.key,
      value: variable.value,
      ...(variable.enabled ? {} : { disabled: true }),
    }))

  if (hasBase) {
    variables.unshift({ key: BASE_URL_VARIABLE, value: input.baseUrl.trim() })
  }

  const auth = toAuth(input.auth)

  return {
    info: {
      name: input.name,
      ...(input.docs ? { description: input.docs } : {}),
      schema: SCHEMA,
    },
    item: build(null),
    ...(auth ? { auth } : {}),
    ...(variables.length > 0 ? { variable: variables } : {}),
  }
}
