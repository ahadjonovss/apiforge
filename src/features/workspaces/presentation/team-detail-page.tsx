import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Loader2, Lock, Pencil, Search, Trash2, UserPlus, X } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { UserAvatar } from '@/shared/ui/avatar'
import { EntityTile } from '@/shared/ui/entity-tile'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import {
  COLLECTION_ROLES,
  grantOf,
  type CollectionRole,
} from '@/features/collections/domain/access'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useAuthStore } from '@/features/auth'
import { membersOfTeam, teamKey } from '../domain/team'
import { TeamFormDialog } from './team-form-dialog'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function TeamDetailPage({ workspaceId, teamId }: { workspaceId: string; teamId: string }) {
  const t = useT()
  const navigate = useNavigate()
  const { ask, dialog } = useConfirm()
  const user = useAuthStore((state) => state.user)
  const teams = useWorkspacesStore((state) => state.teams)
  const members = useWorkspacesStore((state) => state.members)
  const loading = useWorkspacesStore((state) => state.loading)
  const error = useWorkspacesStore((state) => state.error)
  const pending = useWorkspacesStore((state) => state.pending)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)
  const removeTeam = useWorkspacesStore((state) => state.removeTeam)
  const setTeamMembership = useWorkspacesStore((state) => state.setTeamMembership)

  const collections = useCollectionsStore((state) => state.collections)
  const accessError = useCollectionsStore((state) => state.error)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)
  const grantAccess = useCollectionsStore((state) => state.grantAccess)
  const revokeAccess = useCollectionsStore((state) => state.revokeAccess)
  const forgetSubject = useCollectionsStore((state) => state.forgetSubject)

  const actions = useWorkspaceActions(workspaceId)
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    void openWorkspace(workspaceId)
    void loadCollections(workspaceId)
  }, [workspaceId, openWorkspace, loadCollections])

  const team = teams.find((item) => item.id === teamId) ?? null
  const subject = useMemo(() => ({ type: 'team' as const, id: teamId }), [teamId])
  const inTeam = useMemo(() => membersOfTeam(members, teamId), [members, teamId])
  const outside = members.filter((member) => !member.teamIds.includes(teamId))

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return collections
    return collections.filter((item) => item.name.toLowerCase().includes(needle))
  }, [collections, search])

  const setRole = (collectionId: string, next: CollectionRole | 'none') => {
    if (next === 'none') void revokeAccess(workspaceId, collectionId, subject)
    else void grantAccess(workspaceId, collectionId, subject, next, user?.id ?? '')
  }

  const addMember = async () => {
    if (!picked) return
    if (await setTeamMembership(workspaceId, picked, teamId, true)) setPicked('')
  }

  if (!team) {
    return (
      <div className="h-full overflow-auto">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-3 px-4 py-16 sm:px-6">
          {loading ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : (
            <>
              <p className="text-sm">{t('team.notFound')}</p>
              <DataErrorNote error={error} />
              <Link
                to="/workspace/$workspaceId/teams"
                params={{ workspaceId }}
                className="text-xs text-primary hover:underline"
              >
                {t('wtab.teams')}
              </Link>
            </>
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
            to="/workspace/$workspaceId/teams"
            params={{ workspaceId }}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            {t('wtab.teams')}
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <EntityTile icon={team.icon} color={team.color} size="xl" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold">{team.name}</h1>
              <p className="truncate text-xs text-muted-foreground">
                {team.description || t('workspaces.noDescription')}
              </p>
            </div>
            {actions.manages && (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" />
                  {t('common.edit')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    ask({
                      title: t('team.deleteConfirm', { name: team.name }),
                      description: t('team.deleteHint'),
                      confirmLabel: t('team.delete'),
                      onConfirm: async () => {
                        if (await removeTeam(workspaceId, teamId)) {
                          forgetSubject(teamKey(teamId))
                          await navigate({ to: '/workspace/$workspaceId/teams', params: { workspaceId } })
                        }
                      },
                    })
                  }
                >
                  <Trash2 className="size-3.5" />
                  {t('team.delete')}
                </Button>
              </div>
            )}
          </div>
        </div>

        <DataErrorNote error={error ?? accessError} />

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold">
              {t('team.members')} <span className="text-muted-foreground">{inTeam.length}</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('team.membersHint')}</p>
          </div>

          {actions.manages && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={picked}
                onChange={(event) => setPicked(event.target.value)}
                disabled={outside.length === 0}
                className="min-w-56 rounded-md border border-border bg-card px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
              >
                <option value="">
                  {outside.length === 0 ? t('team.everyoneIn') : t('team.pickMember')}
                </option>
                {outside.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName || member.email}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={!picked} loading={pending} onClick={() => void addMember()}>
                <UserPlus className="size-3.5" />
                {t('team.addMember')}
              </Button>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {inTeam.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">{t('team.noMembers')}</p>
            ) : (
              inTeam.map((member) => (
                <div
                  key={member.userId}
                  className="flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0"
                >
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
                      size="lg"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {member.displayName || t('profile.noName')}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">{member.email}</p>
                    </div>
                  </Link>
                  {actions.manages && (
                    <button
                      type="button"
                      aria-label={t('team.removeMember')}
                      title={t('team.removeMember')}
                      onClick={() =>
                        ask({
                          title: t('team.removeConfirm', {
                            name: member.displayName || member.email,
                            team: team.name,
                          }),
                          description: t('team.removeHint'),
                          confirmLabel: t('team.removeMember'),
                          onConfirm: () =>
                            setTeamMembership(workspaceId, member.userId, teamId, false),
                        })
                      }
                      className="rounded p-1 text-muted-foreground transition hover:bg-accent hover:text-destructive"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">{t('team.collections')}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{t('team.collectionsHint')}</p>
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
                        {item.restricted ? t('access.restrictedShort') : t('access.openShort')}
                      </p>
                    </div>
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
                  </div>
                )
              })
            )}
          </div>
        </section>

        <TeamFormDialog
          workspaceId={workspaceId}
          open={editing}
          team={team}
          onClose={() => setEditing(false)}
        />
        {dialog}
        {actions.overlays}
      </div>
    </div>
  )
}
