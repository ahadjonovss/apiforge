import type { VariableScope } from '@/core/domain/variables'
import type { InheritedConfig, RequestDef } from '../domain/request'
import type { ResponseResult } from '../domain/response'
import type {
  ScriptOutcome,
  ScriptPhase,
  ScriptRequestView,
  ScriptRunner,
  ScriptVariable,
} from '../domain/script'
import { joinUrl } from './build-http-call'
import { interpolate } from './interpolate'

const DEFAULT_SCRIPT_TIMEOUT_MS = 2_000

export interface RunScriptOptions {
  variables?: VariableScope
  timeoutMs?: number
  environmentActive?: boolean
  inherited?: InheritedConfig
  phase?: ScriptPhase
}

export function describeRequest(
  request: RequestDef,
  variables: VariableScope,
  inherited?: InheritedConfig,
): ScriptRequestView {
  const headers: Record<string, string> = {}
  for (const pair of [...(inherited?.headers ?? []), ...request.headers]) {
    if (pair.enabled && pair.key.trim()) headers[pair.key.trim()] = pair.value
  }

  const base = interpolate(inherited?.baseUrl ?? '', variables)

  return {
    name: request.name,
    method: request.method,
    url: joinUrl(base, interpolate(request.url, variables)),
    headers,
    body: request.body.raw ?? '',
  }
}

export function mergeScriptOutcomes(
  ...outcomes: (ScriptOutcome | null)[]
): ScriptOutcome | null {
  const present = outcomes.filter((outcome): outcome is ScriptOutcome => outcome !== null)
  if (present.length === 0) return null
  if (present.length === 1) return present[0]

  const variables = new Map<string, ScriptVariable>()
  for (const outcome of present) {
    for (const variable of outcome.variables) variables.set(variable.key, variable)
  }

  return {
    logs: present.flatMap((outcome) => outcome.logs),
    variables: [...variables.values()],
    error: present.find((outcome) => outcome.error)?.error ?? null,
    timedOut: present.some((outcome) => outcome.timedOut),
    request: present.find((outcome) => outcome.request)?.request ?? null,
  }
}

export function createRunScript(runner: ScriptRunner) {
  return async function runScript(
    source: string,
    request: RequestDef,
    response: ResponseResult | null,
    options: RunScriptOptions = {},
  ): Promise<ScriptOutcome | null> {
    const code = source.trim()
    if (!code) return null

    const variables = options.variables ?? {}

    return runner.run(
      {
        code,
        phase: options.phase ?? 'test',
        request: describeRequest(request, variables, options.inherited),
        response: response
          ? {
              status: response.status,
              statusText: response.statusText,
              headers: response.headers,
              body: response.body,
              durationMs: response.durationMs,
            }
          : null,
        variables,
        environmentActive: options.environmentActive ?? false,
      },
      options.timeoutMs ?? DEFAULT_SCRIPT_TIMEOUT_MS,
    )
  }
}
