export interface PostmanKeyValue {
  key?: string
  value?: unknown
  disabled?: boolean
  enabled?: boolean
  type?: string
  src?: string | string[] | null
  description?: string | { content?: string }
  contentType?: string
}

export type PostmanParams = PostmanKeyValue[] | Record<string, unknown>

export interface PostmanAuth {
  type?: string
  bearer?: PostmanParams
  basic?: PostmanParams
  apikey?: PostmanParams
  oauth2?: PostmanParams
}

export interface PostmanPathPart {
  type?: string
  value?: string
}

export interface PostmanUrl {
  raw?: string
  protocol?: string
  host?: string[] | string
  port?: string
  path?: (string | PostmanPathPart)[] | string
  query?: PostmanKeyValue[]
  variable?: PostmanKeyValue[]
}

export interface PostmanBody {
  mode?: string
  raw?: string
  options?: { raw?: { language?: string } }
  urlencoded?: PostmanKeyValue[]
  formdata?: PostmanKeyValue[]
  file?: { src?: string | null; content?: string }
  graphql?: { query?: string; variables?: string }
}

export interface PostmanRequest {
  description?: string | { content?: string }
  method?: string
  header?: PostmanKeyValue[] | string
  url?: PostmanUrl | string
  body?: PostmanBody
  auth?: PostmanAuth
}

export interface PostmanResponse {
  name?: string
  code?: number
  status?: string
  body?: string
}

export interface PostmanEvent {
  listen?: string
  disabled?: boolean
  script?: { exec?: string | string[] }
}

export interface PostmanItem {
  name?: string
  description?: string | { content?: string }
  item?: PostmanItem[]
  request?: PostmanRequest | string
  response?: PostmanResponse[]
  event?: PostmanEvent[]
  auth?: PostmanAuth
}

export interface PostmanCollection {
  info?: {
    name?: string
    description?: string | { content?: string }
    schema?: string
  }
  item?: PostmanItem[]
  auth?: PostmanAuth
  variable?: PostmanKeyValue[]
  event?: PostmanEvent[]
}

export interface PostmanEnvironment {
  id?: string
  name?: string
  values?: PostmanKeyValue[]
  _postman_variable_scope?: string
}
