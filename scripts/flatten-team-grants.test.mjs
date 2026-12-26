import { describe, expect, it } from 'vitest'
import {
  buildAccessIndex,
  flattenAccess,
  planWorkspace,
  teamMembership,
} from './flatten-team-grants.mjs'

const grant = (role, addedAt = 1, addedBy = 'owner') => ({ role, addedAt, addedBy })

describe('teamMembership', () => {
  it('reads the members map', () => {
    expect(teamMembership({ members: { a: 'lead', b: 'member' } })).toEqual(['a', 'b'])
  })

  it('falls back to the legacy array', () => {
    expect(teamMembership({ memberIds: ['a'] })).toEqual(['a'])
  })

  it('returns nothing for a team with neither', () => {
    expect(teamMembership({})).toEqual([])
  })
})

describe('flattenAccess', () => {
  const teams = new Map([
    ['t1', ['u1', 'u2']],
    ['t2', ['u2']],
  ])

  it('expands a team grant onto its members', () => {
    const next = flattenAccess({ 'team:t1': grant('editor') }, teams)
    expect(next['user:u1']).toEqual(grant('editor'))
    expect(next['user:u2']).toEqual(grant('editor'))
  })

  it('keeps direct user grants', () => {
    const next = flattenAccess({ 'user:u9': grant('viewer') }, teams)
    expect(next['user:u9']).toEqual(grant('viewer'))
  })

  it('keeps the strongest role when a user has two sources', () => {
    const next = flattenAccess(
      { 'user:u1': grant('viewer', 5), 'team:t1': grant('admin', 9) },
      teams,
    )
    expect(next['user:u1'].role).toBe('admin')
  })

  it('does not downgrade a stronger direct grant', () => {
    const next = flattenAccess(
      { 'user:u1': grant('admin'), 'team:t1': grant('viewer') },
      teams,
    )
    expect(next['user:u1'].role).toBe('admin')
  })

  it('keeps the earlier addedAt when upgrading', () => {
    const next = flattenAccess(
      { 'user:u1': grant('viewer', 5, 'first'), 'team:t1': grant('admin', 9, 'second') },
      teams,
    )
    expect(next['user:u1'].addedAt).toBe(5)
    expect(next['user:u1'].addedBy).toBe('first')
  })

  it('takes the strongest of two overlapping teams', () => {
    const next = flattenAccess(
      { 'team:t1': grant('viewer'), 'team:t2': grant('editor') },
      teams,
    )
    expect(next['user:u1'].role).toBe('viewer')
    expect(next['user:u2'].role).toBe('editor')
  })

  it('expands nothing for a team that no longer exists', () => {
    expect(flattenAccess({ 'team:gone': grant('admin') }, teams, true)).toEqual({})
  })

  it('keeps the team key by default so nothing loses access mid-rollout', () => {
    const next = flattenAccess({ 'team:t1': grant('editor') }, teams)
    expect(next['team:t1']).toEqual(grant('editor'))
  })

  it('drops team keys only when asked', () => {
    const next = flattenAccess({ 'team:t1': grant('editor') }, teams, true)
    expect(Object.keys(next).every((key) => key.startsWith('user:'))).toBe(true)
  })

  it('is idempotent', () => {
    const once = flattenAccess({ 'team:t1': grant('editor') }, teams)
    expect(flattenAccess(once, teams)).toEqual(once)
  })
})

describe('buildAccessIndex', () => {
  it('lists each key at its level and below', () => {
    const index = buildAccessIndex({ 'user:a': grant('editor'), 'user:b': grant('viewer') })
    expect(index.viewer.sort()).toEqual(['user:a', 'user:b'])
    expect(index.editor).toEqual(['user:a'])
    expect(index.admin).toEqual([])
  })
})

describe('planWorkspace', () => {
  const teams = [{ id: 't1', data: { members: { u1: 'lead' } } }]

  it('skips collections without team grants', () => {
    const plan = planWorkspace({
      teams,
      collections: [{ id: 'c1', data: { access: { 'user:u1': grant('editor') } } }],
    })
    expect(plan).toEqual([])
  })

  it('reports the users a collection gains', () => {
    const plan = planWorkspace({
      teams,
      collections: [{ id: 'c1', data: { name: 'API', access: { 'team:t1': grant('editor') } } }],
    })
    expect(plan).toHaveLength(1)
    expect(plan[0].added).toEqual(['user:u1'])
    expect(plan[0].accessIndex.editor).toContain('user:u1')
  })

  it('flags a grant pointing at a missing team', () => {
    const plan = planWorkspace({
      teams,
      collections: [{ id: 'c1', data: { access: { 'team:gone': grant('editor') } } }],
      dropTeams: true,
    })
    expect(plan[0].orphanTeams).toEqual(['team:gone'])
    expect(plan[0].added).toEqual([])
  })

  it('skips a collection that is already expanded, unless teams are being dropped', () => {
    const collections = [
      {
        id: 'c1',
        data: { access: { 'team:t1': grant('editor'), 'user:u1': grant('editor') } },
      },
    ]
    expect(planWorkspace({ teams, collections })).toEqual([])
    expect(planWorkspace({ teams, collections, dropTeams: true })).toHaveLength(1)
  })
})
