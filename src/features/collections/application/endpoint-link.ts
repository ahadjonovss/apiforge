import type { RequestDef } from '@/features/request/domain/request'
import type { Folder } from '../domain/folder'

function collectionPath(origin: string, workspaceId: string, collectionId: string): string {
  const path = ['workspace', workspaceId, 'collection', collectionId]
    .map(encodeURIComponent)
    .join('/')

  return `${origin}/${path}`
}

export function endpointLink(
  origin: string,
  workspaceId: string,
  collectionId: string,
  endpointId: string,
): string {
  return `${collectionPath(origin, workspaceId, collectionId)}?endpoint=${encodeURIComponent(endpointId)}`
}

export function folderLink(
  origin: string,
  workspaceId: string,
  collectionId: string,
  folderId: string,
): string {
  return `${collectionPath(origin, workspaceId, collectionId)}?folder=${encodeURIComponent(folderId)}`
}

export function folderChainIds(folders: Folder[], folderId: string): string[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const chain: string[] = []
  const seen = new Set<string>()

  let cursor: string | null = folderId
  while (cursor && byId.has(cursor) && !seen.has(cursor)) {
    seen.add(cursor)
    chain.push(cursor)
    cursor = byId.get(cursor)?.parentId ?? null
  }

  return chain
}

export function ancestorFolderIds(folders: Folder[], endpoint: RequestDef): string[] {
  return endpoint.folderId ? folderChainIds(folders, endpoint.folderId) : []
}
