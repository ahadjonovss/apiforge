import { firestoreUserGateway } from '@/features/users/infrastructure/firestore-user-gateway'
import { createWorkspaceService } from './application/workspace-service'
import { firestoreWorkspaceGateway } from './infrastructure/firestore-workspace-gateway'

export const workspaceService = createWorkspaceService(
  firestoreWorkspaceGateway,
  firestoreUserGateway,
)
