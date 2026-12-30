import type { EntityColor } from '@/core/domain/entity-appearance'

export type OrgRole = 'lead' | 'member'

export const ORG_ROLES: OrgRole[] = ['lead', 'member']

export interface Organization {
  id: string
  workspaceId: string
  name: string
  description: string
  icon: string
  color: EntityColor
  members: Record<string, OrgRole>
  createdAt: number
  updatedAt: number
}

export function orgRoleOf(org: Organization, userId: string | null): OrgRole | null {
  if (!userId) return null
  return org.members[userId] ?? null
}

export function isOrgMember(org: Organization, userId: string | null): boolean {
  return orgRoleOf(org, userId) !== null
}

export function isOrgLead(org: Organization, userId: string | null): boolean {
  return orgRoleOf(org, userId) === 'lead'
}

export function orgMemberIds(org: Organization): string[] {
  return Object.keys(org.members)
}

export function orgsOf(organizations: Organization[], userId: string | null): Organization[] {
  return organizations.filter((org) => isOrgMember(org, userId))
}

export function orgById(
  organizations: Organization[],
  orgId: string | null,
): Organization | null {
  if (!orgId) return null
  return organizations.find((org) => org.id === orgId) ?? null
}
