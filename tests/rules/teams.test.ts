import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { WS, buildAccessIndex, createEnv, grant, type Grant } from './fixtures'

let env: RulesTestEnvironment

const RESTRICTED = 'colRestricted'
const OPEN = 'colOpen'
const LEGACY = 'colLegacy'

const MEMBERS: Record<string, { role: string; teamKeys?: string[] }> = {
  owner: { role: 'owner' },
  admin: { role: 'admin' },
  alice: { role: 'member', teamKeys: ['team:backend'] },
  bob: { role: 'member' },
  carol: { role: 'member', teamKeys: ['team:qa'] },
}

function restrictedDoc(access: Record<string, Grant>) {
  return {
    name: 'Restricted',
    access,
    accessIndex: buildAccessIndex(access),
    readers: Object.keys(access),
    visibility: 'restricted',
    permissions: 'strict',
    variables: [],
    docs: '',
  }
}

beforeAll(async () => {
  env = await createEnv()
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, 'workspaces', WS), {
      name: 'WS',
      ownerId: 'owner',
      memberIds: Object.keys(MEMBERS),
    })
    for (const [uid, spec] of Object.entries(MEMBERS)) {
      await setDoc(doc(db, 'workspaces', WS, 'members', uid), { email: `${uid}@x.test`, ...spec })
    }
    await setDoc(doc(db, 'workspaces', WS, 'teams', 'backend'), { name: 'Backend' })
    await setDoc(doc(db, 'workspaces', WS, 'teams', 'qa'), { name: 'QA' })

    await setDoc(
      doc(db, 'workspaces', WS, 'collections', RESTRICTED),
      restrictedDoc({ 'team:backend': grant('editor'), 'user:bobless': grant('viewer') }),
    )
    await setDoc(doc(db, 'workspaces', WS, 'collections', RESTRICTED, 'endpoints', 'e1'), {
      name: 'E',
    })
    await setDoc(doc(db, 'workspaces', WS, 'collections', OPEN), {
      name: 'Open',
      access: {},
      accessIndex: buildAccessIndex({}),
      readers: ['all'],
      variables: [],
      docs: '',
    })
    await setDoc(doc(db, 'workspaces', WS, 'collections', LEGACY), {
      name: 'Legacy',
      access: {},
      variables: [],
      docs: '',
    })
  })
})

function dbOf(uid: string) {
  return env.authenticatedContext(uid, { email: `${uid}@x.test` }).firestore()
}

const colRef = (uid: string, cid: string) => doc(dbOf(uid), 'workspaces', WS, 'collections', cid)
const endpointRef = (uid: string) =>
  doc(dbOf(uid), 'workspaces', WS, 'collections', RESTRICTED, 'endpoints', 'e1')
const memberRef = (uid: string, target: string) =>
  doc(dbOf(uid), 'workspaces', WS, 'members', target)

function scopedList(uid: string, keys: string[]) {
  return getDocs(
    query(
      collection(dbOf(uid), 'workspaces', WS, 'collections'),
      where('readers', 'array-contains-any', keys),
    ),
  )
}

describe('access through a team', () => {
  test('team member reads the restricted collection, outsider does not', async () => {
    await assertSucceeds(getDoc(colRef('alice', RESTRICTED)))
    await assertFails(getDoc(colRef('bob', RESTRICTED)))
    await assertFails(getDoc(colRef('carol', RESTRICTED)))
  })

  test('team role applies to content', async () => {
    await assertSucceeds(getDoc(endpointRef('alice')))
    await assertSucceeds(setDoc(endpointRef('alice'), { name: 'changed' }))
    await assertFails(getDoc(endpointRef('carol')))
  })

  test('removing the member from the team revokes access at once', async () => {
    await assertSucceeds(
      updateDoc(memberRef('admin', 'alice'), { teamKeys: arrayRemove('team:backend') }),
    )
    await assertFails(getDoc(colRef('alice', RESTRICTED)))
    await assertFails(getDoc(endpointRef('alice')))
  })

  test('adding a member to the team grants access at once', async () => {
    await assertFails(getDoc(colRef('bob', RESTRICTED)))
    await assertSucceeds(
      updateDoc(memberRef('admin', 'bob'), { teamKeys: arrayUnion('team:backend') }),
    )
    await assertSucceeds(getDoc(colRef('bob', RESTRICTED)))
  })
})

describe('team membership is guarded', () => {
  test('a member cannot put himself into a team', async () => {
    await assertFails(updateDoc(memberRef('bob', 'bob'), { teamKeys: arrayUnion('team:backend') }))
  })

  test('a member cannot move someone else between teams', async () => {
    await assertFails(
      updateDoc(memberRef('carol', 'alice'), { teamKeys: arrayRemove('team:backend') }),
    )
  })

  test('teamKeys must stay a list', async () => {
    await assertFails(updateDoc(memberRef('admin', 'bob'), { teamKeys: 'team:backend' }))
  })
})

describe('teams collection', () => {
  test('members read teams, only admins write', async () => {
    await assertSucceeds(getDoc(doc(dbOf('bob'), 'workspaces', WS, 'teams', 'backend')))
    await assertFails(setDoc(doc(dbOf('bob'), 'workspaces', WS, 'teams', 'new'), { name: 'X' }))
    await assertSucceeds(setDoc(doc(dbOf('admin'), 'workspaces', WS, 'teams', 'new'), { name: 'X' }))
    await assertSucceeds(updateDoc(doc(dbOf('owner'), 'workspaces', WS, 'teams', 'qa'), { name: 'Q' }))
  })
})

describe('listing collections', () => {
  test('members must scope the query by readers', async () => {
    await assertFails(getDocs(collection(dbOf('bob'), 'workspaces', WS, 'collections')))
  })

  test('admins may list everything', async () => {
    const snapshot = await assertSucceeds(
      getDocs(collection(dbOf('admin'), 'workspaces', WS, 'collections')),
    )
    expect(snapshot.size).toBe(3)
  })

  test('a scoped query returns open and team collections', async () => {
    const alice = await assertSucceeds(scopedList('alice', ['all', 'user:alice', 'team:backend']))
    expect(alice.docs.map((entry) => entry.id).sort()).toEqual([OPEN, RESTRICTED].sort())

    const bob = await assertSucceeds(scopedList('bob', ['all', 'user:bob']))
    expect(bob.docs.map((entry) => entry.id)).toEqual([OPEN])
  })

  test('asking for someone else’s team is refused', async () => {
    await assertFails(scopedList('bob', ['all', 'user:bob', 'team:backend']))
  })
})

describe('readers is a guarded field', () => {
  test('a plain member cannot open a collection to everyone', async () => {
    await assertFails(updateDoc(colRef('bob', OPEN), { readers: ['user:bob'] }))
    await assertFails(updateDoc(colRef('alice', RESTRICTED), { readers: ['all'] }))
  })

  test('an admin can change readers', async () => {
    await assertSucceeds(updateDoc(colRef('admin', LEGACY), { readers: ['all'] }))
  })
})
