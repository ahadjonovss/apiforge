import { createFileRoute } from '@tanstack/react-router'
import { RequireAuth } from '@/features/auth'
import { OrganizationsPage } from '@/features/organizations/presentation/organizations-page'

export const Route = createFileRoute('/organizations')({
  component: () => (
    <RequireAuth>
      <OrganizationsPage />
    </RequireAuth>
  ),
})
