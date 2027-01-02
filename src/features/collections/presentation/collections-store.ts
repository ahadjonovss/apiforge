import { create } from 'zustand'
import { DataFailure, type DataErrorDetail } from '@/core/domain/data-error'
import { newId } from '@/core/lib/id'
import type { RequestDef } from '@/features/request/domain/request'
import { isEmptyPlan, planReorder, type DropPosition, type NodeRef } from '../application/reorder'
import { collectionService } from '../composition'
import type { CollectionValues } from '../application/schemas'
import { grantKey, type AccessSubject, type CollectionRole } from '../domain/access'
import type { ApiCollection } from '../domain/collection'
import type { CollectionPatch } from '../domain/collection-gateway'
import { endpointDraft, withDraft } from '../domain/endpoint-draft'
import type { Folder } from '../domain/folder'

interface CollectionsState {
  collections: ApiCollection[]
  endpointCounts: Record<string, number>
  current: ApiCollection | null
  endpoints: RequestDef[]
  folders: Folder[]
  loading: boolean
  pending: boolean
  saving: boolean
  savedAt: number | null
  saveError: DataErrorDetail | null
  error: DataErrorDetail | null

  autoSave: (workspaceId: string, endpoint: RequestDef) => Promise<boolean>
  captureVariables: (
    workspaceId: string,
    entries: { key: string; value: string }[],
  ) => Promise<boolean>
  clearError: () => void
  loadCollections: (workspaceId: string) => Promise<void>
  createCollection: (
    workspaceId: string,
    values: CollectionValues,
    teamId: string | null,
    createdBy?: string,
  ) => Promise<ApiCollection | null>
  grantAccess: (
    workspaceId: string,
    collectionId: string,
    subject: AccessSubject,
    role: CollectionRole,
    actorId: string,
  ) => Promise<boolean>
  revokeAccess: (
    workspaceId: string,
    collectionId: string,
    subject: AccessSubject,
  ) => Promise<boolean>
  setRestricted: (workspaceId: string, collectionId: string, restricted: boolean) => Promise<boolean>
  forgetSubject: (key: string) => void
  removeCollection: (workspaceId: string, collectionId: string) => Promise<boolean>

  openCollection: (workspaceId: string, collectionId: string) => Promise<void>
  updateSettings: (
    workspaceId: string,
    collectionId: string,
    patch: CollectionPatch,
  ) => Promise<boolean>

  addEndpoint: (
    workspaceId: string,
    name: string,
    folderId: string | null,
  ) => Promise<RequestDef | null>
  saveEndpoint: (workspaceId: string, endpoint: RequestDef) => Promise<boolean>
  duplicateEndpoint: (workspaceId: string, endpoint: RequestDef) => Promise<RequestDef | null>
  removeEndpoint: (workspaceId: string, endpointId: string) => Promise<boolean>
  moveEndpoint: (
    workspaceId: string,
    endpoint: RequestDef,
    folderId: string | null,
  ) => Promise<boolean>

  reorderNode: (
    workspaceId: string,
    drag: NodeRef,
    target: NodeRef | null,
    position: DropPosition,
  ) => Promise<boolean>

  addFolder: (workspaceId: string, name: string, parentId: string | null) => Promise<boolean>
  renameFolder: (workspaceId: string, folder: Folder, name: string) => Promise<boolean>
  moveFolder: (workspaceId: string, folder: Folder, parentId: string | null) => Promise<boolean>
  removeFolder: (workspaceId: string, folderId: string) => Promise<boolean>
}

function toDetail(error: unknown): DataErrorDetail {
  return error instanceof DataFailure
    ? error.detail
    : { kind: 'unknown', message: String(error) }
}

