import { useState } from 'react'
import { UserMinus, UserPlus } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { Modal } from '@/shared/ui/modal'
import { UserAvatar } from '@/shared/ui/avatar'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { TEAM_ROLES, type Team, type TeamRole } from '../domain/team'
import { TeamInviteDialog } from './team-invite-dialog'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function TeamMembersDialog({
  team,
  canManage,
  onClose,
}: {
  team: Team | null
  canManage: boolean
  onClose: () => void
}) {
  const t = useT()
  const members = useWorkspacesStore((state) => state.members)
  const teams = useWorkspacesStore((state) => state.teams)
  const error = useWorkspacesStore((state) => state.error)
  const setTeamMemberRole = useWorkspacesStore((state) => state.setTeamMemberRole)
  const { ask, dialog } = useConfirm()
  const [inviting, setInviting] = useState(false)

  const live = team ? (teams.find((item) => item.id === team.id) ?? team) : null
  const inTeam = live ? members.filter((member) => live.members[member.userId]) : []

  return (
    <>
      <Modal
        open={live !== null && !inviting}
        title={t('team.manageMembers')}
        description={live?.name}
        onClose={onClose}
      >
        {live && (
          <div className="flex flex-col gap-3">
            {inTeam.length === 0 && (
              <p className="text-xs text-muted-foreground">{t('team.noMembers')}</p>
            )}
            <ul className="flex max-h-72 flex-col gap-1 overflow-auto">
              {inTeam.map((member) => {
                const role = live.members[member.userId]
                const name = member.displayName || member.email
                return (
                  <li
                    key={member.userId}
                    className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"
                  >
                    <UserAvatar
                      userId={member.userId}
                      name={member.displayName}
                      email={member.email}
                      photoUrl={member.photoUrl}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {member.email}
                      </span>
                    </span>
                    {canManage ? (
                      <select
                        value={role}
                        onChange={(event) =>
                          void setTeamMemberRole(live, member.userId, event.target.value as TeamRole)
                        }
                        className="rounded border border-border bg-card px-1.5 py-0.5 text-[11px] outline-none focus:ring-1 focus:ring-ring"
                      >
                        {TEAM_ROLES.map((option) => (
                          <option key={option} value={option}>
                            {t(`team.role.${option}` as never)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px]',
                          role === 'lead'
                            ? 'border-primary/60 text-primary'
                            : 'border-border text-muted-foreground',
                        )}
                      >
                        {t(`team.role.${role}` as never)}
                      </span>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        aria-label={t('workspace.removeMember')}
                        onClick={() =>
                          ask({
                            title: t('confirm.removeFromTeam', { name }),
                            description: t('confirm.removeFromTeamHint'),
                            confirmLabel: t('workspace.removeMember'),
                            onConfirm: () => setTeamMemberRole(live, member.userId, null),
                          })
                        }
                        className="rounded p-1 text-muted-foreground transition hover:bg-accent hover:text-destructive"
                      >
                        <UserMinus className="size-3.5" />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            <DataErrorNote error={error} />
            {canManage && (
              <div>
                <Button size="sm" variant="outline" onClick={() => setInviting(true)}>
                  <UserPlus className="size-3.5" />
                  {t('team.addPerson')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {live && (
        <TeamInviteDialog
          workspaceId={live.workspaceId}
          team={live}
          members={members}
          open={inviting}
          onClose={() => setInviting(false)}
        />
      )}
      {dialog}
    </>
  )
}
