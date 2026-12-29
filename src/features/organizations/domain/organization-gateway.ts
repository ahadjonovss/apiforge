import type { Organization, OrganizationMember, OrganizationRole } from './organization'

export interface OrganizationUser {
  id: string
  email: string
  displayName: string | null
  photoUrl: string | null
}

export interface CreateOrganizationInput {
  name: string
  description: string
  owner: OrganizationUser
}

export interface OrganizationPatch {
  name: string
  description: string
}

export interface OrganizationGateway {
  listForUser(userId: string): Promise<Organization[]>
  get(organizationId: string): Promise<Organization | null>
  create(input: CreateOrganizationInput): Promise<Organization>
  update(organizationId: string, patch: OrganizationPatch): Promise<void>
  listMembers(organizationId: string): Promise<OrganizationMember[]>
  addMember(
    organizationId: string,
    user: OrganizationUser,
    role: OrganizationRole,
  ): Promise<OrganizationMember>
  removeMember(organizationId: string, userId: string): Promise<void>
  changeRole(organizationId: string, userId: string, role: OrganizationRole): Promise<void>
}
