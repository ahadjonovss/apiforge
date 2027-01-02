import { Link } from '@tanstack/react-router'
import { Settings } from 'lucide-react'
import { EntityTile } from '@/shared/ui/entity-tile'
import { entityTone } from '@/shared/ui/entity-tone'
import type { ApiCollection } from '@/features/collections/domain/collection'
import { collectionAppearance } from '@/features/collections/domain/label'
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
  const appearance = collectionAppearance(collection)
  const tone = entityTone(appearance.color)

  return (
    <article
      className={cn(
        'relative rounded-xl border bg-card p-4 transition hover:shadow-sm',
        tone.border,
      )}
    >
      <Link
        to="/workspace/$workspaceId/collection/$collectionId/settings"
        params={{ workspaceId, collectionId: collection.id }}
        aria-label={t('collection.settings')}
        title={t('collection.settings')}
        className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
      >
        <Settings className="size-4" />
      </Link>
      <Link
        to="/workspace/$workspaceId/collection/$collectionId"
        params={{ workspaceId, collectionId: collection.id }}
        className="flex flex-col gap-3"
      >
        <div className="flex items-start gap-3 pr-8">
          <EntityTile icon={appearance.icon} color={appearance.color} size="md" />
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
                tone.soft,
              )}
            >
              {t('workspace.endpointCount', { count: endpoints })}
            </span>
          )}
          {collection.labels.map((label) => (
            <span
              key={label}
              className="truncate rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
            >
              {t(`collection.label.${label}`)}
            </span>
          ))}
        </div>
      </Link>
    </article>
  )
}
