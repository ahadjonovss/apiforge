import type { ApiCollection } from './collection'

export type CollectionRole = 'viewer' | 'editor' | 'admin'

export const COLLECTION_ROLES: CollectionRole[] = ['viewer', 'editor', 'admin']

export type SubjectType = 'user' | 'team'

export const OPEN_READERS = ['all']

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
  if (!id || (type !== 'user' && type !== 'team')) return null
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

const ROLE_RANK: Record<CollectionRole, number> = { viewer: 1, editor: 2, admin: 3 }

export function strongerRole(
  a: CollectionRole | null,
  b: CollectionRole | null,
): CollectionRole | null {
  if (!a) return b
  if (!b) return a
  return ROLE_RANK[a] >= ROLE_RANK[b] ? a : b
}

export function readersFor(access: Record<string, AccessGrant>, restricted: boolean): string[] {
  return restricted ? Object.keys(access).filter((key) => parseGrantKey(key)) : OPEN_READERS
}

export interface ViaTeam {
  teamId: string
  role: CollectionRole
}

export function teamGrants(collection: ApiCollection, teamIds: string[]): ViaTeam[] {
  return teamIds
    .map((teamId) => {
      const grant = collection.access[grantKey({ type: 'team', id: teamId })]
      return grant ? { teamId, role: grant.role } : null
    })
    .filter((entry): entry is ViaTeam => entry !== null)
}

export function effectiveRole(
  collection: ApiCollection,
  userId: string,
  teamIds: string[],
): CollectionRole | null {
  const direct = grantOf(collection, { type: 'user', id: userId })?.role ?? null
  return teamGrants(collection, teamIds).reduce<CollectionRole | null>(
    (best, entry) => strongerRole(best, entry.role),
    direct,
  )
}

export function withoutSubject(
  access: Record<string, AccessGrant>,
  key: string,
): Record<string, AccessGrant> {
  const next = { ...access }
  delete next[key]
  return next
}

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
