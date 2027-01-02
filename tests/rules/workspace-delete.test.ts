import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDocs } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { OPEN_COLLECTION, WS, createEnv, seed } from './fixtures'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await createEnv()
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await seed(env, 'legacy')
})

const dbOf = (actor: string) =>
  env.authenticatedContext(actor, { email: `${actor}@x.test` }).firestore()

describe('удаление пространства владельцем', () => {
  test('владелец проходит всю последовательность удаления', async () => {
    const db = dbOf('owner')
    const root = doc(db, 'workspaces', WS)

    await assertSucceeds(getDocs(collection(root, 'collections')))
    await assertSucceeds(getDocs(collection(root, 'members')))
    await assertSucceeds(getDocs(collection(root, 'environments')))

    const nested = doc(db, 'workspaces', WS, 'collections', OPEN_COLLECTION)
    await assertSucceeds(getDocs(collection(nested, 'endpoints')))
    await assertSucceeds(getDocs(collection(nested, 'folders')))
    await assertSucceeds(deleteDoc(doc(nested, 'endpoints', 'e1')))
    await assertSucceeds(deleteDoc(doc(nested, 'folders', 'f1')))
    await assertSucceeds(deleteDoc(nested))
    await assertSucceeds(deleteDoc(doc(db, 'workspaces', WS, 'members', 'plain')))
    await assertSucceeds(deleteDoc(doc(db, 'workspaces', WS, 'environments', 'env1')))
    await assertSucceeds(deleteDoc(root))
  })

  test('команды читают участники, посторонние — нет', async () => {
    await assertSucceeds(getDocs(collection(doc(dbOf('plain'), 'workspaces', WS), 'teams')))
    await assertFails(getDocs(collection(doc(dbOf('outsider'), 'workspaces', WS), 'teams')))
  })

  test('не владелец пространство не удаляет', async () => {
    await assertFails(deleteDoc(doc(dbOf('admin'), 'workspaces', WS)))
    await assertFails(deleteDoc(doc(dbOf('plain'), 'workspaces', WS)))
  })
})
