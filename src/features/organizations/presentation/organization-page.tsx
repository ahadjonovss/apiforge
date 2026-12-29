import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Building2, Folder, Link2, Pencil, Plus, UserPlus } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { ActionMenu } from '@/shared/ui/action-menu'
import { UserAvatar } from '@/shared/ui/avatar'
import { CardGridSkeleton } from '@/shared/ui/card-grid-skeleton'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { useAuthStore } from '@/features/auth'
import { RoleBadge, WorkspaceFormDialog, useWorkspacesStore } from '@/features/workspaces'
import { canManageOrganization } from '../domain/organization'
import { AddOrganizationMemberDialog } from './add-organization-member-dialog'
import { AttachWorkspaceDialog } from './attach-workspace-dialog'
import { OrganizationFormDialog } from './organization-form-dialog'
import { useOrganizationsStore } from './organizations-store'
import { useT } from '@/app/providers/i18n-provider'

export function OrganizationPage({ organizationId }: { organizationId: string }) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const organization = useOrganizationsStore((state) => state.current)
  const members = useOrganizationsStore((state) => state.members)
  const loading = useOrganizationsStore((state) => state.loading)
  const error = useOrganizationsStore((state) => state.error)
  const openOrganization = useOrganizationsStore((state) => state.openOrganization)
  const changeMemberRole = useOrganizationsStore((state) => state.changeMemberRole)
  const removeMember = useOrganizationsStore((state) => state.removeMember)

  const workspaces = useWorkspacesStore((state) => state.workspaces)
  const loadWorkspaces = useWorkspacesStore((state) => state.loadWorkspaces)

  const [editing, setEditing] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [creatingWorkspace, setCreatingWorkspace] = useState(false)
  const [attaching, setAttaching] = useState(false)

  useEffect(() => {
    void openOrganization(organizationId)
  }, [organizationId, openOrganization])

  useEffect(() => {
    if (user) void loadWorkspaces(user.id)
  }, [user, loadWorkspaces])

  const own = useMemo(
    () => workspaces.filter((item) => item.organizationId === organizationId),
    [workspaces, organizationId],
  )

  const manages = canManageOrganization(members, user?.id ?? null)
  const isOwner = !!organization && organization.ownerId === user?.id

  if (loading && !organization) {
    return (
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-8">
        <CardGridSkeleton label />
      </div>
    )
  }

  if (!organization) {
    return (
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-sm font-medium">{t('organizations.notFound')}</p>
        <DataErrorNote error={error} />
        <Link to="/organizations" className="text-xs text-primary hover:underline">
          {t('organization.back')}
        </Link>
      </div>
    )
  }

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8">
        <div className="flex flex-col gap-3">
          <Link
            to="/organizations"
            className="flex w-fit items-center gap-1 text-xs text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            {t('organization.back')}
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Building2 className="size-6" />
              </span>
              <div>
                <h1 className="text-xl font-semibold tracking-tight">{organization.name}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {organization.description || t('workspaces.noDescription')}
                </p>
              </div>
            </div>
            {manages && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" />
                {t('organization.edit')}
              </Button>
            )}
          </div>
        </div>

        <DataErrorNote error={error} />

        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">{t('organization.workspaces')}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('organization.workspacesHint')}
              </p>
            </div>
            {manages && (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setAttaching(true)}>
                  <Link2 className="size-3.5" />
                  {t('organization.addExisting')}
                </Button>
                <Button size="sm" onClick={() => setCreatingWorkspace(true)}>
                  <Plus className="size-3.5" />
                  {t('organization.newWorkspace')}
                </Button>
              </div>
            )}
          </div>

          {own.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              {t('organization.noWorkspaces')}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {own.map((workspace) => (
                <Link
                  key={workspace.id}
                  to="/workspace/$workspaceId"
                  params={{ workspaceId: workspace.id }}
                  className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm"
                >
                  <EntityTile icon={workspace.icon} color={workspace.color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{workspace.name}</p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {workspace.description || t('workspaces.noDescription')}
                    </p>
                    <p className="mt-3 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Folder className="size-3" />
                      {t('workspaces.memberCount', { count: workspace.memberIds.length })}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-sm font-semibold">
              {t('organization.members')} · {members.length}
            </h2>
            {manages && (
              <Button size="sm" onClick={() => setInviting(true)}>
                <UserPlus className="size-3.5" />
                {t('workspace.invite')}
              </Button>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {members.map((member) => (
              <div
                key={member.id}
                className="grid grid-cols-[1.8fr_120px_32px] items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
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
                <div>
                  {isOwner && member.role !== 'owner' ? (
                    <select
                      value={member.role}
                      onChange={(event) =>
                        void changeMemberRole(
                          organizationId,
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
                  {manages && member.role !== 'owner' && member.userId !== user?.id && (
                    <ActionMenu
                      items={[
                        {
                          label: t('organization.removeMember'),
                          onSelect: () => void removeMember(organizationId, member.userId),
                          destructive: true,
                        },
                      ]}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">{t('organization.removeHint')}</p>
        </section>
      </div>

      <OrganizationFormDialog
        open={editing}
        organization={organization}
        onClose={() => setEditing(false)}
      />
      <AddOrganizationMemberDialog
        organizationId={organizationId}
        open={inviting}
        onClose={() => setInviting(false)}
      />
      <AttachWorkspaceDialog
        organizationId={organizationId}
        open={attaching}
        onClose={() => setAttaching(false)}
      />
      <WorkspaceFormDialog
        open={creatingWorkspace}
        organizationId={organizationId}
        onClose={() => setCreatingWorkspace(false)}
        onSaved={() => user && void loadWorkspaces(user.id)}
      />
    </div>
  )
}
