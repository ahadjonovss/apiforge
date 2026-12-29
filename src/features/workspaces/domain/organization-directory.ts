import type { LookedUpUser } from './user-lookup'

export interface OrganizationDirectory {
  listMembers(organizationId: string): Promise<LookedUpUser[]>
  addMember(organizationId: string, user: LookedUpUser): Promise<void>
}
