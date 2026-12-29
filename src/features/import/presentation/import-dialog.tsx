import { useMemo, useRef, useState, type DragEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, FileJson, Layers, Trash2, Upload } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { Modal } from '@/shared/ui/modal'
import { TextField } from '@/shared/ui/text-field'
import { useEnvironmentsStore } from '@/features/environments'
import { importService } from '../composition'
import { isValidBaseUrl, type BaseUrlPrompt } from '../application/base-url-prompts'
import type { ImportBundle, ImportProgress } from '../application/import-service'
import type { ConflictChoice, ImportWarning } from '../domain/import-plan'
import type { ExistingEnvironment } from '../domain/import-sink'
import { useT } from '@/app/providers/i18n-provider'

interface Props {
  workspaceId: string
  open: boolean
  onClose: () => void
  onImported: () => void
}

const EMPTY: ImportBundle = { collections: [], environments: [], failures: [] }

function Warnings({ warnings }: { warnings: ImportWarning[] }) {
  const t = useT()
  if (warnings.length === 0) return null

  return (
    <div className="mt-2 rounded-md border border-status-redirect/40 bg-status-redirect/10 p-2.5">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-3.5 shrink-0 text-status-redirect" />
        <p className="text-[11px] font-medium text-status-redirect">{t('import.warnings')}</p>
      </div>
      <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
        {warnings.map((warning, index) => (
          <li key={`${warning.key}:${index}`} className="text-[11px] text-muted-foreground">
            {t(warning.key as never, warning.params)}
          </li>
        ))}
      </ul>
    </div>
  )
}

interface BaseUrlFieldProps {
  prompt: BaseUrlPrompt
  value: string
  onChange: (value: string) => void
}

function BaseUrlField({ prompt, value, onChange }: BaseUrlFieldProps) {
  const t = useT()
  const invalid = value.trim() !== '' && !isValidBaseUrl(value)

  return (
    <div className="mt-2 rounded-md border border-status-redirect/40 bg-status-redirect/10 p-2.5">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-3.5 shrink-0 text-status-redirect" />
        <p className="text-[11px] font-medium text-status-redirect">{t('import.baseUrl.title')}</p>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {prompt.reason === 'missing'
          ? t('import.baseUrl.missing', { variable: prompt.variable })
          : t('import.baseUrl.placeholder', { variable: prompt.variable, value: prompt.value })}
      </p>
      <div className="mt-2 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="Base URL"
            value={value}
            placeholder="https://api.example.uz"
            error={invalid ? t('validation.baseUrlInvalid') : undefined}
            hint={t('import.baseUrl.hint')}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-5"
          disabled={value === ''}
          onClick={() => onChange('')}
        >
          {t('import.baseUrl.skip')}
        </Button>
      </div>
    </div>
  )
}

