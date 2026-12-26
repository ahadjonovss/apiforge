import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { collectLabels, matchesLabels } from '@/features/collections/domain/label'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { CollectionCard } from './collection-card'
import { NewCollectionButton } from './new-collection-button'
import { useWorkspaceActions } from './use-workspace-actions'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionsTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const collections = useCollectionsStore((state) => state.collections)
  const endpointCounts = useCollectionsStore((state) => state.endpointCounts)
  const actions = useWorkspaceActions(workspaceId)

  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  const labels = useMemo(() => collectLabels(collections), [collections])
  const active = useMemo(
    () => selected.filter((label) => labels.includes(label)),
    [selected, labels],
  )

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return collections.filter(
      (item) =>
        matchesLabels(item.labels, active) &&
        (!needle || `${item.name} ${item.description}`.toLowerCase().includes(needle)),
    )
  }, [collections, search, active])

  const toggle = (label: string) =>
    setSelected((current) =>
      current.includes(label) ? current.filter((item) => item !== label) : [...current, label],
    )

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

      {labels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelected([])}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] transition',
              active.length === 0
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            {t('collections.allLabels')}
          </button>
          {labels.map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={active.includes(label)}
              onClick={() => toggle(label)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] transition',
                active.includes(label)
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {collections.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <p className="text-xs text-muted-foreground">{t('workspace.noCollections')}</p>
          {actions.manages && <NewCollectionButton workspaceId={workspaceId} />}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">
          {t('collections.noLabelMatch')}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <CollectionCard
              key={item.id}
              workspaceId={workspaceId}
              collection={item}
              endpoints={endpointCounts[item.id]}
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
