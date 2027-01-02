import type { EntityAppearance, EntityColor } from '@/core/domain/entity-appearance'
import type { WorkspaceMember } from './workspace'

export const TEAM_APPEARANCE: EntityAppearance = { icon: 'users', color: 'slate' }

const TEAM_PREFIX = 'team:'

export interface Team {
  id: string
  name: string
  description: string
  icon: string
  color: EntityColor
  createdAt: number
}

export function teamKey(teamId: string): string {
  return `${TEAM_PREFIX}${teamId}`
}

export function teamIdsFromKeys(keys: unknown): string[] {
  if (!Array.isArray(keys)) return []
  return keys
    .filter((key): key is string => typeof key === 'string' && key.startsWith(TEAM_PREFIX))
    .map((key) => key.slice(TEAM_PREFIX.length))
    .filter((id) => id.length > 0)
}

export function membersOfTeam(members: WorkspaceMember[], teamId: string): WorkspaceMember[] {
  return members.filter((member) => member.teamIds.includes(teamId))
}

export function teamsOfMember(teams: Team[], member: WorkspaceMember): Team[] {
  return teams.filter((team) => member.teamIds.includes(team.id))
}
