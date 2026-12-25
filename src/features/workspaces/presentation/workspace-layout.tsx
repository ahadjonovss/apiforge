import { useEffect, useState } from 'react'
import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import {
  ArrowLeft,
  Clock,
  FolderOpen,
  Pencil,
  UserIcon,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { formatDate } from '@/core/lib/format'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { entityTone } from '@/shared/ui/entity-tone'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { AddMemberDialog } from './add-member-dialog'
import { WorkspaceFormDialog } from './workspace-form-dialog'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

const TABS = [
  { to: '/workspace/$workspaceId', key: 'overview', exact: true },
  { to: '/workspace/$workspaceId/collections', key: 'collections', exact: false },
  { to: '/workspace/$workspaceId/teams', key: 'teams', exact: false },
  { to: '/workspace/$workspaceId/members', key: 'members', exact: false },
  { to: '/workspace/$workspaceId/docs', key: 'docs', exact: false },
] as const

function StatCard({
  icon: Icon,
  color,
  value,
  label,
}: {
  icon: LucideIcon
  color: string
  value: number
  label: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
      <span
        className={cn('flex size-9 items-center justify-center rounded-lg', entityTone(color).soft)}
      >
        <Icon className="size-4" />
      </span>
      <div>
        <p className="text-xl font-semibold leading-none">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

export function WorkspaceLayout({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const current = useWorkspacesStore((state) => state.current)
  const members = useWorkspacesStore((state) => state.members)
  const teams = useWorkspacesStore((state) => state.teams)
  const loading = useWorkspacesStore((state) => state.loading)
  const error = useWorkspacesStore((state) => state.error)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)

  const collections = useCollectionsStore((state) => state.collections)
  const endpointCounts = useCollectionsStore((state) => state.endpointCounts)
  const collectionsError = useCollectionsStore((state) => state.error)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)

  const actions = useWorkspaceActions(workspaceId)
  const [editing, setEditing] = useState(false)
  const [inviting, setInviting] = useState(false)

  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const overview = pathname.replace(/\/$/, '').endsWith(workspaceId)

  useEffect(() => {
    void openWorkspace(workspaceId)
    void loadCollections(workspaceId)
  }, [workspaceId, openWorkspace, loadCollections])

  if (loading && !current) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-xs text-muted-foreground">{t('common.loading')}</p>
      </div>
    )
  }

  if (!current) {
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
  const endpointTotal = Object.values(endpointCounts).reduce((sum, count) => sum + count, 0)
  const counts: Record<string, number | undefined> = {
    collections: collections.length,
    teams: teams.length,
    members: members.length,
  }

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-6">
        {overview ? (
          <>
            <Link
              to="/workspaces"
              className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              {t('workspaces.title')}
            </Link>

            <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-border bg-card p-6">
              <EntityTile icon={current.icon} color={current.color} size="xl" />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-2xl font-semibold tracking-tight">{current.name}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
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
              <div className="flex items-center gap-2">
                {actions.manages && (
                  <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                    <Pencil className="size-3.5" />
                    {t('workspace.edit')}
                  </Button>
                )}
                {actions.manages && (
                  <Button size="sm" onClick={() => setInviting(true)}>
                    <UserPlus className="size-3.5" />
                    {t('workspace.invite')}
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                icon={FolderOpen}
                color="blue"
                value={collections.length}
                label={t('stat.collections')}
              />
              <StatCard icon={Users} color="violet" value={teams.length} label={t('stat.teams')} />
              <StatCard
                icon={UserIcon}
                color="emerald"
                value={members.length}
                label={t('stat.members')}
              />
              <StatCard icon={Zap} color="amber" value={endpointTotal} label={t('stat.endpoints')} />
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <EntityTile icon={current.icon} color={current.color} size="md" />
              <div className="min-w-0">
                <Link
                  to="/workspace/$workspaceId"
                  params={{ workspaceId }}
                  className="block truncate text-base font-semibold hover:underline"
                >
                  {current.name}
                </Link>
                <p className="text-xs text-muted-foreground">{t('workspace.label')}</p>
              </div>
            </div>
            {actions.manages && (
              <Button size="sm" onClick={() => setInviting(true)}>
                <UserPlus className="size-3.5" />
                {t('workspace.invite')}
              </Button>
            )}
          </div>
        )}

        <nav className="flex gap-6 border-b border-border" aria-label={current.name}>
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              to={tab.to}
              params={{ workspaceId }}
              activeOptions={{ exact: tab.exact }}
              className="-mb-px border-b-2 border-transparent pb-2.5 text-xs text-muted-foreground transition hover:text-foreground"
              activeProps={{ className: 'border-primary font-semibold text-foreground' }}
            >
              {t(`wtab.${tab.key}`)}
              {counts[tab.key] !== undefined && (
                <span className="ml-1.5 text-muted-foreground">{counts[tab.key]}</span>
              )}
            </Link>
          ))}
        </nav>

        <DataErrorNote error={error ?? collectionsError} />

        <Outlet />
      </div>

      <WorkspaceFormDialog open={editing} workspace={current} onClose={() => setEditing(false)} />
      {actions.overlays}
      <AddMemberDialog
        workspaceId={workspaceId}
        open={inviting}
        onClose={() => setInviting(false)}
      />
    </div>
  )
}
