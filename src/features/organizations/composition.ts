import { firestoreUserGateway } from '@/features/users/infrastructure/firestore-user-gateway'
import { createOrganizationService } from './application/organization-service'
import { firestoreOrganizationGateway } from './infrastructure/firestore-organization-gateway'

export const organizationService = createOrganizationService(
  firestoreOrganizationGateway,
  firestoreUserGateway,
)
