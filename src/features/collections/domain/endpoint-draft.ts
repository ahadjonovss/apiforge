import type { RequestDef } from '@/features/request/domain/request'

export type EndpointDraft = Pick<
  RequestDef,
  | 'method'
  | 'url'
  | 'params'
  | 'headers'
  | 'body'
  | 'auth'
  | 'docs'
  | 'responseDocs'
  | 'captures'
  | 'script'
  | 'preScript'
>

export function endpointDraft(endpoint: RequestDef): EndpointDraft {
  return {
    method: endpoint.method,
    url: endpoint.url,
    params: endpoint.params,
    headers: endpoint.headers,
    body: endpoint.body,
    auth: endpoint.auth,
    docs: endpoint.docs,
    responseDocs: endpoint.responseDocs,
    captures: endpoint.captures,
    script: endpoint.script,
    preScript: endpoint.preScript,
  }
}

export function withDraft(endpoint: RequestDef, draft: EndpointDraft): RequestDef {
  return { ...endpoint, ...draft, updatedAt: Date.now() }
}
