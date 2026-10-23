import type { RequestDef } from '@/features/request/domain/request'
import type { Folder } from '../domain/folder'

export function endpointLink(
  origin: string,
  workspaceId: string,
  collectionId: string,
  endpointId: string,
): string {
  const path = [
    'workspace',
    workspaceId,
    'collection',
    collectionId,
  ]
    .map(encodeURIComponent)
    .join('/')

  return `${origin}/${path}?endpoint=${encodeURIComponent(endpointId)}`
}

export function ancestorFolderIds(folders: Folder[], endpoint: RequestDef): string[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const chain: string[] = []
  const seen = new Set<string>()

  let cursor = endpoint.folderId
  while (cursor && byId.has(cursor) && !seen.has(cursor)) {
    seen.add(cursor)
    chain.push(cursor)
    cursor = byId.get(cursor)?.parentId ?? null
  }

  return chain
}
