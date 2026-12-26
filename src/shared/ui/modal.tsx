import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { useT } from '@/app/providers/i18n-provider'

interface Props {
  open: boolean
  title: string
  description?: string
  size?: 'md' | 'form' | 'lg'
  onClose: () => void
  children: ReactNode
}

const SIZE = {
  md: 'max-w-md',
  form: 'max-w-xl',
  lg: 'max-w-3xl',
} as const

export function Modal({ open, title, description, size = 'md', onClose, children }: Props) {
  const t = useT()
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'relative flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-lg border border-border bg-card shadow-xl',
          SIZE[size],
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 pb-4">
          <div>
            <h2 className="text-sm font-semibold">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>
  )
}
