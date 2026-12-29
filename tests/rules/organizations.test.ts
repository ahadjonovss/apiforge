import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { createEnv } from './fixtures'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await createEnv()
})

afterAll(async () => {
  await env.cleanup()
})

const ORG = 'org1'
const ORG_WS = 'wsOrg'
const PLAIN_WS = 'wsPlain'

type Actor = 'orgOwner' | 'orgAdmin' | 'orgMember' | 'otherMember' | 'stranger' | 'plainUser'

function dbOf(actor: Actor) {
  return env.authenticatedContext(actor, { email: `${actor}@x.test` }).firestore()
}

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, 'organizations', ORG), {
      name: 'Alif',
      ownerId: 'orgOwner',
      memberIds: ['orgOwner', 'orgAdmin', 'orgMember', 'otherMember'],
      createdAt: 1,
      updatedAt: 1,
    })
    const orgMembers = {
      orgOwner: 'owner',
      orgAdmin: 'admin',
      orgMember: 'member',
      otherMember: 'member',
    }
    for (const [uid, role] of Object.entries(orgMembers)) {
      await setDoc(doc(db, 'organizations', ORG, 'members', uid), { userId: uid, role })
    }

    await setDoc(doc(db, 'workspaces', ORG_WS), {
      name: 'Backend',
      ownerId: 'orgOwner',
      organizationId: ORG,
      memberIds: ['orgOwner', 'orgMember'],
      createdAt: 1,
      updatedAt: 1,
    })
    await setDoc(doc(db, 'workspaces', ORG_WS, 'members', 'orgOwner'), { userId: 'orgOwner', role: 'owner' })
    await setDoc(doc(db, 'workspaces', ORG_WS, 'members', 'orgMember'), { userId: 'orgMember', role: 'member' })
    await setDoc(doc(db, 'workspaces', ORG_WS, 'collections', 'c1'), { name: 'C', variables: [] })

    await setDoc(doc(db, 'workspaces', PLAIN_WS), {
      name: 'Personal',
      ownerId: 'plainUser',
      memberIds: ['plainUser'],
      createdAt: 1,
      updatedAt: 1,
    })
    await setDoc(doc(db, 'workspaces', PLAIN_WS, 'members', 'plainUser'), { userId: 'plainUser', role: 'owner' })
    await setDoc(doc(db, 'workspaces', PLAIN_WS, 'collections', 'c1'), { name: 'C', variables: [] })
  })
})

