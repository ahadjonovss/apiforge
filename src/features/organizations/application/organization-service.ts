import { DataFailure } from '@/core/domain/data-error'
import type { Organization, OrgRole } from '../domain/organization'
import type {
  OrgCollectionsPort,
  OrganizationGateway,
} from '../domain/organization-gateway'
import { organizationSchema, type OrganizationValues } from './schemas'

function assertValid(values: OrganizationValues) {
  const result = organizationSchema.safeParse(values)
  if (!result.success) {
    throw new DataFailure({
      kind: 'validation',
      message: result.error.issues[0]?.message ?? 'data.error.validation',
    })
  }
}

export function createOrganizationService(
  gateway: OrganizationGateway,
  collections: OrgCollectionsPort,
) {
  return {
    list(workspaceId: string): Promise<Organization[]> {
      return gateway.list(workspaceId)
    },

    get(workspaceId: string, orgId: string): Promise<Organization | null> {
      return gateway.get(workspaceId, orgId)
    },

    create(
      workspaceId: string,
      values: OrganizationValues,
      lead: string,
    ): Promise<Organization> {
      assertValid(values)
      return gateway.create({
        workspaceId,
        lead,
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
      })
    },

    update(workspaceId: string, orgId: string, values: OrganizationValues): Promise<void> {
      assertValid(values)
      return gateway.update(workspaceId, orgId, {
        name: values.name.trim(),
        description: values.description.trim(),
        icon: values.icon,
        color: values.color,
      })
    },

    async setMember(
      workspaceId: string,
      orgId: string,
      userId: string,
      role: OrgRole | null,
      collectionIds: string[],
    ): Promise<void> {
      await gateway.setMember(workspaceId, orgId, userId, role)
      await collections.refreshReaders(workspaceId, collectionIds)
    },

    async remove(
      workspaceId: string,
      orgId: string,
      collectionIds: string[],
    ): Promise<void> {
      await collections.detachOrg(workspaceId, orgId, collectionIds)
      await gateway.remove(workspaceId, orgId)
    },
  }
}

export type OrganizationService = ReturnType<typeof createOrganizationService>
