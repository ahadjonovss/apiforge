import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Folder, Plus, Search, Trash2, Users } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { useAuthStore } from '@/features/auth'
import { useWorkspacesStore } from './workspaces-store'
import { WorkspaceFormDialog } from './workspace-form-dialog'
import { RoleBadge } from './role-badge'
import { useT } from '@/app/providers/i18n-provider'

export function HomePage() {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const workspaces = useWorkspacesStore((state) => state.workspaces)
  const stats = useWorkspacesStore((state) => state.stats)
  const loading = useWorkspacesStore((state) => state.loading)
  const error = useWorkspacesStore((state) => state.error)
  const loadWorkspaces = useWorkspacesStore((state) => state.loadWorkspaces)
  const removeWorkspace = useWorkspacesStore((state) => state.removeWorkspace)

  const { ask, dialog } = useConfirm()
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (user) void loadWorkspaces(user.id)
  }, [user, loadWorkspaces])

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return workspaces
    return workspaces.filter((item) =>
      `${item.name} ${item.description}`.toLowerCase().includes(needle),
    )
  }, [workspaces, search])

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t('workspaces.title')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('workspaces.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('common.search')}
                className="w-52 rounded-md border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-ring"
              />
            </label>
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              {t('workspaces.new')}
            </Button>
          </div>
        </div>

        <DataErrorNote error={error} />

        {loading && <p className="text-xs text-muted-foreground">{t('common.loading')}</p>}

        {!loading && workspaces.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
            <Folder className="size-8 text-muted-foreground/40" />
            <div>
              <p className="text-sm font-medium">{t('workspaces.empty')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('workspaces.emptyHint')}</p>
            </div>
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              {t('workspaces.new')}
            </Button>
          </div>
        )}

        {workspaces.length > 0 && (
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t('workspaces.yours')}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((workspace) => {
            const info = stats[workspace.id]
            return (
              <div
                key={workspace.id}
                className="group relative rounded-xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm"
              >
                <Link
                  to="/workspace/$workspaceId"
                  params={{ workspaceId: workspace.id }}
                  className="flex flex-col gap-4"
                >
                  <div className="flex items-start gap-3">
                    <EntityTile icon={workspace.icon} color={workspace.color} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold">{workspace.name}</p>
                        {info?.role && <RoleBadge role={info.role} />}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {workspace.description || t('workspaces.noDescription')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                    {info && (
                      <span className="flex items-center gap-1">
                        <Folder className="size-3" />
                        {t('workspaces.collectionCount', { count: info.collections })}
                      </span>
                    )}
                    {info && (
                      <span className="flex items-center gap-1">
                        <Users className="size-3" />
                        {t('workspaces.teamCount', { count: info.teams })}
                      </span>
                    )}
                    <span className="ml-auto">
                      {t('workspaces.memberCount', { count: workspace.memberIds.length })}
                    </span>
                  </div>
                </Link>

                {workspace.ownerId === user?.id && (
                  <button
                    type="button"
                    onClick={() =>
                      ask({
                        title: t('confirm.deleteWorkspace', { name: workspace.name }),
                        description: t('confirm.deleteWorkspaceHint'),
                        onConfirm: () => removeWorkspace(workspace.id),
                      })
                    }
                    aria-label={t('common.delete')}
                    className="absolute bottom-3 right-3 rounded p-1 text-muted-foreground opacity-0 transition hover:bg-accent hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {workspaces.length > 0 && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border py-4 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
          >
            <Plus className="size-3.5" />
            {t('workspaces.new')}
          </button>
        )}
      </div>

      <WorkspaceFormDialog open={creating} onClose={() => setCreating(false)} />
      {dialog}
    </div>
  )
}
