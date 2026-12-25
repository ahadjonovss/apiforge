import type { PostmanEvent } from '../domain/postman'

export interface ScriptSegment {
  label: string
  code: string
}

interface ApiPattern {
  api: string
  pattern: RegExp
}

const UNSUPPORTED_APIS: ApiPattern[] = [
  { api: 'pm.sendRequest', pattern: /\bpm\.sendRequest\b/ },
  { api: 'setNextRequest', pattern: /\b(?:postman|pm|pm\.execution)\.setNextRequest\b/ },
  { api: 'pm.cookies', pattern: /\bpm\.(?:cookies|response\.cookies)\b|\bpostman\.getResponseCookie\b/ },
  { api: 'pm.visualizer', pattern: /\bpm\.visualizer\b/ },
  { api: 'pm.vault', pattern: /\bpm\.vault\b/ },
  { api: 'require()', pattern: /\brequire\s*\(/ },
  { api: 'CryptoJS', pattern: /\bCryptoJS\b/ },
  { api: 'xml2Json', pattern: /\bxml2Json\b/ },
  { api: 'moment', pattern: /\bmoment\s*\(/ },
  { api: 'cheerio', pattern: /\bcheerio\b/ },
  { api: 'tv4', pattern: /\btv4\b/ },
  { api: 'lodash (_)', pattern: /(?<![\w$.])_\.\w+\(/ },
  { api: 'jsonSchema', pattern: /\bjsonSchema\b/ },
  {
    api: 'pm.request.url / body parts',
    pattern: /\bpm\.request\.(?:url\.(?:query|path|host|port|protocol|getHost|getPath|getQueryString|removeQueryParams)|body\.(?:formdata|urlencoded|graphql))\b/,
  },
  { api: 'pm.iterationData', pattern: /\bpm\.iterationData\b/ },
  { api: 'pm.info.iteration', pattern: /\bpm\.info\.iteration/ },
]

export function eventCode(events: PostmanEvent[] | undefined, listen: string): string {
  if (!Array.isArray(events)) return ''

  return events
    .filter((event) => event && event.listen === listen && event.disabled !== true)
    .map((event) => {
      const exec = event.script?.exec
      if (Array.isArray(exec)) return exec.filter((line) => typeof line === 'string').join('\n')
      return typeof exec === 'string' ? exec : ''
    })
    .filter((code) => code.trim() !== '')
    .join('\n')
}

export function findUnsupportedApis(code: string): string[] {
  return UNSUPPORTED_APIS.filter((entry) => entry.pattern.test(code)).map((entry) => entry.api)
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function segmentLabel(kind: 'collection' | 'folder' | 'request', name: string): string {
  return `${kind} "${oneLine(name)}"`
}

export function joinSegments(segments: ScriptSegment[]): string {
  const present = segments.filter((segment) => segment.code.trim() !== '')
  if (present.length === 0) return ''
  if (present.length === 1) return present[0].code.trim()

  return present
    .map((segment) => `// Postman: ${segment.label}\n{\n${segment.code.trim()}\n}`)
    .join('\n\n')
}