describe('organization documents', () => {
  test('only members read the organization and its members', async () => {
    await assertSucceeds(getDoc(doc(dbOf('orgMember'), 'organizations', ORG)))
    await assertSucceeds(getDocs(collection(dbOf('orgMember'), 'organizations', ORG, 'members')))
    await assertFails(getDoc(doc(dbOf('stranger'), 'organizations', ORG)))
    await assertFails(getDocs(collection(dbOf('stranger'), 'organizations', ORG, 'members')))
  })

  test('anyone creates an organization they own alone', async () => {
    const db = dbOf('stranger')
    await assertSucceeds(
      setDoc(doc(db, 'organizations', 'mine'), {
        name: 'Mine',
        ownerId: 'stranger',
        memberIds: ['stranger'],
        createdAt: 1,
        updatedAt: 1,
      }),
    )
    await assertSucceeds(
      setDoc(doc(db, 'organizations', 'mine', 'members', 'stranger'), { userId: 'stranger', role: 'owner' }),
    )
  })

  test('creating an organization for someone else or with extra members fails', async () => {
    const db = dbOf('stranger')
    await assertFails(
      setDoc(doc(db, 'organizations', 'x'), { name: 'X', ownerId: 'orgOwner', memberIds: ['orgOwner'] }),
    )
    await assertFails(
      setDoc(doc(db, 'organizations', 'y'), {
        name: 'Y',
        ownerId: 'stranger',
        memberIds: ['stranger', 'orgOwner'],
      }),
    )
  })

  test('admins add organization members, plain members cannot', async () => {
    await assertSucceeds(
      setDoc(doc(dbOf('orgAdmin'), 'organizations', ORG, 'members', 'stranger'), {
        userId: 'stranger',
        role: 'member',
      }),
    )
    await assertSucceeds(
      updateDoc(doc(dbOf('orgAdmin'), 'organizations', ORG), { memberIds: arrayUnion('stranger') }),
    )
    await assertFails(
      setDoc(doc(dbOf('orgMember'), 'organizations', ORG, 'members', 'plainUser'), {
        userId: 'plainUser',
        role: 'member',
      }),
    )
    await assertFails(
      updateDoc(doc(dbOf('orgMember'), 'organizations', ORG), { memberIds: arrayUnion('plainUser') }),
    )
  })

  test('the owner role cannot be handed out and only the owner changes roles', async () => {
    await assertFails(
      setDoc(doc(dbOf('orgAdmin'), 'organizations', ORG, 'members', 'stranger'), {
        userId: 'stranger',
        role: 'owner',
      }),
    )
    await assertSucceeds(
      updateDoc(doc(dbOf('orgOwner'), 'organizations', ORG, 'members', 'orgMember'), { role: 'admin' }),
    )
    await assertFails(
      updateDoc(doc(dbOf('orgAdmin'), 'organizations', ORG, 'members', 'otherMember'), { role: 'admin' }),
    )
  })

  test('the owner cannot be replaced or removed from the member list, and deletion is blocked', async () => {
    await assertFails(updateDoc(doc(dbOf('orgOwner'), 'organizations', ORG), { ownerId: 'orgAdmin' }))
    await assertFails(deleteDoc(doc(dbOf('orgOwner'), 'organizations', ORG)))
  })
})

