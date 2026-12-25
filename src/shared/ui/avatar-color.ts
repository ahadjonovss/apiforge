import { useSyncExternalStore } from 'react'
import {
  hashedAvatarColor,
  readAvatarColor,
  subscribeAvatarColor,
} from '@/core/lib/avatar-color'

export function initials(name: string | null, email: string | null): string {
  const source = name?.trim() || email || '?'
  return source
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function useAvatarColor(userId: string): string {
  const stored = useSyncExternalStore(
    subscribeAvatarColor,
    () => readAvatarColor(userId) ?? '',
    () => '',
  )
  return stored || hashedAvatarColor(userId)
}
