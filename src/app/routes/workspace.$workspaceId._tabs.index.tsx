import { createFileRoute } from '@tanstack/react-router'
import { WorkspaceHome } from '@/features/workspaces/presentation/workspace-home'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs/')({
  component: function RouteWorkspaceHome() {
    const { workspaceId } = Route.useParams()
    return <WorkspaceHome workspaceId={workspaceId} />
  },
})
