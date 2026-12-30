import { collectionService } from '@/features/collections/composition'
import { createOrganizationService } from './application/organization-service'
import { firestoreOrganizationGateway } from './infrastructure/firestore-organization-gateway'

export const organizationService = createOrganizationService(firestoreOrganizationGateway, {
  refreshReaders: (workspaceId, collectionIds) =>
    collectionService.refreshReaders(workspaceId, collectionIds),
  detachOrg: (workspaceId, orgId, collectionIds) =>
    collectionService.detachOrg(workspaceId, orgId, collectionIds),
})
