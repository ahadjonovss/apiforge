import { COLLECTION_APPEARANCE } from '@/core/domain/entity-appearance'
import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { collectionSchema } from '@/features/collections/application/schemas'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useAuthStore } from '@/features/auth'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionFormDialog({
  workspaceId,
  open,
  onClose,
}: {
  workspaceId: string
  open: boolean
  onClose: () => void
}) {
  const t = useT()
  const pending = useCollectionsStore((state) => state.pending)
  const error = useCollectionsStore((state) => state.error)
  const createCollection = useCollectionsStore((state) => state.createCollection)
  const user = useAuthStore((state) => state.user)

  return (
    <EntityFormDialog
      open={open}
      title={t('workspace.newCollection')}
      description={t('workspace.newCollectionHint')}
      submitLabel={t('common.create')}
      initial={{
        name: '',
        description: '',
        icon: COLLECTION_APPEARANCE.icon,
        color: COLLECTION_APPEARANCE.color,
      }}
      schema={collectionSchema}
      namePlaceholder="Billing API"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={async (values) => {
        const created = await createCollection(workspaceId, values, null, user?.id ?? '')
        return created !== null
      }}
    />
  )
}
