import type { HttpMethod, KeyValue } from '@/core/domain/http'
import type { VariableScope, VariableSource } from '@/core/domain/variables'

export type BodyMode = 'none' | 'json' | 'raw' | 'form-data' | 'urlencoded' | 'binary'

export interface FormField extends KeyValue {
  type: 'text' | 'file'
  fileName?: string
}

export interface RequestBody {
  mode: BodyMode
  raw?: string
  rawLanguage?: 'json' | 'xml' | 'html' | 'text'
  formData?: FormField[]
  urlencoded?: KeyValue[]
  binaryName?: string
}

export type AuthMode = 'none' | 'inherit' | 'bearer' | 'basic' | 'apiKey'

export interface AuthConfig {
  mode: AuthMode
  bearer?: { token: string }
  basic?: { username: string; password: string }
  apiKey?: { key: string; value: string; addTo: 'header' | 'query' }
}

export interface InheritedConfig {
  baseUrl: string
  headers: KeyValue[]
  auth: AuthConfig
  variables: VariableScope
  variableSources?: Record<string, VariableSource>
  environmentName?: string | null
  script?: string
}

export interface ResponseDoc {
  id: string
  status: string
  title: string
  body: string
}

export interface CaptureRule {
  id: string
  source: 'body' | 'header'
  path: string
  target: string
  enabled: boolean
}

export interface RequestDef {
  id: string
  name: string
  docs: string
  responseDocs: ResponseDoc[]
  captures: CaptureRule[]
  script: string
  preScript?: string
  method: HttpMethod
  url: string
  params: KeyValue[]
  headers: KeyValue[]
  body: RequestBody
  auth: AuthConfig
  collectionId: string | null
  folderId: string | null
  order: number
  createdAt: number
  updatedAt: number
}