describe('workspaces inside an organization', () => {
  const workspaceDoc = (owner: string, organizationId: string | null) => ({
    name: 'New',
    ownerId: owner,
    memberIds: [owner],
    ...(organizationId ? { organizationId } : {}),
    createdAt: 1,
    updatedAt: 1,
  })

  test('only organization admins create workspaces in it', async () => {
    await assertSucceeds(setDoc(doc(dbOf('orgAdmin'), 'workspaces', 'n1'), workspaceDoc('orgAdmin', ORG)))
    await assertSucceeds(setDoc(doc(dbOf('orgOwner'), 'workspaces', 'n2'), workspaceDoc('orgOwner', ORG)))
    await assertFails(setDoc(doc(dbOf('orgMember'), 'workspaces', 'n3'), workspaceDoc('orgMember', ORG)))
    await assertFails(setDoc(doc(dbOf('stranger'), 'workspaces', 'n4'), workspaceDoc('stranger', ORG)))
  })

  test('personal workspaces stay open to anyone', async () => {
    await assertSucceeds(setDoc(doc(dbOf('stranger'), 'workspaces', 'p1'), workspaceDoc('stranger', null)))
  })

  test('workspace owner adds only organization members', async () => {
    await assertSucceeds(
      setDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS, 'members', 'otherMember'), {
        userId: 'otherMember',
        role: 'member',
      }),
    )
    await assertSucceeds(
      updateDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS), { memberIds: arrayUnion('otherMember') }),
    )
    await assertFails(
      setDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS, 'members', 'stranger'), {
        userId: 'stranger',
        role: 'member',
      }),
    )
    await assertFails(
      updateDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS), { memberIds: arrayUnion('stranger') }),
    )
  })

  test('organizationId cannot be changed or removed', async () => {
    await assertFails(updateDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS), { organizationId: 'other' }))
    await assertFails(updateDoc(doc(dbOf('plainUser'), 'workspaces', PLAIN_WS), { organizationId: ORG }))
  })

  test('workspace members read content while they stay in the organization', async () => {
    await assertSucceeds(getDoc(doc(dbOf('orgMember'), 'workspaces', ORG_WS, 'collections', 'c1')))
    await assertSucceeds(getDocs(collection(dbOf('orgMember'), 'workspaces', ORG_WS, 'collections')))
  })

  test('leaving the organization cuts workspace access at once', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'organizations', ORG), {
        memberIds: ['orgOwner', 'orgAdmin', 'otherMember'],
      })
    })
    await assertFails(getDoc(doc(dbOf('orgMember'), 'workspaces', ORG_WS, 'collections', 'c1')))
    await assertFails(getDocs(collection(dbOf('orgMember'), 'workspaces', ORG_WS, 'collections')))
    await assertFails(
      setDoc(doc(dbOf('orgMember'), 'workspaces', ORG_WS, 'collections', 'c2'), { name: 'X', variables: [] }),
    )
  })

  test('leaving the organization also stops workspace document edits', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'organizations', ORG), {
        memberIds: ['orgOwner', 'orgAdmin', 'otherMember'],
      })
    })
    await assertFails(updateDoc(doc(dbOf('orgMember'), 'workspaces', ORG_WS), { name: 'Hacked' }))
  })

  test('owner attaches an existing workspace whose members are all in the organization', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await updateDoc(doc(db, 'organizations', ORG), {
        memberIds: ['orgOwner', 'orgAdmin', 'orgMember', 'otherMember', 'plainUser'],
      })
      await setDoc(doc(db, 'organizations', ORG, 'members', 'plainUser'), {
        userId: 'plainUser',
        role: 'admin',
      })
    })
    await assertSucceeds(
      updateDoc(doc(dbOf('plainUser'), 'workspaces', PLAIN_WS), { organizationId: ORG }),
    )
  })

  test('a plain organization member cannot attach their own workspace', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await updateDoc(doc(db, 'organizations', ORG), {
        memberIds: ['orgOwner', 'orgAdmin', 'orgMember', 'otherMember', 'plainUser'],
      })
      await setDoc(doc(db, 'organizations', ORG, 'members', 'plainUser'), {
        userId: 'plainUser',
        role: 'member',
      })
    })
    await assertFails(
      updateDoc(doc(dbOf('plainUser'), 'workspaces', PLAIN_WS), { organizationId: ORG }),
    )
  })

  test('attaching fails when a workspace member is outside the organization', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await updateDoc(doc(db, 'workspaces', PLAIN_WS), { memberIds: ['plainUser', 'stranger'] })
      await updateDoc(doc(db, 'organizations', ORG), {
        memberIds: ['orgOwner', 'orgAdmin', 'orgMember', 'otherMember', 'plainUser'],
      })
      await setDoc(doc(db, 'organizations', ORG, 'members', 'plainUser'), {
        userId: 'plainUser',
        role: 'admin',
      })
    })
    await assertFails(
      updateDoc(doc(dbOf('plainUser'), 'workspaces', PLAIN_WS), { organizationId: ORG }),
    )
  })

  test('only the owner attaches, and only to an organization they administer', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await updateDoc(doc(db, 'workspaces', PLAIN_WS), { memberIds: ['plainUser', 'orgMember'] })
      await setDoc(doc(db, 'workspaces', PLAIN_WS, 'members', 'orgMember'), {
        userId: 'orgMember',
        role: 'admin',
      })
      await updateDoc(doc(db, 'organizations', ORG), {
        memberIds: ['orgOwner', 'orgAdmin', 'orgMember', 'otherMember', 'plainUser'],
      })
    })
    await assertFails(
      updateDoc(doc(dbOf('orgMember'), 'workspaces', PLAIN_WS), { organizationId: ORG }),
    )
  })

  test('an attached workspace cannot be moved or detached afterwards', async () => {
    await assertFails(updateDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS), { organizationId: null }))
    await assertFails(
      updateDoc(doc(dbOf('orgOwner'), 'workspaces', ORG_WS), { organizationId: 'other' }),
    )
  })

  test('workspaces without an organization behave as before', async () => {
    await assertSucceeds(getDoc(doc(dbOf('plainUser'), 'workspaces', PLAIN_WS, 'collections', 'c1')))
    await assertFails(getDoc(doc(dbOf('stranger'), 'workspaces', PLAIN_WS, 'collections', 'c1')))
  })
})
