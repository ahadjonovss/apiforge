import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { FolderOpen, Plus, UserIcon } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { EntityTile } from '@/shared/ui/entity-tile'
import { entityTone } from '@/shared/ui/entity-tone'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { membersOfTeam, teamKey } from '../domain/team'
import { TeamFormDialog } from './team-form-dialog'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function TeamsTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const teams = useWorkspacesStore((state) => state.teams)
  const members = useWorkspacesStore((state) => state.members)
  const collections = useCollectionsStore((state) => state.collections)
  const actions = useWorkspaceActions(workspaceId)
  const [creating, setCreating] = useState(false)

  const collectionCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const team of teams) {
      const key = teamKey(team.id)
      counts[team.id] = collections.filter((item) => key in item.access).length
    }
    return counts
  }, [teams, collections])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="max-w-xl text-xs text-muted-foreground">{t('team.tabHint')}</p>
        {actions.manages && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" />
            {t('team.new')}
          </Button>
        )}
      </div>

      {teams.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <p className="text-xs text-muted-foreground">{t('team.empty')}</p>
          {actions.manages && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" />
              {t('team.new')}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {teams.map((team) => {
            const tone = entityTone(team.color)
            return (
              <Link
                key={team.id}
                to="/workspace/$workspaceId/team/$teamId"
                params={{ workspaceId, teamId: team.id }}
                className={cn(
                  'flex flex-col gap-3 rounded-xl border bg-card p-4 transition hover:shadow-sm',
                  tone.border,
                )}
              >
                <div className="flex items-start gap-3">
                  <EntityTile icon={team.icon} color={team.color} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{team.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {team.description || t('workspaces.noDescription')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5', tone.soft)}>
                    <UserIcon className="size-3" />
                    {t('team.memberCount', { count: membersOfTeam(members, team.id).length })}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                    <FolderOpen className="size-3" />
                    {t('team.collectionCount', { count: collectionCounts[team.id] ?? 0 })}
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <TeamFormDialog workspaceId={workspaceId} open={creating} onClose={() => setCreating(false)} />
      {actions.overlays}
    </div>
  )
}
