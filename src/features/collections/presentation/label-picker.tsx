import { cn } from '@/core/lib/cn'
import { entityIcon } from '@/shared/ui/entity-icons'
import { COLLECTION_LABELS, LABEL_ICONS, type CollectionLabel } from '../domain/label'
import { useT } from '@/app/providers/i18n-provider'

export function LabelPicker({
  value,
  onChange,
}: {
  value: CollectionLabel | null
  onChange: (label: CollectionLabel | null) => void
}) {
  const t = useT()

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium">{t('collection.labels')}</span>
      <div role="radiogroup" className="flex flex-wrap gap-1.5">
        {COLLECTION_LABELS.map((label) => {
          const Icon = entityIcon(LABEL_ICONS[label])
          const picked = value === label
          return (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={picked}
              onClick={() => onChange(picked ? null : label)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition',
                picked
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border text-muted-foreground hover:border-ring hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" />
              {t(`collection.label.${label}`)}
            </button>
          )
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">{t('collection.labelsHint')}</p>
    </div>
  )
}
