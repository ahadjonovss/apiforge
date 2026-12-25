import { useMemo, useState } from 'react'
import { Plus, Search, Upload } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { ImportDialog } from '@/features/import/presentation/import-dialog'
import { CollectionCard } from './collection-card'
import { CollectionFormDialog } from './collection-form-dialog'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionsTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const teams = useWorkspacesStore((state) => state.teams)
  const collections = useCollectionsStore((state) => state.collections)
  const endpointCounts = useCollectionsStore((state) => state.endpointCounts)
  const loadCollections = useCollectionsStore((state) => state.loadCollections)
  const actions = useWorkspaceActions(workspaceId)

  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return collections
    return collections.filter((item) =>
      `${item.name} ${item.description}`.toLowerCase().includes(needle),
    )
  }, [collections, search])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('collections.find')}
            className="w-64 rounded-md border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
        {actions.manages && (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setImporting(true)}>
              <Upload className="size-3.5" />
              {t('workspace.fromPostman')}
            </Button>
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus className="size-3.5" />
              {t('workspace.newCollection')}
            </Button>
          </div>
        )}
      </div>

      {collections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">
          {t('workspace.noCollections')}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <CollectionCard
              key={item.id}
              workspaceId={workspaceId}
              collection={item}
              endpoints={endpointCounts[item.id]}
              teamName={teams.find((team) => team.id === item.teamId)?.name ?? null}
              canManage={actions.manages}
              onDelete={() => actions.deleteCollection(item)}
            />
          ))}
        </div>
      )}

      <CollectionFormDialog workspaceId={workspaceId} open={adding} onClose={() => setAdding(false)} />
      {actions.overlays}
      <ImportDialog
        workspaceId={workspaceId}
        teams={teams}
        open={importing}
        onClose={() => setImporting(false)}
        onImported={() => void loadCollections(workspaceId)}
      />
    </div>
  )
}
