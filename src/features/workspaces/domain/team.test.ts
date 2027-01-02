import { describe, expect, it } from 'vitest'
import { membersOfTeam, teamIdsFromKeys, teamKey, teamsOfMember, type Team } from './team'
import type { WorkspaceMember } from './workspace'

const member = (userId: string, teamIds: string[]): WorkspaceMember => ({
  id: userId,
  userId,
  email: `${userId}@x.test`,
  displayName: null,
  photoUrl: null,
  role: 'member',
  teamIds,
  joinedAt: 0,
})

const team = (id: string): Team => ({
  id,
  name: id,
  description: '',
  icon: 'users',
  color: 'slate',
  createdAt: 0,
})

describe('teamKey / teamIdsFromKeys', () => {
  it('round-trips', () => {
    expect(teamIdsFromKeys([teamKey('a'), teamKey('b')])).toEqual(['a', 'b'])
  })

  it('ignores foreign and broken entries', () => {
    expect(teamIdsFromKeys(['user:u1', 'team:', 42, 'team:x'])).toEqual(['x'])
    expect(teamIdsFromKeys(undefined)).toEqual([])
  })
})

describe('membersOfTeam / teamsOfMember', () => {
  const members = [member('u1', ['a']), member('u2', ['a', 'b']), member('u3', [])]

  it('finds members of a team', () => {
    expect(membersOfTeam(members, 'a').map((m) => m.userId)).toEqual(['u1', 'u2'])
    expect(membersOfTeam(members, 'c')).toEqual([])
  })

  it('finds teams of a member, skipping deleted ones', () => {
    expect(teamsOfMember([team('a'), team('b')], members[1]).map((t) => t.id)).toEqual(['a', 'b'])
    expect(teamsOfMember([team('b')], member('u4', ['a', 'b'])).map((t) => t.id)).toEqual(['b'])
  })
})
