import { describe, expect, it } from 'vitest'
import { DataFailure } from '@/core/domain/data-error'
import type { OrganizationDirectory } from '../domain/organization-directory'
import type { LookedUpUser, UserLookup } from '../domain/user-lookup'
import type { Workspace } from '../domain/workspace'
import type { WorkspaceGateway } from '../domain/workspace-gateway'
import { createWorkspaceService } from './workspace-service'

const ADA: LookedUpUser = { id: 'ada', email: 'ada@x.uz', displayName: 'Ada', photoUrl: null }
const BOB: LookedUpUser = { id: 'bob', email: 'bob@x.uz', displayName: null, photoUrl: null }
const OUTSIDER: LookedUpUser = { id: 'out', email: 'out@x.uz', displayName: null, photoUrl: null }

function workspace(overrides: Partial<Workspace> = {}): Workspace {
  return {
    id: 'w1',
    name: 'Backend',
    description: '',
    icon: 'folder',
    color: 'blue',
    docs: '',
    script: '',
    ownerId: 'owner',
    organizationId: 'o1',
    memberIds: ['owner', 'bob'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  } as Workspace
}

function setup(stored: Workspace) {
  const added: string[] = []
  const created: (string | null | undefined)[] = []
  const gateway = {
    get: async () => stored,
    create: async (input: { organizationId?: string | null }) => {
      created.push(input.organizationId)
      return stored
    },
    addMember: async ({ user, role }: { user: LookedUpUser; role: string }) => {
      added.push(`${user.id}:${role}`)
      return { id: user.id, userId: user.id, email: user.email, displayName: null, photoUrl: null, role, joinedAt: 1 }
    },
  } as unknown as WorkspaceGateway
  const users: UserLookup = {
    findByEmail: async (email) => [ADA, BOB, OUTSIDER].find((user) => user.email === email) ?? null,
    findByIds: async () => [],
  }
  const directory: OrganizationDirectory = { listMembers: async () => [ADA, BOB] }
  return { service: createWorkspaceService(gateway, users, directory), added, created }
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

describe('workspace service inside an organization', () => {
  it('lists only organization members who are not in the workspace yet', async () => {
    const { service } = setup(workspace())
    expect((await service.organizationCandidates('w1')).map((user) => user.id)).toEqual(['ada'])
  })

  it('offers nobody for a personal workspace', async () => {
    const { service } = setup(workspace({ organizationId: null }))
    expect(await service.organizationCandidates('w1')).toEqual([])
  })

  it('adds an organization member with the chosen role', async () => {
    const { service, added } = setup(workspace())
    await service.addOrganizationMember('w1', 'ada', 'admin')
    expect(added).toEqual(['ada:admin'])
  })

  it('refuses someone outside the organization or already in the workspace', async () => {
    const { service, added } = setup(workspace())
    expect(await failure(service.addOrganizationMember('w1', 'out', 'member'))).toBe('data.error.notOrgMember')
    expect(await failure(service.addOrganizationMember('w1', 'bob', 'member'))).toBe('data.error.notOrgMember')
    expect(added).toEqual([])
  })

  it('blocks email invites of people outside the organization', async () => {
    const { service, added } = setup(workspace())
    expect(await failure(service.addMemberByEmail('w1', OUTSIDER.email, 'member'))).toBe('data.error.notOrgMember')
    await service.addMemberByEmail('w1', ADA.email, 'member')
    expect(added).toEqual(['ada:member'])
  })

  it('does not restrict personal workspaces', async () => {
    const { service, added } = setup(workspace({ organizationId: null }))
    await service.addMemberByEmail('w1', OUTSIDER.email, 'member')
    expect(added).toEqual(['out:member'])
  })

  it('passes the organization on creation', async () => {
    const { service, created } = setup(workspace())
    const owner = { id: 'owner', email: 'o@x.uz', displayName: null, photoUrl: null }
    const values = { name: 'Backend', description: '', icon: 'folder', color: 'blue' as const }
    await service.create(values, owner, 'o1')
    await service.create(values, owner)
    expect(created).toEqual(['o1', null])
  })
})
