import { ORGANIZATION_APPEARANCE } from '@/core/domain/entity-appearance'
import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { useAuthStore } from '@/features/auth'
import { useT } from '@/app/providers/i18n-provider'
import { organizationSchema } from '../application/schemas'
import type { Organization } from '../domain/organization'
import { useOrganizationsStore } from './organizations-store'

export function OrgFormDialog({
  workspaceId,
  organization,
  open,
  onClose,
}: {
  workspaceId: string
  organization?: Organization | null
  open: boolean
  onClose: () => void
}) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const pending = useOrganizationsStore((state) => state.pending)
  const error = useOrganizationsStore((state) => state.error)
  const createOrganization = useOrganizationsStore((state) => state.createOrganization)
  const updateOrganization = useOrganizationsStore((state) => state.updateOrganization)

  const editing = organization ?? null

  return (
    <EntityFormDialog
      key={editing?.id ?? 'new'}
      open={open}
      title={editing ? t('org.editTitle') : t('org.createTitle')}
      description={editing ? t('org.editHint') : t('org.createHint')}
      submitLabel={editing ? t('common.save') : t('common.create')}
      initial={{
        name: editing?.name ?? '',
        description: editing?.description ?? '',
        icon: editing?.icon ?? ORGANIZATION_APPEARANCE.icon,
        color: editing?.color ?? ORGANIZATION_APPEARANCE.color,
      }}
      schema={organizationSchema}
      namePlaceholder="Backend"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={async (values) => {
        if (editing) return updateOrganization(workspaceId, editing.id, values)
        const created = await createOrganization(workspaceId, values, user?.id ?? '')
        return created !== null
      }}
    />
  )
}
