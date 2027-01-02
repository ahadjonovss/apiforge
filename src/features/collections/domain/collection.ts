import type { EntityColor } from '@/core/domain/entity-appearance'
import type { KeyValue } from '@/core/domain/http'
import type { EnvVariable } from '@/features/environments/domain/environment'
import type { AuthConfig } from '@/features/request/domain/request'
import type { AccessGrant } from './access'
import type { CollectionLabel } from './label'

export interface ApiCollection {
  id: string
  workspaceId: string
  teamId: string | null
  name: string
  description: string
  labels: CollectionLabel[]
  icon: string
  color: EntityColor
  docs: string
  baseUrl: string
  headers: KeyValue[]
  auth: AuthConfig
  variables: EnvVariable[]
  access: Record<string, AccessGrant>
  restricted: boolean
  createdAt: number
  updatedAt: number
}

export interface TreeNode {
  id: string
  name: string
  kind: 'folder' | 'request'
  parentId: string | null
  order: number
}
