import { useEffect, useState } from 'react'
import { Check, Terminal } from 'lucide-react'
import type { Tab } from '@/features/tabs'
import { toCurl } from '../application/to-curl'
import { useT } from '@/app/providers/i18n-provider'

export function CopyCurlButton({ tab }: { tab: Tab }) {
  const t = useT()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])

  const curl = toCurl(tab.request, tab.inherited?.variables ?? {}, tab.inherited ?? undefined)

  return (
    <button
      type="button"
      disabled={curl === null}
      title={curl === null ? t('error.msg.urlEmpty') : undefined}
      onClick={() => {
        if (curl === null) return
        void navigator.clipboard.writeText(curl).then(() => setCopied(true))
      }}
      className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40"
    >
      {copied ? <Check className="size-3.5 text-status-success" /> : <Terminal className="size-3.5" />}
      {copied ? t('request.curlCopied') : t('request.copyCurl')}
    </button>
  )
}
