import { createFileRoute } from '@tanstack/react-router'
import { OrganizationsTab } from '@/features/organizations/presentation/organizations-tab'
import { useWorkspaceActions } from '@/features/workspaces/presentation/use-workspace-actions'

export const Route = createFileRoute('/workspace/$workspaceId/_tabs/organizations')({
  component: function RouteOrganizationsTab() {
    const { workspaceId } = Route.useParams()
    const actions = useWorkspaceActions(workspaceId)
    return <OrganizationsTab workspaceId={workspaceId} manages={actions.manages} />
  },
})
