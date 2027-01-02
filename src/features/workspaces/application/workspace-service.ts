import { DataFailure } from '@/core/domain/data-error'
import type { UserLookup } from '../domain/user-lookup'
import type { WorkspaceGateway, WorkspaceStats } from '../domain/workspace-gateway'
import type { Team } from '../domain/team'
import type { Workspace, WorkspaceMember, WorkspaceRole } from '../domain/workspace'
import {
  memberSchema,
  teamSchema,
  workspaceSchema,
  type TeamValues,
  type WorkspaceValues,
} from './schemas'

function assertValid(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  if (!result.success) {
    throw new DataFailure({
      kind: 'validation',
      message: result.error?.issues[0]?.message ?? 'data.error.validation',
    })
  }
}

export interface WorkspaceOwner {
  id: string
  email: string
  displayName: string | null
  photoUrl: string | null
}

export function createWorkspaceService(gateway: WorkspaceGateway, users: UserLookup) {
  return {
    list(userId: string): Promise<Workspace[]> {
      return gateway.listForUser(userId)
    },

    stats(workspaceId: string, userId: string): Promise<WorkspaceStats> {
      return gateway.stats(workspaceId, userId)
    },

    get(workspaceId: string): Promise<Workspace | null> {
      return gateway.get(workspaceId)
    },

    create(values: WorkspaceValues, owner: WorkspaceOwner): Promise<Workspace> {
      assertValid(workspaceSchema.safeParse(values))
      return gateway.create({
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
        owner,
      })
    },

    update(workspaceId: string, values: WorkspaceValues): Promise<void> {
      assertValid(workspaceSchema.safeParse(values))
      return gateway.update(workspaceId, {
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
      })
    },

    saveDocs(workspaceId: string, docs: string): Promise<void> {
      return gateway.saveDocs(workspaceId, docs)
    },

    saveScript(workspaceId: string, script: string): Promise<void> {
      return gateway.saveScript(workspaceId, script)
    },

    remove(workspaceId: string): Promise<void> {
      return gateway.remove(workspaceId)
    },

    listMembers(workspaceId: string): Promise<WorkspaceMember[]> {
      return gateway.listMembers(workspaceId)
    },

    async addMemberByEmail(
      workspaceId: string,
      email: string,
      role: WorkspaceRole,
    ): Promise<WorkspaceMember> {
      assertValid(memberSchema.safeParse({ email, role }))

      const user = await users.findByEmail(email)
      if (!user) {
        throw new DataFailure({
          kind: 'not-found',
          message: 'data.error.notRegistered',
          params: { email },
        })
      }

      const workspace = await gateway.get(workspaceId)
      if (workspace?.memberIds.includes(user.id)) {
        throw new DataFailure({
          kind: 'already-exists',
          message: 'data.error.already-exists',
        })
      }

      return gateway.addMember({ workspaceId, user, role })
    },

    async changeRole(
      workspaceId: string,
      userId: string,
      role: WorkspaceRole,
    ): Promise<void> {
      const workspace = await gateway.get(workspaceId)
      if (workspace?.ownerId === userId) {
        throw new DataFailure({ kind: 'validation', message: 'data.error.ownerRole' })
      }
      return gateway.changeRole(workspaceId, userId, role)
    },

    async removeMember(workspaceId: string, userId: string): Promise<void> {
      const workspace = await gateway.get(workspaceId)
      if (workspace?.ownerId === userId) {
        throw new DataFailure({
          kind: 'validation',
          message: 'data.error.ownerRemove',
        })
      }
      return gateway.removeMember(workspaceId, userId)
    },

    listTeams(workspaceId: string): Promise<Team[]> {
      return gateway.listTeams(workspaceId)
    },

    createTeam(workspaceId: string, values: TeamValues): Promise<Team> {
      assertValid(teamSchema.safeParse(values))
      return gateway.createTeam(workspaceId, {
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
      })
    },

    updateTeam(workspaceId: string, teamId: string, values: TeamValues): Promise<void> {
      assertValid(teamSchema.safeParse(values))
      return gateway.updateTeam(workspaceId, teamId, {
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
      })
    },

    removeTeam(workspaceId: string, teamId: string): Promise<void> {
      return gateway.removeTeam(workspaceId, teamId)
    },

    setTeamMembership(
      workspaceId: string,
      userId: string,
      teamId: string,
      joined: boolean,
    ): Promise<void> {
      return gateway.setTeamMembership(workspaceId, userId, teamId, joined)
    },
  }
}

export type WorkspaceService = ReturnType<typeof createWorkspaceService>
