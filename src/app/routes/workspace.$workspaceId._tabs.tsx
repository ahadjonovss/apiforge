import { createFileRoute } from '@tanstack/react-router'
import { WorkspaceLayout } from '@/features/workspaces/presentation/workspace-layout'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs')({
  component: function WorkspaceTabsRoute() {
    const { workspaceId } = Route.useParams()
    return <WorkspaceLayout workspaceId={workspaceId} />
  },
})
