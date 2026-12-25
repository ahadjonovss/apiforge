import { TEAM_APPEARANCE } from '@/core/domain/entity-appearance'
import { EntityFormDialog } from '@/shared/ui/entity-form-dialog'
import { teamSchema } from '../application/schemas'
import type { Team } from '../domain/team'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function TeamFormDialog({
  workspaceId,
  team,
  open,
  onClose,
}: {
  workspaceId: string
  team?: Team
  open: boolean
  onClose: () => void
}) {
  const t = useT()
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const createTeam = useWorkspacesStore((state) => state.createTeam)
  const updateTeam = useWorkspacesStore((state) => state.updateTeam)

  return (
    <EntityFormDialog
      open={open}
      title={team ? t('team.edit') : t('workspace.newTeam')}
      description={team ? t('entity.editHint') : t('workspace.newTeamHint')}
      submitLabel={team ? t('common.save') : t('common.create')}
      initial={{
        name: team?.name ?? '',
        description: team?.description ?? '',
        icon: team?.icon ?? TEAM_APPEARANCE.icon,
        color: team?.color ?? TEAM_APPEARANCE.color,
      }}
      schema={teamSchema}
      namePlaceholder="Platform"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={(values) =>
        team ? updateTeam(workspaceId, team.id, values) : createTeam(workspaceId, values)
      }
    />
  )
}
