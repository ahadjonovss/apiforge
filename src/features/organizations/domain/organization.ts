export type OrganizationRole = 'owner' | 'admin' | 'member'

export const ORGANIZATION_ROLES: OrganizationRole[] = ['owner', 'admin', 'member']

export interface Organization {
  id: string
  name: string
  description: string
  ownerId: string
  memberIds: string[]
  createdAt: number
  updatedAt: number
}

export interface OrganizationMember {
  id: string
  userId: string
  email: string
  displayName: string | null
  photoUrl: string | null
  role: OrganizationRole
  joinedAt: number
}

export function organizationRoleOf(
  members: OrganizationMember[],
  userId: string | null,
): OrganizationRole | null {
  if (!userId) return null
  return members.find((member) => member.userId === userId)?.role ?? null
}

export function canManageOrganization(
  members: OrganizationMember[],
  userId: string | null,
): boolean {
  const role = organizationRoleOf(members, userId)
  return role === 'owner' || role === 'admin'
}
