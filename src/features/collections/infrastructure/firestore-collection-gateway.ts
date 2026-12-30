import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '@/core/config/firebase'
import { toDataFailure } from '@/core/domain/data-error'
import { newId } from '@/core/lib/id'
import { stripUndefined } from '@/core/lib/plain'
import {
  mergeVariableEntries,
  type EnvVariable,
} from '@/features/environments/domain/environment'
import { createRequest } from '@/features/request/application/request-factory'
import type { RequestDef } from '@/features/request/domain/request'
import {
  buildAccessIndex,
  buildReaders,
  grantKey,
  sameAccessIndex,
  sameReaders,
  viewerTokens,
  type AccessGrant,
  type CollectionVisibility,
} from '../domain/access'
import { COLLECTION_APPEARANCE, readAppearance } from '@/core/domain/entity-appearance'
import type { ApiCollection } from '../domain/collection'
import type { Folder } from '../domain/folder'
import type {
  CollectionGateway,
  CollectionPatch,
  CreateCollectionInput,
} from '../domain/collection-gateway'

const WORKSPACES = 'workspaces'
const COLLECTIONS = 'collections'
const ORGANIZATIONS = 'organizations'
const ENDPOINTS = 'endpoints'
const FOLDERS = 'folders'
const BATCH_LIMIT = 400

