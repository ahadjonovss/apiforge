import type { EntityColor } from '@/core/domain/entity-appearance'
import type { Team } from './team'
import type { Workspace, WorkspaceMember, WorkspaceRole } from './workspace'

export interface CreateWorkspaceInput {
  name: string
  description: string
  icon: string
  color: EntityColor
  owner: { id: string; email: string; displayName: string | null; photoUrl: string | null }
}

export interface AddMemberInput {
  workspaceId: string
  user: { id: string; email: string; displayName: string | null; photoUrl: string | null }
  role: WorkspaceRole
}

export interface WorkspacePatch {
  name: string
  description: string
  icon: string
  color: EntityColor
}

export interface TeamInput {
  name: string
  description: string
  icon: string
  color: EntityColor
}

export interface WorkspaceStats {
  collections: number
  role: WorkspaceRole | null
}

export interface WorkspaceGateway {
  stats(workspaceId: string, userId: string): Promise<WorkspaceStats>
  listForUser(userId: string): Promise<Workspace[]>
  get(workspaceId: string): Promise<Workspace | null>
  create(input: CreateWorkspaceInput): Promise<Workspace>
  update(workspaceId: string, patch: WorkspacePatch): Promise<void>
  saveDocs(workspaceId: string, docs: string): Promise<void>
  saveScript(workspaceId: string, script: string): Promise<void>
  remove(workspaceId: string): Promise<void>
  listMembers(workspaceId: string): Promise<WorkspaceMember[]>
  addMember(input: AddMemberInput): Promise<WorkspaceMember>
  removeMember(workspaceId: string, userId: string): Promise<void>
  changeRole(workspaceId: string, userId: string, role: WorkspaceRole): Promise<void>
  listTeams(workspaceId: string): Promise<Team[]>
  createTeam(workspaceId: string, input: TeamInput): Promise<Team>
  updateTeam(workspaceId: string, teamId: string, input: TeamInput): Promise<void>
  removeTeam(workspaceId: string, teamId: string): Promise<void>
  setTeamMembership(
    workspaceId: string,
    userId: string,
    teamId: string,
    joined: boolean,
  ): Promise<void>
}

