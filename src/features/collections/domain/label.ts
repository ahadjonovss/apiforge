import type { EntityColor } from '@/core/domain/entity-appearance'

export const COLLECTION_LABELS = ['web', 'mobile', 'service', 'other'] as const

export type CollectionLabel = (typeof COLLECTION_LABELS)[number]

export const LABEL_ICONS: Record<CollectionLabel, string> = {
  web: 'globe',
  mobile: 'smartphone',
  service: 'server',
  other: 'folder',
}

export const LABEL_COLORS: Record<CollectionLabel, EntityColor> = {
  web: 'blue',
  mobile: 'emerald',
  service: 'violet',
  other: 'slate',
}

export function collectionAppearance(collection: {
  labels: readonly string[]
  icon: string
  color: EntityColor
}): { icon: string; color: EntityColor } {
  const label = collection.labels.find(isCollectionLabel)
  return label
    ? { icon: LABEL_ICONS[label], color: LABEL_COLORS[label] }
    : { icon: collection.icon, color: collection.color }
}

export function isCollectionLabel(value: unknown): value is CollectionLabel {
  return typeof value === 'string' && (COLLECTION_LABELS as readonly string[]).includes(value)
}

export function readLabels(raw: unknown): CollectionLabel[] {
  if (!Array.isArray(raw)) return []
  const found = raw
    .map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : item))
    .find(isCollectionLabel)
  return found ? [found] : []
}

export function collectLabels(collections: { labels: string[] }[]): CollectionLabel[] {
  const present = new Set(collections.flatMap((collection) => collection.labels))
  return COLLECTION_LABELS.filter((label) => present.has(label))
}

export function matchesLabels(labels: string[], selected: string[]): boolean {
  return selected.length === 0 || selected.some((label) => labels.includes(label))
}
