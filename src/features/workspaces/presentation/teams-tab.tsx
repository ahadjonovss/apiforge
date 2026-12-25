import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { TeamCard } from './team-card'
import { TeamFormDialog } from './team-form-dialog'
import { TeamMembersDialog } from './team-members-dialog'
import { useWorkspacesStore } from './workspaces-store'
import type { Team } from '../domain/team'
import { useT } from '@/app/providers/i18n-provider'

export function TeamsTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const teams = useWorkspacesStore((state) => state.teams)
  const members = useWorkspacesStore((state) => state.members)
  const removeTeam = useWorkspacesStore((state) => state.removeTeam)
  const collections = useCollectionsStore((state) => state.collections)

  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<{ team?: Team } | null>(null)
  const [membersOf, setMembersOf] = useState<Team | null>(null)

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return teams
    return teams.filter((team) => `${team.name} ${team.description}`.toLowerCase().includes(needle))
  }, [teams, search])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('team.find')}
            className="w-64 rounded-md border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
        <Button size="sm" onClick={() => setDialog({})}>
          <Plus className="size-3.5" />
          {t('workspace.newTeam')}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((team) => (
          <TeamCard
            key={team.id}
            team={team}
            members={members}
            collections={collections}
            canManage
            banner
            onEdit={() => setDialog({ team })}
            onDelete={() => void removeTeam(workspaceId, team.id)}
            onManageMembers={() => setMembersOf(team)}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => setDialog({})}
        className="rounded-xl border border-dashed border-border py-5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
      >
        + {teams.length === 0 ? t('workspace.noTeams') : t('team.createHint')}
      </button>

      <TeamFormDialog
        workspaceId={workspaceId}
        team={dialog?.team}
        open={dialog !== null}
        onClose={() => setDialog(null)}
      />
      <TeamMembersDialog team={membersOf} onClose={() => setMembersOf(null)} />
    </div>
  )
}
