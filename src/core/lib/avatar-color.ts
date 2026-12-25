import { ENTITY_COLORS, isEntityColor, type EntityColor } from '@/core/domain/entity-appearance'

const EVENT = 'apiforge:avatar-color'

function key(userId: string): string {
  return `apiforge.avatarColor.${userId}`
}

export function hashedAvatarColor(seed: string): EntityColor {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }
  return ENTITY_COLORS[hash % ENTITY_COLORS.length]
}

export function readAvatarColor(userId: string): EntityColor | null {
  try {
    const stored = localStorage.getItem(key(userId))
    return isEntityColor(stored) ? stored : null
  } catch {
    return null
  }
}

export function writeAvatarColor(userId: string, color: EntityColor): void {
  try {
    localStorage.setItem(key(userId), color)
  } catch {
    return
  }
  window.dispatchEvent(new Event(EVENT))
}

export function subscribeAvatarColor(listener: () => void): () => void {
  window.addEventListener(EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}
