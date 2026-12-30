import type { EntityColor } from '@/core/domain/entity-appearance'
import type { RequestDef } from '@/features/request/domain/request'
import type { AccessGrant } from './access'
import type { ApiCollection } from './collection'
import type { EndpointDraft } from './endpoint-draft'
import type { Folder } from './folder'

export interface CreateCollectionInput {
  workspaceId: string
  orgId: string | null
  name: string
  description: string
  icon: string
  color: EntityColor
  createdBy?: string
}

export type CollectionPatch = Partial<
  Pick<
    ApiCollection,
    | 'name'
    | 'description'
    | 'labels'
    | 'icon'
    | 'color'
    | 'docs'
    | 'baseUrl'
    | 'headers'
    | 'auth'
    | 'variables'
  >
>

export interface ReorderWrite {
  folders: { id: string; parentId: string | null; order: number }[]
  endpoints: { id: string; folderId: string | null; order: number }[]
}

export interface CollectionGateway {
  list(workspaceId: string, viewerId: string): Promise<ApiCollection[]>
  get(workspaceId: string, collectionId: string): Promise<ApiCollection | null>
  create(input: CreateCollectionInput): Promise<ApiCollection>
  update(workspaceId: string, collectionId: string, patch: CollectionPatch): Promise<void>
  remove(workspaceId: string, collectionId: string): Promise<void>
  setAccess(
    workspaceId: string,
    collectionId: string,
    key: string,
    grant: AccessGrant | null,
  ): Promise<void>
  setOrg(workspaceId: string, collectionId: string, orgId: string | null): Promise<void>
  refreshReaders(workspaceId: string, collectionIds: string[]): Promise<void>
  detachOrg(workspaceId: string, orgId: string, collectionIds: string[]): Promise<void>
  mergeVariables(
    workspaceId: string,
    collectionId: string,
    entries: { key: string; value: string }[],
  ): Promise<ApiCollection['variables']>

  countEndpoints(workspaceId: string, collectionId: string): Promise<number>
  listEndpoints(workspaceId: string, collectionId: string): Promise<RequestDef[]>
  saveEndpoint(workspaceId: string, collectionId: string, endpoint: RequestDef): Promise<void>
  saveEndpointDraft(
    workspaceId: string,
    collectionId: string,
    endpointId: string,
    draft: EndpointDraft,
  ): Promise<void>
  removeEndpoint(workspaceId: string, collectionId: string, endpointId: string): Promise<void>

  listFolders(workspaceId: string, collectionId: string): Promise<Folder[]>
  saveFolder(workspaceId: string, collectionId: string, folder: Folder): Promise<void>
  removeFolders(workspaceId: string, collectionId: string, folderIds: string[]): Promise<void>
  removeEndpoints(workspaceId: string, collectionId: string, endpointIds: string[]): Promise<void>

  reorder(workspaceId: string, collectionId: string, write: ReorderWrite): Promise<void>
}
