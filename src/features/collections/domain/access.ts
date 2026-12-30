import type { ApiCollection } from './collection'

export type CollectionRole = 'viewer' | 'editor' | 'admin'

export const COLLECTION_ROLES: CollectionRole[] = ['viewer', 'editor', 'admin']

export type SubjectType = 'user' | 'org'

export const SUBJECT_TYPES: SubjectType[] = ['user', 'org']

export interface AccessSubject {
  type: SubjectType
  id: string
}

export interface AccessGrant {
  role: CollectionRole
  addedAt: number
  addedBy: string
}

export interface AccessEntry {
  subject: AccessSubject
  grant: AccessGrant
}

export interface SubjectGrant {
  collection: ApiCollection
  grant: AccessGrant
}

export function grantKey(subject: AccessSubject): string {
  return `${subject.type}:${subject.id}`
}

export function parseGrantKey(key: string): AccessSubject | null {
  const separator = key.indexOf(':')
  if (separator < 1) return null
  const type = key.slice(0, separator)
  const id = key.slice(separator + 1)
  if (!id) return null
  if (type !== 'user' && type !== 'org') return null
  return { type, id }
}

export function accessEntries(collection: ApiCollection): AccessEntry[] {
  return Object.entries(collection.access)
    .map(([key, grant]) => {
      const subject = parseGrantKey(key)
      return subject ? { subject, grant } : null
    })
    .filter((entry): entry is AccessEntry => entry !== null)
    .sort((a, b) => a.grant.addedAt - b.grant.addedAt)
}

export function grantOf(
  collection: ApiCollection,
  subject: AccessSubject,
): AccessGrant | null {
  return collection.access[grantKey(subject)] ?? null
}

export function grantsForSubject(
  collections: ApiCollection[],
  subject: AccessSubject,
): SubjectGrant[] {
  return collections
    .map((item) => {
      const grant = grantOf(item, subject)
      return grant ? { collection: item, grant } : null
    })
    .filter((entry): entry is SubjectGrant => entry !== null)
    .sort((a, b) => a.grant.addedAt - b.grant.addedAt)
}

export type AccessIndex = Record<CollectionRole, string[]>

export const ROLE_RANK: Record<CollectionRole, number> = { viewer: 1, editor: 2, admin: 3 }

export function buildAccessIndex(access: Record<string, AccessGrant>): AccessIndex {
  const index: AccessIndex = { viewer: [], editor: [], admin: [] }
  for (const [key, grant] of Object.entries(access)) {
    for (const level of COLLECTION_ROLES) {
      if (ROLE_RANK[grant.role] >= ROLE_RANK[level]) index[level].push(key)
    }
  }
  return index
}

export function sameAccessIndex(a: AccessIndex | undefined, b: AccessIndex): boolean {
  if (!a) return false
  return COLLECTION_ROLES.every((level) => {
    const left = [...(a[level] ?? [])].sort()
    const right = [...b[level]].sort()
    return left.length === right.length && left.every((key, i) => key === right[i])
  })
}

export type CollectionVisibility = 'all' | 'restricted'

export type CollectionPermissions = 'legacy' | 'strict'

export const READERS_ALL = 'all'

export function readerToken(userId: string): string {
  return `user:${userId}`
}

export function viewerTokens(userId: string): string[] {
  return [READERS_ALL, readerToken(userId)]
}

export function buildReaders(
  visibility: CollectionVisibility,
  access: Record<string, AccessGrant>,
  orgMemberIds: string[],
): string[] {
  if (visibility !== 'restricted') return [READERS_ALL]
  const tokens = new Set<string>()
  for (const key of Object.keys(access)) {
    const subject = parseGrantKey(key)
    if (subject?.type === 'user') tokens.add(readerToken(subject.id))
  }
  for (const userId of orgMemberIds) tokens.add(readerToken(userId))
  return [...tokens].sort()
}

export function sameReaders(a: string[] | undefined, b: string[]): boolean {
  if (!a) return false
  const left = [...a].sort()
  return left.length === b.length && left.every((token, index) => token === b[index])
}
