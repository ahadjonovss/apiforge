import { Check } from 'lucide-react'
import { ENTITY_COLORS, type EntityAppearance } from '@/core/domain/entity-appearance'
import { cn } from '@/core/lib/cn'
import { useT } from '@/app/providers/i18n-provider'
import { EntityTile } from './entity-tile'
import { ENTITY_ICON_KEYS, entityIcon } from './entity-icons'
import { entityTone } from './entity-tone'

export function IconColorPicker({
  value,
  onChange,
  name,
  description,
}: {
  value: EntityAppearance
  onChange: (next: EntityAppearance) => void
  name: string
  description?: string
}) {
  const t = useT()

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
        <EntityTile icon={value.icon} color={value.color} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{name || t('entity.previewName')}</p>
          {description && (
            <p className="truncate text-xs text-muted-foreground">{description}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium">{t('entity.color')}</span>
        <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t('entity.color')}>
          {ENTITY_COLORS.map((color) => {
            const active = value.color === color
            return (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={t(`entity.colors.${color}` as never)}
                onClick={() => onChange({ ...value, color })}
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-card transition',
                  entityTone(color).solid,
                  active && 'ring-2 ring-offset-2 ring-offset-card ' + entityTone(color).ring,
                )}
              >
                {active && <Check className="size-3.5" strokeWidth={3} />}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium">{t('entity.icon')}</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('entity.icon')}>
          {ENTITY_ICON_KEYS.map((key) => {
            const Icon = entityIcon(key)
            const active = value.icon === key
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={key}
                onClick={() => onChange({ ...value, icon: key })}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg border transition',
                  active
                    ? cn('border-transparent', entityTone(value.color).soft)
                    : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <Icon className="size-4" />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
