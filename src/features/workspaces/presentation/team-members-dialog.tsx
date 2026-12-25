import { cn } from '@/core/lib/cn'
import { Modal } from '@/shared/ui/modal'
import { UserAvatar } from '@/shared/ui/avatar'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import type { Team } from '../domain/team'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function TeamMembersDialog({
  team,
  onClose,
}: {
  team: Team | null
  onClose: () => void
}) {
  const t = useT()
  const members = useWorkspacesStore((state) => state.members)
  const teams = useWorkspacesStore((state) => state.teams)
  const error = useWorkspacesStore((state) => state.error)
  const toggleTeamMember = useWorkspacesStore((state) => state.toggleTeamMember)

  const live = team ? (teams.find((item) => item.id === team.id) ?? team) : null

  return (
    <Modal
      open={live !== null}
      title={t('team.manageMembers')}
      description={live?.name}
      onClose={onClose}
    >
      {live && (
        <div className="flex flex-col gap-3">
          {members.length === 0 && (
            <p className="text-xs text-muted-foreground">{t('workspace.addMembersFirst')}</p>
          )}
          <ul className="flex max-h-72 flex-col gap-1 overflow-auto">
            {members.map((member) => {
              const active = live.memberIds.includes(member.userId)
              return (
                <li key={member.id}>
                  <button
                    type="button"
                    onClick={() => void toggleTeamMember(live, member.userId)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition',
                      active
                        ? 'border-primary/40 bg-primary/5'
                        : 'border-border hover:bg-accent',
                    )}
                  >
                    <UserAvatar
                      userId={member.userId}
                      name={member.displayName}
                      email={member.email}
                      photoUrl={member.photoUrl}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">
                        {member.displayName || member.email}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {member.email}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'size-4 rounded border',
                        active ? 'border-primary bg-primary' : 'border-border',
                      )}
                    />
                  </button>
                </li>
              )
            })}
          </ul>
          <DataErrorNote error={error} />
        </div>
      )}
    </Modal>
  )
}
