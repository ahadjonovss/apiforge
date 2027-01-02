import { createFileRoute } from '@tanstack/react-router'
import { TeamDetailPage } from '@/features/workspaces/presentation/team-detail-page'

export const Route = createFileRoute('/workspace/$workspaceId/team/$teamId')({
  component: function TeamDetailRoute() {
    const { workspaceId, teamId } = Route.useParams()
    return <TeamDetailPage workspaceId={workspaceId} teamId={teamId} />
  },
})
