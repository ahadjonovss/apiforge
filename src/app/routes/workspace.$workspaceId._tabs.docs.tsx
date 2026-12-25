import { createFileRoute } from '@tanstack/react-router'
import { DocsTab } from '@/features/workspaces/presentation/docs-tab'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs/docs')({
  component: function RouteDocsTab() {
    const { workspaceId } = Route.useParams()
    return <DocsTab workspaceId={workspaceId} />
  },
})
