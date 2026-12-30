import type { EntityColor } from '@/core/domain/entity-appearance'
import type { Organization, OrgRole } from './organization'

export interface CreateOrganizationInput {
  workspaceId: string
  name: string
  description: string
  icon: string
  color: EntityColor
  lead: string
}

export interface OrganizationPatch {
  name: string
  description: string
  icon: string
  color: EntityColor
}

export interface OrganizationGateway {
  list(workspaceId: string): Promise<Organization[]>
  get(workspaceId: string, orgId: string): Promise<Organization | null>
  create(input: CreateOrganizationInput): Promise<Organization>
  update(workspaceId: string, orgId: string, patch: OrganizationPatch): Promise<void>
  setMember(
    workspaceId: string,
    orgId: string,
    userId: string,
    role: OrgRole | null,
  ): Promise<void>
  remove(workspaceId: string, orgId: string): Promise<void>
}

export interface OrgCollectionsPort {
  refreshReaders(workspaceId: string, collectionIds: string[]): Promise<void>
  detachOrg(workspaceId: string, orgId: string, collectionIds: string[]): Promise<void>
}
