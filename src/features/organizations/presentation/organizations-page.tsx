import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Building2, Plus } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { CardGridSkeleton } from '@/shared/ui/card-grid-skeleton'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { useAuthStore } from '@/features/auth'
import { OrganizationFormDialog } from './organization-form-dialog'
import { useOrganizationsStore } from './organizations-store'
import { useT } from '@/app/providers/i18n-provider'

export function OrganizationsPage() {
  const t = useT()
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const organizations = useOrganizationsStore((state) => state.organizations)
  const loading = useOrganizationsStore((state) => state.loading)
  const error = useOrganizationsStore((state) => state.error)
  const loadOrganizations = useOrganizationsStore((state) => state.loadOrganizations)

  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (user) void loadOrganizations(user.id)
  }, [user, loadOrganizations])

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t('organizations.title')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('organizations.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/workspaces"
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              {t('organizations.toWorkspaces')}
            </Link>
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              {t('organizations.new')}
            </Button>
          </div>
        </div>

        <DataErrorNote error={error} />

        {loading && organizations.length === 0 && <CardGridSkeleton />}

        {!loading && organizations.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
            <Building2 className="size-8 text-muted-foreground/40" />
            <div>
              <p className="text-sm font-medium">{t('organizations.empty')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('organizations.emptyHint')}</p>
            </div>
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              {t('organizations.new')}
            </Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {organizations.map((organization) => (
            <Link
              key={organization.id}
              to="/organization/$organizationId"
              params={{ organizationId: organization.id }}
              className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Building2 className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{organization.name}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                  {organization.description || t('workspaces.noDescription')}
                </p>
                <p className="mt-3 text-[11px] text-muted-foreground">
                  {t('organizations.memberCount', { count: organization.memberIds.length })}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <OrganizationFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(created) => {
          if (created) {
            void navigate({
              to: '/organization/$organizationId',
              params: { organizationId: created.id },
            })
          }
        }}
      />
    </div>
  )
}