export function ImportDialog({ workspaceId, open, onClose, onImported }: Props) {
  const t = useT()
  const navigate = useNavigate()
  const fileInput = useRef<HTMLInputElement>(null)

  const [bundle, setBundle] = useState<ImportBundle>(EMPTY)
  const [conflicts, setConflicts] = useState<Record<string, ExistingEnvironment>>({})
  const [choices, setChoices] = useState<Record<string, ConflictChoice>>({})
  const [baseUrls, setBaseUrls] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [reading, setReading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState<ImportProgress | null>(null)

  const hasContent = bundle.collections.length > 0 || bundle.environments.length > 0
  const prompts = useMemo(() => importService.baseUrlPrompts(bundle), [bundle])
  const hasInvalidBaseUrl = prompts.some((prompt) => {
    const value = (baseUrls[prompt.index] ?? '').trim()
    return value !== '' && !isValidBaseUrl(value)
  })

  const reset = () => {
    setBundle(EMPTY)
    setConflicts({})
    setChoices({})
    setBaseUrls({})
    setError(null)
    setPending(false)
    setReading(false)
    setDragging(false)
    setProgress(null)
  }

  const close = () => {
    reset()
    onClose()
  }

  const read = async (files: File[]) => {
    if (files.length === 0) return
    setError(null)
    setReading(true)
    try {
      const sources = await Promise.all(
        files.map(async (file) => ({ name: file.name, text: await file.text() })),
      )
      const added = await importService.read(sources)
      const merged: ImportBundle = {
        collections: [...bundle.collections, ...added.collections],
        environments: [...bundle.environments, ...added.environments],
        failures: added.failures,
      }
      setBundle(merged)

      const found = await importService
        .conflicts(
          workspaceId,
          merged.environments.map((item) => item.environment),
        )
        .catch(() => ({}))
      setConflicts(found)
      setChoices((current) => {
        const next: Record<string, ConflictChoice> = {}
        for (const id of Object.keys(found)) next[id] = current[id] ?? 'both'
        return next
      })
    } catch {
      setError(t('import.readFailed'))
    } finally {
      setReading(false)
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    void read(Array.from(event.dataTransfer.files))
  }

  const apply = async () => {
    if (!hasContent || hasInvalidBaseUrl) return
    setPending(true)
    setError(null)
    try {
      const outcome = await importService.apply(workspaceId, bundle, {
        choices,
        baseUrls,
        onProgress: setProgress,
      })
      if (outcome.environments.created + outcome.environments.overwritten > 0) {
        void useEnvironmentsStore.getState().load(workspaceId)
      }
      onImported()
      const collectionId = outcome.collectionId
      reset()
      onClose()
      if (collectionId) {
        void navigate({
          to: '/workspace/$workspaceId/collection/$collectionId',
          params: { workspaceId, collectionId },
        })
      }
    } catch (failure) {
      setPending(false)
      setError(failure instanceof Error ? failure.message : t('import.failed'))
    }
  }

  return (
    <Modal open={open} size="lg" title={t('import.title')} description={t('import.hint')} onClose={close}>
      <div className="flex max-h-[70vh] flex-col gap-3 overflow-auto">
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            void read(Array.from(event.target.files ?? []))
            event.target.value = ''
          }}
        />

        <div
          onDragEnter={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
          }}
          onDrop={onDrop}
          className={cn(
            'flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-6 text-center transition',
            dragging ? 'border-primary bg-primary/10' : 'border-border bg-card',
          )}
        >
          <Upload className={cn('size-5', dragging ? 'text-primary' : 'text-muted-foreground')} />
          <p className="text-xs font-medium">
            {dragging ? t('import.dropActive') : t('import.drop')}
          </p>
          <p className="text-[11px] text-muted-foreground">{t('import.dropHint')}</p>
          <Button
            variant="outline"
            size="sm"
            loading={reading}
            onClick={() => fileInput.current?.click()}
          >
            {hasContent ? t('import.pickMore') : t('import.pickFile')}
          </Button>
        </div>

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
            <p className="text-[11px] text-destructive">{error}</p>
          </div>
        )}

        {bundle.failures.map((failure, index) => (
          <div
            key={`${failure.fileName}:${index}`}
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2"
          >
            <p className="text-[11px] text-destructive">
              <span className="font-medium">{failure.fileName}</span>: {t(failure.error as never)}
            </p>
          </div>
        ))}

        {bundle.collections.map(({ fileName, plan }, index) => (
          <div key={`${fileName}:${index}`} className="rounded-md border border-border p-3">
            <div className="flex items-start gap-2">
              <FileJson className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium">{plan.collection.name}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {t('import.summary', {
                    folders: plan.folders.length,
                    endpoints: plan.endpoints.length,
                    variables: plan.collection.variables.length,
                  })}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {plan.stats.preScripts + plan.stats.postScripts > 0
                    ? t('import.scripts', {
                        total: plan.stats.preScripts + plan.stats.postScripts,
                        pre: plan.stats.preScripts,
                        post: plan.stats.postScripts,
                        endpoints: plan.stats.endpointsWithScripts,
                      })
                    : t('import.noScripts')}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{fileName}</p>
              </div>
            </div>
            {prompts
              .filter((prompt) => prompt.index === index)
              .map((prompt) => (
                <BaseUrlField
                  key={prompt.variable}
                  prompt={prompt}
                  value={baseUrls[index] ?? ''}
                  onChange={(value) => setBaseUrls((current) => ({ ...current, [index]: value }))}
                />
              ))}
            <Warnings warnings={plan.warnings} />
          </div>
        ))}

        {bundle.environments.map(({ fileName, environment }, index) => {
          const conflict = conflicts[environment.id]
          return (
            <div key={`${fileName}:${index}`} className="rounded-md border border-border p-3">
              <div className="flex items-start gap-2">
                <Layers className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{environment.name}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {t('import.envSummary', { variables: environment.variables.length })}
                    {environment.scope === 'globals' ? ` · ${t('import.envGlobals')}` : ''}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{fileName}</p>
                </div>
              </div>

              {conflict && (
                <div className="mt-2 flex flex-col gap-1">
                  <label className="text-[11px] text-status-redirect">
                    {t('import.envConflict', { name: conflict.name })}
                  </label>
                  <select
                    value={choices[environment.id] ?? 'both'}
                    onChange={(event) =>
                      setChoices((current) => ({
                        ...current,
                        [environment.id]: event.target.value as ConflictChoice,
                      }))
                    }
                    className="rounded-md border border-border bg-card px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="both">{t('import.envKeepBoth')}</option>
                    <option value="overwrite">{t('import.envOverwrite')}</option>
                  </select>
                </div>
              )}

              <Warnings warnings={environment.warnings} />
            </div>
          )
        })}

        {bundle.collections.length > 0 && (
          <div className="flex flex-col gap-1">
          </div>
        )}

        {progress && pending && (
          <p className="text-[11px] text-muted-foreground">
            {t('import.progress', { done: progress.done, total: progress.total })}
          </p>
        )}

        <div className="flex justify-between gap-2">
          <div>
            {hasContent && !pending && (
              <Button variant="ghost" size="sm" onClick={reset}>
                <Trash2 className="size-3.5" />
                {t('import.clear')}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" loading={pending} disabled={!hasContent || hasInvalidBaseUrl} onClick={() => void apply()}>
              {t('import.action')}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
