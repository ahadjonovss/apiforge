import { firestoreCollectionGateway } from '@/features/collections/infrastructure/firestore-collection-gateway'
import { firestoreEnvironmentGateway } from '@/features/environments/infrastructure/firestore-environment-gateway'
import { COLLECTION_APPEARANCE } from '@/core/domain/entity-appearance'
import { createImportService } from './application/import-service'
import type { ImportSink } from './domain/import-sink'

const sink: ImportSink = {
  createCollection: (workspaceId, name, description, teamId) =>
    firestoreCollectionGateway.create({
      workspaceId,
      teamId,
      name,
      description,
      ...COLLECTION_APPEARANCE,
    }),
  applySettings: (workspaceId, collectionId, settings) =>
    firestoreCollectionGateway.update(workspaceId, collectionId, settings),
  saveFolder: (workspaceId, collectionId, folder) =>
    firestoreCollectionGateway.saveFolder(workspaceId, collectionId, folder),
  saveEndpoint: (workspaceId, collectionId, endpoint) =>
    firestoreCollectionGateway.saveEndpoint(workspaceId, collectionId, endpoint),
  listEnvironments: async (workspaceId) =>
    (await firestoreEnvironmentGateway.list(workspaceId)).map(({ id, name }) => ({ id, name })),
  saveEnvironment: async (workspaceId, draft) => {
    if (draft.id) {
      await firestoreEnvironmentGateway.update(workspaceId, draft.id, {
        variables: draft.variables,
      })
      return
    }
    const created = await firestoreEnvironmentGateway.create(workspaceId, draft.name)
    await firestoreEnvironmentGateway.update(workspaceId, created.id, {
      variables: draft.variables,
    })
  },
}

export const importService = createImportService(sink)
