import { Link } from '@tanstack/react-router'
import { Lock } from 'lucide-react'
import { EntityTile } from '@/shared/ui/entity-tile'
import { entityTone } from '@/shared/ui/entity-tone'
import type { ApiCollection } from '@/features/collections/domain/collection'
import { cn } from '@/core/lib/cn'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionCard({
  workspaceId,
  collection,
  endpoints,
}: {
  workspaceId: string
  collection: ApiCollection
  endpoints: number | undefined
}) {
  const t = useT()

  return (
    <article className="rounded-xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm">
      <Link
        to="/workspace/$workspaceId/collection/$collectionId"
        params={{ workspaceId, collectionId: collection.id }}
        className="flex flex-col gap-3"
      >
        <div className="flex items-start gap-3">
          <EntityTile icon={collection.icon} color={collection.color} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{collection.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {collection.description || t('workspaces.noDescription')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {endpoints !== undefined && (
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-medium',
                entityTone(collection.color).soft,
              )}
            >
              {t('workspace.endpointCount', { count: endpoints })}
            </span>
          )}
          {collection.visibility === 'restricted' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              <Lock className="size-2.5" />
              {t('collection.restricted')}
            </span>
          )}
          {collection.labels.map((label) => (
            <span
              key={label}
              className="truncate rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
            >
              {label}
            </span>
          ))}
        </div>
      </Link>
    </article>
  )
}
