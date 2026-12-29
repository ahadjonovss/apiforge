import { WORKSPACE_APPEARANCE } from '@/core/domain/entity-appearance'
import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { useAuthStore } from '@/features/auth'
import { workspaceSchema } from '../application/schemas'
import type { Workspace } from '../domain/workspace'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function WorkspaceFormDialog({
  open,
  workspace,
  organizationId = null,
  onClose,
  onSaved,
}: {
  open: boolean
  workspace?: Workspace
  organizationId?: string | null
  onClose: () => void
  onSaved?: (workspace: Workspace | null) => void
}) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const createWorkspace = useWorkspacesStore((state) => state.createWorkspace)
  const updateWorkspace = useWorkspacesStore((state) => state.updateWorkspace)

  return (
    <EntityFormDialog
      open={open}
      title={workspace ? t('workspaces.editTitle') : t('workspaces.newTitle')}
      description={workspace ? t('entity.editHint') : t('workspaces.newHint')}
      submitLabel={workspace ? t('common.save') : t('common.create')}
      initial={{
        name: workspace?.name ?? '',
        description: workspace?.description ?? '',
        icon: workspace?.icon ?? WORKSPACE_APPEARANCE.icon,
        color: workspace?.color ?? WORKSPACE_APPEARANCE.color,
      }}
      schema={workspaceSchema}
      namePlaceholder="Alif Backend"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={async (values) => {
        if (workspace) {
          const saved = await updateWorkspace(workspace.id, values)
          if (saved) onSaved?.(null)
          return saved
        }
        if (!user) return false
        const created = await createWorkspace(values, {
          id: user.id,
          email: user.email ?? '',
          displayName: user.displayName,
          photoUrl: user.photoUrl,
        }, organizationId)
        if (created) onSaved?.(created)
        return created !== null
      }}
    />
  )
}
