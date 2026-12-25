import { createFileRoute } from '@tanstack/react-router'
import { MembersTab } from '@/features/workspaces/presentation/members-tab'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs/members')({
  component: function RouteMembersTab() {
    const { workspaceId } = Route.useParams()
    return <MembersTab workspaceId={workspaceId} />
  },
})
