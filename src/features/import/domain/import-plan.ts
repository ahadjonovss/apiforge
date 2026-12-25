import type { KeyValue } from '@/core/domain/http'
import type { EnvVariable } from '@/features/environments/domain/environment'
import type {
  AuthConfig,
  RequestBody,
  RequestDef,
  ResponseDoc,
} from '@/features/request/domain/request'

export interface PlannedCollection {
  name: string
  description: string
  docs: string
  baseUrl: string
  headers: KeyValue[]
  auth: AuthConfig
  variables: EnvVariable[]
}

export interface PlannedFolder {
  id: string
  parentId: string | null
  name: string
  order: number
}

export interface PlannedEndpoint {
  id: string
  folderId: string | null
  order: number
  name: string
  docs: string
  responseDocs: ResponseDoc[]
  method: RequestDef['method']
  url: string
  params: KeyValue[]
  headers: KeyValue[]
  body: RequestBody
  auth: AuthConfig
  preScript: string
  script: string
}

export interface ImportWarning {
  key: string
  params?: Record<string, string | number>
}

export interface ImportStats {
  preScripts: number
  postScripts: number
  endpointsWithScripts: number
}

export interface ImportPlan {
  collection: PlannedCollection
  folders: PlannedFolder[]
  endpoints: PlannedEndpoint[]
  warnings: ImportWarning[]
  stats: ImportStats
}

export type EnvironmentScope = 'environment' | 'globals'

export interface PlannedEnvironment {
  id: string
  name: string
  scope: EnvironmentScope
  variables: EnvVariable[]
  warnings: ImportWarning[]
}

export type ImportedFile =
  | { kind: 'collection'; plan: ImportPlan }
  | { kind: 'environment'; environment: PlannedEnvironment }

export type ConflictChoice = 'overwrite' | 'both'

export class ImportFailure extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportFailure'
  }
}
