export const LABEL_MAX_LENGTH = 24
export const LABELS_PER_COLLECTION = 8

export function normalizeLabel(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, LABEL_MAX_LENGTH)
    .trim()
}

export function addLabel(labels: string[], input: string): string[] {
  const label = normalizeLabel(input)
  if (!label) return labels
  if (labels.includes(label)) return labels
  if (labels.length >= LABELS_PER_COLLECTION) return labels
  return [...labels, label]
}

export function removeLabel(labels: string[], label: string): string[] {
  return labels.filter((item) => item !== label)
}

export function collectLabels(collections: { labels: string[] }[]): string[] {
  const seen = new Set<string>()
  for (const collection of collections) {
    for (const label of collection.labels) seen.add(label)
  }
  return [...seen].sort((a, b) => a.localeCompare(b))
}

export function matchesLabels(labels: string[], selected: string[]): boolean {
  return selected.every((label) => labels.includes(label))
}
