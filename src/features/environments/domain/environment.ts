export interface EnvVariable {
  id: string
  key: string
  value: string
  enabled: boolean
  secret: boolean
}

export interface Environment {
  id: string
  name: string
  variables: EnvVariable[]
  workspaceId: string
  updatedAt: number
}

export function upsertVariable(
  variables: EnvVariable[],
  key: string,
  value: string,
  makeId: () => string,
): EnvVariable[] {
  const name = key.trim()
  if (!name) return variables

  let found = false
  const next = variables.map((variable) => {
    if (variable.key.trim() !== name) return variable
    found = true
    return { ...variable, value, enabled: true }
  })

  return found
    ? next
    : [...next, { id: makeId(), key: name, value, enabled: true, secret: false }]
}

export function mergeVariableEntries(
  variables: EnvVariable[],
  entries: { key: string; value: string }[],
  makeId: () => string,
): EnvVariable[] {
  return entries.reduce(
    (acc, entry) => upsertVariable(acc, entry.key, entry.value, makeId),
    variables,
  )
}
