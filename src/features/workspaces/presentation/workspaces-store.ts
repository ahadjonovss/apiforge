import { create } from 'zustand'
import { DataFailure, type DataErrorDetail } from '@/core/domain/data-error'
import { workspaceService } from '../composition'
import type { WorkspaceValues } from '../application/schemas'
import type { Workspace, WorkspaceMember, WorkspaceRole } from '../domain/workspace'
import type { WorkspaceStats } from '../domain/workspace-gateway'

interface WorkspacesState {
  workspaces: Workspace[]
  stats: Record<string, WorkspaceStats>
  current: Workspace | null
  members: WorkspaceMember[]
  loading: boolean
  pending: boolean
  error: DataErrorDetail | null

  clearError: () => void
  loadWorkspaces: (userId: string) => Promise<void>
  createWorkspace: (
    values: WorkspaceValues,
    owner: { id: string; email: string; displayName: string | null; photoUrl: string | null },
    organizationId?: string | null,
  ) => Promise<Workspace | null>
  removeWorkspace: (workspaceId: string) => Promise<boolean>
  attachWorkspaces: (
    workspaceIds: string[],
    organizationId: string,
    userId: string,
    bringMembers?: boolean,
  ) => Promise<boolean>

  openWorkspace: (workspaceId: string) => Promise<void>
  updateWorkspace: (workspaceId: string, values: WorkspaceValues) => Promise<boolean>
  ensureWorkspace: (workspaceId: string) => Promise<void>
  saveDocs: (workspaceId: string, docs: string) => Promise<boolean>
  saveScript: (workspaceId: string, script: string) => Promise<boolean>

  addMember: (workspaceId: string, email: string, role: WorkspaceRole) => Promise<boolean>
  addOrganizationMember: (
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ) => Promise<boolean>
  removeMember: (workspaceId: string, userId: string) => Promise<boolean>
  changeMemberRole: (
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ) => Promise<boolean>
}

function toDetail(error: unknown): DataErrorDetail {
  return error instanceof DataFailure
    ? error.detail
    : { kind: 'unknown', message: String(error) }
}

export const useWorkspacesStore = create<WorkspacesState>((set, get) => {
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

  async function refreshWorkspace(workspaceId: string) {
    const [current, members] = await Promise.all([
      workspaceService.get(workspaceId),
      workspaceService.listMembers(workspaceId),
    ])
    set({ current, members })
  }

  return {
    workspaces: [],
    stats: {},
    current: null,
    members: [],
    loading: false,
    pending: false,
    error: null,

    clearError: () => set({ error: null }),

    loadWorkspaces: async (userId) => {
      set({ loading: true, error: null })
      try {
        const workspaces = await workspaceService.list(userId)
        set({ workspaces, loading: false })
        const entries = await Promise.all(
          workspaces.map(async (item) => {
            const stats = await workspaceService.stats(item.id, userId).catch(() => null)
            return stats ? ([item.id, stats] as const) : null
          }),
        )
        set({
          stats: Object.fromEntries(entries.filter((entry) => entry !== null)),
        })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    createWorkspace: async (values, owner, organizationId = null) => {
      let created: Workspace | null = null
      await run(async () => {
        created = await workspaceService.create(values, owner, organizationId)
        set((state) => ({ workspaces: [created as Workspace, ...state.workspaces] }))
      })
      return created
    },

    attachWorkspaces: (workspaceIds, organizationId, userId, bringMembers = false) =>
      run(async () => {
        await workspaceService.attachToOrganization(
          workspaceIds,
          organizationId,
          userId,
          bringMembers,
        )
        set((state) => ({
          workspaces: state.workspaces.map((item) =>
            workspaceIds.includes(item.id) ? { ...item, organizationId } : item,
          ),
        }))
      }),

    removeWorkspace: (workspaceId) =>
      run(async () => {
        await workspaceService.remove(workspaceId)
        set((state) => ({
          workspaces: state.workspaces.filter((item) => item.id !== workspaceId),
        }))
      }),

    ensureWorkspace: async (workspaceId) => {
      if (get().current?.id === workspaceId) return
      try {
        const current = await workspaceService.get(workspaceId)
        if (current) set({ current })
      } catch {
        return
      }
    },

    openWorkspace: async (workspaceId) => {
      set({ loading: true, error: null })
      try {
        await refreshWorkspace(workspaceId)
        set({ loading: false })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    updateWorkspace: (workspaceId, values) =>
      run(async () => {
        await workspaceService.update(workspaceId, values)
        await refreshWorkspace(workspaceId)
      }),

    saveScript: (workspaceId, script) =>
      run(async () => {
        await workspaceService.saveScript(workspaceId, script)
        set((state) => ({
          current: state.current ? { ...state.current, script } : state.current,
        }))
      }),

    saveDocs: (workspaceId, docs) =>
      run(async () => {
        await workspaceService.saveDocs(workspaceId, docs)
        set((state) => ({
          current: state.current ? { ...state.current, docs } : state.current,
        }))
      }),

    addMember: (workspaceId, email, role) =>
      run(async () => {
        await workspaceService.addMemberByEmail(workspaceId, email, role)
        await refreshWorkspace(workspaceId)
      }),

    addOrganizationMember: (workspaceId, userId, role) =>
      run(async () => {
        await workspaceService.addOrganizationMember(workspaceId, userId, role)
        await refreshWorkspace(workspaceId)
      }),

    removeMember: (workspaceId, userId) =>
      run(async () => {
        await workspaceService.removeMember(workspaceId, userId)
        await refreshWorkspace(workspaceId)
      }),

    changeMemberRole: (workspaceId, userId, role) =>
      run(async () => {
        await workspaceService.changeRole(workspaceId, userId, role)
        set({ members: await workspaceService.listMembers(workspaceId) })
      }),
  }
})
