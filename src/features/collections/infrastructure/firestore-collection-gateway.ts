import { readLabels } from '../domain/label'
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
import { auth, db } from '@/core/config/firebase'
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
  OPEN_READERS,
  buildAccessIndex,
  readersFor,
  sameAccessIndex,
  type AccessGrant,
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
const MEMBERS = 'members'
const COLLECTIONS = 'collections'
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

function toAccess(data: DocumentData): Record<string, AccessGrant> {
  if (data.access && typeof data.access === 'object') {
    return data.access as Record<string, AccessGrant>
  }
  if (!data.teamId) return {}
  return {
    [`team:${data.teamId}`]: {
      role: 'editor',
      addedAt: data.createdAt ?? 0,
      addedBy: data.ownerId ?? '',
    },
  }
}

function toCollection(workspaceId: string, id: string, data: DocumentData): ApiCollection {
  return {
    id,
    workspaceId,
    teamId: data.teamId ?? null,
    name: data.name ?? '',
    description: data.description ?? '',
    labels: readLabels(data.labels),
    ...readAppearance(data, COLLECTION_APPEARANCE),
    docs: data.docs ?? '',
    baseUrl: data.baseUrl ?? '',
    headers: data.headers ?? [],
    auth: data.auth ?? { mode: 'none' },
    variables: data.variables ?? [],
    access: toAccess(data),
    restricted: data.visibility === 'restricted',
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

function toEndpoint(id: string, data: DocumentData): RequestDef {
  return createRequest({ ...(data as Partial<RequestDef>), id })
}

function sameList(a: unknown, b: string[]): boolean {
  if (!Array.isArray(a) || a.length !== b.length) return false
  const left = [...a].sort()
  const right = [...b].sort()
  return left.every((item, index) => item === right[index])
}

async function backfillAccessIndex(entries: QueryDocumentSnapshot[]) {
  const batch = writeBatch(db)
  let pending = 0
  for (const entry of entries) {
    const data = entry.data()
    const access = toAccess(data)
    const index = buildAccessIndex(access)
    const readers = readersFor(access, data.visibility === 'restricted')
    if (sameAccessIndex(data.accessIndex, index) && sameList(data.readers, readers)) continue
    batch.update(entry.ref, { access, accessIndex: index, readers })
    pending += 1
  }
  if (pending > 0) await batch.commit().catch(() => undefined)
}

interface ListScope {
  admin: boolean
  keys: string[]
}

async function listScope(workspaceId: string): Promise<ListScope> {
  const uid = auth.currentUser?.uid
  if (!uid) return { admin: false, keys: [] }
  const member = await getDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, uid))
  const data = member.exists() ? member.data() : {}
  const role = data.role ?? 'member'
  const teamKeys = Array.isArray(data.teamKeys) ? (data.teamKeys as string[]) : []
  return {
    admin: role === 'owner' || role === 'admin',
    keys: [...OPEN_READERS, `user:${uid}`, ...teamKeys].slice(0, 30),
  }
}

function scopedCollections(workspaceId: string, scope: ListScope) {
  const ref = collection(db, WORKSPACES, workspaceId, COLLECTIONS)
  return scope.admin ? ref : query(ref, where('readers', 'array-contains-any', scope.keys))
}

export const firestoreCollectionGateway: CollectionGateway = {
  async list(workspaceId) {
    try {
      const scope = await listScope(workspaceId)
      const snapshot = await getDocs(scopedCollections(workspaceId, scope))
      if (scope.admin) void backfillAccessIndex(snapshot.docs)
      return snapshot.docs
        .map((entry) => toCollection(workspaceId, entry.id, entry.data()))
        .sort((a, b) => a.createdAt - b.createdAt)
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

  async create({ workspaceId, teamId, name, description, icon, color, createdBy }: CreateCollectionInput) {
    try {
      const id = newId()
      const now = Date.now()
      const access: Record<string, AccessGrant> = {}
      if (teamId) {
        access[`team:${teamId}`] = { role: 'editor', addedAt: now, addedBy: createdBy ?? '' }
      }
      if (createdBy) {
        access[`user:${createdBy}`] = { role: 'admin', addedAt: now, addedBy: createdBy }
      }
      const created: ApiCollection = {
        id,
        workspaceId,
        teamId,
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
        restricted: false,
        createdAt: now,
        updatedAt: now,
      }

      await setDoc(
        doc(db, WORKSPACES, workspaceId, COLLECTIONS, id),
        stripUndefined({
          teamId: created.teamId,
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
          access: created.access,
          accessIndex: buildAccessIndex(created.access),
          readers: OPEN_READERS,
          visibility: 'all',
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
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref)
        if (!snapshot.exists()) return
        const data = snapshot.data()
        const access = { ...toAccess(data) }
        if (grant) access[key] = grant
        else delete access[key]
        transaction.update(ref, {
          access,
          accessIndex: buildAccessIndex(access),
          readers: readersFor(access, data.visibility === 'restricted'),
          updatedAt: Date.now(),
        })
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async setRestricted(workspaceId, collectionId, restricted) {
    try {
      const ref = doc(db, WORKSPACES, workspaceId, COLLECTIONS, collectionId)
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref)
        if (!snapshot.exists()) return
        const access = toAccess(snapshot.data())
        transaction.update(ref, {
          access,
          accessIndex: buildAccessIndex(access),
          readers: readersFor(access, restricted),
          visibility: restricted ? 'restricted' : 'all',
          permissions: restricted ? 'strict' : 'legacy',
          updatedAt: Date.now(),
        })
      })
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
