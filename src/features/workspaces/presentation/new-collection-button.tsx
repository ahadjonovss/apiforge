import { useState } from 'react'
import { FilePlus2, FileUp, Plus } from 'lucide-react'
import { DropdownButton } from '@/shared/ui/dropdown-button'
import { ImportDialog } from '@/features/import/presentation/import-dialog'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { CollectionFormDialog } from './collection-form-dialog'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function NewCollectionButton({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const teams = useWorkspacesStore((state) => state.teams)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)

  return (
    <>
      <DropdownButton
        label={t('workspace.newCollectionButton')}
        icon={<Plus className="size-3.5" />}
        options={[
          {
            label: t('workspace.emptyCollection'),
            hint: t('workspace.emptyCollectionHint'),
            icon: FilePlus2,
            onSelect: () => setCreating(true),
          },
          {
            label: t('workspace.importPostman'),
            hint: t('workspace.importPostmanHint'),
            icon: FileUp,
            onSelect: () => setImporting(true),
          },
        ]}
      />
      <CollectionFormDialog
        workspaceId={workspaceId}
        open={creating}
        onClose={() => setCreating(false)}
      />
      <ImportDialog
        workspaceId={workspaceId}
        teams={teams}
        open={importing}
        onClose={() => setImporting(false)}
        onImported={() => void loadCollections(workspaceId)}
      />
    </>
  )
}
