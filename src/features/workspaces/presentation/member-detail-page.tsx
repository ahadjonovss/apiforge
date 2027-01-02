import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check, Loader2, Lock, Search, Users } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { UserAvatar } from '@/shared/ui/avatar'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import {
  COLLECTION_ROLES,
  grantOf,
  teamGrants,
  type CollectionRole,
} from '@/features/collections/domain/access'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useAuthStore } from '@/features/auth'
import { RoleBadge } from './role-badge'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function MemberDetailPage({
  workspaceId,
  memberId,
}: {
  workspaceId: string
  memberId: string
}) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const members = useWorkspacesStore((state) => state.members)
  const loading = useWorkspacesStore((state) => state.loading)
  const error = useWorkspacesStore((state) => state.error)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)
  const changeMemberRole = useWorkspacesStore((state) => state.changeMemberRole)
  const teams = useWorkspacesStore((state) => state.teams)
  const setTeamMembership = useWorkspacesStore((state) => state.setTeamMembership)

  const collections = useCollectionsStore((state) => state.collections)
  const accessError = useCollectionsStore((state) => state.error)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)
  const grantAccess = useCollectionsStore((state) => state.grantAccess)
  const revokeAccess = useCollectionsStore((state) => state.revokeAccess)

  const actions = useWorkspaceActions(workspaceId)
  const [search, setSearch] = useState('')

  useEffect(() => {
    void openWorkspace(workspaceId)
    void loadCollections(workspaceId)
  }, [workspaceId, openWorkspace, loadCollections])

  const member = members.find((item) => item.userId === memberId) ?? null
  const subject = useMemo(() => ({ type: 'user' as const, id: memberId }), [memberId])
  const blanket = member?.role === 'owner' || member?.role === 'admin'

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return collections
    return collections.filter((item) => item.name.toLowerCase().includes(needle))
  }, [collections, search])

  const setRole = (collectionId: string, next: CollectionRole | 'none') => {
    if (next === 'none') {
      void revokeAccess(workspaceId, collectionId, subject)
      return
    }
    void grantAccess(workspaceId, collectionId, subject, next, user?.id ?? '')
  }

  if (!member) {
    return (
      <div className="h-full overflow-auto">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <DataErrorNote error={error} />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6">
        <div>
          <Link
            to="/workspace/$workspaceId/members"
            params={{ workspaceId }}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            {t('wtab.members')}
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <UserAvatar
              userId={member.userId}
              name={member.displayName}
              email={member.email}
              photoUrl={member.photoUrl}
              size="xl"
            />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold">
                {member.displayName || t('profile.noName')}
              </h1>
              <p className="truncate text-xs text-muted-foreground">{member.email}</p>
            </div>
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
                className="rounded-md border border-border bg-card px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="admin">{t('role.admin')}</option>
                <option value="member">{t('role.member')}</option>
              </select>
            ) : (
              <RoleBadge role={member.role} />
            )}
          </div>
        </div>

        <DataErrorNote error={accessError} />

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold">{t('member.teams')}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('member.teamsHint')}</p>
          </div>
          {teams.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">{t('team.empty')}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {teams
                .filter((team) => actions.manages || member.teamIds.includes(team.id))
                .map((team) => {
                  const joined = member.teamIds.includes(team.id)
                  return (
                    <button
                      key={team.id}
                      type="button"
                      role="switch"
                      aria-checked={joined}
                      disabled={!actions.manages}
                      onClick={() =>
                        void setTeamMembership(workspaceId, member.userId, team.id, !joined)
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition disabled:cursor-default',
                        joined
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-dashed border-border text-muted-foreground hover:border-ring hover:text-foreground',
                      )}
                    >
                      {joined ? <Check className="size-3" /> : <Users className="size-3" />}
                      {team.name}
                    </button>
                  )
                })}
              {!actions.manages && member.teamIds.length === 0 && (
                <p className="text-[11px] text-muted-foreground">{t('member.noTeams')}</p>
              )}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">{t('member.collections')}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {blanket ? t('member.blanketHint') : t('member.collectionsHint')}
              </p>
            </div>
            {collections.length > 6 && (
              <label className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('common.search')}
                  className="w-56 rounded-md border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-ring"
                />
              </label>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {visible.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                {t('member.noCollections')}
              </p>
            ) : (
              visible.map((item) => {
                const grant = grantOf(item, subject)
                const viaTeams = teamGrants(item, member.teamIds)
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-xs font-medium">
                        {item.name}
                        {item.restricted && (
                          <Lock className="size-3 shrink-0 text-muted-foreground" aria-label={t('access.restricted')} />
                        )}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {viaTeams.length > 0
                          ? t('member.viaTeams', {
                              teams: viaTeams
                                .map((entry) => {
                                  const name = teams.find((team) => team.id === entry.teamId)?.name ?? '?'
                                  return `${name} (${t(`access.role.${entry.role}`)})`
                                })
                                .join(', '),
                            })
                          : item.description || t('workspaces.noDescription')}
                      </p>
                    </div>
                    {blanket ? (
                      <span className="text-[11px] text-muted-foreground">
                        {t('member.viaWorkspaceRole')}
                      </span>
                    ) : (
                      <select
                        value={grant?.role ?? 'none'}
                        disabled={!actions.manages}
                        onChange={(event) =>
                          setRole(item.id, event.target.value as CollectionRole | 'none')
                        }
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
                      >
                        <option value="none">{t('member.accessNone')}</option>
                        {COLLECTION_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {t(`access.role.${role}`)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </section>
        {actions.overlays}
      </div>
    </div>
  )
}
