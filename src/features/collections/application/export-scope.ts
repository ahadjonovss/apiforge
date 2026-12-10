import type { RequestDef } from '@/features/request/domain/request'
import type { Folder } from '../domain/folder'
import { descendantFolderIds } from './tree'

export interface ExportScope {
  name: string
  folders: Folder[]
  endpoints: RequestDef[]
}

export function folderScope(
  folders: Folder[],
  endpoints: RequestDef[],
  folderId: string,
): ExportScope | null {
  const folder = folders.find((item) => item.id === folderId)
  if (!folder) return null

  const inside = new Set(descendantFolderIds(folders, folderId))
  const all = new Set([folderId, ...inside])

  return {
    name: folder.name,
    folders: folders
      .filter((item) => inside.has(item.id))
      .map((item) => (item.parentId === folderId ? { ...item, parentId: null } : item)),
    endpoints: endpoints
      .filter((item) => item.folderId !== null && all.has(item.folderId))
      .map((item) => (item.folderId === folderId ? { ...item, folderId: null } : item)),
  }
}

export function endpointScope(endpoint: RequestDef): ExportScope {
  return {
    name: endpoint.name,
    folders: [],
    endpoints: [{ ...endpoint, folderId: null }],
  }
}
