import type { VariableScope, VariableSource } from '@/core/domain/variables'
import type { HttpMethod } from '@/core/domain/http'

export interface ScriptLog {
  level: 'log' | 'warn' | 'error'
  text: string
}

export interface ScriptVariable {
  key: string
  value: string
  target: VariableSource
}

export type ScriptPhase = 'prerequest' | 'test'

export interface HeaderOp {
  op: 'set' | 'remove'
  key: string
  value: string
}

export interface RequestPatch {
  method?: HttpMethod
  url?: string
  headers: HeaderOp[]
  params: { key: string; value: string }[]
  body?: string
}

export interface ScriptRequestView {
  name: string
  method: HttpMethod
  url: string
  headers: Record<string, string>
  body: string
}

export interface ScriptResponseView {
  status: number
  statusText: string
  headers: Record<string, string>
  body: string
  durationMs: number
}

export interface ScriptInput {
  code: string
  phase: ScriptPhase
  request: ScriptRequestView
  response: ScriptResponseView | null
  variables: VariableScope
  environmentActive: boolean
}

export interface ScriptOutcome {
  logs: ScriptLog[]
  variables: ScriptVariable[]
  error: string | null
  timedOut: boolean
  request?: RequestPatch | null
}

export interface ScriptRunner {
  run(input: ScriptInput, timeoutMs: number): Promise<ScriptOutcome>
}
