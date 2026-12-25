import { useMemo, useState } from 'react'
import { Mail, Search } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { ActionMenu } from '@/shared/ui/action-menu'
import { UserAvatar } from '@/shared/ui/avatar'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { Segmented } from '@/shared/ui/segmented'
import { entityTone } from '@/shared/ui/entity-tone'
import { cn } from '@/core/lib/cn'
import type { WorkspaceRole } from '../domain/workspace'
import { useWorkspaceActions } from './use-workspace-actions'
import { RoleBadge } from './role-badge'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

type Filter = 'all' | WorkspaceRole

export function MembersTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const members = useWorkspacesStore((state) => state.members)
  const teams = useWorkspacesStore((state) => state.teams)
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const addMember = useWorkspacesStore((state) => state.addMember)
  const changeMemberRole = useWorkspacesStore((state) => state.changeMemberRole)
  const actions = useWorkspaceActions(workspaceId)

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'member'>('member')

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return members.filter(
      (member) =>
        (filter === 'all' || member.role === filter) &&
        (!needle || `${member.displayName ?? ''} ${member.email}`.toLowerCase().includes(needle)),
    )
  }, [members, search, filter])

  const invite = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!email.trim()) return
    if (await addMember(workspaceId, email.trim(), role)) setEmail('')
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('members.search')}
            className="w-64 rounded-md border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `${t('members.all')} ${members.length}` },
            { value: 'owner', label: t('members.owners') },
            { value: 'admin', label: t('members.admins') },
            { value: 'member', label: t('members.members') },
          ]}
        />
      </div>

      {actions.manages && (
      <form
        onSubmit={invite}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3"
      >
        <span className={cn('flex size-8 items-center justify-center rounded-lg', entityTone('emerald').soft)}>
          <Mail className="size-4" />
        </span>
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t('members.inviteHint')}
          className="min-w-48 flex-1 rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
        />
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as 'admin' | 'member')}
          className="rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="member">{t('role.member')}</option>
          <option value="admin">{t('role.admin')}</option>
        </select>
        <Button type="submit" size="sm" loading={pending} disabled={!email.trim()}>
          {t('common.add')}
        </Button>
      </form>
      )}

      <DataErrorNote error={error} />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-[1.4fr_1fr_120px_32px] gap-3 border-b border-border px-4 py-2.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          <span>{t('members.member')}</span>
          <span>{t('members.teams')}</span>
          <span>{t('common.role')}</span>
          <span />
        </div>
        {visible.length === 0 && (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">
            {t('members.noResults')}
          </p>
        )}
        {visible.map((member) => {
          const memberTeams = teams.filter((team) => team.members[member.userId])
          return (
            <div
              key={member.id}
              className="grid grid-cols-[1.4fr_1fr_120px_32px] items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
            >
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  userId={member.userId}
                  name={member.displayName}
                  email={member.email}
                  photoUrl={member.photoUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">
                    {member.displayName || t('profile.noName')}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">{member.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {memberTeams.map((team) => (
                  <span
                    key={team.id}
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium',
                      entityTone(team.color).soft,
                    )}
                  >
                    {team.name}
                  </span>
                ))}
              </div>
              <div>
                {actions.owner && member.role !== 'owner' ? (
                  <select
                    value={member.role}
                    onChange={(event) =>
                      void changeMemberRole(
                        workspaceId,
                        member.userId,
                        event.target.value as 'admin' | 'member',
                      )
                    }
                    className="rounded border border-border bg-card px-1.5 py-0.5 text-[11px] outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="admin">{t('role.admin')}</option>
                    <option value="member">{t('role.member')}</option>
                  </select>
                ) : (
                  <RoleBadge role={member.role} />
                )}
              </div>
              <div>
                <ActionMenu
                  items={[
                    {
                      label: t('access.title'),
                      onSelect: () => actions.showAccess({ type: 'user', id: member.userId }),
                    },
                    ...(actions.owner && member.role !== 'owner'
                      ? [
                          {
                            label: t('workspace.removeMember'),
                            onSelect: () => actions.removeMember(member),
                            destructive: true,
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </div>
          )
        })}
      </div>
      {actions.overlays}
    </div>
  )
}
