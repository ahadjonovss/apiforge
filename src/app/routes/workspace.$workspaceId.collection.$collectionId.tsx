import { createFileRoute } from '@tanstack/react-router'
import { CollectionPage } from '@/features/collections/presentation/collection-page'

export interface CollectionSearch {
  endpoint?: string
  folder?: string
}

function one(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

export const Route = createFileRoute('/workspace/$workspaceId/collection/$collectionId')({
  validateSearch: (search: Record<string, unknown>): CollectionSearch => {
    const endpoint = one(search.endpoint)
    const folder = one(search.folder)
    return {
      ...(endpoint ? { endpoint } : {}),
      ...(folder ? { folder } : {}),
    }
  },
  component: function CollectionRoute() {
    const { workspaceId, collectionId } = Route.useParams()
    const { endpoint, folder } = Route.useSearch()
    return (
      <CollectionPage
        workspaceId={workspaceId}
        collectionId={collectionId}
        linkedEndpointId={endpoint ?? null}
        linkedFolderId={folder ?? null}
      />
    )
  },
})
