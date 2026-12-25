import { cn } from '@/core/lib/cn'
import { entityTone } from './entity-tone'
import { initials, useAvatarColor } from './avatar-color'

const SIZES = {
  xs: 'size-5 text-[8px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-10 text-sm',
  xl: 'size-[72px] text-2xl',
}

export function UserAvatar({
  userId,
  name,
  email,
  photoUrl,
  size = 'md',
  color,
  className,
}: {
  userId: string
  name: string | null
  email: string | null
  photoUrl?: string | null
  size?: keyof typeof SIZES
  color?: string
  className?: string
}) {
  const resolved = useAvatarColor(userId)

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt=""
        className={cn('shrink-0 rounded-full object-cover', SIZES[size], className)}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        SIZES[size],
        entityTone(color ?? resolved).soft,
        className,
      )}
    >
      {initials(name, email)}
    </span>
  )
}

export function AvatarStack({
  people,
  max = 4,
  size = 'sm',
}: {
  people: { id: string; name: string | null; email: string | null; photoUrl?: string | null }[]
  max?: number
  size?: keyof typeof SIZES
}) {
  const shown = people.slice(0, max)
  const rest = people.length - shown.length

  return (
    <span className="flex items-center">
      {shown.map((person, index) => (
        <UserAvatar
          key={person.id}
          userId={person.id}
          name={person.name}
          email={person.email}
          photoUrl={person.photoUrl}
          size={size}
          className={cn('ring-2 ring-card', index > 0 && '-ml-1.5')}
        />
      ))}
      {rest > 0 && (
        <span
          className={cn(
            '-ml-1.5 inline-flex items-center justify-center rounded-full bg-muted text-[9px] font-medium text-muted-foreground ring-2 ring-card',
            SIZES[size],
          )}
        >
          +{rest}
        </span>
      )}
    </span>
  )
}
