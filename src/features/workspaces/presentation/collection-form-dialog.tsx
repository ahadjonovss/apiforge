import { useState } from 'react'
import { COLLECTION_APPEARANCE } from '@/core/domain/entity-appearance'
import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { collectionSchema } from '@/features/collections/application/schemas'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useAuthStore } from '@/features/auth'
import { useOrganizationsStore } from '@/features/organizations'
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
  const organizations = useOrganizationsStore((state) => state.organizations)
  const [orgId, setOrgId] = useState('')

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
      extra={
        organizations.length > 0 ? (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium" htmlFor="collection-org">
              {t('collection.organization')}
            </label>
            <select
              id="collection-org"
              value={orgId}
              onChange={(event) => setOrgId(event.target.value)}
              className="rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">{t('collection.organizationNone')}</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground">
              {t('collection.organizationHint')}
            </p>
          </div>
        ) : null
      }
      onSubmit={async (values) => {
        const created = await createCollection(
          workspaceId,
          values,
          orgId || null,
          user?.id ?? '',
        )
        return created !== null
      }}
    />
  )
}
