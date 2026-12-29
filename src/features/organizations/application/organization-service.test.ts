import { describe, expect, it } from 'vitest'
import { DataFailure } from '@/core/domain/data-error'
import type { LookedUpUser, UserLookup } from '@/features/workspaces/domain/user-lookup'
import type { Organization, OrganizationMember } from '../domain/organization'
import type { OrganizationGateway } from '../domain/organization-gateway'
import { createOrganizationService } from './organization-service'

const OWNER = { id: 'u1', email: 'owner@x.uz', displayName: 'Owner', photoUrl: null }
const GUEST: LookedUpUser = { id: 'u2', email: 'guest@x.uz', displayName: null, photoUrl: null }

function organization(overrides: Partial<Organization> = {}): Organization {
  return {
    id: 'o1',
    name: 'Alif',
    description: '',
    ownerId: 'u1',
    memberIds: ['u1'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

function setup(stored: Organization | null = organization()) {
  const calls = { added: [] as string[], removed: [] as string[], roles: [] as string[], created: [] as string[] }
  const gateway: OrganizationGateway = {
    listForUser: async () => [organization({ id: 'old', createdAt: 1 }), organization({ id: 'new', createdAt: 9 })],
    get: async () => stored,
    create: async (input) => {
      calls.created.push(input.name)
      return organization({ name: input.name })
    },
    update: async () => {},
    listMembers: async () => [] as OrganizationMember[],
    addMember: async (_id, user, role) => {
      calls.added.push(`${user.id}:${role}`)
      return { id: user.id, userId: user.id, email: user.email, displayName: null, photoUrl: null, role, joinedAt: 1 }
    },
    removeMember: async (_id, userId) => {
      calls.removed.push(userId)
    },
    changeRole: async (_id, userId, role) => {
      calls.roles.push(`${userId}:${role}`)
    },
  }
  const users: UserLookup = {
    findByEmail: async (email) => (email === GUEST.email ? GUEST : null),
    findByIds: async () => [],
  }
  return { service: createOrganizationService(gateway, users), calls }
}

async function failure(action: Promise<unknown>): Promise<string> {
  try {
    await action
  } catch (error) {
    if (error instanceof DataFailure) return error.detail.message
    throw error
  }
  return 'no-failure'
}

describe('organization service', () => {
  it('lists newest organizations first', async () => {
    const { service } = setup()
    expect((await service.list('u1')).map((item) => item.id)).toEqual(['new', 'old'])
  })

  it('trims the name and rejects a too short one', async () => {
    const { service, calls } = setup()
    await service.create({ name: '  Alif Tech  ', description: '' }, OWNER)
    expect(calls.created).toEqual(['Alif Tech'])
    expect(await failure(service.create({ name: 'A', description: '' }, OWNER))).toBe('validation.titleMin')
  })

  it('adds a registered user by email and rejects unknown, duplicate or invalid ones', async () => {
    const { service, calls } = setup()
    await service.addMemberByEmail('o1', GUEST.email, 'admin')
    expect(calls.added).toEqual(['u2:admin'])

    expect(await failure(service.addMemberByEmail('o1', 'nobody@x.uz', 'member'))).toBe(
      'data.error.notRegistered',
    )
    expect(await failure(service.addMemberByEmail('o1', 'bad', 'member'))).toBe('validation.emailInvalid')

    const duplicate = setup(organization({ memberIds: ['u1', 'u2'] }))
    expect(await failure(duplicate.service.addMemberByEmail('o1', GUEST.email, 'member'))).toBe(
      'data.error.already-exists',
    )
  })

  it('protects the owner from role changes and removal', async () => {
    const { service, calls } = setup()
    expect(await failure(service.changeRole('o1', 'u1', 'member'))).toBe('data.error.ownerRole')
    expect(await failure(service.removeMember('o1', 'u1'))).toBe('data.error.orgOwnerRemove')

    await service.changeRole('o1', 'u2', 'admin')
    await service.removeMember('o1', 'u2')
    expect(calls.roles).toEqual(['u2:admin'])
    expect(calls.removed).toEqual(['u2'])
  })
})
