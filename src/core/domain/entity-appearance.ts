export const ENTITY_COLORS = [
  'orange',
  'blue',
  'violet',
  'emerald',
  'rose',
  'amber',
  'cyan',
  'slate',
] as const

export type EntityColor = (typeof ENTITY_COLORS)[number]

export interface EntityAppearance {
  icon: string
  color: EntityColor
}

export const WORKSPACE_APPEARANCE: EntityAppearance = { icon: 'layers', color: 'orange' }
export const COLLECTION_APPEARANCE: EntityAppearance = { icon: 'folder', color: 'blue' }
export const ORGANIZATION_APPEARANCE: EntityAppearance = { icon: 'users', color: 'violet' }

export function isEntityColor(value: unknown): value is EntityColor {
  return typeof value === 'string' && (ENTITY_COLORS as readonly string[]).includes(value)
}

export function readAppearance(
  data: { icon?: unknown; color?: unknown },
  fallback: EntityAppearance,
): EntityAppearance {
  return {
    icon: typeof data.icon === 'string' && data.icon ? data.icon : fallback.icon,
    color: isEntityColor(data.color) ? data.color : fallback.color,
  }
}
