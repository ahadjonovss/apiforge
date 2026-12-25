import { newId } from '@/core/lib/id'
import type { KeyValue } from '@/core/domain/http'
import type { RequestDef } from '../domain/request'
import type { RequestPatch } from '../domain/script'

function sameKey(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

export function applyRequestPatch(request: RequestDef, patch: RequestPatch | null | undefined): RequestDef {
  if (!patch) return request

  let headers: KeyValue[] = request.headers
  for (const op of patch.headers) {
    if (op.op === 'remove') {
      headers = headers.filter((header) => !sameKey(header.key, op.key))
      continue
    }
    const existing = headers.some((header) => sameKey(header.key, op.key))
    headers = existing
      ? headers.map((header) =>
          sameKey(header.key, op.key) ? { ...header, value: op.value, enabled: true } : header,
        )
      : [...headers, { id: newId(), key: op.key, value: op.value, enabled: true }]
  }

  const params: KeyValue[] = [
    ...request.params,
    ...patch.params.map((param) => ({
      id: newId(),
      key: param.key,
      value: param.value,
      enabled: true,
    })),
  ]

  const body =
    patch.body === undefined
      ? request.body
      : {
          ...request.body,
          mode: request.body.mode === 'none' ? ('raw' as const) : request.body.mode,
          raw: patch.body,
        }

  return {
    ...request,
    method: patch.method ?? request.method,
    url: patch.url ?? request.url,
    headers,
    params,
    body,
  }
}
