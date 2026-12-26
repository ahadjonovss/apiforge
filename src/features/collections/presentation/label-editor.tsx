import { useId, useState } from 'react'
import { X } from 'lucide-react'
import { LABELS_PER_COLLECTION, addLabel, removeLabel } from '../domain/label'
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
  const listId = useId()
  const [draft, setDraft] = useState('')

  const commit = (input: string) => {
    const next = addLabel(value, input)
    if (next !== value) onChange(next)
    setDraft('')
  }

  const full = value.length >= LABELS_PER_COLLECTION
  const unused = suggestions.filter((label) => !value.includes(label))

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium">{t('collection.labels')}</span>

      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1.5">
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
        <input
          value={draft}
          list={listId}
          disabled={full}
          onChange={(event) => {
            const text = event.target.value
            if (text.endsWith(',')) commit(text.slice(0, -1))
            else setDraft(text)
          }}
          onBlur={() => commit(draft)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit(draft)
              return
            }
            if (event.key === 'Backspace' && draft === '' && value.length > 0) {
              onChange(value.slice(0, -1))
            }
          }}
          placeholder={full ? '' : t('collection.labelAdd')}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-xs outline-none disabled:cursor-not-allowed"
        />
        <datalist id={listId}>
          {unused.map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>
      </div>

      <p className="text-[11px] text-muted-foreground">
        {full ? t('collection.labelsFull') : t('collection.labelsHint')}
      </p>
    </div>
  )
}
