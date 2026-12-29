import { createFileRoute } from '@tanstack/react-router'
import { RequireAuth } from '@/features/auth'
import { OrganizationPage } from '@/features/organizations/presentation/organization-page'

export const Route = createFileRoute('/organization/$organizationId')({
  component: function OrganizationRoute() {
    const { organizationId } = Route.useParams()
    return (
      <RequireAuth>
        <OrganizationPage organizationId={organizationId} />
      </RequireAuth>
    )
  },
})
