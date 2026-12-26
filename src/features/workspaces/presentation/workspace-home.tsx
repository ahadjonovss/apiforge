import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { BookOpen, FolderOpen, UserIcon, Users, Zap } from 'lucide-react'
import { UserAvatar } from '@/shared/ui/avatar'
import { ActionMenu } from '@/shared/ui/action-menu'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { CollectionCard } from './collection-card'
import { RoleBadge } from './role-badge'
import { TeamCard } from './team-card'
import { TeamFormDialog } from './team-form-dialog'
import { TeamMembersDialog } from './team-members-dialog'
import { NewCollectionButton } from './new-collection-button'
import { StatCard } from './workspace-stat-card'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import type { Team } from '../domain/team'
import { useT } from '@/app/providers/i18n-provider'

function SectionHeader({
  title,
  count,
  children,
}: {
  title: string
  count?: number
  children?: React.ReactNode
}) {
  return (
    <div className="flex h-7 items-center justify-between">
      <h2 className="text-base font-semibold">
        {title}
        {count !== undefined && (
          <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground align-middle">
            {count}
          </span>
        )}
      </h2>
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
  const actions = useWorkspaceActions(workspaceId)

  const [teamDialog, setTeamDialog] = useState<{ team?: Team } | null>(null)
  const [membersOf, setMembersOf] = useState<Team | null>(null)

  if (!current) return null

  const endpointTotal = Object.values(endpointCounts).reduce((sum, count) => sum + count, 0)
  const shownCollections = collections.slice(0, 4)
  const shownTeams = teams.slice(0, 4)

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={FolderOpen} color="blue" value={collections.length} label={t('stat.collections')} />
        <StatCard icon={Users} color="violet" value={teams.length} label={t('stat.teams')} />
        <StatCard icon={UserIcon} color="emerald" value={members.length} label={t('stat.members')} />
        <StatCard icon={Zap} color="amber" value={endpointTotal} label={t('stat.endpoints')} />
      </div>

    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="flex min-w-0 flex-col gap-8">
        <section className="flex flex-col gap-3">
          <SectionHeader title={t('workspace.collections')}>
            <Link
              to="/workspace/$workspaceId/collections"
              params={{ workspaceId }}
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              {t('workspace.allCollections')}
            </Link>
          </SectionHeader>

          {collections.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-8 text-center">
              <p className="text-xs text-muted-foreground">{t('workspace.noCollections')}</p>
              {actions.manages && <NewCollectionButton workspaceId={workspaceId} />}
            </div>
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

        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader title={t('workspace.teams')}>
            <Link
              to="/workspace/$workspaceId/teams"
              params={{ workspaceId }}
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              {t('common.viewAllShort')}
            </Link>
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

        </section>
      </div>

      <aside className="flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <SectionHeader title={t('workspace.members')} count={members.length}>
            <Link
              to="/workspace/$workspaceId/members"
              params={{ workspaceId }}
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              {t('common.viewAllShort')}
            </Link>
          </SectionHeader>

          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {members.slice(0, 5).map((member) => (
              <li key={member.id} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-accent/50">
                <Link
                  to="/workspace/$workspaceId/member/$memberId"
                  params={{ workspaceId, memberId: member.userId }}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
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
                </Link>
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

        <section className="flex flex-col gap-3">
          <SectionHeader title={t('workspace.about')} />
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <BookOpen className="size-3.5" />
            </span>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {current.description || t('workspace.aboutEmpty')}
            </p>
          </div>
        </section>
      </aside>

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
    </div>
    </div>
  )
}
