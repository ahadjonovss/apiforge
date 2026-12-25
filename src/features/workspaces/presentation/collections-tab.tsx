import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { CollectionCard } from './collection-card'
import { NewCollectionButton } from './new-collection-button'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionsTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const teams = useWorkspacesStore((state) => state.teams)
  const collections = useCollectionsStore((state) => state.collections)
  const endpointCounts = useCollectionsStore((state) => state.endpointCounts)
  const actions = useWorkspaceActions(workspaceId)

  const [search, setSearch] = useState('')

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
        {actions.manages && <NewCollectionButton workspaceId={workspaceId} />}
      </div>

      {collections.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <p className="text-xs text-muted-foreground">{t('workspace.noCollections')}</p>
          {actions.manages && <NewCollectionButton workspaceId={workspaceId} />}
        </div>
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

      {actions.overlays}
    </div>
  )
}
