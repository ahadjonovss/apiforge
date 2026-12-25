import type { LucideIcon } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { entityTone } from '@/shared/ui/entity-tone'

export function StatCard({
  icon: Icon,
  color,
  value,
  label,
}: {
  icon: LucideIcon
  color: string
  value: number
  label: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
      <span
        className={cn('flex size-9 items-center justify-center rounded-lg', entityTone(color).soft)}
      >
        <Icon className="size-4" />
      </span>
      <div>
        <p className="text-xl font-semibold leading-none">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}
