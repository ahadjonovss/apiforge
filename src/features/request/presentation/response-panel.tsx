import { useEffect, useMemo, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { json } from '@codemirror/lang-json'
import { html as htmlLang } from '@codemirror/lang-html'
import { oneDark } from '@codemirror/theme-one-dark'
import { AlertCircle, Clock, HardDrive, Lightbulb } from 'lucide-react'
import { CaptureNote } from './capture-note'
import { ScriptNote } from './script-note'
import { cn } from '@/core/lib/cn'
import { useTheme } from '@/app/providers/theme-provider'
import type { Tab } from '@/features/tabs'
import { useT } from '@/app/providers/i18n-provider'

const VIEWS = ['Body', 'Preview', 'Headers'] as const
type View = (typeof VIEWS)[number]

const HTML_START = /^\s*<(!doctype\s+html|html\b|body\b|div\b|pre\b|script\b|style\b)/i

function looksLikeHtml(contentType: string | null, body: string): boolean {
  if (contentType?.includes('html')) return true
  if (contentType && !contentType.includes('text/plain')) return false
  return HTML_START.test(body)
}

function statusPill(status: number) {
  if (status >= 200 && status < 300) return 'bg-status-success/12 text-status-success'
  if (status >= 300 && status < 400) return 'bg-status-redirect/12 text-status-redirect'
  return 'bg-status-error/12 text-status-error'
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

export function ResponsePanel({ tab }: { tab: Tab }) {
  const t = useT()
  const [picked, setPicked] = useState<View | null>(null)
  const { resolved } = useTheme()
  const { response, error } = tab

  useEffect(() => {
    setPicked(null)
  }, [tab.id])

  const captureMisses = tab.captureMisses ?? []

  const isJson = response?.contentType?.includes('json') ?? false
  const isHtml = response ? looksLikeHtml(response.contentType, response.body) : false

  const views = VIEWS.filter((item) => item !== 'Preview' || isHtml)
  const view: View = picked && views.includes(picked) ? picked : isHtml ? 'Preview' : 'Body'

  const prettyBody = useMemo(() => {
    if (!response) return ''
    if (!isJson) return response.body
    try {
      return JSON.stringify(JSON.parse(response.body), null, 2)
    } catch {
      return response.body
    }
  }, [response, isJson])

  if (error) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-lg border border-destructive/30 bg-destructive/5 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-destructive">{t(error.title as never, error.params)}</p>
              <p className="mt-1 break-words text-xs text-foreground">{t(error.message as never, error.params)}</p>

              {error.hint && (
                <div className="mt-3 flex items-start gap-2 border-t border-destructive/20 pt-3">
                  <Lightbulb className="mt-px size-3.5 shrink-0 text-muted-foreground" />
                  <p className="text-[11px] text-muted-foreground">{t(error.hint as never, error.params)}</p>
                </div>
              )}

              <span className="mt-3 inline-block rounded border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                {error.kind}
              </span>
            </div>
          </div>
        </div>
        </div>
      </div>
    )
  }

  if (!response) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 items-center justify-center p-6">
          <p className="text-xs text-muted-foreground">
            {t('response.empty')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <CaptureNote tab={tab} misses={captureMisses} />
      <ScriptNote outcome={tab.script} />
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold',
            statusPill(response.status),
          )}
        >
          {response.status} {response.statusText}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          <Clock className="size-3" />
          {response.durationMs} ms
        </span>
        <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          <HardDrive className="size-3" />
          {formatSize(response.sizeBytes)}
        </span>
      </div>

      <div className="flex items-center gap-1 border-b border-border px-3">
        {views.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setPicked(item)}
            className={cn(
              'border-b-2 px-3 py-2 text-xs font-medium transition',
              view === item
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`response.${item.toLowerCase()}` as never)}
            {item === 'Headers' && (
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {Object.keys(response.headers).length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {view === 'Preview' ? (
          <iframe
            key={response.receivedAt}
            title={t('response.preview')}
            srcDoc={response.body}
            sandbox="allow-scripts"
            className="h-full w-full border-0 bg-white"
          />
        ) : view === 'Body' ? (
          <CodeMirror
            value={prettyBody}
            editable={false}
            extensions={isJson ? [json()] : isHtml ? [htmlLang()] : []}
            theme={resolved === 'dark' ? oneDark : 'light'}
            className="text-xs"
            basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: false }}
          />
        ) : (
          <div className="divide-y divide-border">
            {Object.entries(response.headers).map(([key, value]) => (
              <div key={key} className="grid grid-cols-[240px_1fr] gap-3 px-3 py-1.5">
                <span className="truncate font-mono text-xs text-muted-foreground">{key}</span>
                <span className="break-all font-mono text-xs">{value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
