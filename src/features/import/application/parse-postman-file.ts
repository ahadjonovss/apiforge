import { newId } from '@/core/lib/id'
import {
  ImportFailure,
  type ImportedFile,
  type PlannedEnvironment,
} from '../domain/import-plan'
import type { PostmanEnvironment } from '../domain/postman'
import { parsePostmanCollection } from './parse-postman'
import { toVariables } from './postman-variables'
import { WarningBag } from './warnings'

export type PostmanFileKind = 'collection' | 'environment'

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function unwrapEnvironment(parsed: Record<string, unknown>): Record<string, unknown> {
  const inner = asObject(parsed.environment)
  return !Array.isArray(parsed.values) && inner ? inner : parsed
}

export function detectPostmanKind(parsed: unknown): PostmanFileKind | null {
  const root = asObject(parsed)
  if (!root) return null

  if (asObject(root.info) && (Array.isArray(root.item) || asObject(root.info)?.schema)) {
    return 'collection'
  }
  if (asObject(root.collection)?.info) return 'collection'
  if (Array.isArray(root.requests) && Array.isArray(root.order)) return 'collection'

  const environment = unwrapEnvironment(root)
  if (Array.isArray(environment.values)) {
    const scope = environment._postman_variable_scope
    if (scope === 'environment' || scope === 'globals') return 'environment'
    if (typeof environment.name === 'string' || environment.values.length > 0) return 'environment'
  }

  if (asObject(root.info)) return 'collection'
  return null
}

export function parsePostmanEnvironment(source: string | unknown): PlannedEnvironment {
  let raw: unknown = source
  if (typeof source === 'string') {
    try {
      raw = JSON.parse(source)
    } catch {
      throw new ImportFailure('import.error.notJson')
    }
  }

  const root = asObject(raw)
  if (!root) throw new ImportFailure('import.error.notEnvironment')

  const parsed = unwrapEnvironment(root) as PostmanEnvironment
  if (!Array.isArray(parsed.values)) throw new ImportFailure('import.error.notEnvironment')

  const scope = parsed._postman_variable_scope === 'globals' ? 'globals' : 'environment'
  const name = (typeof parsed.name === 'string' ? parsed.name.trim() : '') ||
    (scope === 'globals' ? 'Globals' : 'Imported environment')

  const warnings = new WarningBag()
  const variables = toVariables(parsed.values, warnings, name)

  if (scope === 'globals') warnings.add('import.warn.globals')
  if (variables.length === 0) throw new ImportFailure('import.error.emptyEnvironment')

  return { id: newId(), name, scope, variables, warnings: warnings.toList() }
}

export function parsePostmanFile(source: string): ImportedFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch {
    throw new ImportFailure('import.error.notJson')
  }

  const kind = detectPostmanKind(parsed)
  if (kind === 'collection') return { kind, plan: parsePostmanCollection(parsed) }
  if (kind === 'environment') return { kind, environment: parsePostmanEnvironment(parsed) }
  throw new ImportFailure('import.error.unknownFile')
}
