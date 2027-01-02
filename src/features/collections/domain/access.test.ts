import { describe, expect, it } from 'vitest'
import {
  OPEN_READERS,
  effectiveRole,
  parseGrantKey,
  readersFor,
  strongerRole,
  teamGrants,
  withoutSubject,
  type AccessGrant,
} from './access'
import type { ApiCollection } from './collection'

const grant = (role: AccessGrant['role']): AccessGrant => ({ role, addedAt: 1, addedBy: 'x' })

function collectionWith(access: Record<string, AccessGrant>): ApiCollection {
  return { access } as ApiCollection
}

describe('parseGrantKey', () => {
  it('reads user and team subjects', () => {
    expect(parseGrantKey('user:u1')).toEqual({ type: 'user', id: 'u1' })
    expect(parseGrantKey('team:t1')).toEqual({ type: 'team', id: 't1' })
  })

  it('rejects unknown or empty subjects', () => {
    expect(parseGrantKey('org:o1')).toBeNull()
    expect(parseGrantKey('team:')).toBeNull()
    expect(parseGrantKey('nokey')).toBeNull()
  })
})

describe('readersFor', () => {
  it('is open when not restricted', () => {
    expect(readersFor({ 'user:u1': grant('viewer') }, false)).toEqual(OPEN_READERS)
  })

  it('lists every known subject when restricted', () => {
    expect(
      readersFor(
        { 'user:u1': grant('viewer'), 'team:t1': grant('editor'), 'org:o1': grant('admin') },
        true,
      ),
    ).toEqual(['user:u1', 'team:t1'])
  })

  it('is empty for a restricted collection without grants', () => {
    expect(readersFor({}, true)).toEqual([])
  })
})

describe('strongerRole', () => {
  it('picks the higher rank and tolerates nulls', () => {
    expect(strongerRole('viewer', 'editor')).toBe('editor')
    expect(strongerRole('admin', 'viewer')).toBe('admin')
    expect(strongerRole(null, 'viewer')).toBe('viewer')
    expect(strongerRole(null, null)).toBeNull()
  })
})

describe('teamGrants and effectiveRole', () => {
  const collection = collectionWith({
    'user:u1': grant('viewer'),
    'team:backend': grant('editor'),
    'team:qa': grant('viewer'),
  })

  it('lists grants of the given teams only', () => {
    expect(teamGrants(collection, ['qa', 'design'])).toEqual([{ teamId: 'qa', role: 'viewer' }])
  })

  it('takes the strongest of direct and team grants', () => {
    expect(effectiveRole(collection, 'u1', ['backend'])).toBe('editor')
    expect(effectiveRole(collection, 'u1', [])).toBe('viewer')
    expect(effectiveRole(collection, 'u2', ['qa'])).toBe('viewer')
  })

  it('drops access once the team is gone', () => {
    expect(effectiveRole(collection, 'u2', [])).toBeNull()
  })
})

describe('withoutSubject', () => {
  it('removes one key without touching the input', () => {
    const access = { 'team:t1': grant('viewer'), 'user:u1': grant('editor') }
    expect(withoutSubject(access, 'team:t1')).toEqual({ 'user:u1': grant('editor') })
    expect(access['team:t1']).toBeDefined()
  })
})
