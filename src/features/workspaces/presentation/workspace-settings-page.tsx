import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Loader2, Save, Trash2 } from 'lucide-react'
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

function Section({
  title,
  description,
  tone = 'default',
  children,
}: {
  title: string
  description?: string
  tone?: 'default' | 'danger'
  children: React.ReactNode
}) {
  return (
    <section
      className={
        tone === 'danger'
          ? 'rounded-lg border border-destructive/40 bg-card p-5'
          : 'rounded-lg border border-border bg-card p-5'
      }
    >
      <h2 className={tone === 'danger' ? 'text-sm font-semibold text-destructive' : 'text-sm font-semibold'}>
        {title}
      </h2>
      {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      <div className="mt-4 flex flex-col gap-3">{children}</div>
    </section>
  )
}

function ScriptSection({ workspace, canEdit }: { workspace: Workspace; canEdit: boolean }) {
  const t = useT()
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const saveScript = useWorkspacesStore((state) => state.saveScript)

  const [draft, setDraft] = useState(workspace.script)

  useEffect(() => {
    setDraft(workspace.script)
  }, [workspace.id, workspace.script])

  const dirty = draft !== workspace.script

  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-sm font-semibold">{t('workspace.scriptTitle')}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{t('workspace.scriptHint')}</p>

      {canEdit ? (
        <>
          <div className="-mx-5 mt-2">
            <ScriptEditor value={draft} onChange={setDraft} />
          </div>

          <DataErrorNote error={error} />

          <div className="mt-2 flex items-center gap-2">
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
              <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(workspace.script)}>
                {t('common.cancel')}
              </Button>
            )}
          </div>
        </>
      ) : (
        <div className="mt-4 flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">{t('workspace.scriptReadOnly')}</p>
          <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted p-3 font-mono text-[11px]">
            {workspace.script.trim() || t('workspace.scriptEmpty')}
          </pre>
        </div>
      )}
    </section>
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

  return (
    <>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Section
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
        </Section>

        <ScriptSection workspace={workspace} canEdit />

        <Section
          title={t('workspace.settingsMembers')}
          description={t('workspace.settingsMembersHint')}
        >
          <Link
            to="/workspace/$workspaceId/members"
            params={{ workspaceId }}
            className="w-fit text-xs text-primary hover:underline"
          >
            {t('workspace.settingsMembersLink')}
          </Link>
        </Section>

        <Section
          tone="danger"
          title={t('workspace.dangerZone')}
          description={t('workspace.dangerHint')}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-xs text-muted-foreground">
              {actions.owner ? t('workspace.deleteHint') : t('workspace.deleteOwnerOnly')}
            </p>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={!actions.owner}
              onClick={() =>
                ask({
                  title: t('confirm.deleteWorkspace', { name: workspace.name }),
                  description: t('confirm.deleteWorkspaceHint'),
                  requireText: workspace.name,
                  onConfirm: async () => {
                    if (await removeWorkspace(workspaceId)) void navigate({ to: '/workspaces' })
                  },
                })
              }
            >
              <Trash2 className="size-3.5" />
              {t('workspace.delete')}
            </Button>
          </div>
        </Section>

        <DataErrorNote error={error} />

        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-background/95 py-3 backdrop-blur">
          <Button variant="ghost" size="sm" type="button" onClick={() => void back()}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" size="sm" loading={pending}>
            <Save className="size-3.5" />
            {t('common.save')}
          </Button>
        </div>
      </form>
      {dialog}
    </>
  )
}

export function WorkspaceSettingsPage({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const current = useWorkspacesStore((state) => state.current)
  const loading = useWorkspacesStore((state) => state.loading)
  const error = useWorkspacesStore((state) => state.error)
  const openWorkspace = useWorkspacesStore((state) => state.openWorkspace)
  const actions = useWorkspaceActions(workspaceId)

  useEffect(() => {
    void openWorkspace(workspaceId)
  }, [workspaceId, openWorkspace])

  const workspace = current?.id === workspaceId ? current : null

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/workspace/$workspaceId"
            params={{ workspaceId }}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            {workspace?.name ?? t('workspaces.backHome')}
          </Link>
          <h1 className="text-sm font-semibold">{t('workspace.settingsTitle')}</h1>
        </div>

        {workspace && actions.manages ? (
          <SettingsForm key={workspace.id} workspaceId={workspaceId} workspace={workspace} />
        ) : workspace ? (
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
        {actions.overlays}
      </div>
    </div>
  )
}
