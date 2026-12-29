import { useMemo, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { EntityTile } from '@/shared/ui/entity-tile'
import { Modal } from '@/shared/ui/modal'
import { useAuthStore } from '@/features/auth'
import { attachableWorkspaces, useWorkspacesStore } from '@/features/workspaces'
import { useT } from '@/app/providers/i18n-provider'

function AttachForm({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const workspaces = useWorkspacesStore((state) => state.workspaces)
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const attachWorkspace = useWorkspacesStore((state) => state.attachWorkspace)

  const candidates = useMemo(
    () => (user ? attachableWorkspaces(workspaces, user.id) : []),
    [workspaces, user],
  )
  const [selected, setSelected] = useState<string | null>(null)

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

  const submit = async () => {
    if (!selected || !user) return
    if (await attachWorkspace(selected, organizationId, user.id)) onClose()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex max-h-72 flex-col gap-1.5 overflow-auto">
        {candidates.map((workspace) => (
          <label
            key={workspace.id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 transition hover:bg-accent has-[:checked]:border-primary"
          >
            <input
              type="radio"
              name="workspace"
              value={workspace.id}
              checked={selected === workspace.id}
              onChange={() => setSelected(workspace.id)}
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

      <DataErrorNote error={error} />

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button size="sm" loading={pending} disabled={!selected} onClick={submit}>
          {t('organization.attach')}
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
