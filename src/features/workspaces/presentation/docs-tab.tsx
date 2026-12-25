import { Link } from '@tanstack/react-router'
import { EntityTile } from '@/shared/ui/entity-tile'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { useT } from '@/app/providers/i18n-provider'

function snippet(docs: string): string {
  return docs
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function DocsTab({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const collections = useCollectionsStore((state) => state.collections)

  if (collections.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">
        {t('workspace.noCollections')}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">{t('docs.workspaceHint')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {collections.map((item) => {
          const text = snippet(item.docs)
          return (
            <Link
              key={item.id}
              to="/workspace/$workspaceId/collection/$collectionId"
              params={{ workspaceId, collectionId: item.id }}
              className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 transition hover:border-primary/50"
            >
              <div className="flex items-center gap-3">
                <EntityTile icon={item.icon} color={item.color} size="md" />
                <p className="truncate text-sm font-semibold">{item.name}</p>
              </div>
              <p className="line-clamp-3 text-xs text-muted-foreground">
                {text || t('collection.docsEmpty')}
              </p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
