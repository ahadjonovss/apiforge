import type { ImportPlan, PlannedEnvironment } from '../domain/import-plan'

export type BaseUrlPromptReason = 'missing' | 'placeholder'

export interface BaseUrlPrompt {
  index: number
  variable: string
  value: string
  reason: BaseUrlPromptReason
}

const VARIABLE_ONLY = /^\{\{\s*([\w.-]+)\s*\}\}$/
const PLACEHOLDER_HOST = /(^|[/.])(postman-echo|example)\.(com|org|net)(?=[/:?#]|$)/i
const VALID_BASE_URL = /^(https?:\/\/\S+|\{\{[^}]+\}\}\S*)$/i

export function baseUrlVariable(baseUrl: string): string | null {
  return VARIABLE_ONLY.exec(baseUrl.trim())?.[1] ?? null
}

export function isValidBaseUrl(value: string): boolean {
  return VALID_BASE_URL.test(value.trim())
}

function providedByEnvironments(environments: PlannedEnvironment[]): Set<string> {
  const keys = new Set<string>()
  for (const environment of environments) {
    for (const variable of environment.variables) {
      if (variable.enabled && variable.value.trim() !== '') keys.add(variable.key.trim())
    }
  }
  return keys
}

export function findBaseUrlPrompts(
  plans: ImportPlan[],
  environments: PlannedEnvironment[],
): BaseUrlPrompt[] {
  const provided = providedByEnvironments(environments)
  const prompts: BaseUrlPrompt[] = []

  plans.forEach((plan, index) => {
    const variable = baseUrlVariable(plan.collection.baseUrl)
    if (!variable || provided.has(variable)) return

    const current = plan.collection.variables.find(
      (item) => item.key.trim() === variable && item.enabled,
    )
    const value = current?.value.trim() ?? ''

    if (value === '') prompts.push({ index, variable, value, reason: 'missing' })
    else if (PLACEHOLDER_HOST.test(value)) prompts.push({ index, variable, value, reason: 'placeholder' })
  })

  return prompts
}
