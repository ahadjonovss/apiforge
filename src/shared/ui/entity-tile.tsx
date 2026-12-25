import { cn } from '@/core/lib/cn'
import { entityIcon } from './entity-icons'
import { entityTone } from './entity-tone'

const SIZES = {
  sm: { box: 'size-6 rounded-md', icon: 'size-3.5' },
  md: { box: 'size-9 rounded-lg', icon: 'size-4.5' },
  lg: { box: 'size-11 rounded-xl', icon: 'size-5.5' },
  xl: { box: 'size-14 rounded-2xl', icon: 'size-7' },
}

export function EntityTile({
  icon,
  color,
  size = 'md',
  className,
}: {
  icon: string
  color: string
  size?: keyof typeof SIZES
  className?: string
}) {
  const Icon = entityIcon(icon)
  const dimensions = SIZES[size]

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        dimensions.box,
        entityTone(color).soft,
        className,
      )}
    >
      <Icon className={dimensions.icon} />
    </span>
  )
}
