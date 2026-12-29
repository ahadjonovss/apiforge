import { firestoreOrganizationGateway } from '@/features/organizations/infrastructure/firestore-organization-gateway'
import { firestoreUserGateway } from '@/features/users/infrastructure/firestore-user-gateway'
import { createWorkspaceService } from './application/workspace-service'
import type { OrganizationDirectory } from './domain/organization-directory'
import { firestoreWorkspaceGateway } from './infrastructure/firestore-workspace-gateway'

const organizationDirectory: OrganizationDirectory = {
  async addMember(organizationId, user) {
    await firestoreOrganizationGateway.addMember(organizationId, user, 'member')
  },

  async listMembers(organizationId) {
    const members = await firestoreOrganizationGateway.listMembers(organizationId)
    return members.map((member) => ({
      id: member.userId,
      email: member.email,
      displayName: member.displayName,
      photoUrl: member.photoUrl,
    }))
  },
}

export const workspaceService = createWorkspaceService(
  firestoreWorkspaceGateway,
  firestoreUserGateway,
  organizationDirectory,
)
