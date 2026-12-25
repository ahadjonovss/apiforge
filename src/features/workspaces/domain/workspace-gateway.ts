import type { EntityColor } from '@/core/domain/entity-appearance'
import type { Team, TeamRole } from './team'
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

export interface TeamPatch extends WorkspacePatch {}

export interface WorkspaceStats {
  collections: number
  teams: number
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
}

export interface CreateTeamInput {
  workspaceId: string
  name: string
  description: string
  icon: string
  color: EntityColor
}

export interface TeamGateway {
  list(workspaceId: string): Promise<Team[]>
  create(input: CreateTeamInput): Promise<Team>
  update(workspaceId: string, teamId: string, patch: TeamPatch): Promise<void>
  remove(workspaceId: string, teamId: string): Promise<void>
  setMembers(
    workspaceId: string,
    teamId: string,
    members: Record<string, TeamRole>,
  ): Promise<void>
}
