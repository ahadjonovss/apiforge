import { create } from 'zustand'
import { DataFailure, type DataErrorDetail } from '@/core/domain/data-error'
import { teamService, workspaceService } from '../composition'
import type { TeamValues, WorkspaceValues } from '../application/schemas'
import type { Team, TeamRole } from '../domain/team'
import type { Workspace, WorkspaceMember, WorkspaceRole } from '../domain/workspace'
import type { WorkspaceStats } from '../domain/workspace-gateway'

interface WorkspacesState {
  workspaces: Workspace[]
  stats: Record<string, WorkspaceStats>
  current: Workspace | null
  members: WorkspaceMember[]
  teams: Team[]
  loading: boolean
  pending: boolean
  error: DataErrorDetail | null

  clearError: () => void
  loadWorkspaces: (userId: string) => Promise<void>
  createWorkspace: (
    values: WorkspaceValues,
    owner: { id: string; email: string; displayName: string | null; photoUrl: string | null },
  ) => Promise<Workspace | null>
  removeWorkspace: (workspaceId: string) => Promise<boolean>

  openWorkspace: (workspaceId: string) => Promise<void>
  updateWorkspace: (workspaceId: string, values: WorkspaceValues) => Promise<boolean>
  ensureWorkspace: (workspaceId: string) => Promise<void>
  saveDocs: (workspaceId: string, docs: string) => Promise<boolean>
  saveScript: (workspaceId: string, script: string) => Promise<boolean>

  addMember: (workspaceId: string, email: string, role: WorkspaceRole) => Promise<boolean>
  removeMember: (workspaceId: string, userId: string) => Promise<boolean>

  createTeam: (workspaceId: string, values: TeamValues) => Promise<boolean>
  updateTeam: (workspaceId: string, teamId: string, values: TeamValues) => Promise<boolean>
  removeTeam: (workspaceId: string, teamId: string) => Promise<boolean>
  setTeamMemberRole: (team: Team, userId: string, role: TeamRole | null) => Promise<boolean>
  changeMemberRole: (workspaceId: string, userId: string, role: WorkspaceRole) => Promise<boolean>
  inviteToTeam: (
    workspaceId: string,
    team: Team,
    email: string,
    role: TeamRole,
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
    const [current, members, teams] = await Promise.all([
      workspaceService.get(workspaceId),
      workspaceService.listMembers(workspaceId),
      teamService.list(workspaceId),
    ])
    set({ current, members, teams })
  }

  return {
    workspaces: [],
    stats: {},
    current: null,
    members: [],
    teams: [],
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

    createWorkspace: async (values, owner) => {
      let created: Workspace | null = null
      await run(async () => {
        created = await workspaceService.create(values, owner)
        set((state) => ({ workspaces: [created as Workspace, ...state.workspaces] }))
      })
      return created
    },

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

    removeMember: (workspaceId, userId) =>
      run(async () => {
        await workspaceService.removeMember(workspaceId, userId)
        await refreshWorkspace(workspaceId)
      }),

    createTeam: (workspaceId, values) =>
      run(async () => {
        await teamService.create(workspaceId, values)
        set({ teams: await teamService.list(workspaceId) })
      }),

    updateTeam: (workspaceId, teamId, values) =>
      run(async () => {
        await teamService.update(workspaceId, teamId, values)
        set({ teams: await teamService.list(workspaceId) })
      }),

    removeTeam: (workspaceId, teamId) =>
      run(async () => {
        await teamService.remove(workspaceId, teamId)
        set({ teams: await teamService.list(workspaceId) })
      }),

    setTeamMemberRole: (team, userId, role) =>
      run(async () => {
        await teamService.setMemberRole(team, userId, role)
        set({ teams: await teamService.list(team.workspaceId) })
      }),

    inviteToTeam: (workspaceId, team, email, role) =>
      run(async () => {
        const wanted = email.trim().toLowerCase()
        let target = get().members.find(
          (member) => member.email.toLowerCase() === wanted,
        )

        if (!target) {
          target = await workspaceService.addMemberByEmail(workspaceId, email, 'member')
          set({ members: await workspaceService.listMembers(workspaceId) })
        }

        const fresh = (await teamService.list(workspaceId)).find((item) => item.id === team.id)
        await teamService.setMemberRole(fresh ?? team, target.userId, role)
        set({ teams: await teamService.list(workspaceId) })
      }),

    changeMemberRole: (workspaceId, userId, role) =>
      run(async () => {
        await workspaceService.changeRole(workspaceId, userId, role)
        set({ members: await workspaceService.listMembers(workspaceId) })
      }),
  }
})
