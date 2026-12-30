import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, Search } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useT } from '@/app/providers/i18n-provider'
import { orgMemberIds } from '../domain/organization'
import { OrgFormDialog } from './org-form-dialog'
import { useOrganizationsStore } from './organizations-store'

export function OrganizationsTab({
  workspaceId,
  manages,
}: {
  workspaceId: string
  manages: boolean
}) {
  const t = useT()
  const organizations = useOrganizationsStore((state) => state.organizations)
  const error = useOrganizationsStore((state) => state.error)
  const loadOrganizations = useOrganizationsStore((state) => state.loadOrganizations)
  const collections = useCollectionsStore((state) => state.collections)

  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    void loadOrganizations(workspaceId)
  }, [workspaceId, loadOrganizations])

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return organizations
    return organizations.filter((org) =>
      `${org.name} ${org.description}`.toLowerCase().includes(needle),
    )
  }, [organizations, search])

  const countOf = (orgId: string) =>
    collections.filter((item) => item.orgId === orgId).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('orgs.search')}
            className="w-64 rounded-md border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
        {manages && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" />
            {t('orgs.new')}
          </Button>
        )}
      </div>

      <DataErrorNote error={error} />

      {organizations.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <p className="text-xs font-medium">{t('orgs.empty')}</p>
          <p className="max-w-md text-xs text-muted-foreground">{t('orgs.emptyHint')}</p>
          {manages && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              {t('orgs.new')}
            </Button>
          )}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">
          {t('orgs.noResults')}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((org) => (
            <Link
              key={org.id}
              to="/workspace/$workspaceId/organization/$orgId"
              params={{ workspaceId, orgId: org.id }}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm"
            >
              <div className="flex items-start gap-3">
                <EntityTile icon={org.icon} color={org.color} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{org.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {org.description || t('workspaces.noDescription')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="rounded-full bg-muted px-2 py-0.5">
                  {t('orgs.membersCount', { count: orgMemberIds(org).length })}
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5">
                  {t('orgs.collectionsCount', { count: countOf(org.id) })}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <OrgFormDialog
        workspaceId={workspaceId}
        open={creating}
        onClose={() => setCreating(false)}
      />
    </div>
  )
}
