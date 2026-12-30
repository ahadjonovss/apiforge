import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Plus, Tag, X } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import {
  LABELS_PER_COLLECTION,
  addLabel,
  normalizeLabel,
  removeLabel,
} from '../domain/label'
import { useT } from '@/app/providers/i18n-provider'

export function LabelEditor({
  value,
  suggestions,
  onChange,
}: {
  value: string[]
  suggestions: string[]
  onChange: (labels: string[]) => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const container = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    search.current?.focus()
    const onClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const full = value.length >= LABELS_PER_COLLECTION
  const draft = normalizeLabel(query)

  const options = useMemo(() => {
    const all = [...new Set([...value, ...suggestions])].sort((a, b) => a.localeCompare(b))
    return draft ? all.filter((label) => label.includes(draft)) : all
  }, [value, suggestions, draft])

  const canCreate = draft !== '' && !options.includes(draft) && !full

  const toggle = (label: string) => {
    onChange(value.includes(label) ? removeLabel(value, label) : addLabel(value, label))
  }

  const create = () => {
    if (!canCreate) return
    onChange(addLabel(value, draft))
    setQuery('')
    search.current?.focus()
  }

  const close = () => {
    setOpen(false)
    setQuery('')
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium">{t('collection.labels')}</span>

      <div ref={container} className="relative">
        <div className="flex flex-wrap items-center gap-1.5">
          {value.map((label) => (
            <span
              key={label}
              className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2 pr-1 text-[11px]"
            >
              {label}
              <button
                type="button"
                aria-label={t('collection.labelRemove', { label })}
                onClick={() => onChange(removeLabel(value, label))}
                className="rounded-full p-0.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}

          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => (open ? close() : setOpen(true))}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground transition hover:border-ring hover:text-foreground"
          >
            <Plus className="size-3" />
            {t('collection.labelAdd')}
          </button>
        </div>

        {open && (
          <div
            role="listbox"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                close()
              }
            }}
            className="absolute left-0 z-40 mt-1.5 w-64 overflow-hidden rounded-lg border border-border bg-popover shadow-lg"
          >
            <input
              ref={search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (canCreate) create()
                  else if (options.length === 1) toggle(options[0])
                }
              }}
              placeholder={t('collection.labelSearch')}
              className="w-full border-b border-border bg-transparent px-3 py-2 text-xs outline-none"
            />

            <div className="max-h-56 overflow-auto p-1">
              {options.map((label) => {
                const picked = value.includes(label)
                return (
                  <button
                    key={label}
                    type="button"
                    role="option"
                    aria-selected={picked}
                    disabled={full && !picked}
                    onClick={() => toggle(label)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition',
                      full && !picked
                        ? 'cursor-not-allowed text-muted-foreground opacity-50'
                        : 'hover:bg-accent',
                    )}
                  >
                    <Check
                      className={cn('size-3.5 shrink-0', picked ? 'opacity-100' : 'opacity-0')}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                )
              })}

              {canCreate && (
                <button
                  type="button"
                  onClick={create}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition hover:bg-accent"
                >
                  <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{t('collection.labelCreate', { label: draft })}</span>
                </button>
              )}

              {options.length === 0 && !canCreate && (
                <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                  {full ? t('collection.labelsFull') : t('collection.labelNone')}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        {full ? t('collection.labelsFull') : t('collection.labelsHint')}
      </p>
    </div>
  )
}
