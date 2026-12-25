import type { ImportWarning } from '../domain/import-plan'

interface Group {
  key: string
  extra: Record<string, string | number>
  names: string[]
}

const SHOWN_NAMES = 3

export class WarningBag {
  private readonly direct: ImportWarning[] = []
  private readonly groups = new Map<string, Group>()

  add(key: string, params?: Record<string, string | number>) {
    this.direct.push({ key, params })
  }

  addFor(key: string, name: string, extra: Record<string, string | number> = {}) {
    const signature = `${key}|${JSON.stringify(extra)}`
    const group = this.groups.get(signature) ?? { key, extra, names: [] }
    group.names.push(name)
    this.groups.set(signature, group)
  }

  toList(): ImportWarning[] {
    const grouped = [...this.groups.values()].map((group) => ({
      key: group.key,
      params: {
        ...group.extra,
        count: group.names.length,
        names: summarize(group.names),
      },
    }))
    return [...this.direct, ...grouped]
  }
}

export function summarize(names: string[]): string {
  const unique = [...new Set(names)]
  const shown = unique.slice(0, SHOWN_NAMES).join(', ')
  return unique.length > SHOWN_NAMES ? `${shown} +${unique.length - SHOWN_NAMES}` : shown
}
