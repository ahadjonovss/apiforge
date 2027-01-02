import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Loader2, Save, Trash2 } from 'lucide-react'
import type { KeyValue } from '@/core/domain/http'
import type { MessageKey } from '@/core/i18n/messages/uz'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { TextField } from '@/shared/ui/text-field'
import { IconColorPicker } from '@/shared/ui/icon-color-picker'
import { KeyValueEditor } from '@/shared/ui/key-value-editor'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { useAuthStore } from '@/features/auth'
import { canManageCollections, useWorkspacesStore } from '@/features/workspaces'
import type { AuthConfig, AuthMode } from '@/features/request/domain/request'
import { AuthFields } from '@/features/request/presentation/auth-fields'
import { EnvironmentsSection } from '@/features/environments'
import {
  collectionSettingsSchema,
  type CollectionSettingsValues,
} from '../application/schemas'
import type { ApiCollection } from '../domain/collection'
import { LABEL_COLORS, LABEL_ICONS, type CollectionLabel } from '../domain/label'
import { LabelPicker } from './label-picker'
import { useCollectionsStore } from './collections-store'
import { useT } from '@/app/providers/i18n-provider'

const AUTH_MODES: AuthMode[] = ['none', 'bearer', 'basic', 'apiKey']

const NAV: { id: string; label: MessageKey }[] = [
  { id: 'basics', label: 'collection.settingsBasics' },
  { id: 'auth', label: 'collection.settingsAuth' },
  { id: 'variables', label: 'collection.variables' },
  { id: 'headers', label: 'collection.commonHeaders' },
  { id: 'environments', label: 'environment.section' },
]

function Section({
  id,
  title,
  description,
  count,
  flush = false,
  children,
}: {
  id: string
  title: string
  description?: string
  count?: number
  flush?: boolean
  children: React.ReactNode
}) {
  return (
    <section
      id={id}
      className="scroll-mt-28 rounded-lg border border-border bg-card px-5 py-5 shadow-sm sm:px-6"
    >
      <div className="flex items-baseline gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {count !== undefined && count > 0 && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {count}
          </span>
        )}
      </div>
      {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
      <div className={cn('mt-4', flush ? '-mx-5 sm:-mx-6' : 'flex flex-col gap-4')}>
        {children}
      </div>
    </section>
  )
}

function Table({
  empty,
  children,
}: {
  empty: string | null
  children: React.ReactNode
}) {
  return (
    <>
      {empty && <p className="px-5 pb-3 text-xs text-muted-foreground sm:px-6">{empty}</p>}
      <div className="border-y border-border">{children}</div>
    </>
  )
}

function Toolbar({
  workspaceId,
  collectionId,
  name,
  children,
}: {
  workspaceId: string
  collectionId: string
  name?: string
  children?: React.ReactNode
}) {
  const t = useT()

  return (
    <div className="sticky top-0 z-10 -mx-4 mb-6 border-b border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <Link
            to="/workspace/$workspaceId/collection/$collectionId"
            params={{ workspaceId, collectionId }}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            {name ?? t('collection.backToCollection')}
          </Link>
          <h1 className="truncate text-base font-semibold">{t('collection.settingsTitle')}</h1>
        </div>
        {children}
      </div>
    </div>
  )
}

