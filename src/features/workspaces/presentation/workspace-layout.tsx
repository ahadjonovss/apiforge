import { useEffect, useState } from 'react'
import { Link, Outlet } from '@tanstack/react-router'
import {
  ArrowLeft,
  Clock,
  Settings,
  UserIcon,
} from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { formatDate } from '@/core/lib/format'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useOrganizationsStore } from '@/features/organizations'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

const TABS = [
  { to: '/workspace/$workspaceId', key: 'overview', exact: true },
  { to: '/workspace/$workspaceId/collections', key: 'collections', exact: false },
  { to: '/workspace/$workspaceId/organizations', key: 'organizations', exact: false },
  { to: '/workspace/$workspaceId/members', key: 'members', exact: false },
  { to: '/workspace/$workspaceId/docs', key: 'docs', exact: false },
] as const

export function WorkspaceLayout({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const current = useWorkspacesStore((state) => state.current)
  const members = useWorkspacesStore((state) => state.members)
  const error = useWorkspacesStore((state) => state.error)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)

  const collections = useCollectionsStore((state) => state.collections)
  const collectionsLoading = useCollectionsStore((state) => state.loading)
  const collectionsError = useCollectionsStore((state) => state.error)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)

  const organizations = useOrganizationsStore((state) => state.organizations)
  const loadOrganizations = useOrganizationsStore((state) => state.loadOrganizations)

  const actions = useWorkspaceActions(workspaceId)
  const [settled, setSettled] = useState(false)

  useEffect(() => {
    setSettled(false)
    void openWorkspace(workspaceId).finally(() => setSettled(true))
    void loadCollections(workspaceId)
    void loadOrganizations(workspaceId)
  }, [workspaceId, openWorkspace, loadCollections, loadOrganizations])

  if (current?.id !== workspaceId && !settled) {
    return (
      <div className="h-full overflow-auto [scrollbar-gutter:stable]">
        <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-6">
          <div className="h-4 w-40 rounded bg-muted" />
          <div className="h-[132px] rounded-2xl border border-border bg-card" />
          <div className="h-8 border-b border-border" />
        </div>
      </div>
    )
  }

  if (!current || current.id !== workspaceId) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-sm">{t('workspaces.notFound')}</p>
        <DataErrorNote error={error} />
        <Link to="/workspaces" className="text-xs text-primary hover:underline">
          {t('workspaces.backHome')}
        </Link>
      </div>
    )
  }

  const owner = members.find((member) => member.userId === current.ownerId)
  const ownerName = owner?.displayName || owner?.email || ''
  const counts: Record<string, number | undefined> = {
    collections: collections.length,
    organizations: organizations.length,
    members: members.length,
  }

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-6">
        <Link
          to="/workspaces"
          className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          {t('workspaces.title')}
        </Link>

        <div className="flex h-[132px] items-center gap-5 rounded-2xl border border-border bg-card px-6">
          <EntityTile icon={current.icon} color={current.color} size="xl" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{current.name}</h1>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {current.description || t('workspaces.noDescription')}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
              {ownerName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                  <UserIcon className="size-3 text-muted-foreground" />
                  {t('workspace.ownerChip', { name: ownerName })}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                <Clock className="size-3 text-muted-foreground" />
                {t('workspace.createdChip', { date: formatDate(current.createdAt) })}
              </span>
            </div>
          </div>
          {actions.manages && (
            <Link
              to="/workspace/$workspaceId/settings"
              params={{ workspaceId }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium transition hover:bg-accent"
            >
              <Settings className="size-3.5" />
              {t('workspace.settings')}
            </Link>
          )}
        </div>

        <nav className="flex gap-6 border-b border-border" aria-label={current.name}>
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              to={tab.to}
              params={{ workspaceId }}
              activeOptions={{ exact: tab.exact }}
              className="-mb-px border-b-2 pb-2.5 text-xs transition"
              activeProps={{ className: 'border-primary font-semibold text-foreground' }}
              inactiveProps={{
                className: 'border-transparent text-muted-foreground hover:text-foreground',
              }}
            >
              {t(`wtab.${tab.key}`)}
              {counts[tab.key] !== undefined && (
                <span
                  className={cn(
                    'ml-1.5 inline-block min-w-[1ch] text-muted-foreground',
                    collectionsLoading && 'invisible',
                  )}
                >
                  {counts[tab.key]}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <DataErrorNote error={error ?? collectionsError} />

        <Outlet />
      </div>

      {actions.overlays}
    </div>
  )
}
