import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import {
  ORG,
  ORG_COLLECTION,
  OPEN_COLLECTION,
  WS,
  createEnv,
  seed,
  viewerTokens,
  type UserId,
} from './fixtures'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await createEnv()
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await seed(env)
})

function dbOf(actor: UserId) {
  return env.authenticatedContext(actor, { email: `${actor}@x.test` }).firestore()
}

const orgCol = (actor: UserId) =>
  doc(dbOf(actor), 'workspaces', WS, 'collections', ORG_COLLECTION)

async function listed(actor: UserId): Promise<string[]> {
  const snapshot = await getDocs(
    query(
      collection(dbOf(actor), 'workspaces', WS, 'collections'),
      where('readers', 'array-contains-any', viewerTokens(actor)),
    ),
  )
  return snapshot.docs.map((entry) => entry.id).sort()
}

describe('коллекция организации', () => {
  test('участник пространства вне организации не читает документ', async () => {
    await assertFails(getDoc(orgCol('plain')))
    await assertFails(
      getDoc(doc(dbOf('plain'), 'workspaces', WS, 'collections', ORG_COLLECTION, 'endpoints', 'e1')),
    )
  })

  test('участник пространства вне организации не видит её в списке', async () => {
    const ids = await listed('plain')
    expect(ids).not.toContain(ORG_COLLECTION)
    expect(ids).toContain(OPEN_COLLECTION)
  })

  test('участник организации читает и видит в списке', async () => {
    await assertSucceeds(getDoc(orgCol('orgMember')))
    expect(await listed('orgMember')).toContain(ORG_COLLECTION)
  })

  test('участник организации правит содержимое, но не настройки', async () => {
    const db = dbOf('orgMember')
    await assertSucceeds(
      setDoc(doc(db, 'workspaces', WS, 'collections', ORG_COLLECTION, 'endpoints', 'new'), {
        name: 'n',
        url: '',
      }),
    )
    await assertFails(updateDoc(orgCol('orgMember'), { baseUrl: 'https://x.test' }))
  })

  test('лид организации правит настройки коллекции', () =>
    assertSucceeds(updateDoc(orgCol('orgLead'), { baseUrl: 'https://x.test', updatedAt: 5 })))

  test('админ пространства читает и видит без фильтра', async () => {
    await assertSucceeds(getDoc(orgCol('admin')))
    await assertSucceeds(getDocs(collection(dbOf('admin'), 'workspaces', WS, 'collections')))
  })

  test('посторонний участник не переписывает readers', () =>
    assertFails(updateDoc(orgCol('plain'), { readers: ['all'] })))

  test('участник организации не снимает ограничение', () =>
    assertFails(updateDoc(orgCol('orgMember'), { visibility: 'all', orgId: null })))
})

describe('организации', () => {
  const org = (actor: UserId) => doc(dbOf(actor), 'workspaces', WS, 'organizations', ORG)

  test('любой участник пространства читает список организаций', () =>
    assertSucceeds(getDocs(collection(dbOf('plain'), 'workspaces', WS, 'organizations'))))

  test('создаёт только админ пространства', async () => {
    const body = { name: 'New', members: { admin: 'lead' }, createdAt: 1, updatedAt: 1 }
    await assertSucceeds(setDoc(doc(dbOf('admin'), 'workspaces', WS, 'organizations', 'o2'), body))
    await assertFails(setDoc(doc(dbOf('plain'), 'workspaces', WS, 'organizations', 'o3'), body))
  })

  test('лид добавляет участника, посторонний — нет', async () => {
    await assertSucceeds(updateDoc(org('orgLead'), { 'members.plain': 'member' }))
    await assertFails(updateDoc(org('plain'), { 'members.plain': 'member' }))
  })

  test('в организацию нельзя добавить не участника пространства', () =>
    assertFails(updateDoc(org('admin'), { 'members.outsider': 'member' })))

  test('удаляет только админ пространства', async () => {
    await assertFails(deleteDoc(org('orgLead')))
    await assertSucceeds(deleteDoc(org('admin')))
  })
})

describe('ish maydonidan chiqarilgan odam', () => {
  test('tashkilotda qolgan begona uid olib tashlanadi, yangisi qo‘shilmaydi', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'workspaces', WS, 'organizations', ORG), {
        'members.ghost': 'member',
      })
    })

    const db = dbOf('admin')
    const org = doc(db, 'workspaces', WS, 'organizations', ORG)
    await assertFails(updateDoc(org, { 'members.outsider': 'member' }))
    await assertSucceeds(updateDoc(org, { 'members.ghost': deleteField() }))
  })
})
