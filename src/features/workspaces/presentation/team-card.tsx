import { Plus, ShieldCheck } from 'lucide-react'
import { ActionMenu, type ActionMenuItem } from '@/shared/ui/action-menu'
import { AvatarStack } from '@/shared/ui/avatar'
import { EntityTile } from '@/shared/ui/entity-tile'
import { entityTone } from '@/shared/ui/entity-tone'
import { cn } from '@/core/lib/cn'
import { grantOf } from '@/features/collections/domain/access'
import type { ApiCollection } from '@/features/collections/domain/collection'
import type { Team } from '../domain/team'
import type { WorkspaceMember } from '../domain/workspace'
import { useT } from '@/app/providers/i18n-provider'

export function TeamCard({
  team,
  members,
  collections,
  canManage,
  banner = false,
  onEdit,
  onDelete,
  onManageMembers,
  onShowAccess,
}: {
  team: Team
  members: WorkspaceMember[]
  collections: ApiCollection[]
  canManage: boolean
  banner?: boolean
  onEdit: () => void
  onDelete: () => void
  onManageMembers: () => void
  onShowAccess: () => void
}) {
  const t = useT()
  const tone = entityTone(team.color)
  const teamMembers = members.filter((member) => team.members[member.userId])
  const lead = teamMembers.find((member) => team.members[member.userId] === 'lead')
  const granted = collections
    .map((item) => ({ item, grant: grantOf(item, { type: 'team', id: team.id }) }))
    .filter((entry) => entry.grant !== null)

  const items: ActionMenuItem[] = [
    { label: t('access.title'), onSelect: onShowAccess },
    ...(canManage
      ? [
          { label: t('common.edit'), onSelect: onEdit },
          { label: t('common.delete'), onSelect: onDelete, destructive: true },
        ]
      : []),
  ]

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      {banner ? (
        <div className={cn('flex items-center justify-between px-4 py-3', tone.header)}>
          <EntityTile icon={team.icon} color={team.color} size="md" className="bg-card/60" />
          <ActionMenu items={items} />
        </div>
      ) : (
        <div className={cn('h-1', tone.solid)} />
      )}

      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          {!banner && <EntityTile icon={team.icon} color={team.color} size="md" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{team.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {team.description || t('workspaces.noDescription')}
            </p>
          </div>
          {!banner && <ActionMenu items={items} />}
        </div>

        {lead && (
          <p className="flex items-center gap-1.5 text-xs">
            <ShieldCheck className={cn('size-3.5', tone.text)} />
            <span className="truncate font-medium">{lead.displayName || lead.email}</span>
            <span className="text-muted-foreground">{t('team.role.lead')}</span>
          </p>
        )}

        <div className="flex items-center gap-2">
          {teamMembers.length > 0 && (
            <AvatarStack
              people={teamMembers.map((member) => ({
                id: member.userId,
                name: member.displayName,
                email: member.email,
                photoUrl: member.photoUrl,
              }))}
            />
          )}
          <span className="text-[11px] text-muted-foreground">
            {t('team.memberCount', { count: teamMembers.length })}
          </span>
          <button
            type="button"
            onClick={onManageMembers}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition hover:bg-accent hover:text-foreground"
          >
            <Plus className="size-3" />
            {canManage ? t('common.add') : t('team.manageMembers')}
          </button>
        </div>

        {granted.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {t('team.collections')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {granted.map(({ item, grant }) => (
                <span
                  key={item.id}
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-medium',
                    entityTone(item.color).soft,
                  )}
                >
                  {item.name}
                  {grant && ` · ${t(`access.role.${grant.role}` as never)}`}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
