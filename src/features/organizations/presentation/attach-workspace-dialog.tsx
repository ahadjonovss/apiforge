import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { Modal } from '@/shared/ui/modal'
import { UserAvatar } from '@/shared/ui/avatar'
import { useAuthStore } from '@/features/auth'
import { attachableWorkspaces, useWorkspacesStore, workspaceService } from '@/features/workspaces'
import type { LookedUpUser } from '@/features/workspaces'
import { useT } from '@/app/providers/i18n-provider'

function AttachForm({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const workspaces = useWorkspacesStore((state) => state.workspaces)
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const attachWorkspaces = useWorkspacesStore((state) => state.attachWorkspaces)

  const candidates = useMemo(
    () => (user ? attachableWorkspaces(workspaces, user.id) : []),
    [workspaces, user],
  )
  const [selected, setSelected] = useState<string[]>([])
  const [gap, setGap] = useState<LookedUpUser[]>([])
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    if (selected.length === 0) {
      setGap([])
      return
    }
    let active = true
    setChecking(true)
    void workspaceService
      .organizationGap(selected, organizationId)
      .then((people) => {
        if (active) setGap(people)
      })
      .catch(() => {
        if (active) setGap([])
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [selected, organizationId])

  if (candidates.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
          {t('organization.noAttachable')}
        </p>
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    )
  }

  const toggle = (workspaceId: string) =>
    setSelected((current) =>
      current.includes(workspaceId)
        ? current.filter((id) => id !== workspaceId)
        : [...current, workspaceId],
    )

  const submit = async () => {
    if (selected.length === 0 || !user) return
    if (await attachWorkspaces(selected, organizationId, user.id, gap.length > 0)) onClose()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex max-h-64 flex-col gap-1.5 overflow-auto">
        {candidates.map((workspace) => (
          <label
            key={workspace.id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 transition hover:bg-accent has-[:checked]:border-primary"
          >
            <input
              type="checkbox"
              checked={selected.includes(workspace.id)}
              onChange={() => toggle(workspace.id)}
              className="accent-primary"
            />
            <EntityTile icon={workspace.icon} color={workspace.color} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">{workspace.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {t('workspaces.memberCount', { count: workspace.memberIds.length })}
              </span>
            </span>
          </label>
        ))}
      </div>

      {gap.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-[11px] text-muted-foreground">
            {t('organization.gapHint', { count: gap.length })}
          </p>
          <div className="flex flex-col gap-1.5">
            {gap.map((person) => (
              <span key={person.id} className="flex items-center gap-2">
                <UserAvatar
                  userId={person.id}
                  name={person.displayName}
                  email={person.email}
                  photoUrl={person.photoUrl}
                  size="sm"
                />
                <span className="min-w-0 flex-1 truncate text-[11px]">
                  {person.displayName || person.email}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      <DataErrorNote error={error} />

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          size="sm"
          loading={pending}
          disabled={selected.length === 0 || checking}
          onClick={submit}
        >
          {gap.length > 0 ? t('organization.attachWithMembers') : t('organization.attach')}
        </Button>
      </div>
    </div>
  )
}

export function AttachWorkspaceDialog({
  organizationId,
  open,
  onClose,
}: {
  organizationId: string
  open: boolean
  onClose: () => void
}) {
  const t = useT()
  return (
    <Modal
      open={open}
      title={t('organization.attachTitle')}
      description={t('organization.attachHint')}
      onClose={onClose}
    >
      <AttachForm organizationId={organizationId} onClose={onClose} />
    </Modal>
  )
}
