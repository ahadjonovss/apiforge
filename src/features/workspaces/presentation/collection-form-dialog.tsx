import { useState } from 'react'
import { COLLECTION_APPEARANCE } from '@/core/domain/entity-appearance'
import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { collectionSchema } from '@/features/collections/application/schemas'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useAuthStore } from '@/features/auth'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

function TeamSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const t = useT()
  const teams = useWorkspacesStore((state) => state.teams)

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium">{t('common.team')}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
      >
        <option value="">{t('workspace.unassigned')}</option>
        {teams.map((team) => (
          <option key={team.id} value={team.id}>
            {team.name}
          </option>
        ))}
      </select>
    </div>
  )
}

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
  const [teamId, setTeamId] = useState('')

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
      extra={<TeamSelect value={teamId} onChange={setTeamId} />}
      onClose={onClose}
      onSubmit={async (values) => {
        const created = await createCollection(workspaceId, values, teamId || null, user?.id ?? '')
        if (created) setTeamId('')
        return created !== null
      }}
    />
  )
}
