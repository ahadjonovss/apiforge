import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Loader2, Save, Trash2, Users } from 'lucide-react'
import type { MessageKey } from '@/core/i18n/messages/uz'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { IconColorPicker } from '@/shared/ui/icon-color-picker'
import { TextField } from '@/shared/ui/text-field'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { ScriptEditor } from '@/features/request/presentation/script-editor'
import { workspaceSchema, type WorkspaceValues } from '../application/schemas'
import type { Workspace } from '../domain/workspace'
import { useWorkspaceActions } from './use-workspace-actions'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

const NAV: { id: string; label: MessageKey }[] = [
  { id: 'basics', label: 'workspace.settingsBasics' },
  { id: 'script', label: 'workspace.scriptTitle' },
  { id: 'members', label: 'workspace.settingsMembers' },
]

function Section({
  id,
  title,
  description,
  flush = false,
  children,
}: {
  id: string
  title: string
  description?: string
  flush?: boolean
  children: React.ReactNode
}) {
  return (
    <section
      id={id}
      className="scroll-mt-28 rounded-lg border border-border bg-card px-5 py-5 shadow-sm sm:px-6"
    >
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
      <div className={cn('mt-4', flush ? '-mx-5 sm:-mx-6' : 'flex flex-col gap-4')}>
        {children}
      </div>
    </section>
  )
}

function Toolbar({
  workspaceId,
  name,
  children,
}: {
  workspaceId: string
  name?: string
  children?: React.ReactNode
}) {
  const t = useT()

  return (
    <div className="sticky top-0 z-10 -mx-4 mb-6 border-b border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <Link
            to="/workspace/$workspaceId"
            params={{ workspaceId }}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            {name ?? t('workspaces.backHome')}
          </Link>
          <h1 className="truncate text-base font-semibold">{t('workspace.settingsTitle')}</h1>
        </div>
        {children}
      </div>
    </div>
  )
}

function ScriptSection({ workspace }: { workspace: Workspace }) {
  const t = useT()
  const pending = useWorkspacesStore((state) => state.pending)
  const saveScript = useWorkspacesStore((state) => state.saveScript)

  const [draft, setDraft] = useState(workspace.script)

  useEffect(() => {
    setDraft(workspace.script)
  }, [workspace.id, workspace.script])

  const dirty = draft !== workspace.script

  return (
    <Section id="script" title={t('workspace.scriptTitle')} description={t('workspace.scriptHint')}>
      <div className="-mx-5 overflow-hidden border-y border-border sm:-mx-6">
        <ScriptEditor value={draft} onChange={setDraft} />
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          loading={pending}
          disabled={pending || !dirty}
          onClick={() => void saveScript(workspace.id, draft)}
        >
          {t('common.save')}
        </Button>
        {dirty && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setDraft(workspace.script)}
          >
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </Section>
  )
}

function SettingsForm({
  workspaceId,
  workspace,
}: {
  workspaceId: string
  workspace: Workspace
}) {
  const t = useT()
  const navigate = useNavigate()
  const actions = useWorkspaceActions(workspaceId)
  const { ask, dialog } = useConfirm()
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const updateWorkspace = useWorkspacesStore((state) => state.updateWorkspace)
  const removeWorkspace = useWorkspacesStore((state) => state.removeWorkspace)

  const back = () => navigate({ to: '/workspace/$workspaceId', params: { workspaceId } })

  const jump = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<WorkspaceValues>({
    resolver: zodResolver(workspaceSchema),
    values: {
      name: workspace.name,
      description: workspace.description,
      icon: workspace.icon,
      color: workspace.color,
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    if (await updateWorkspace(workspaceId, values)) void back()
  })

  const drop = () =>
    ask({
      title: t('confirm.deleteWorkspace', { name: workspace.name }),
      description: t('confirm.deleteWorkspaceHint'),
      requireText: workspace.name,
      onConfirm: async () => {
        if (await removeWorkspace(workspaceId)) void navigate({ to: '/workspaces' })
      },
    })

  return (
    <form onSubmit={onSubmit}>
      <Toolbar workspaceId={workspaceId} name={workspace.name}>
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
            title={t('workspace.settingsBasics')}
            description={t('workspace.settingsBasicsHint')}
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
          </Section>

          <ScriptSection workspace={workspace} />

          <Section
            id="members"
            title={t('workspace.settingsMembers')}
            description={t('workspace.settingsMembersHint')}
          >
            <Link
              to="/workspace/$workspaceId/members"
              params={{ workspaceId }}
              className="inline-flex w-fit items-center gap-2 rounded-md border border-border px-3 py-2 text-xs transition hover:bg-accent"
            >
              <Users className="size-3.5 text-muted-foreground" />
              {t('workspace.settingsMembersLink')}
            </Link>
          </Section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-destructive/40 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-destructive">
                {t('workspace.dangerZone')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {actions.owner ? t('workspace.deleteHint') : t('workspace.deleteOwnerOnly')}
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={!actions.owner}
              onClick={() => drop()}
            >
              <Trash2 className="size-3.5" />
              {t('workspace.delete')}
            </Button>
          </section>

          <DataErrorNote error={error} />
        </div>
      </div>

      {dialog}
    </form>
  )
}

export function WorkspaceSettingsPage({ workspaceId }: { workspaceId: string }) {
  const current = useWorkspacesStore((state) => state.current)
  const loading = useWorkspacesStore((state) => state.loading)
  const error = useWorkspacesStore((state) => state.error)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)
  const actions = useWorkspaceActions(workspaceId)
  const t = useT()

  useEffect(() => {
    void openWorkspace(workspaceId)
  }, [workspaceId, openWorkspace])

  const workspace = current?.id === workspaceId ? current : null

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="px-4 pb-6 sm:px-6 lg:px-8">
        {workspace && actions.manages ? (
          <SettingsForm key={workspace.id} workspaceId={workspaceId} workspace={workspace} />
        ) : (
          <>
            <Toolbar workspaceId={workspaceId} name={workspace?.name} />
            <div className="mx-auto max-w-5xl">
              {workspace ? (
                <p className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  {t('workspace.noAccess')}
                </p>
              ) : loading ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <DataErrorNote error={error} />
              )}
            </div>
          </>
        )}
        {actions.overlays}
      </div>
    </div>
  )
}