export const useCollectionsStore = create<CollectionsState>((set, get) => {
  async function run(action: () => Promise<void>): Promise<boolean> {
    if (get().pending) return false
    set({ pending: true, error: null })
    try {
      await action()
      set({ pending: false })
      return true
    } catch (error) {
      set({ pending: false, error: toDetail(error) })
      return false
    }
  }

  function patchAccess(
    collectionId: string,
    key: string,
    grant: { role: CollectionRole; addedBy: string; addedAt: number } | null,
  ) {
    const apply = (item: ApiCollection): ApiCollection => {
      if (item.id !== collectionId) return item
      const access = { ...item.access }
      if (grant) access[key] = grant
      else delete access[key]
      return { ...item, access }
    }

    set((state) => ({
      collections: state.collections.map(apply),
      current: state.current ? apply(state.current) : null,
    }))
  }

  return {
    collections: [],
    endpointCounts: {},
    current: null,
    endpoints: [],
    folders: [],
    loading: false,
    pending: false,
    saving: false,
    savedAt: null,
    saveError: null,
    error: null,

    autoSave: async (workspaceId, endpoint) => {
      const collection = get().current
      if (!collection) return false

      set({ saving: true, saveError: null })
      try {
        await collectionService.saveEndpointDraft(workspaceId, collection.id, endpoint)
        set((state) => ({
          saving: false,
          savedAt: Date.now(),
          endpoints: state.endpoints.map((item) =>
            item.id === endpoint.id ? withDraft(item, endpointDraft(endpoint)) : item,
          ),
        }))
        return true
      } catch (error) {
        set({ saving: false, saveError: toDetail(error) })
        return false
      }
    },

    captureVariables: async (workspaceId, entries) => {
      const collection = get().current
      if (!collection || entries.length === 0) return false

      try {
        const variables = await collectionService.mergeVariables(
          workspaceId,
          collection.id,
          entries,
        )
        set((state) =>
          state.current && state.current.id === collection.id
            ? { current: { ...state.current, variables } }
            : {},
        )
        return true
      } catch (error) {
        set({ saveError: toDetail(error) })
        return false
      }
    },

    clearError: () => set({ error: null }),

    loadCollections: async (workspaceId) => {
      set({ loading: true, error: null })
      try {
        const collections = await collectionService.list(workspaceId)
        set({ collections, loading: false })
        const counts = await Promise.all(
          collections.map(async (item) => [
            item.id,
            await collectionService.countEndpoints(workspaceId, item.id).catch(() => 0),
          ] as const),
        )
        set({ endpointCounts: Object.fromEntries(counts) })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    createCollection: async (workspaceId, values, teamId, createdBy = '') => {
      let created: ApiCollection | null = null
      await run(async () => {
        created = await collectionService.create(workspaceId, values, teamId, createdBy)
        set((state) => ({ collections: [...state.collections, created as ApiCollection] }))
      })
      return created
    },

    grantAccess: (workspaceId, collectionId, subject, role, actorId) =>
      run(async () => {
        const addedAt = Date.now()
        await collectionService.grantAccess(
          workspaceId,
          collectionId,
          subject,
          role,
          actorId,
          addedAt,
        )
        patchAccess(collectionId, grantKey(subject), { role, addedBy: actorId, addedAt })
      }),

    revokeAccess: (workspaceId, collectionId, subject) =>
      run(async () => {
        await collectionService.revokeAccess(workspaceId, collectionId, subject)
        patchAccess(collectionId, grantKey(subject), null)
      }),

    setRestricted: (workspaceId, collectionId, restricted) =>
      run(async () => {
        await collectionService.setRestricted(workspaceId, collectionId, restricted)
        const apply = (item: ApiCollection): ApiCollection =>
          item.id === collectionId ? { ...item, restricted } : item
        set((state) => ({
          collections: state.collections.map(apply),
          current: state.current ? apply(state.current) : null,
        }))
      }),

    forgetSubject: (key) => {
      const apply = (item: ApiCollection): ApiCollection => {
        if (!(key in item.access)) return item
        const access = { ...item.access }
        delete access[key]
        return { ...item, access }
      }
      set((state) => ({
        collections: state.collections.map(apply),
        current: state.current ? apply(state.current) : null,
      }))
    },

    removeCollection: (workspaceId, collectionId) =>
      run(async () => {
        await collectionService.remove(workspaceId, collectionId)
        set((state) => ({
          collections: state.collections.filter((item) => item.id !== collectionId),
        }))
      }),

    openCollection: async (workspaceId, collectionId) => {
      set({ loading: true, error: null })
      try {
        const [current, endpoints, folders] = await Promise.all([
          collectionService.get(workspaceId, collectionId),
          collectionService.listEndpoints(workspaceId, collectionId),
          collectionService.listFolders(workspaceId, collectionId),
        ])
        set({ current, endpoints, folders, loading: false })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    updateSettings: (workspaceId, collectionId, patch) =>
      run(async () => {
        await collectionService.updateSettings(workspaceId, collectionId, patch)
        set({ current: await collectionService.get(workspaceId, collectionId) })
      }),

    addEndpoint: async (workspaceId, name, folderId) => {
      const collection = get().current
      if (!collection) return null

      let created: RequestDef | null = null
      await run(async () => {
        created = await collectionService.addEndpoint(
          workspaceId,
          collection,
          name,
          get().endpoints.length,
          folderId,
        )
        set((state) => ({ endpoints: [...state.endpoints, created as RequestDef] }))
      })
      return created
    },

    saveEndpoint: (workspaceId, endpoint) =>
      run(async () => {
        const collection = get().current
        if (!collection) return
        await collectionService.saveEndpoint(workspaceId, collection.id, endpoint)
        set((state) => ({
          endpoints: state.endpoints.map((item) =>
            item.id === endpoint.id ? endpoint : item,
          ),
        }))
      }),

    duplicateEndpoint: async (workspaceId, endpoint) => {
      const collection = get().current
      if (!collection) return null

      let created: RequestDef | null = null
      await run(async () => {
        const now = Date.now()
        const copy: RequestDef = {
          ...endpoint,
          id: newId(),
          name: `${endpoint.name} copy`,
          collectionId: collection.id,
          order: get().endpoints.length,
          createdAt: now,
          updatedAt: now,
        }
        await collectionService.saveEndpoint(workspaceId, collection.id, copy)
        set((state) => ({ endpoints: [...state.endpoints, copy] }))
        created = copy
      })
      return created
    },

    removeEndpoint: (workspaceId, endpointId) =>
      run(async () => {
        const collection = get().current
        if (!collection) return
        await collectionService.removeEndpoint(workspaceId, collection.id, endpointId)
        set((state) => ({
          endpoints: state.endpoints.filter((item) => item.id !== endpointId),
        }))
      }),

    moveEndpoint: (workspaceId, endpoint, folderId) =>
      run(async () => {
        const collection = get().current
        if (!collection) return
        const next = await collectionService.moveEndpoint(
          workspaceId,
          collection.id,
          endpoint,
          folderId,
        )
        set((state) => ({
          endpoints: state.endpoints.map((item) => (item.id === next.id ? next : item)),
        }))
      }),

    reorderNode: async (workspaceId, drag, target, position) => {
      const collection = get().current
      if (!collection) return false

      const { folders, endpoints } = get()
      const plan = planReorder(folders, endpoints, drag, target, position)
      if (isEmptyPlan(plan)) return false

      const movedFolders = new Map(plan.folders.map((item) => [item.id, item]))
      const movedEndpoints = new Map(plan.endpoints.map((item) => [item.id, item]))
      set({
        folders: folders.map((item) => movedFolders.get(item.id) ?? item),
        endpoints: endpoints.map((item) => movedEndpoints.get(item.id) ?? item),
        error: null,
      })

      try {
        await collectionService.applyReorder(workspaceId, collection.id, plan)
        return true
      } catch (error) {
        set({ folders, endpoints, error: toDetail(error) })
        return false
      }
    },

    addFolder: (workspaceId, name, parentId) =>
      run(async () => {
        const collection = get().current
        if (!collection) return
        const folder = await collectionService.addFolder(
          workspaceId,
          collection.id,
          name,
          parentId,
          get().folders.length,
        )
        set((state) => ({ folders: [...state.folders, folder] }))
      }),

    renameFolder: (workspaceId, folder, name) =>
      run(async () => {
        const next = await collectionService.renameFolder(workspaceId, folder, name)
        set((state) => ({
          folders: state.folders.map((item) => (item.id === next.id ? next : item)),
        }))
      }),

    moveFolder: (workspaceId, folder, parentId) =>
      run(async () => {
        const next = await collectionService.moveFolder(
          workspaceId,
          get().folders,
          folder,
          parentId,
        )
        set((state) => ({
          folders: state.folders.map((item) => (item.id === next.id ? next : item)),
        }))
      }),

    removeFolder: (workspaceId, folderId) =>
      run(async () => {
        const collection = get().current
        if (!collection) return
        const { folderIds, endpointIds } = await collectionService.removeFolder(
          workspaceId,
          collection.id,
          get().folders,
          get().endpoints,
          folderId,
        )
        const goneFolders = new Set(folderIds)
        const goneEndpoints = new Set(endpointIds)
        set((state) => ({
          folders: state.folders.filter((item) => !goneFolders.has(item.id)),
          endpoints: state.endpoints.filter((item) => !goneEndpoints.has(item.id)),
        }))
      }),
  }
})
