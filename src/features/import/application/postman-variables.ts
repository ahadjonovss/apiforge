import { newId } from '@/core/lib/id'
import type { EnvVariable } from '@/features/environments/domain/environment'
import type { PostmanKeyValue } from '../domain/postman'
import type { WarningBag } from './warnings'

function stringify(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export function toVariables(
  entries: PostmanKeyValue[] | undefined,
  warnings: WarningBag,
  owner: string,
): EnvVariable[] {
  const byKey = new Map<string, EnvVariable>()
  const duplicates = new Set<string>()
  const empty: string[] = []
  let described = 0

  for (const entry of Array.isArray(entries) ? entries : []) {
    const key = stringify(entry?.key).trim()
    if (!key) continue

    const variable: EnvVariable = {
      id: newId(),
      key,
      value: stringify(entry.value),
      enabled: entry.disabled !== true && entry.enabled !== false,
      secret: entry.type === 'secret',
    }

    if (entry.description) described += 1

    const previous = byKey.get(key)
    if (previous) {
      duplicates.add(key)
      if (previous.enabled && !variable.enabled) continue
    }
    byKey.set(key, variable)

    if (variable.value === '' && variable.enabled) empty.push(key)
  }

  const variables = [...byKey.values()]

  if (duplicates.size > 0) {
    warnings.add('import.warn.duplicateVariables', {
      owner,
      count: duplicates.size,
      names: [...duplicates].slice(0, 3).join(', '),
    })
  }

  const stillEmpty = empty.filter((key) => byKey.get(key)?.value === '')
  if (stillEmpty.length > 0) {
    warnings.add('import.warn.emptyVariables', {
      owner,
      count: stillEmpty.length,
      names: stillEmpty.slice(0, 3).join(', '),
    })
  }

  if (described > 0) warnings.add('import.warn.variableDescriptions', { owner, count: described })

  return variables
}
