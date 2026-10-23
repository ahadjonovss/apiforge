import { createFileRoute } from '@tanstack/react-router'
import { CollectionPage } from '@/features/collections/presentation/collection-page'

export interface CollectionSearch {
  endpoint?: string
}

export const Route = createFileRoute('/workspace/$workspaceId/collection/$collectionId')({
  validateSearch: (search: Record<string, unknown>): CollectionSearch => {
    const endpoint = search.endpoint
    return typeof endpoint === 'string' && endpoint.trim() !== ''
      ? { endpoint: endpoint.trim() }
      : {}
  },
  component: function CollectionRoute() {
    const { workspaceId, collectionId } = Route.useParams()
    const { endpoint } = Route.useSearch()
    return (
      <CollectionPage
        workspaceId={workspaceId}
        collectionId={collectionId}
        linkedEndpointId={endpoint ?? null}
      />
    )
  },
})
