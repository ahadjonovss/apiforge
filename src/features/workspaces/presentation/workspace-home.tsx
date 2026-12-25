import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { BookOpen, Pencil, Plus, Upload } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { UserAvatar } from '@/shared/ui/avatar'
import { ActionMenu } from '@/shared/ui/action-menu'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { ImportDialog } from '@/features/import/presentation/import-dialog'
import { CollectionCard } from './collection-card'
import { CollectionFormDialog } from './collection-form-dialog'
import { RoleBadge } from './role-badge'
import { TeamCard } from './team-card'
import { TeamFormDialog } from './team-form-dialog'
import { TeamMembersDialog } from './team-members-dialog'
import { WorkspaceFormDialog } from './workspace-form-dialog'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import type { Team } from '../domain/team'
import { useT } from '@/app/providers/i18n-provider'

function SectionHeader({
  title,
  children,
}: {
  title: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="flex items-center gap-1">{children}</div>
    </div>
  )
}

export function WorkspaceHome({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const current = useWorkspacesStore((state) => state.current)
  const members = useWorkspacesStore((state) => state.members)
  const teams = useWorkspacesStore((state) => state.teams)

  const collections = useCollectionsStore((state) => state.collections)
  const endpointCounts = useCollectionsStore((state) => state.endpointCounts)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)
  const actions = useWorkspaceActions(workspaceId)

  const [addingCollection, setAddingCollection] = useState(false)
  const [importing, setImporting] = useState(false)
  const [teamDialog, setTeamDialog] = useState<{ team?: Team } | null>(null)
  const [membersOf, setMembersOf] = useState<Team | null>(null)
  const [editing, setEditing] = useState(false)

  if (!current) return null

  const shownCollections = collections.slice(0, 4)
  const shownTeams = teams.slice(0, 4)

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="flex min-w-0 flex-col gap-8">
        <section className="flex flex-col gap-3">
          <SectionHeader title={t('workspace.collections')}>
            {actions.manages && (
              <Button size="sm" variant="ghost" onClick={() => setImporting(true)}>
                <Upload className="size-3.5" />
                {t('workspace.fromPostman')}
              </Button>
            )}
            {actions.manages && (
              <Button size="sm" variant="outline" onClick={() => setAddingCollection(true)}>
                <Plus className="size-3.5" />
                {t('workspace.collection')}
              </Button>
            )}
          </SectionHeader>

          {collections.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground">
              {t('workspace.noCollections')}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {shownCollections.map((item) => (
                <CollectionCard
                  key={item.id}
                  workspaceId={workspaceId}
                  collection={item}
                  endpoints={endpointCounts[item.id]}
                  teamName={teams.find((team) => team.id === item.teamId)?.name ?? null}
                  canManage={actions.manages}
                  onDelete={() => actions.deleteCollection(item)}
                />
              ))}
            </div>
          )}

          {collections.length > shownCollections.length && (
            <Link
              to="/workspace/$workspaceId/collections"
              params={{ workspaceId }}
              className="text-xs text-primary hover:underline"
            >
              {t('common.viewAll', { count: collections.length })}
            </Link>
          )}

          {actions.manages && (
            <button
              type="button"
              onClick={() => setAddingCollection(true)}
              className="rounded-xl border border-dashed border-border py-3 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
            >
              + {t('workspace.newOrImport')}
            </button>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader title={t('workspace.teams')}>
            {actions.manages && (
              <Button size="sm" variant="outline" onClick={() => setTeamDialog({})}>
                <Plus className="size-3.5" />
                {t('common.team')}
              </Button>
            )}
          </SectionHeader>

          {teams.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground">
              {t('workspace.noTeams')}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {shownTeams.map((team) => (
                <TeamCard
                  key={team.id}
                  team={team}
                  members={members}
                  collections={collections}
                  canManage={actions.manages}
                  onEdit={() => setTeamDialog({ team })}
                  onDelete={() => actions.deleteTeam(team)}
                  onManageMembers={() => setMembersOf(team)}
                  onShowAccess={() => actions.showAccess({ type: 'team', id: team.id })}
                />
              ))}
            </div>
          )}

          {teams.length > shownTeams.length && (
            <Link
              to="/workspace/$workspaceId/teams"
              params={{ workspaceId }}
              className="text-xs text-primary hover:underline"
            >
              {t('common.viewAll', { count: teams.length })}
            </Link>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-4">
        <section className="rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">
              {t('workspace.members')}
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {members.length}
              </span>
            </h2>
            <Link
              to="/workspace/$workspaceId/members"
              params={{ workspaceId }}
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              {t('common.viewAllShort')}
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {members.slice(0, 5).map((member) => (
              <li key={member.id} className="flex items-center gap-3 px-4 py-2.5">
                <UserAvatar
                  userId={member.userId}
                  name={member.displayName}
                  email={member.email}
                  photoUrl={member.photoUrl}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">
                    {member.displayName || t('profile.noName')}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {t(`role.${member.role}`)}
                  </p>
                </div>
                {member.role === 'owner' || !actions.owner ? (
                  <RoleBadge role={member.role} />
                ) : (
                  <ActionMenu
                    items={[
                      {
                        label: t('workspace.removeMember'),
                        onSelect: () => actions.removeMember(member),
                        destructive: true,
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <BookOpen className="size-3.5" />
            </span>
            <h2 className="text-sm font-semibold">{t('workspace.about')}</h2>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {current.description || t('workspace.aboutEmpty')}
          </p>
          {actions.manages && (
            <Button className="mt-3" variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" />
              {current.description ? t('common.edit') : t('collection.startWriting')}
            </Button>
          )}
        </section>
      </aside>

      <CollectionFormDialog
        workspaceId={workspaceId}
        open={addingCollection}
        onClose={() => setAddingCollection(false)}
      />
      <TeamFormDialog
        workspaceId={workspaceId}
        team={teamDialog?.team}
        open={teamDialog !== null}
        onClose={() => setTeamDialog(null)}
      />
      <TeamMembersDialog
        team={membersOf}
        canManage={actions.manages}
        onClose={() => setMembersOf(null)}
      />
      {actions.overlays}
      <WorkspaceFormDialog open={editing} workspace={current} onClose={() => setEditing(false)} />
      <ImportDialog
        workspaceId={workspaceId}
        teams={teams}
        open={importing}
        onClose={() => setImporting(false)}
        onImported={() => void loadCollections(workspaceId)}
      />
    </div>
  )
}
