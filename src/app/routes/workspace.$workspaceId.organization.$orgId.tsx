import { createFileRoute } from '@tanstack/react-router'
import { OrganizationDetailPage } from '@/features/organizations/presentation/organization-detail-page'

export const Route = createFileRoute('/workspace/$workspaceId/organization/$orgId')({
  component: function OrganizationDetailRoute() {
    const { workspaceId, orgId } = Route.useParams()
    return <OrganizationDetailPage workspaceId={workspaceId} orgId={orgId} />
  },
})
