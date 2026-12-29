import { DataFailure } from '@/core/domain/data-error'
import type { OrganizationDirectory } from '../domain/organization-directory'
import type { LookedUpUser, UserLookup } from '../domain/user-lookup'
import type { WorkspaceGateway, WorkspaceStats } from '../domain/workspace-gateway'
import type { Workspace, WorkspaceMember, WorkspaceRole } from '../domain/workspace'
import { memberRoleSchema, memberSchema, workspaceSchema, type WorkspaceValues } from './schemas'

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

export function createWorkspaceService(
  gateway: WorkspaceGateway,
  users: UserLookup,
  organizations: OrganizationDirectory,
) {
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

    create(
      values: WorkspaceValues,
      owner: WorkspaceOwner,
      organizationId: string | null = null,
    ): Promise<Workspace> {
      assertValid(workspaceSchema.safeParse(values))
      return gateway.create({
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
        owner,
        organizationId,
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

      if (workspace?.organizationId) {
        const people = await organizations.listMembers(workspace.organizationId)
        if (!people.some((person) => person.id === user.id)) {
          throw new DataFailure({
            kind: 'validation',
            message: 'data.error.notOrgMember',
            params: { email },
          })
        }
      }

      return gateway.addMember({ workspaceId, user, role })
    },

    async organizationGap(
      workspaceIds: string[],
      organizationId: string,
    ): Promise<LookedUpUser[]> {
      const people = await organizations.listMembers(organizationId)
      const inOrganization = new Set(people.map((person) => person.id))

      const gap = new Map<string, LookedUpUser>()
      for (const workspaceId of workspaceIds) {
        const members = await gateway.listMembers(workspaceId)
        for (const member of members) {
          if (inOrganization.has(member.userId) || gap.has(member.userId)) continue
          gap.set(member.userId, {
            id: member.userId,
            email: member.email,
            displayName: member.displayName,
            photoUrl: member.photoUrl,
          })
        }
      }
      return [...gap.values()]
    },

    async attachToOrganization(
      workspaceIds: string[],
      organizationId: string,
      userId: string,
      bringMembers = false,
    ): Promise<void> {
      if (workspaceIds.length === 0) {
        throw new DataFailure({ kind: 'validation', message: 'data.error.validation' })
      }

      for (const workspaceId of workspaceIds) {
        const workspace = await gateway.get(workspaceId)
        if (!workspace) {
          throw new DataFailure({ kind: 'not-found', message: 'data.error.not-found' })
        }
        if (workspace.organizationId) {
          throw new DataFailure({ kind: 'validation', message: 'data.error.alreadyInOrg' })
        }
        if (workspace.ownerId !== userId) {
          throw new DataFailure({ kind: 'validation', message: 'data.error.onlyOwnerAttaches' })
        }
      }

      const gap = await this.organizationGap(workspaceIds, organizationId)
      if (gap.length > 0) {
        if (!bringMembers) {
          throw new DataFailure({
            kind: 'validation',
            message: 'data.error.membersNotInOrg',
            params: { count: String(gap.length) },
          })
        }
        for (const person of gap) {
          await organizations.addMember(organizationId, person)
        }
      }

      for (const workspaceId of workspaceIds) {
        await gateway.attachToOrganization(workspaceId, organizationId)
      }
    },

    async organizationCandidates(workspaceId: string): Promise<LookedUpUser[]> {
      const workspace = await gateway.get(workspaceId)
      if (!workspace?.organizationId) return []
      const people = await organizations.listMembers(workspace.organizationId)
      return people.filter((person) => !workspace.memberIds.includes(person.id))
    },

    async addOrganizationMember(
      workspaceId: string,
      userId: string,
      role: WorkspaceRole,
    ): Promise<WorkspaceMember> {
      assertValid(memberRoleSchema.safeParse({ role }))
      const candidates = await this.organizationCandidates(workspaceId)
      const user = candidates.find((person) => person.id === userId)
      if (!user) {
        throw new DataFailure({ kind: 'validation', message: 'data.error.notOrgMember' })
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
  }
}

export type WorkspaceService = ReturnType<typeof createWorkspaceService>