function toFolder(collectionId: string, id: string, data: DocumentData): Folder {
  return {
    id,
    collectionId,
    parentId: data.parentId ?? null,
    name: data.name ?? '',
    order: data.order ?? 0,
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

function toOrgId(data: DocumentData): string | null {
  return data.orgId ?? data.teamId ?? null
}

function toVisibility(data: DocumentData): CollectionVisibility {
  return data.visibility === 'restricted' ? 'restricted' : 'all'
}

function toAccess(data: DocumentData): Record<string, AccessGrant> {
  const orgId = toOrgId(data)
  const raw =
    data.access && typeof data.access === 'object'
      ? (data.access as Record<string, AccessGrant>)
      : {}

  const access: Record<string, AccessGrant> = {}
  for (const [key, value] of Object.entries(raw)) {
    access[key.startsWith('team:') ? `org:${key.slice('team:'.length)}` : key] = value
  }

  if (orgId && !access[`org:${orgId}`]) {
    access[`org:${orgId}`] = {
      role: 'editor',
      addedAt: data.createdAt ?? 0,
      addedBy: data.ownerId ?? '',
    }
  }
  return access
}

async function orgMemberIdsOf(workspaceId: string, orgId: string | null): Promise<string[]> {
  if (!orgId) return []
  const snapshot = await getDoc(doc(db, WORKSPACES, workspaceId, ORGANIZATIONS, orgId))
  const members = snapshot.exists() ? snapshot.data().members : null
  return members && typeof members === 'object' ? Object.keys(members) : []
}

function derived(
  visibility: CollectionVisibility,
  access: Record<string, AccessGrant>,
  memberIds: string[],
) {
  return {
    access,
    accessIndex: buildAccessIndex(access),
    readers: buildReaders(visibility, access, memberIds),
  }
}

function toCollection(workspaceId: string, id: string, data: DocumentData): ApiCollection {
  return {
    id,
    workspaceId,
    orgId: toOrgId(data),
    name: data.name ?? '',
    description: data.description ?? '',
    labels: data.labels ?? [],
    ...readAppearance(data, COLLECTION_APPEARANCE),
    docs: data.docs ?? '',
    baseUrl: data.baseUrl ?? '',
    headers: data.headers ?? [],
    auth: data.auth ?? { mode: 'none' },
    variables: data.variables ?? [],
    access: toAccess(data),
    visibility: toVisibility(data),
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

function toEndpoint(id: string, data: DocumentData): RequestDef {
  return createRequest({ ...(data as Partial<RequestDef>), id })
}

const MEMBERS = 'members'

async function isWorkspaceAdmin(workspaceId: string, viewerId: string): Promise<boolean> {
  if (!viewerId) return false
  try {
    const snapshot = await getDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, viewerId))
    const role = snapshot.exists() ? snapshot.data().role : null
    return role === 'owner' || role === 'admin'
  } catch {
    return false
  }
}

function sortCollections(workspaceId: string, entries: QueryDocumentSnapshot[]): ApiCollection[] {
  return entries
    .map((entry) => toCollection(workspaceId, entry.id, entry.data()))
    .sort((a, b) => a.createdAt - b.createdAt)
}

async function backfillIndexes(workspaceId: string, entries: QueryDocumentSnapshot[]) {
  const batch = writeBatch(db)
  let pending = 0
  for (const entry of entries) {
    const data = entry.data()
    const access = toAccess(data)
    const memberIds = await orgMemberIdsOf(workspaceId, toOrgId(data)).catch(() => [])
    const next = derived(toVisibility(data), access, memberIds)
    if (sameAccessIndex(data.accessIndex, next.accessIndex) && sameReaders(data.readers, next.readers)) {
      continue
    }
    batch.update(entry.ref, next)
    pending += 1
  }
  if (pending > 0) await batch.commit().catch(() => undefined)
}

export const firestoreCollectionGateway: CollectionGateway = {
  async list(workspaceId, viewerId) {
    const reference = collection(db, WORKSPACES, workspaceId, COLLECTIONS)

    if (await isWorkspaceAdmin(workspaceId, viewerId)) {
      try {
        const snapshot = await getDocs(reference)
        void backfillIndexes(workspaceId, snapshot.docs)
        return sortCollections(workspaceId, snapshot.docs)
      } catch {
        // fall through to the scoped query
      }
    }

    try {
      const snapshot = await getDocs(
        query(reference, where('readers', 'array-contains-any', viewerTokens(viewerId))),
      )
      return sortCollections(workspaceId, snapshot.docs)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async get(workspaceId, collectionId) {
    try {
      const snapshot = await getDoc(doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId))
      return snapshot.exists()
        ? toCollection(workspaceId, snapshot.id, snapshot.data())
        : null
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async create({ workspaceId, orgId, name, description, icon, color, createdBy }: CreateCollectionInput) {
    try {
      const id = newId()
      const now = Date.now()
      const visibility: CollectionVisibility = orgId ? 'restricted' : 'all'
      const access: Record<string, AccessGrant> = {}
      if (orgId) {
        access[`org:${orgId}`] = { role: 'editor', addedAt: now, addedBy: createdBy ?? '' }
      }
      if (createdBy) {
        access[`user:${createdBy}`] = { role: 'admin', addedAt: now, addedBy: createdBy }
      }
      const memberIds = await orgMemberIdsOf(workspaceId, orgId)
      const created: ApiCollection = {
        id,
        workspaceId,
        orgId,
        name,
        description,
        labels: [],
        icon,
        color,
        docs: '',
        baseUrl: '',
        headers: [],
        auth: { mode: 'none' },
        variables: [],
        access,
        visibility,
        createdAt: now,
        updatedAt: now,
      }

      await setDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, id),
        stripUndefined({
          orgId: created.orgId,
          name: created.name,
          description: created.description,
          labels: created.labels,
          icon: created.icon,
          color: created.color,
          docs: created.docs,
          baseUrl: created.baseUrl,
          headers: created.headers,
          auth: created.auth,
          variables: created.variables,
          visibility,
          permissions: orgId ? 'strict' : 'legacy',
          ...derived(visibility, created.access, memberIds),
          createdAt: now,
          updatedAt: now,
        }),
      )

      return created
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async update(workspaceId, collectionId, patch: CollectionPatch) {
    try {
      await updateDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId),
        stripUndefined({ ...patch, updatedAt: Date.now() }),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async mergeVariables(workspaceId, collectionId, entries) {
    try {
      const reference = doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId)
      return await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(reference)
        if (!snapshot.exists()) throw new Error('collection not found')

        const current = (snapshot.data().variables ?? []) as EnvVariable[]
        const variables = mergeVariableEntries(current, entries, newId)
        transaction.update(reference, { variables, updatedAt: Date.now() })
        return variables
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async setAccess(workspaceId, collectionId, key, grant) {
    try {
      const ref = doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId)
      const snapshot = await getDoc(ref)
      if (!snapshot.exists()) return
      const memberIds = await orgMemberIdsOf(workspaceId, toOrgId(snapshot.data()))

      await runTransaction(db, async (transaction) => {
        const fresh = await transaction.get(ref)
        if (!fresh.exists()) return
        const access = { ...toAccess(fresh.data()) }
        if (grant) access[key] = grant
        else delete access[key]
        transaction.update(ref, {
          ...derived(toVisibility(fresh.data()), access, memberIds),
          updatedAt: Date.now(),
        })
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async setOrg(workspaceId, collectionId, orgId) {
    try {
      const ref = doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId)
      const memberIds = await orgMemberIdsOf(workspaceId, orgId)

      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref)
        if (!snapshot.exists()) return
        const previous = toOrgId(snapshot.data())
        const access = { ...toAccess(snapshot.data()) }
        if (previous) delete access[`org:${previous}`]
        const now = Date.now()
        if (orgId) {
          access[grantKey({ type: 'org', id: orgId })] = {
            role: 'editor',
            addedAt: now,
            addedBy: '',
          }
        }
        const visibility: CollectionVisibility = orgId ? 'restricted' : 'all'
        transaction.update(ref, {
          orgId,
          visibility,
          permissions: orgId ? 'strict' : 'legacy',
          ...derived(visibility, access, memberIds),
          updatedAt: now,
        })
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async refreshReaders(workspaceId, collectionIds) {
    try {
      for (const collectionId of collectionIds) {
        const ref = doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId)
        const snapshot = await getDoc(ref)
        if (!snapshot.exists()) continue
        const data = snapshot.data()
        const memberIds = await orgMemberIdsOf(workspaceId, toOrgId(data))
        const next = derived(toVisibility(data), toAccess(data), memberIds)
        if (sameReaders(data.readers, next.readers)) continue
        await updateDoc(ref, { ...next, updatedAt: Date.now() })
      }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async detachOrg(workspaceId, orgId, collectionIds) {
    try {
      for (const collectionId of collectionIds) {
        const ref = doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId)
        const snapshot = await getDoc(ref)
        if (!snapshot.exists() || toOrgId(snapshot.data()) !== orgId) continue
        const access = { ...toAccess(snapshot.data()) }
        delete access[`org:${orgId}`]
        await updateDoc(ref, {
          orgId: null,
          ...derived('restricted', access, []),
          updatedAt: Date.now(),
        })
      }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async remove(workspaceId, collectionId) {
    try {
      const [endpoints, folders] = await Promise.all([
        getDocs(collection(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS)),
        getDocs(collection(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, FOLDERS)),
      ])
      await Promise.all(
        [...endpoints.docs, ...folders.docs].map((entry) => deleteDoc(entry.ref)),
      )
      await deleteDoc(doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId))
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async countEndpoints(workspaceId, collectionId) {
    try {
      const snapshot = await getCountFromServer(
        collection(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS),
      )
      return snapshot.data().count
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async listEndpoints(workspaceId, collectionId) {
    try {
      const snapshot = await getDocs(
        collection(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS),
      )
      return snapshot.docs
        .map((entry) => toEndpoint(entry.id, entry.data()))
        .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async saveEndpoint(workspaceId, collectionId, endpoint) {
    try {
      await setDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS, endpoint.id),
        stripUndefined({ ...endpoint, collectionId, updatedAt: Date.now() }),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async saveEndpointDraft(workspaceId, collectionId, endpointId, draft) {
    try {
      await updateDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS, endpointId),
        stripUndefined({ ...draft, updatedAt: Date.now() }),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async removeEndpoint(workspaceId, collectionId, endpointId) {
    try {
      await deleteDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS, endpointId),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async listFolders(workspaceId, collectionId) {
    try {
      const snapshot = await getDocs(
        collection(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, FOLDERS),
      )
      return snapshot.docs.map((entry) => toFolder(collectionId, entry.id, entry.data()))
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async saveFolder(workspaceId, collectionId, folder) {
    try {
      await setDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, FOLDERS, folder.id),
        stripUndefined({
          parentId: folder.parentId,
          name: folder.name,
          order: folder.order,
          createdAt: folder.createdAt,
          updatedAt: Date.now(),
        }),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async removeFolders(workspaceId, collectionId, folderIds) {
    try {
      await Promise.all(
        folderIds.map((folderId) =>
          deleteDoc(
            doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, FOLDERS, folderId),
          ),
        ),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async removeEndpoints(workspaceId, collectionId, endpointIds) {
    try {
      await Promise.all(
        endpointIds.map((endpointId) =>
          deleteDoc(
            doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS, endpointId),
          ),
        ),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async reorder(workspaceId, collectionId, write) {
    try {
      const now = Date.now()
      const writes = [
        ...write.folders.map((folder) => ({
          ref: doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, FOLDERS, folder.id),
          data: { parentId: folder.parentId, order: folder.order, updatedAt: now },
        })),
        ...write.endpoints.map((endpoint) => ({
          ref: doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId, ENDPOINTS, endpoint.id),
          data: { folderId: endpoint.folderId, order: endpoint.order, updatedAt: now },
        })),
      ]

      for (let start = 0; start < writes.length; start += BATCH_LIMIT) {
        const batch = writeBatch(db)
        for (const entry of writes.slice(start, start + BATCH_LIMIT)) {
          batch.update(entry.ref, entry.data)
        }
        await batch.commit()
      }
    } catch (error) {
      throw toDataFailure(error)
    }
  },
}
