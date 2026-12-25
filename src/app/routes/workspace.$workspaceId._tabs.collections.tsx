import { createFileRoute } from '@tanstack/react-router'
import { CollectionsTab } from '@/features/workspaces/presentation/collections-tab'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs/collections')({
  component: function RouteCollectionsTab() {
    const { workspaceId } = Route.useParams()
    return <CollectionsTab workspaceId={workspaceId} />
  },
})
