import { createFileRoute } from '@tanstack/react-router'
import { TeamsTab } from '@/features/workspaces/presentation/teams-tab'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs/teams')({
  component: function RouteTeamsTab() {
    const { workspaceId } = Route.useParams()
    return <TeamsTab workspaceId={workspaceId} />
  },
})
