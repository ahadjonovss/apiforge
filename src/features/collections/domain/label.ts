export const COLLECTION_LABELS = ['web', 'mobile', 'service', 'other'] as const

export type CollectionLabel = (typeof COLLECTION_LABELS)[number]

export const LABEL_ICONS: Record<CollectionLabel, string> = {
  web: 'globe',
  mobile: 'smartphone',
  service: 'server',
  other: 'folder',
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