function SettingsForm({
  workspaceId,
  collection,
}: {
  workspaceId: string
  collection: ApiCollection
}) {
  const t = useT()
  const navigate = useNavigate()
  const pending = useCollectionsStore((state) => state.pending)
  const error = useCollectionsStore((state) => state.error)
  const updateSettings = useCollectionsStore((state) => state.updateSettings)
  const removeCollection = useCollectionsStore((state) => state.removeCollection)

  const { ask, dialog } = useConfirm()
  const user = useAuthStore((state) => state.user)
  const members = useWorkspacesStore((state) => state.members)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)
  const manages = canManageCollections(members, user?.id ?? null)

  useEffect(() => {
    void openWorkspace(workspaceId)
  }, [workspaceId, openWorkspace])

  const [label, setLabel] = useState<CollectionLabel | null>(collection.labels[0] ?? null)
  const [headers, setHeaders] = useState<KeyValue[]>(collection.headers)
  const [auth, setAuth] = useState<AuthConfig>(collection.auth)
  const [variables, setVariables] = useState<KeyValue[]>(() =>
    collection.variables.map((variable) => ({
      id: variable.id,
      key: variable.key,
      value: variable.value,
      enabled: variable.enabled,
    })),
  )

  const filledVariables = variables.filter((row) => row.key.trim() !== '').length
  const filledHeaders = headers.filter((row) => row.key.trim() !== '').length

  const back = () =>
    navigate({
      to: '/workspace/$workspaceId/collection/$collectionId',
      params: { workspaceId, collectionId: collection.id },
    })

  const drop = () =>
    ask({
      title: t('confirm.deleteCollection', { name: collection.name }),
      description: t('confirm.deleteCollectionHint'),
      confirmLabel: t('collection.delete'),
      onConfirm: async () => {
        const removed = await removeCollection(workspaceId, collection.id)
        if (removed) await navigate({ to: '/workspace/$workspaceId', params: { workspaceId } })
        return removed
      },
    })

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CollectionSettingsValues>({
    resolver: zodResolver(collectionSettingsSchema),
    values: {
      name: collection.name,
      description: collection.description,
      baseUrl: collection.baseUrl,
      icon: collection.icon,
      color: collection.color,
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    const saved = await updateSettings(workspaceId, collection.id, {
      name: values.name,
      description: values.description,
      labels: label ? [label] : [],
      baseUrl: values.baseUrl,
      icon: values.icon,
      color: values.color,
      headers: headers.filter((row) => row.key.trim() !== ''),
      auth,
      variables: variables
        .filter((row) => row.key.trim() !== '')
        .map((row) => ({
          id: row.id,
          key: row.key,
          value: row.value,
          enabled: row.enabled,
          secret: false,
        })),
    })
    if (saved) void back()
  })

  const jump = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <form onSubmit={onSubmit}>
      <Toolbar workspaceId={workspaceId} collectionId={collection.id} name={collection.name}>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" type="button" onClick={() => void back()}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" size="sm" loading={pending}>
            <Save className="size-3.5" />
            {t('common.save')}
          </Button>
        </div>
      </Toolbar>

      <div className="mx-auto flex max-w-5xl gap-8">
        <nav className="sticky top-24 hidden h-fit w-44 shrink-0 flex-col gap-0.5 lg:flex">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => jump(item.id)}
              className="rounded-md px-2.5 py-1.5 text-left text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              {t(item.label)}
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-4 pb-10">
          <Section
            id="basics"
            title={t('collection.settingsBasics')}
            description={t('collection.settingsHint')}
          >
            <IconColorPicker
              value={{ icon: watch('icon'), color: watch('color') }}
              onChange={(next) => {
                setValue('icon', next.icon, { shouldDirty: true })
                setValue('color', next.color, { shouldDirty: true })
              }}
              name={watch('name')}
              description={watch('description')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t('common.name')}
                error={t(errors.name?.message as never)}
                {...register('name')}
              />
              <TextField
                label={t('common.description')}
                error={t(errors.description?.message as never)}
                {...register('description')}
              />
            </div>
            <LabelPicker
              value={label}
              onChange={(next) => {
                setLabel(next)
                if (next) {
                  setValue('icon', LABEL_ICONS[next], { shouldDirty: true })
                  setValue('color', LABEL_COLORS[next], { shouldDirty: true })
                }
              }}
            />
            <TextField
              label={t('collection.baseUrl')}
              placeholder="https://api.example.com · {{gateway}}"
              hint={t('collection.baseUrlHint')}
              error={t(errors.baseUrl?.message as never)}
              {...register('baseUrl')}
            />
          </Section>

          <Section
            id="auth"
            title={t('collection.settingsAuth')}
            description={t('collection.settingsAuthHint')}
          >
            <AuthFields value={auth} modes={AUTH_MODES} onChange={setAuth} />
          </Section>

          <Section
            id="variables"
            title={t('collection.variables')}
            description={t('collection.variablesHint')}
            count={filledVariables}
            flush
          >
            <Table empty={filledVariables === 0 ? t('collection.variablesEmpty') : null}>
              <KeyValueEditor
                rows={variables}
                onChange={setVariables}
                keyPlaceholder={t('kv.name')}
                valuePlaceholder={t('kv.valueLabel')}
              />
            </Table>
          </Section>

          <Section
            id="headers"
            title={t('collection.commonHeaders')}
            description={t('collection.commonHeadersHint')}
            count={filledHeaders}
            flush
          >
            <Table empty={filledHeaders === 0 ? t('collection.commonHeadersEmpty') : null}>
              <KeyValueEditor rows={headers} onChange={setHeaders} />
            </Table>
          </Section>

          <div id="environments" className="scroll-mt-28">
            <EnvironmentsSection workspaceId={workspaceId} />
          </div>

          {manages && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-destructive/40 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-destructive">
                  {t('collection.dangerZone')}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('collection.dangerHint')}
                </p>
              </div>
              <Button variant="destructive" size="sm" onClick={() => drop()}>
                <Trash2 className="size-3.5" />
                {t('collection.delete')}
              </Button>
            </section>
          )}

          <DataErrorNote error={error} />
        </div>
      </div>

      {dialog}
    </form>
  )
}

export function CollectionSettingsPage({
  workspaceId,
  collectionId,
}: {
  workspaceId: string
  collectionId: string
}) {
  const current = useCollectionsStore((state) => state.current)
  const loading = useCollectionsStore((state) => state.loading)
  const error = useCollectionsStore((state) => state.error)
  const openCollection = useCollectionsStore((state) => state.openCollection)

  useEffect(() => {
    void openCollection(workspaceId, collectionId)
  }, [workspaceId, collectionId, openCollection])

  const collection = current?.id === collectionId ? current : null

  return (
    <div className="h-full overflow-auto">
      <div className="px-4 pb-6 sm:px-6 lg:px-8">
        {collection ? (
          <SettingsForm key={collection.id} workspaceId={workspaceId} collection={collection} />
        ) : (
          <>
            <Toolbar workspaceId={workspaceId} collectionId={collectionId} />
            <div className="mx-auto max-w-5xl">
              {loading ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <DataErrorNote error={error} />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
