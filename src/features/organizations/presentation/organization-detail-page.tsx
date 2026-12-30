import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { UserAvatar } from '@/shared/ui/avatar'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { useAuthStore } from '@/features/auth'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useWorkspacesStore } from '@/features/workspaces'
import { canManageCollections } from '@/features/workspaces'
import { useT } from '@/app/providers/i18n-provider'
import { isOrgLead, orgMemberIds, type OrgRole } from '../domain/organization'
import { OrgFormDialog } from './org-form-dialog'
import { OrgRoleBadge } from './org-role-badge'
import { useOrganizationsStore } from './organizations-store'

export function OrganizationDetailPage({
  workspaceId,
  orgId,
}: {
  workspaceId: string
  orgId: string
}) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const members = useWorkspacesStore((state) => state.members)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)

  const organizations = useOrganizationsStore((state) => state.organizations)
  const loading = useOrganizationsStore((state) => state.loading)
  const error = useOrganizationsStore((state) => state.error)
  const loadOrganizations = useOrganizationsStore((state) => state.loadOrganizations)
  const setMember = useOrganizationsStore((state) => state.setMember)
  const removeOrganization = useOrganizationsStore((state) => state.removeOrganization)

  const collections = useCollectionsStore((state) => state.collections)
  const collectionsError = useCollectionsStore((state) => state.error)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)
  const setCollectionOrg = useCollectionsStore((state) => state.setCollectionOrg)

  const { ask, dialog } = useConfirm()
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    void openWorkspace(workspaceId)
    void loadOrganizations(workspaceId)
    void loadCollections(workspaceId)
  }, [workspaceId, openWorkspace, loadOrganizations, loadCollections])

  const org = organizations.find((item) => item.id === orgId) ?? null
  const admin = canManageCollections(members, user?.id ?? null)
  const manages = admin || (org ? isOrgLead(org, user?.id ?? null) : false)

  const owned = useMemo(
    () => collections.filter((item) => item.orgId === orgId),
    [collections, orgId],
  )
  const free = useMemo(
    () => collections.filter((item) => item.orgId === null),
    [collections],
  )

  const ids = org ? orgMemberIds(org) : []
  const candidates = members.filter((member) => !ids.includes(member.userId))

  const sync = (userId: string, role: OrgRole | null) =>
    void setMember(
      workspaceId,
      orgId,
      userId,
      role,
      owned.map((item) => item.id),
    )

  if (!org) {
    return (
      <div className="h-full overflow-auto">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <p className="text-center text-xs text-muted-foreground">{t('org.notFound')}</p>
              <DataErrorNote error={error} />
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
            to="/workspace/$workspaceId/organizations"
            params={{ workspaceId }}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            {t('wtab.organizations')}
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <EntityTile icon={org.icon} color={org.color} size="xl" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold">{org.name}</h1>
              <p className="truncate text-xs text-muted-foreground">
                {org.description || t('workspaces.noDescription')}
              </p>
            </div>
            {manages && (
              <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" />
                {t('common.edit')}
              </Button>
            )}
            {admin && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  ask({
                    title: t('confirm.removeOrg', { name: org.name }),
                    description: t('confirm.removeOrgHint'),
                    confirmLabel: t('org.delete'),
                    onConfirm: () =>
                      removeOrganization(
                        workspaceId,
                        orgId,
                        owned.map((item) => item.id),
                      ),
                  })
                }
              >
                <Trash2 className="size-3.5 text-destructive" />
              </Button>
            )}
          </div>
        </div>

        <DataErrorNote error={error ?? collectionsError} />

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold">{t('org.members')}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('org.membersHint')}</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {ids.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                {t('org.noMembers')}
              </p>
            ) : (
              ids.map((userId) => {
                const member = members.find((item) => item.userId === userId)
                const role = org.members[userId]
                return (
                  <div
                    key={userId}
                    className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
                  >
                    <UserAvatar
                      userId={userId}
                      name={member?.displayName ?? null}
                      email={member?.email ?? ''}
                      photoUrl={member?.photoUrl ?? null}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">
                        {member?.displayName || member?.email || t('access.unknownUser')}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {member?.email ?? ''}
                      </p>
                    </div>
                    {manages ? (
                      <select
                        value={role}
                        onChange={(event) => sync(userId, event.target.value as OrgRole)}
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring"
                      >
                        <option value="lead">{t('orgRole.lead')}</option>
                        <option value="member">{t('orgRole.member')}</option>
                      </select>
                    ) : (
                      <OrgRoleBadge role={role} />
                    )}
                    {manages && (
                      <ActionMenu
                        items={[
                          {
                            label: t('org.removeMember'),
                            destructive: true,
                            onSelect: () =>
                              ask({
                                title: t('confirm.removeOrgMember', {
                                  name: member?.displayName || member?.email || userId,
                                }),
                                description: t('confirm.removeOrgMemberHint'),
                                confirmLabel: t('org.removeMember'),
                                onConfirm: () => sync(userId, null),
                              }),
                          },
                        ]}
                      />
                    )}
                  </div>
                )
              })
            )}
          </div>

          {manages && (
            <label className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">{t('org.addMember')}</span>
              <select
                value=""
                disabled={candidates.length === 0}
                onChange={(event) => {
                  if (event.target.value) sync(event.target.value, 'member')
                }}
                className="min-w-56 rounded-md border border-border bg-card px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
              >
                <option value="">
                  {candidates.length === 0 ? t('org.allMembersAdded') : t('org.addMemberHint')}
                </option>
                {candidates.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName || member.email}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold">{t('org.collections')}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('org.collectionsHint')}</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {owned.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                {t('org.noCollections')}
              </p>
            ) : (
              owned.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
                >
                  <EntityTile icon={item.icon} color={item.color} size="sm" />
                  <Link
                    to="/workspace/$workspaceId/collection/$collectionId"
                    params={{ workspaceId, collectionId: item.id }}
                    className="min-w-0 flex-1 truncate text-xs font-medium hover:underline"
                  >
                    {item.name}
                  </Link>
                  {admin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        ask({
                          title: t('confirm.detachCollection', { name: item.name }),
                          description: t('confirm.detachCollectionHint'),
                          confirmLabel: t('org.detach'),
                          onConfirm: () => setCollectionOrg(workspaceId, item.id, null),
                        })
                      }
                    >
                      {t('org.detach')}
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>

          {admin && (
            <label className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Plus className="size-3" />
                {t('org.attach')}
              </span>
              <select
                value=""
                disabled={free.length === 0}
                onChange={(event) => {
                  if (event.target.value) {
                    void setCollectionOrg(workspaceId, event.target.value, orgId)
                  }
                }}
                className="min-w-56 rounded-md border border-border bg-card px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
              >
                <option value="">
                  {free.length === 0 ? t('org.noFreeCollections') : t('org.attach')}
                </option>
                {free.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>

        <OrgFormDialog
          workspaceId={workspaceId}
          organization={org}
          open={editing}
          onClose={() => setEditing(false)}
        />
        {dialog}
      </div>
    </div>
  )
}
