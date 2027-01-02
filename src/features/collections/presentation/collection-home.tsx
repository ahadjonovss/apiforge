import { useEffect, useState } from 'react'
import { Check, Clock, FileText, FolderOpen, Globe, KeyRound, Pencil, Settings, X, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { formatDate } from '@/core/lib/format'
import { EntityTile } from '@/shared/ui/entity-tile'
import { entityTone } from '@/shared/ui/entity-tone'
import { Button } from '@/shared/ui/button'
import { Markdown } from '@/shared/ui/markdown'
import { MarkdownEditor } from '@/shared/ui/markdown-editor'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import type { ApiCollection } from '../domain/collection'
import { CollectionAccessPanel } from './collection-access-panel'
import { useCollectionsStore } from './collections-store'
import { collectionAppearance } from '../domain/label'
import { useT } from '@/app/providers/i18n-provider'

const TEMPLATE = `# Kirish

Bu to'plam nima uchun kerakligini yozing.

## Autentifikatsiya

Qanday token olinadi va qayerda ishlatiladi.

## Muhitlar

| Nom | Base URL |
| --- | --- |
| dev | https://… |
| prod | https://… |
`

export function CollectionHome({
  workspaceId,
  collection,
  onOpenSettings,
}: {
  workspaceId: string
  collection: ApiCollection
  onOpenSettings: () => void
}) {
  const t = useT()
  const endpoints = useCollectionsStore((state) => state.endpoints)
  const folders = useCollectionsStore((state) => state.folders)
  const pending = useCollectionsStore((state) => state.pending)
  const error = useCollectionsStore((state) => state.error)
  const updateSettings = useCollectionsStore((state) => state.updateSettings)

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(collection.docs)

  useEffect(() => {
    setDraft(collection.docs)
  }, [collection.docs, collection.id])

  const save = async () => {
    if (await updateSettings(workspaceId, collection.id, { docs: draft })) setEditing(false)
  }

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <EntityTile {...collectionAppearance(collection)} size="xl" />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{collection.name}</h1>
              <p className="mt-1 text-xs text-muted-foreground">
                {collection.description || t('workspaces.noDescription')}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono',
                    entityTone(collection.color).soft,
                  )}
                >
                  <Globe className="size-3" />
                  {collection.baseUrl || t('collection.baseUrlUnset')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                  <KeyRound className="size-3 text-muted-foreground" />
                  Auth: {collection.auth.mode}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                  <Clock className="size-3 text-muted-foreground" />
                  {t('collection.updatedAt')} {formatDate(collection.updatedAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {editing ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDraft(collection.docs)
                    setEditing(false)
                  }}
                >
                  <X className="size-3.5" />
                  {t('common.cancel')}
                </Button>
                <Button size="sm" loading={pending} onClick={() => void save()}>
                  <Check className="size-3.5" />
                  {t('common.save')}
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" onClick={onOpenSettings}>
                  <Settings className="size-3.5" />
                  {t('collection.settings')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" />
                  {t('common.edit')}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              { icon: Zap, color: 'amber', label: t('stat.requests'), value: endpoints.length },
              { icon: FolderOpen, color: 'violet', label: t('collection.statFolders'), value: folders.length },
              { icon: Globe, color: 'blue', label: t('collection.statVariables'), value: collection.variables.length },
              { icon: KeyRound, color: 'emerald', label: t('collection.statHeaders'), value: collection.headers.length },
            ] satisfies { icon: LucideIcon; color: string; label: string; value: number }[]
          ).map((stat) => (
            <div
              key={stat.label}
              className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
            >
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-lg',
                  entityTone(stat.color).soft,
                )}
              >
                <stat.icon className="size-4" />
              </span>
              <div>
                <p className="text-xl font-semibold leading-none">{stat.value}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        <DataErrorNote error={error} />

        <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0">
        {editing ? (
          <div className="flex flex-col gap-2">
            <MarkdownEditor value={draft} onChange={setDraft} minHeight="340px" />
            {!draft.trim() && (
              <button
                type="button"
                onClick={() => setDraft(TEMPLATE)}
                className="w-fit text-[11px] text-primary hover:underline"
              >
                {t('collection.template')}
              </button>
            )}
          </div>
        ) : collection.docs.trim() ? (
          <section className="rounded-xl border border-border bg-card p-5">
            <Markdown source={collection.docs} />
          </section>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border p-10 text-center">
            <FileText className="size-7 text-muted-foreground/40" />
            <div>
              <p className="text-sm font-medium">{t('collection.docsEmpty')}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('collection.docsEmptyHint')}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" />
              {t('collection.startWriting')}
            </Button>
          </div>
        )}
          </div>
          <CollectionAccessPanel workspaceId={workspaceId} collection={collection} />
        </div>
      </div>
    </div>
  )
}
