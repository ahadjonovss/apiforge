import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { teamSchema } from '../application/schemas'
import { TEAM_APPEARANCE, type Team } from '../domain/team'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function TeamFormDialog({
  workspaceId,
  open,
  team,
  onClose,
  onSaved,
}: {
  workspaceId: string
  open: boolean
  team?: Team
  onClose: () => void
  onSaved?: (team: Team | null) => void
}) {
  const t = useT()
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const createTeam = useWorkspacesStore((state) => state.createTeam)
  const updateTeam = useWorkspacesStore((state) => state.updateTeam)

  return (
    <EntityFormDialog
      open={open}
      title={team ? t('team.editTitle') : t('team.newTitle')}
      description={team ? t('entity.editHint') : t('team.newHint')}
      submitLabel={team ? t('common.save') : t('common.create')}
      initial={{
        name: team?.name ?? '',
        description: team?.description ?? '',
        icon: team?.icon ?? TEAM_APPEARANCE.icon,
        color: team?.color ?? TEAM_APPEARANCE.color,
      }}
      schema={teamSchema}
      namePlaceholder="Backend"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={async (values) => {
        if (team) {
          const saved = await updateTeam(workspaceId, team.id, values)
          if (saved) onSaved?.(null)
          return saved
        }
        const created = await createTeam(workspaceId, values)
        if (created) onSaved?.(created)
        return created !== null
      }}
    />
  )
}
