import type { VariableOrigin, VariableScope } from '@/core/domain/variables'
import type { EnvVariable } from '../domain/environment'

export function toScope(variables: EnvVariable[]): VariableScope {
  const scope: VariableScope = {}
  for (const variable of variables) {
    const key = variable.key.trim()
    if (!variable.enabled || !key) continue
    scope[key] = variable.value
  }
  return scope
}

export function mergeScopes(collection: VariableScope, environment: VariableScope): VariableScope {
  return { ...collection, ...environment }
}

export function describeScope(
  collection: VariableScope,
  environment: VariableScope,
): Record<string, VariableOrigin> {
  const origins: Record<string, VariableOrigin> = {}
  for (const [key, value] of Object.entries(collection)) {
    origins[key] = { value, source: 'collection' }
  }
  for (const [key, value] of Object.entries(environment)) {
    origins[key] = { value, source: 'environment' }
  }
  return origins
}

