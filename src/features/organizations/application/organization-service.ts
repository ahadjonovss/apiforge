import { DataFailure } from '@/core/domain/data-error'
import type { UserLookup } from '@/features/workspaces/domain/user-lookup'
import type {
  OrganizationGateway,
  OrganizationUser,
} from '../domain/organization-gateway'
import type { Organization, OrganizationMember, OrganizationRole } from '../domain/organization'
import {
  organizationMemberSchema,
  organizationSchema,
  type OrganizationValues,
} from './schemas'

function assertValid(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  if (!result.success) {
    throw new DataFailure({
      kind: 'validation',
      message: result.error?.issues[0]?.message ?? 'data.error.validation',
    })
  }
}

export function createOrganizationService(gateway: OrganizationGateway, users: UserLookup) {
  return {
    async list(userId: string): Promise<Organization[]> {
      const items = await gateway.listForUser(userId)
      return [...items].sort((a, b) => b.createdAt - a.createdAt)
    },

    get(organizationId: string): Promise<Organization | null> {
      return gateway.get(organizationId)
    },

    async create(values: OrganizationValues, owner: OrganizationUser): Promise<Organization> {
      assertValid(organizationSchema.safeParse(values))
      return gateway.create({
        name: values.name.trim(),
        description: values.description.trim(),
        owner,
      })
    },

    async update(organizationId: string, values: OrganizationValues): Promise<void> {
      assertValid(organizationSchema.safeParse(values))
      return gateway.update(organizationId, {
        name: values.name.trim(),
        description: values.description.trim(),
      })
    },

    listMembers(organizationId: string): Promise<OrganizationMember[]> {
      return gateway.listMembers(organizationId)
    },

    async addMemberByEmail(
      organizationId: string,
      email: string,
      role: OrganizationRole,
    ): Promise<OrganizationMember> {
      assertValid(organizationMemberSchema.safeParse({ email, role }))

      const user = await users.findByEmail(email)
      if (!user) {
        throw new DataFailure({
          kind: 'not-found',
          message: 'data.error.notRegistered',
          params: { email },
        })
      }

      const organization = await gateway.get(organizationId)
      if (organization?.memberIds.includes(user.id)) {
        throw new DataFailure({ kind: 'already-exists', message: 'data.error.already-exists' })
      }

      return gateway.addMember(organizationId, user, role)
    },

    async changeRole(
      organizationId: string,
      userId: string,
      role: OrganizationRole,
    ): Promise<void> {
      const organization = await gateway.get(organizationId)
      if (organization?.ownerId === userId) {
        throw new DataFailure({ kind: 'validation', message: 'data.error.ownerRole' })
      }
      return gateway.changeRole(organizationId, userId, role)
    },

    async removeMember(organizationId: string, userId: string): Promise<void> {
      const organization = await gateway.get(organizationId)
      if (organization?.ownerId === userId) {
        throw new DataFailure({ kind: 'validation', message: 'data.error.orgOwnerRemove' })
      }
      return gateway.removeMember(organizationId, userId)
    },
  }
}

export type OrganizationService = ReturnType<typeof createOrganizationService>
