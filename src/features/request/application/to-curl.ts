import type { VariableScope } from '@/core/domain/variables'
import type { InheritedConfig, RequestDef } from '../domain/request'
import type { HttpCall } from '../domain/request-gateway'
import { HttpRequestFailure } from '../domain/response'
import { buildHttpCall } from './build-http-call'

function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function bodyParts(body: HttpCall['body']): string[] {
  if (body === null) return []
  if (typeof body === 'string') return [`--data-raw ${quote(body)}`]
  if (body instanceof URLSearchParams) return [`--data-raw ${quote(body.toString())}`]
  if (body instanceof FormData) {
    const parts: string[] = []
    body.forEach((value, key) => {
      if (typeof value === 'string') parts.push(`--form ${quote(`${key}=${value}`)}`)
    })
    return parts
  }
  return []
}

export function callToCurl(call: HttpCall): string {
  const parts = [`curl --request ${call.method} ${quote(call.url.toString())}`]
  call.headers.forEach((value, key) => {
    parts.push(`--header ${quote(`${key}: ${value}`)}`)
  })
  parts.push(...bodyParts(call.body))
  return parts.join(' \\\n  ')
}

export function toCurl(
  request: RequestDef,
  scope: VariableScope,
  inherited?: InheritedConfig,
): string | null {
  try {
    return callToCurl(buildHttpCall(request, scope, inherited))
  } catch (error) {
    if (error instanceof HttpRequestFailure) return null
    throw error
  }
}
